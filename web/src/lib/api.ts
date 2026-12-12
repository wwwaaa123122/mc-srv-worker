/**
 * API 客户端。
 *
 * 设计原则（针对旧前端的坑）：
 * 1. 任何非 2xx / 带 error 字段的响应都抛 ApiError，调用方只需 try/catch，
 *    不再像旧代码那样到处判断 `res && res.error`；
 * 2. 统一 20s 超时——论坛/后端不可达时按钮不会永久转圈；
 * 3. 后端的中文提示直接透传，前端只对「需要引导用户下一步」的错误码做补充。
 */
import type {
  ApiErrorBody,
  AuthSession,
  CreatedDomain,
  DnsRecord,
  ForumConfig,
  ForumUser,
  SiteConfig,
} from './types';

const DEFAULT_TIMEOUT_MS = 20_000;

export class ApiError extends Error {
  status: number;
  code?: string;

  constructor(message: string, status = 0, code?: string) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
  }
}

interface RequestOptions {
  method?: 'GET' | 'POST';
  body?: unknown;
  token?: string;
  /** 覆盖默认超时（毫秒） */
  timeoutMs?: number;
}

function extractMessage(payload: unknown, status: number): { message: string; code?: string } {
  if (payload && typeof payload === 'object') {
    const body = payload as ApiErrorBody;
    const err = body.error;
    if (typeof err === 'string' && err) return { message: err, code: body.code };
    if (err && typeof err === 'object' && typeof err.message === 'string') {
      return { message: err.message, code: err.code || body.code };
    }
    if (typeof body.code === 'string') return { message: body.code, code: body.code };
  }
  return { message: status === 0 ? '网络异常，请检查连接后重试' : `请求失败（HTTP ${status}）` };
}

/** 把状态码翻译成用户能照着做的提示 */
export function friendlyMessage(err: unknown): string {
  if (err instanceof ApiError) {
    switch (err.code) {
      case 'SUB_TAKEN':
        return '这个前缀已经被别人用了，换一个试试';
      case 'QUOTA_EXCEEDED':
        return '当前账号绑定的域名已达上限，先删掉不用的再来';
      case 'AUTH_REQUIRED':
        return '请先登录论坛账号';
      case 'AUTH_INVALID':
        return '登录状态已过期，请重新登录';
      default:
        break;
    }
    if (err.status === 429) return '操作太频繁了，等一分钟再试';
    // 人机验证的服务端细节（action/hostname 不匹配）对用户没有意义，统一成一句可操作的
    if (/action 不匹配|域名不匹配|人机验证失败/.test(err.message)) {
      return '人机验证没通过，请刷新页面后重新验证';
    }
    if (err.status === 403) return err.message || '被拒绝了，请检查输入内容';
    if (err.status >= 500) return `服务器出错了（${err.status}），请稍后再试`;
    return err.message;
  }
  if (err instanceof Error) {
    if (err.name === 'TimeoutError' || err.name === 'AbortError') {
      return '请求超时，请检查网络后重试';
    }
    return err.message || '网络异常';
  }
  return '未知错误';
}

async function request<T>(path: string, opts: RequestOptions = {}): Promise<T> {
  const { method = opts.body === undefined ? 'GET' : 'POST', body, token, timeoutMs } = opts;
  const headers: Record<string, string> = {};
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (token) headers.Authorization = `Bearer ${token}`;

  let res: Response;
  try {
    res = await fetch(path, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      signal:
        typeof AbortSignal !== 'undefined' && AbortSignal.timeout
          ? AbortSignal.timeout(timeoutMs ?? DEFAULT_TIMEOUT_MS)
          : undefined,
    });
  } catch (e) {
    if (e instanceof Error && (e.name === 'TimeoutError' || e.name === 'AbortError')) {
      throw new ApiError('请求超时，请检查网络后重试', 0, 'TIMEOUT');
    }
    throw new ApiError('网络异常，请检查连接后重试', 0, 'NETWORK');
  }

  const text = await res.text();
  let payload: unknown = null;
  if (text) {
    try {
      payload = JSON.parse(text);
    } catch {
      payload = null;
    }
  }

  const hasErrorField =
    payload !== null && typeof payload === 'object' && 'error' in (payload as Record<string, unknown>);

  if (!res.ok || hasErrorField) {
    const { message, code } = extractMessage(payload, res.status);
    throw new ApiError(message, res.status, code);
  }

  return payload as T;
}

