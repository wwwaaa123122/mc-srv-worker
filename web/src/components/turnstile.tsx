/**
 * Cloudflare Turnstile 人机验证。
 *
 * 只在「匿名创建」时出现（登录用户由论坛账号保证身份，后端直接跳过验证），
 * 这样登录用户不会看到一个已经没用的验证框。
 *
 * 令牌是一次性的：每次请求结束后父组件把 resetKey +1 让组件重挂载，
 * 比手动 turnstile.reset(widgetId) 更不容易出错（旧实现漏 reset 会导致重试必然失败）。
 */
import { useEffect, useRef, useState } from 'react';
import { useTheme } from '@/components/theme-provider';

interface TurnstileApi {
  render: (el: HTMLElement, opts: Record<string, unknown>) => string;
  reset: (id?: string) => void;
  remove: (id: string) => void;
}

declare global {
  interface Window {
    turnstile?: TurnstileApi;
    onTurnstileLoad?: () => void;
  }
}

let scriptPromise: Promise<void> | null = null;

function loadScript(): Promise<void> {
  if (window.turnstile) return Promise.resolve();
  if (scriptPromise) return scriptPromise;
  scriptPromise = new Promise<void>((resolve, reject) => {
    window.onTurnstileLoad = () => resolve();
    const script = document.createElement('script');
    script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?onload=onTurnstileLoad&render=explicit';
    script.async = true;
    script.defer = true;
    script.onerror = () => {
      // 失败后清空缓存，允许用户刷新/重试时重新加载
      scriptPromise = null;
      reject(new Error('Turnstile 加载失败'));
    };
    document.head.appendChild(script);
  });
  return scriptPromise;
}

interface TurnstileProps {
  siteKey: string;
  /** 令牌回调；过期/失败时回传空字符串 */
  onToken: (token: string) => void;
  /** 变更该值会重挂载组件（拿到全新令牌） */
  resetKey?: number;
}

export function Turnstile({ siteKey, onToken, resetKey = 0 }: TurnstileProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const widgetId = useRef<string | null>(null);
  const { resolvedTheme } = useTheme();
  const [status, setStatus] = useState<'loading' | 'ready' | 'failed'>('loading');

  useEffect(() => {
    if (!siteKey || !containerRef.current) return;
    let cancelled = false;
    setStatus('loading');

    loadScript()
      .then(() => {
        if (cancelled || !window.turnstile || !containerRef.current) return;
        widgetId.current = window.turnstile.render(containerRef.current, {
          sitekey: siteKey,
          language: 'zh-cn',
          theme: resolvedTheme,
          callback: (token: string) => onToken(token),
          'expired-callback': () => onToken(''),
          'timeout-callback': () => onToken(''),
          'error-callback': () => onToken(''),
        });
        setStatus('ready');
      })
      .catch(() => {
        if (!cancelled) setStatus('failed');
      });

    return () => {
      cancelled = true;
      if (widgetId.current && window.turnstile) {
        try {
          window.turnstile.remove(widgetId.current);
        } catch {
          // 组件已被移除，忽略
        }
        widgetId.current = null;
      }
    };
    // onToken 每次渲染都是新函数，故意不放进依赖，避免验证框被无限重建
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [siteKey, resetKey, resolvedTheme]);

  if (status === 'failed') {
    return (
      <p className="text-destructive text-xs" role="alert">
        人机验证组件加载失败，请检查网络或广告拦截插件后刷新页面。
      </p>
    );
  }

  return (
    <div className="min-h-[65px]">
      {status === 'loading' && (
        <p className="text-muted-foreground text-xs" aria-live="polite">
          人机验证加载中…
        </p>
      )}
      <div ref={containerRef} />
    </div>
  );
}
