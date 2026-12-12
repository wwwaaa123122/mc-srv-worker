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
import { RotateCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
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
  /**
   * 与后端校验的 action 必须一致（服务端会比对 siteverify 返回的 action），
   * 创建流程传 "create"；论坛自己的验证组件不需要。
   */
  action?: string;
}

export function Turnstile({ siteKey, onToken, resetKey = 0, action }: TurnstileProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const widgetId = useRef<string | null>(null);
  const { resolvedTheme } = useTheme();
  const [status, setStatus] = useState<'loading' | 'ready' | 'failed'>('loading');
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!siteKey || !containerRef.current) return;
    let cancelled = false;
    setStatus('loading');

    loadScript()
      .then(() => {
        if (cancelled || !window.turnstile || !containerRef.current) return;
        const options: Record<string, unknown> = {
          sitekey: siteKey,
          language: 'zh-cn',
          theme: resolvedTheme,
          callback: (token: string) => onToken(token),
          'expired-callback': () => onToken(''),
          'timeout-callback': () => onToken(''),
          'error-callback': () => onToken(''),
        };
        if (action) options.action = action;
        try {
          widgetId.current = window.turnstile.render(containerRef.current, options);
          setStatus('ready');
        } catch {
          // sitekey 非法、容器重复渲染等：直接暴露给用户，而不是留一个空白方块
          if (!cancelled) setStatus('failed');
        }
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
  }, [siteKey, resetKey, resolvedTheme, attempt]);

  /**
   * 注意：这里**不要**用「容器里有没有 iframe」来判断成功与否。
   * Turnstile 把验证框渲染在 shadow DOM 里，`container.querySelector('iframe')`
   * 永远是 null —— 之前那版看门狗因此会在 12 秒后误判失败，把已经加载好的验证框
   * 连同用户刚点出来的令牌一起销毁。失败只认两种情况：脚本加载失败、render() 抛错。
   */
  if (status === 'failed') {
    return (
      <div className="flex flex-wrap items-center gap-2">
        <p className="text-destructive text-xs leading-relaxed" role="alert">
          人机验证没能加载出来（可能被广告拦截插件挡住，或网络异常）。
        </p>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => {
            setStatus('loading');
            setAttempt((n) => n + 1);
          }}
        >
          <RotateCw className="size-3.5" />
          重试
        </Button>
      </div>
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
