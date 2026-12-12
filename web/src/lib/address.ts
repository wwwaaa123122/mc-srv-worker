/**
 * 服务器地址 / 前缀的解析与校验。
 *
 * 旧前端要求用户严格输入 `host:port`，少写端口就直接报「格式错误」——
 * 这是最典型的反人类点。这里做宽容解析：省略端口时补默认 25565，
 * 顺便吃掉协议前缀、全角冒号、首尾空格与结尾斜杠。
 */

export const DEFAULT_MC_PORT = 25565;

/** 与 Worker 端 validator.js 完全一致的主机名规则 */
const HOST_PATTERN = /^(?=.{1,253}$)(?:[a-z0-9_-]+\.)*[a-z0-9_-]+$/;
/** 与 Worker 端 validatePrefix 完全一致 */
const PREFIX_PATTERN = /^[a-z0-9](?:[a-z0-9-]{0,18}[a-z0-9])?$/;

export interface ParsedAddress {
  host: string;
  port: number;
  /** 规范化后的 `host:port`，直接提交给后端 */
  normalized: string;
  /** 用户没写端口、由前端补的默认值 */
  portDefaulted: boolean;
}

export type ParseResult<T> = { ok: true; value: T } | { ok: false; reason: string };

/** 去掉协议、路径、多余空白与全角符号 */
function cleanup(raw: string): string {
  return String(raw ?? '')
    .trim()
    .replace(/\uFF1A/g, ':') // 全角冒号
    .replace(/^[a-z][a-z0-9+.-]*:\/\//i, '') // mc:// minecraft:// tcp:// http://
    .replace(/^\/+/, '')
    .replace(/[/?#].*$/, '') // 结尾的路径 / 查询串
    .replace(/\s*:\s*/g, ':') // 端口分隔符两侧的空白（"host : 25565"）
    .trim();
}

export function parseAddress(raw: string): ParseResult<ParsedAddress> {
  const input = cleanup(String(raw ?? ''));
  if (!input) {
    return { ok: false, reason: '请填写服务器地址' };
  }
  // IPv6 字面量（Worker 端的 SRV 目标只支持主机名/IPv4，直接给出明确原因）
  if ((input.match(/:/g) || []).length > 1 || input.startsWith('[')) {
    return { ok: false, reason: '暂不支持 IPv6 地址，请填写域名或 IPv4' };
  }

  const [rawHost, rawPort] = input.split(':');
  const host = (rawHost || '').toLowerCase();

  if (!host) {
    return { ok: false, reason: '请填写服务器地址（域名或 IP）' };
  }
  if (!HOST_PATTERN.test(host)) {
    return { ok: false, reason: '地址只能是字母、数字、连字符、下划线与点，例如 play.example.com' };
  }

  const portDefaulted = rawPort === undefined || rawPort === '';
  let port = DEFAULT_MC_PORT;
  if (!portDefaulted) {
    if (!/^\d{1,5}$/.test(rawPort)) {
      return { ok: false, reason: '端口只能是 1~65535 的数字' };
    }
    port = Number(rawPort);
    if (!Number.isInteger(port) || port < 1 || port > 65535) {
      return { ok: false, reason: '端口需在 1~65535 之间' };
    }
  }

  return { ok: true, value: { host, port, normalized: `${host}:${port}`, portDefaulted } };
}

export interface ParsedPrefix {
  /** 规范化后的小写前缀；空输入为 null（表示自动生成） */
  value: string | null;
}

export function parsePrefix(raw: string): ParseResult<ParsedPrefix> {
  const value = String(raw ?? '')
    .replace(/\s+/g, '')
    .trim()
    .toLowerCase();
  if (!value) return { ok: true, value: { value: null } };
  if (!PREFIX_PATTERN.test(value)) {
    return {
      ok: false,
      reason: '前缀需 1~20 位小写字母/数字/连字符，且以字母或数字开头结尾',
    };
  }
  return { ok: true, value: { value } };
}

/** 前缀 + 根域名 → 完整域名（仅用于预览） */
export function previewDomain(prefix: string, baseDomain: string): string {
  const p = prefix.trim().toLowerCase() || 'mc-xxxxxx';
  return baseDomain ? `${p}.${baseDomain}` : p;
}
