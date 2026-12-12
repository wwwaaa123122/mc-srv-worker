import { useMemo, useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Info,
  PlugZap,
  ShieldCheck,
  Sparkles,
  TriangleAlert,
} from 'lucide-react';
import { toast } from 'sonner';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { CopyButton } from '@/components/copy-button';
import { Turnstile } from '@/components/turnstile';
import { createDomain, friendlyMessage } from '@/lib/api';
import { parseAddress, parsePrefix, previewDomain, DEFAULT_MC_PORT } from '@/lib/address';
import { displayName, useAuth } from '@/lib/auth';
import { saveLocalRecord } from '@/lib/local-records';
import { useSiteConfig } from '@/lib/site-config';
import type { CreatedDomain } from '@/lib/types';

interface CreatePanelProps {
  /** 创建成功后通知外部（刷新「我的域名」/ 切到管理页） */
  onCreated: (record: CreatedDomain) => void;
  /** 结果卡片里的「去管理」 */
  onManage: (record: CreatedDomain) => void;
}

export function CreatePanel({ onCreated, onManage }: CreatePanelProps) {
  const { config } = useSiteConfig();
  const { loggedIn, user, freshToken } = useAuth();

  const [address, setAddress] = useState('');
  const [prefix, setPrefix] = useState('');
  const [turnstileToken, setTurnstileToken] = useState('');
  const [turnstileKey, setTurnstileKey] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<CreatedDomain | null>(null);

  const parsed = useMemo(() => parseAddress(address), [address]);
  const parsedPrefix = useMemo(() => parsePrefix(prefix), [prefix]);

  /** 地址框有内容且能解析时，实时告诉用户「最终会指向哪里」 */
  const addressHint = (() => {
    if (!address.trim()) return null;
    if (!parsed.ok) return { kind: 'error' as const, text: parsed.reason };
    return {
      kind: 'ok' as const,
      text: parsed.value.portDefaulted
        ? `将指向 ${parsed.value.normalized}（没写端口，按默认 ${DEFAULT_MC_PORT} 处理）`
        : `将指向 ${parsed.value.normalized}`,
    };
  })();

  const needsTurnstile = !loggedIn && config.turnstile.enabled;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');

    if (!parsed.ok) {
      setError(parsed.reason);
      return;
    }
    if (!parsedPrefix.ok) {
      setError(parsedPrefix.reason);
      return;
    }
    if (needsTurnstile && !turnstileToken) {
      setError('请先完成人机验证（登录论坛账号可以跳过这一步）');
      return;
    }

    let token: string | undefined;
    if (loggedIn) {
      const fresh = await freshToken();
      if (!fresh) {
        setError('登录状态已失效，请重新登录，或者直接匿名生成');
        return;
      }
      token = fresh;
    }

    setBusy(true);
    try {
      const res = await createDomain({
        address: parsed.value.normalized,
        prefix: parsedPrefix.value.value ?? undefined,
        turnstileToken: needsTurnstile ? turnstileToken : undefined,
        token,
      });

      const record: CreatedDomain = {
        sub: res.domain.split('.')[0],
        domain: res.domain,
        authCode: res.authCode,
        target: parsed.value.host,
        port: parsed.value.port,
        bound: res.bound,
        createdAt: Date.now(),
      };

      // 未登录时服务器不保存授权码：本机留一份，避免「关掉页面就再也找不回」
      if (!res.bound) saveLocalRecord(record);

      setResult(record);
      setPrefix('');
      setTurnstileToken('');
      setTurnstileKey((k) => k + 1);
      onCreated(record);
      toast.success('域名已生成');
    } catch (err) {
      setError(friendlyMessage(err));
      setTurnstileToken('');
      setTurnstileKey((k) => k + 1);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card className="gap-5">
      <CardHeader className="gap-1.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <CardTitle className="flex items-center gap-2 text-base">
            <Sparkles className="text-primary size-4" />
            生成免端口域名
          </CardTitle>
          <Badge variant="secondary" className="font-normal">
            约 10 秒完成
          </Badge>
        </div>
        <p className="text-muted-foreground text-sm">
          填服务器地址 → 拿到一个玩家能直接输入的域名（自动写好 SRV 记录，不用带端口）。
        </p>
      </CardHeader>

      <CardContent className="grid gap-5">
        {loggedIn ? (
          <Alert className="border-success/40 bg-success/10 [&>svg]:text-success">
            <ShieldCheck />
            <AlertTitle>已登录 {displayName(user)}</AlertTitle>
            <AlertDescription className="text-foreground/80">
              新域名会自动保存到你的账号，任何设备都能在「我的域名」里管理，也不用过人机验证。
            </AlertDescription>
          </Alert>
        ) : (
          <Alert className="[&>svg]:text-primary">
            <Info />
            <AlertTitle>不登录也能直接生成</AlertTitle>
            <AlertDescription className="text-foreground/80">
              <p>登录只是让域名绑定到论坛账号、方便以后管理；不登录也完全可以生成。</p>
              <p>
                <strong className="text-foreground font-medium">
                  不登录时服务器不会保存授权码（Authkey）
                </strong>
                ，只在你当前浏览器本地留一份——换设备或清缓存就找不回来，请生成后自己复制保存。
              </p>
            </AlertDescription>
          </Alert>
        )}

        <form className="grid gap-4" onSubmit={handleSubmit}>
          <div className="grid gap-2">
            <Label htmlFor="address">服务器地址</Label>
            <Input
              id="address"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder="play.example.com:25565"
              autoComplete="off"
              autoCapitalize="off"
              spellCheck={false}
              aria-invalid={address.trim() !== '' && !parsed.ok}
              className="mono-value"
            />
            {addressHint ? (
              <p
                className={
                  addressHint.kind === 'error'
                    ? 'text-destructive flex items-center gap-1 text-xs'
                    : 'text-muted-foreground flex items-center gap-1 text-xs'
                }
              >
                {addressHint.kind === 'error' ? (
                  <TriangleAlert className="size-3.5 shrink-0" />
                ) : (
                  <PlugZap className="size-3.5 shrink-0" />
                )}
                {addressHint.text}
              </p>
            ) : (
              <p className="text-muted-foreground text-xs">
                域名或 IP 都行，<span className="mono-value">host:端口</span>；端口是 25565 时可以省略。
              </p>
            )}
          </div>

          <div className="grid gap-2">
            <Label htmlFor="prefix">
              自定义前缀
              <span className="text-muted-foreground font-normal">（可选）</span>
            </Label>
            <div className="flex items-stretch">
              <Input
                id="prefix"
                value={prefix}
                onChange={(e) => setPrefix(e.target.value)}
                placeholder="留空自动生成"
                autoComplete="off"
                autoCapitalize="off"
                spellCheck={false}
                aria-invalid={prefix.trim() !== '' && !parsedPrefix.ok}
                className="mono-value"
              />
              <span className="border-input text-muted-foreground bg-muted -ml-px flex shrink-0 items-center border px-3 text-xs">
                .{config.baseDomain || '…'}
              </span>
            </div>
            {parsedPrefix.ok ? (
              <p className="text-muted-foreground text-xs">
                将生成：
                <span className="mono-value text-foreground">
                  {previewDomain(parsedPrefix.value.value ?? '', config.baseDomain)}
                </span>
              </p>
            ) : (
              <p className="text-destructive flex items-center gap-1 text-xs">
                <TriangleAlert className="size-3.5 shrink-0" />
                {parsedPrefix.reason}
              </p>
            )}
          </div>

          {needsTurnstile && (
            <div className="grid gap-2">
              <Label>人机验证</Label>
              <Turnstile
                siteKey={config.turnstile.siteKey}
                action={config.turnstile.action}
                onToken={setTurnstileToken}
                resetKey={turnstileKey}
              />
              <p className="text-muted-foreground text-xs">登录论坛账号可以跳过这一步。</p>
            </div>
          )}

          {error && (
            <p className="text-destructive text-sm" role="alert">
              {error}
            </p>
          )}

          <Button type="submit" size="lg" loading={busy} className="w-full">
            {busy ? '正在生成…' : '生成域名'}
          </Button>
        </form>

        {result && <CreateResult record={result} onManage={() => onManage(result)} />}
      </CardContent>
    </Card>
  );
}

