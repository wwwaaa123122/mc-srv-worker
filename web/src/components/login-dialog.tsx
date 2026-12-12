import { useState } from 'react';
import { ExternalLink, KeyRound, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Separator } from '@/components/ui/separator';
import { Turnstile } from '@/components/turnstile';
import { friendlyMessage } from '@/lib/api';
import { displayName, useAuth } from '@/lib/auth';
import { useSiteConfig } from '@/lib/site-config';
import { randomChallenge } from '@/lib/utils';

const SSO_CHALLENGE_KEY = 'mc_sso_challenge';

export function LoginDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { config } = useSiteConfig();
  const { login } = useAuth();
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [token, setToken] = useState('');
  const [resetKey, setResetKey] = useState(0);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const needTurnstile = Boolean(config.forum.turnstileSiteKey);

  function reset() {
    setPassword('');
    setToken('');
    setResetKey((k) => k + 1);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    if (!identifier.trim() || !password) {
      setError('请填写用户名（或邮箱）和密码');
      return;
    }
    if (needTurnstile && !token) {
      setError('请先完成下方的人机验证');
      return;
    }

    setBusy(true);
    try {
      await login(identifier.trim(), password, needTurnstile ? token : undefined);
      toast.success('登录成功，域名会自动保存到账号里');
      reset();
      onOpenChange(false);
    } catch (err) {
      setError(friendlyMessage(err));
      reset();
    } finally {
      setBusy(false);
    }
  }

  /** 整页跳转论坛桥接页：只有论坛第一方上下文才读得到它自己的登录态 */
  function handleSync() {
    const origin = config.forum.ssoOrigin;
    if (!origin) {
      setError('论坛登录同步暂不可用，请直接输入账号密码登录');
      return;
    }
    const challenge = randomChallenge();
    try {
      sessionStorage.setItem(SSO_CHALLENGE_KEY, challenge);
    } catch {
      // sessionStorage 不可用时仍可继续（ticket 一次性 + 短 TTL）
    }
    const returnUrl = location.origin + location.pathname;
    location.href = `${origin}/sso-bridge?redirect=${encodeURIComponent(returnUrl)}&challenge=${encodeURIComponent(challenge)}`;
  }

  return (
    <Dialog open={open} onOpenChange={(next) => !busy && onOpenChange(next)}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <KeyRound className="size-4" />
            登录星辰旅人论坛
          </DialogTitle>
          <DialogDescription>
            登录后，生成的域名会绑定到你的账号，换设备也能管理；不登录也完全可以生成域名。
          </DialogDescription>
        </DialogHeader>

        <form className="grid gap-4" onSubmit={handleSubmit}>
          <div className="grid gap-2">
            <Label htmlFor="login-identifier">用户名 / 邮箱</Label>
            <Input
              id="login-identifier"
              value={identifier}
              onChange={(e) => setIdentifier(e.target.value)}
              placeholder="论坛用户名或注册邮箱"
              autoComplete="username"
              autoFocus
            />
          </div>

          <div className="grid gap-2">
            <Label htmlFor="login-password">密码</Label>
            <Input
              id="login-password"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="论坛账号密码"
              autoComplete="current-password"
            />
          </div>

          {needTurnstile && (
            <div className="grid gap-2">
              <Label>人机验证</Label>
              <Turnstile
                siteKey={config.forum.turnstileSiteKey as string}
                onToken={setToken}
                resetKey={resetKey}
              />
            </div>
          )}

          {error && (
            <p className="text-destructive text-sm" role="alert">
              {error}
            </p>
          )}

          <DialogFooter className="gap-2">
            <Button
              type="button"
              variant="ghost"
              asChild
              className="sm:mr-auto"
            >
              <a href={config.forum.registerUrl} target="_blank" rel="noopener noreferrer">
                注册新账号 <ExternalLink className="size-3.5" />
              </a>
            </Button>
            <Button type="submit" loading={busy}>
              登录
            </Button>
          </DialogFooter>
        </form>

        <div className="flex items-center gap-3">
          <Separator className="flex-1" />
          <span className="text-muted-foreground text-xs">或在论坛已登录？</span>
          <Separator className="flex-1" />
        </div>

        <Button type="button" variant="outline" onClick={handleSync} disabled={busy}>
          {busy ? <Loader2 className="size-4 animate-spin" /> : null}
          用论坛现有登录状态同步
        </Button>
        <p className="text-muted-foreground text-xs leading-relaxed">
          会跳转到论坛完成验证再回到本页，全程不会把密码交给本站。
        </p>
      </DialogContent>
    </Dialog>
  );
}
