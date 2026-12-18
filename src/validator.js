const HOST_PATTERN = /^(?=.{1,253}$)(?:[a-z0-9_-]+\.)*[a-z0-9_-]+$/;

export function validateInput(input) {
  if (typeof input !== "string" || !input) return null;
  if (input.length > 300) return null;

  const parts = input.split(":");

  if (parts.length !== 2) return null;

  const host = parts[0].trim().toLowerCase();
  const portRaw = parts[1].trim();

  // 主机名格式：字母/数字/连字符/下划线与点，总长 ≤253，禁止空格与特殊字符
  if (!host || !HOST_PATTERN.test(host)) return null;
  // 端口必须是纯数字（拒绝 "25565abc" / "1e3" / 空串）
  if (!/^\d{1,5}$/.test(portRaw)) return null;
  const port = Number(portRaw);

  if (!Number.isInteger(port) || port < 1 || port > 65535) return null;

  return { host, port };
}

/**
 * 校验自定义前缀：小写字母/数字/连字符，1~20 位，字母或数字开头结尾。
 * 返回 { ok: true, value }（value 为规范化后的小写前缀，空输入时为 null）
 * 或 { ok: false, reason }。
 */
export function validatePrefix(prefix) {
  const value = String(prefix || "").trim().toLowerCase();
  if (!value) return { ok: true, value: null };
  if (!/^[a-z0-9](?:[a-z0-9-]{0,18}[a-z0-9])?$/.test(value)) {
    return {
      ok: false,
      reason: "前缀仅支持 1~20 位小写字母、数字或连字符，且需以字母或数字开头结尾"
    };
  }
  return { ok: true, value };
}
