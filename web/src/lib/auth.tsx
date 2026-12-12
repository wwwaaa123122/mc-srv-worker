/**
 * 论坛账号登录态。
 *
 * 与旧前端的差别：
 * - 登录是「可选项」，不再占据页面主区域；未登录时所有匿名功能照常可用。
 * - Token 生命周期集中在这里（含 401 刷新重试、并发单飞），页面组件只拿 token 用。
 * - 登录同步（SSO）回跳的一次性 ticket 也在这里兑换，页面不需要关心 hash。
 */
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import type { ReactNode } from 'react';
import {
  ApiError,
  forumLogin,
  forumLogout,
  forumMe,
  forumRefresh,
  friendlyMessage,
  redeemSsoTicket,
} from './api';
import { useSiteConfig } from './site-config';
import type { AuthSession, ForumUser } from './types';
import { decodeJwtPayload } from './utils';

const STORAGE_KEY = 'mc_forum_auth';
const SSO_CHALLENGE_KEY = 'mc_sso_challenge';
/** 提前 60 秒刷新，避免「刚好过期」的边界失败 */
const EXPIRY_SKEW_S = 60;

export interface Notice {
  kind: 'success' | 'error' | 'info';
  text: string;
}

interface AuthContextValue {
  /** 初始化完成（SSO 兑换 / 本地登录态校验均已结束） */
  ready: boolean;
  user: ForumUser | null;
  token: string | null;
  loggedIn: boolean;
  /** 启动阶段的一次性提示（SSO 结果等） */
  notice: Notice | null;
  dismissNotice: () => void;
  login: (identifier: string, password: string, turnstileToken?: string) => Promise<void>;
  logout: () => Promise<void>;
  /** 拿到一个可用的 Access Token；刷新失败会清除登录态并返回 null */
  freshToken: () => Promise<string | null>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function readStored(): AuthSession | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const data = JSON.parse(raw) as Partial<AuthSession>;
    if (data?.accessToken && data?.refreshToken) {
      return {
        user: data.user ?? null,
        accessToken: data.accessToken,
        refreshToken: data.refreshToken,
        exp: Number(data.exp) || 0,
      };
    }
  } catch {
    // 存储损坏：当作未登录
  }
  return null;
}

function writeStored(session: AuthSession | null) {
  try {
    if (session) localStorage.setItem(STORAGE_KEY, JSON.stringify(session));
    else localStorage.removeItem(STORAGE_KEY);
  } catch {
    // 隐私模式等场景下写入失败，不影响本次会话使用
  }
}

function expOf(accessToken: string, fallbackSeconds?: number | null): number {
  const payload = decodeJwtPayload(accessToken);
  const exp = payload && typeof payload.exp === 'number' ? payload.exp : null;
  return exp ?? Math.floor(Date.now() / 1000) + (fallbackSeconds ?? 1800);
}

