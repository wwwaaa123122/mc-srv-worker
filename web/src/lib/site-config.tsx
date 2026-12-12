/**
 * 站点配置（/api/config）：人机验证 site key、论坛接口地址、根域名等。
 * 启动时拉一次，全站共享；失败时用安全的兜底值，页面仍然可用（错误交给后端提示）。
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import { fetchSiteConfig } from './api';
import type { SiteConfig } from './types';

export const FALLBACK_CONFIG: SiteConfig = {
  baseDomain: '',
  turnstile: { enabled: false, siteKey: '', action: 'create' },
  forum: {
    apiBase: 'https://i.182030.xyz',
    turnstileSiteKey: null,
    registerUrl: 'https://forum.182030.xyz/register',
    ssoOrigin: 'https://forum.182030.xyz',
  },
};

interface SiteConfigState {
  config: SiteConfig;
  loading: boolean;
  /** 配置拉取失败时为 true（页面照常工作，只是少了根域名预览等增强信息） */
  degraded: boolean;
  reload: () => void;
}

const SiteConfigContext = createContext<SiteConfigState>({
  config: FALLBACK_CONFIG,
  loading: true,
  degraded: false,
  reload: () => {},
});

export function SiteConfigProvider({ children }: { children: ReactNode }) {
  const [config, setConfig] = useState<SiteConfig>(FALLBACK_CONFIG);
  const [loading, setLoading] = useState(true);
  const [degraded, setDegraded] = useState(false);
  const [nonce, setNonce] = useState(0);

  const reload = useCallback(() => setNonce((n) => n + 1), []);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    fetchSiteConfig()
      .then((cfg) => {
        if (cancelled) return;
        setConfig(cfg);
        setDegraded(false);
      })
      .catch(() => {
        if (cancelled) return;
        setConfig(FALLBACK_CONFIG);
        setDegraded(true);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [nonce]);

  const value = useMemo(
    () => ({ config, loading, degraded, reload }),
    [config, loading, degraded, reload],
  );

  return <SiteConfigContext.Provider value={value}>{children}</SiteConfigContext.Provider>;
}

export function useSiteConfig() {
  return useContext(SiteConfigContext);
}