/** 创建结果：紧贴按钮出现，域名/授权码各有独立复制按钮 */
function CreateResult({ record, onManage }: { record: CreatedDomain; onManage: () => void }) {
  return (
    <div className="border-success/50 bg-success/5 grid gap-4 border p-4">
      <div className="flex items-center gap-2">
        <CheckCircle2 className="text-success size-4" />
        <p className="text-sm font-medium">生成成功，已经可以连了</p>
        {record.bound && <Badge variant="success">已绑定账号</Badge>}
      </div>

      <div className="grid gap-3">
        <div className="grid gap-1">
          <span className="text-muted-foreground text-xs">在 Minecraft 里输入</span>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
            <span className="mono-value font-medium">{record.domain}</span>
            <CopyButton value={record.domain} label="域名已复制" />
          </div>
        </div>

        <div className="grid gap-1">
          <span className="text-muted-foreground text-xs">授权码（修改 / 删除时要用）</span>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
            <span className="mono-value">{record.authCode}</span>
            <CopyButton value={record.authCode} label="授权码已复制" />
          </div>
        </div>

        <p className="text-muted-foreground text-xs">
          指向 <span className="mono-value">{record.target}:{record.port}</span>
          {record.bound ? ' · 已保存到你的账号' : ' · 仅本浏览器保存了一份'}
        </p>
      </div>

      {!record.bound && (
        <Alert variant="warning">
          <TriangleAlert />
          <AlertTitle>现在就把授权码存好</AlertTitle>
          <AlertDescription className="text-foreground/80">
            你这次没有登录，服务器不会保存这个授权码。丢了就只能重新生成一个域名；登录后生成的域名可以随时在账号里管理。
          </AlertDescription>
        </Alert>
      )}

      <div className="flex flex-wrap gap-2">
        <CopyButton
          value={`${record.domain}\n${record.authCode}`}
          label="域名和授权码已一起复制"
          variant="default"
        >
          一起复制
        </CopyButton>
        <Button variant="outline" size="sm" onClick={onManage}>
          去管理这条解析
          <ArrowRight className="size-3.5" />
        </Button>
      </div>
    </div>
  );
}