function userOf(user: ForumUser | null | undefined): ForumUser | null {
  return user ?? null;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const { config, loading: configLoading } = useSiteConfig();
  const [session, setSession] = useState<AuthSession | null>(() => readStored());
  const [ready, setReady] = useState(false);
  const [notice, setNotice] = useState<Notice | null>(null);

  const sessionRef = useRef<AuthSession | null>(session);
  sessionRef.current = session;
  const configRef = useRef(config);
  configRef.current = config;
  const refreshInFlight = useRef<Promise<AuthSession | null> | null>(null);

  const commit = useCallback((next: AuthSession | null) => {
    sessionRef.current = next;
    setSession(next);
    writeStored(next);
  }, []);

  /** 用 refresh token 换新的一对 token（并发单飞） */
  const doRefresh = useCallback(async (): Promise<AuthSession | null> => {
    const current = sessionRef.current;
    if (!current?.refreshToken) return null;
    if (refreshInFlight.current) return refreshInFlight.current;

    const apiBase = configRef.current.forum.apiBase;
    const task = (async () => {
      try {
        const res = await forumRefresh(apiBase, current.refreshToken);
        const next: AuthSession = {
          user: userOf(res.user) ?? current.user,
          accessToken: res.accessToken,
          refreshToken: res.refreshToken,
          exp: expOf(res.accessToken, res.accessExpiresIn),
        };
        commit(next);
        return next;
      } catch {
        commit(null);
        return null;
      } finally {
        refreshInFlight.current = null;
      }
    })();

    refreshInFlight.current = task;
    return task;
  }, [commit]);

  const freshToken = useCallback(async (): Promise<string | null> => {
    const current = sessionRef.current;
    if (!current?.accessToken) return null;
    const now = Math.floor(Date.now() / 1000);
    if (current.exp && current.exp - EXPIRY_SKEW_S > now) return current.accessToken;
    const refreshed = await doRefresh();
    return refreshed?.accessToken ?? null;
  }, [doRefresh]);

  // 启动：先处理 SSO 回跳，再校验本地登录态
  useEffect(() => {
    if (configLoading || ready) return;
    let cancelled = false;

    (async () => {
      // 1) 论坛登录同步回跳：#sso_ticket=… / #sso=none / #sso=error
      if (typeof location !== 'undefined' && location.hash && /sso(_ticket|=)/.test(location.hash)) {
        const params = new URLSearchParams(location.hash.slice(1));
        const cleanHash = () => {
          try {
            history.replaceState(null, '', location.pathname + location.search);
          } catch {
            // ignore
          }
        };

        if (params.get('sso') === 'none') {
          cleanHash();
          if (!cancelled) {
            setNotice({ kind: 'error', text: '论坛那边当前不是登录状态，直接用账号密码登录即可' });
          }
        } else if (params.get('sso') === 'error') {
          const reason = params.get('reason') || '未知原因';
          cleanHash();
          if (!cancelled) setNotice({ kind: 'error', text: `论坛登录同步失败：${reason}` });
        } else {
          const ticket = params.get('sso_ticket') || '';
          const challenge = params.get('sso_challenge') || '';
          cleanHash();
          let expected: string | null = null;
          try {
            expected = sessionStorage.getItem(SSO_CHALLENGE_KEY);
            sessionStorage.removeItem(SSO_CHALLENGE_KEY);
          } catch {
            // sessionStorage 不可用时只能依赖 ticket 本身的一次性 + 短 TTL
          }
          if (!ticket || !challenge) {
            if (!cancelled) setNotice({ kind: 'error', text: '登录同步参数缺失，请重试' });
          } else if (expected && expected !== challenge) {
            if (!cancelled) setNotice({ kind: 'error', text: '登录同步校验失败（会话不匹配），请重试' });
          } else {
            try {
              const res = await redeemSsoTicket(ticket, challenge);
              const next: AuthSession = {
                user: userOf(res.user),
                accessToken: res.accessToken,
                refreshToken: res.refreshToken,
                exp: expOf(res.accessToken, res.accessExpiresIn),
              };
              commit(next);
              if (!cancelled) setNotice({ kind: 'success', text: '已同步论坛登录状态' });
            } catch (e) {
              if (!cancelled) {
                setNotice({ kind: 'error', text: `登录同步失败：${friendlyMessage(e)}` });
              }
            }
          }
        }
        if (!cancelled) setReady(true);
        return;
      }

      // 2) 校验本地登录态（顺带拉最新昵称/头像）
      const current = sessionRef.current;
      if (!current?.accessToken) {
        if (!cancelled) setReady(true);
        return;
      }

      const apiBase = configRef.current.forum.apiBase;
      try {
        const token = (await freshToken()) ?? '';
        if (!token) {
          if (!cancelled) setReady(true);
          return;
        }
        const user = await forumMe(apiBase, token);
        if (!cancelled && user) {
          commit({ ...(sessionRef.current as AuthSession), user });
        }
      } catch (e) {
        // 只有明确的鉴权失败才登出；论坛临时不可达时保留本地登录态
        if (e instanceof ApiError && (e.status === 401 || e.code === 'AUTH_INVALID')) {
          const refreshed = await doRefresh();
          if (!refreshed) commit(null);
        }
      } finally {
        if (!cancelled) setReady(true);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [configLoading, ready, commit, doRefresh, freshToken]);

  const login = useCallback(
    async (identifier: string, password: string, turnstileToken?: string) => {
      const res = await forumLogin({
        apiBase: configRef.current.forum.apiBase,
        identifier,
        password,
        turnstileToken,
      });
      const next: AuthSession = {
        user: userOf(res.user),
        accessToken: res.accessToken,
        refreshToken: res.refreshToken,
        exp: expOf(res.accessToken, res.accessExpiresIn),
      };
      commit(next);
    },
    [commit],
  );

  const logout = useCallback(async () => {
    const current = sessionRef.current;
    commit(null);
    if (current?.refreshToken) {
      await forumLogout(configRef.current.forum.apiBase, current.refreshToken);
    }
  }, [commit]);

  const value = useMemo<AuthContextValue>(
    () => ({
      ready,
      user: session?.user ?? null,
      token: session?.accessToken ?? null,
      loggedIn: Boolean(session?.accessToken),
      notice,
      dismissNotice: () => setNotice(null),
      login,
      logout,
      freshToken,
    }),
    [ready, session, notice, login, logout, freshToken],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth 必须在 <AuthProvider> 内使用');
  return ctx;
}

/** 登录后可用于展示的名字 */
export function displayName(user: ForumUser | null): string {
  if (!user) return '';
  return user.nickname || user.username || '论坛用户';
}

/** 头像绝对地址（论坛可能返回相对路径） */
export function avatarUrl(user: ForumUser | null, apiBase: string): string {
  const raw = user?.avatarUrl || user?.avatar_url || '';
  if (!raw) return '';
  if (/^https?:\/\//.test(raw)) return raw;
  return `${apiBase.replace(/\/+$/, '')}${raw.startsWith('/') ? '' : '/'}${raw}`;
}
