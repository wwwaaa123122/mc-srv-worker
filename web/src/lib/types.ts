export interface TurnstileConfig {
  enabled: boolean;
  siteKey: string;
  action: string;
}

export interface ForumConfig {
  apiBase: string;
  turnstileSiteKey: string | null;
  registerUrl: string;
  ssoOrigin: string;
}

export interface SiteConfig {
  baseDomain: string;
  turnstile: TurnstileConfig;
  forum: ForumConfig;
}

export interface ForumUser {
  id?: string;
  uid?: string;
  username?: string;
  nickname?: string;
  avatarUrl?: string;
  avatar_url?: string;
  email?: string;
}

export interface AuthSession {
  user: ForumUser | null;
  accessToken: string;
  refreshToken: string;
  /** Access Token 过期时间（秒级时间戳） */
  exp: number;
}

/** 「我的域名」里的一条记录 */
export interface DnsRecord {
  sub: string;
  domain: string;
  target: string;
  port: number;
  created: number | null;
}

/** 创建成功后返回的结果（前端本地也会缓存一份） */
export interface CreatedDomain {
  sub: string;
  domain: string;
  authCode: string;
  target: string;
  port: number;
  bound: boolean;
  createdAt: number;
}

/** 后端统一错误体 */
export interface ApiErrorBody {
  error?: string | { message?: string; code?: string };
  code?: string;
  success?: boolean;
}