// ===== 本站接口 =====

export async function fetchSiteConfig(): Promise<SiteConfig> {
  const data = await request<Partial<SiteConfig>>('/api/config');
  return {
    baseDomain: data.baseDomain || '',
    turnstile: {
      enabled: Boolean(data.turnstile?.enabled),
      siteKey: data.turnstile?.siteKey || '',
      action: data.turnstile?.action || 'create',
    },
    forum: {
      apiBase: (data.forum?.apiBase || 'https://i.182030.xyz').replace(/\/+$/, ''),
      turnstileSiteKey: data.forum?.turnstileSiteKey ?? null,
      registerUrl: data.forum?.registerUrl || 'https://forum.182030.xyz/register',
      ssoOrigin: (data.forum?.ssoOrigin || 'https://forum.182030.xyz').replace(/\/+$/, ''),
    },
  };
}

export interface CreateParams {
  address: string;
  prefix?: string;
  turnstileToken?: string;
  token?: string;
}

export interface CreateResult {
  domain: string;
  authCode: string;
  bound: boolean;
}

export async function createDomain(params: CreateParams): Promise<CreateResult> {
  const body: Record<string, unknown> = { address: params.address };
  if (params.prefix) body.prefix = params.prefix;
  if (params.turnstileToken) body['cf-turnstile-response'] = params.turnstileToken;

  const data = await request<{ domain: string; authCode: string; bound?: boolean }>('/api/create', {
    body,
    token: params.token,
  });
  return { domain: data.domain, authCode: data.authCode, bound: Boolean(data.bound) };
}

export async function listMyRecords(token: string): Promise<DnsRecord[]> {
  const data = await request<{ records?: DnsRecord[] }>('/api/my/records', { token });
  return data.records ?? [];
}

export async function claimRecord(
  token: string,
  payload: { sub: string; authCode: string },
): Promise<DnsRecord | null> {
  const data = await request<{ record?: DnsRecord }>('/api/claim', { body: payload, token });
  return data.record ?? null;
}

export async function updateRecord(
  token: string | undefined,
  payload: { sub: string; target: string; port: number; authCode?: string },
): Promise<void> {
  await request('/api/update', { body: payload, token });
}

export async function deleteRecord(
  token: string | undefined,
  payload: { sub: string; authCode?: string },
): Promise<void> {
  await request('/api/delete', { body: payload, token });
}

export interface RedeemResult {
  user: ForumUser | null;
  accessToken: string;
  refreshToken: string;
  accessExpiresIn?: number | null;
}

export async function redeemSsoTicket(ticket: string, challenge: string): Promise<RedeemResult> {
  return request<RedeemResult>('/api/sso/redeem', { body: { ticket, challenge } });
}

// ===== 论坛接口（跨域直连 i.182030.xyz / x.182030.xyz） =====

function forumPath(apiBase: string, path: string) {
  return `${apiBase.replace(/\/+$/, '')}${path}`;
}

export interface ForumLoginParams {
  apiBase: string;
  identifier: string;
  password: string;
  turnstileToken?: string;
}

export async function forumLogin(params: ForumLoginParams): Promise<RedeemResult> {
  const body: Record<string, unknown> = {
    identifier: params.identifier,
    password: params.password,
  };
  if (params.turnstileToken) body.turnstileToken = params.turnstileToken;
  return request<RedeemResult>(forumPath(params.apiBase, '/api/auth/login'), { body });
}

export async function forumRefresh(apiBase: string, refreshToken: string): Promise<RedeemResult> {
  return request<RedeemResult>(forumPath(apiBase, '/api/auth/refresh'), {
    body: { refreshToken },
  });
}

export async function forumMe(apiBase: string, token: string): Promise<ForumUser | null> {
  const data = await request<{ user?: ForumUser }>(forumPath(apiBase, '/api/auth/me'), { token });
  return data.user ?? null;
}

/** 尽力撤销论坛会话链；失败也不影响本地退出 */
export async function forumLogout(apiBase: string, refreshToken: string): Promise<void> {
  try {
    await request(forumPath(apiBase, '/api/auth/logout'), {
      body: { refreshToken },
      timeoutMs: 8000,
    });
  } catch {
    // 忽略：本地登出必须无条件成功
  }
}

export type { AuthSession, CreatedDomain, ForumConfig };
