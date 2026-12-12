import { useEffect, useMemo, useState } from 'react';
import { KeyRound, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { deleteRecord, friendlyMessage, updateRecord } from '@/lib/api';
import { parseAddress, parsePrefix } from '@/lib/address';
import { useAuth } from '@/lib/auth';
import { useSiteConfig } from '@/lib/site-config';

export interface ManagePrefill {
  sub: string;
  target?: string;
  port?: number;
  authCode?: string;
}

export function AuthCodeManager({
  prefill,
  onChanged,
}: {
  prefill: ManagePrefill | null;
  onChanged: () => void;
}) {
  const { loggedIn, freshToken } = useAuth();
  const { config } = useSiteConfig();

  const [sub, setSub] = useState('');
  const [address, setAddress] = useState('');
  const [authCode, setAuthCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(() => {
    if (!prefill) return;
    setSub(prefill.sub);
    if (prefill.target && prefill.port) setAddress(`${prefill.target}:${prefill.port}`);
    if (prefill.authCode) setAuthCode(prefill.authCode);
  }, [prefill]);

  const parsedPrefix = useMemo(() => parsePrefix(sub), [sub]);
  const parsedAddress = useMemo(() => parseAddress(address), [address]);

  async function tokenOrNull(): Promise<string | undefined> {
    if (!loggedIn) return undefined;
    const token = await freshToken();
    if (!token) {
      toast.error('登录状态已失效，请重新登录');
      throw new Error('AUTH_INVALID');
    }
    return token;
  }

  async function handleUpdate(e: React.FormEvent) {
    e.preventDefault();
    if (!parsedPrefix.ok) return toast.error(parsedPrefix.reason);
    if (!parsedPrefix.value.value) return toast.error('请填写要修改的前缀');
    if (!parsedAddress.ok) return toast.error(parsedAddress.reason);
    if (!loggedIn && !authCode.trim()) return toast.error('请填写授权码，或先登录论坛账号');

    setBusy(true);
    try {
      const token = await tokenOrNull();
      await updateRecord(token, {
        sub: parsedPrefix.value.value,
        target: parsedAddress.value.host,
        port: parsedAddress.value.port,
        authCode: authCode.trim() || undefined,
      });
      toast.success('解析已修改');
      onChanged();
    } catch (err) {
      if (err instanceof Error && err.message === 'AUTH_INVALID') return;
      toast.error(friendlyMessage(err));
    } finally {
      setBusy(false);
    }
  }

  async function handleDelete() {
    if (!parsedPrefix.ok || !parsedPrefix.value.value) {
      setConfirmDelete(false);
      return toast.error('请填写要删除的前缀');
    }
    if (!loggedIn && !authCode.trim()) {
      setConfirmDelete(false);
      return toast.error('请填写授权码，或先登录论坛账号');
    }

    setBusy(true);
    try {
      const token = await tokenOrNull();
      await deleteRecord(token, {
        sub: parsedPrefix.value.value,
        authCode: authCode.trim() || undefined,
      });
      toast.success('解析已删除');
      setSub('');
      setAddress('');
      setAuthCode('');
      onChanged();
    } catch (err) {
      if (err instanceof Error && err.message === 'AUTH_INVALID') return;
      toast.error(friendlyMessage(err));
    } finally {
      setBusy(false);
      setConfirmDelete(false);
    }
  }

  const domainPreview = parsedPrefix.ok && parsedPrefix.value.value && config.baseDomain
    ? `${parsedPrefix.value.value}.${config.baseDomain}`
    : null;

  return (
    <form className="grid gap-4" onSubmit={handleUpdate}>
      <Alert>
        <KeyRound />
        <AlertDescription>
          不登录时用「前缀 + 授权码」管理解析，授权码在生成域名时给过你。
          {loggedIn
            ? '你已登录：属于自己账号的域名可以留空授权码。'
            : '登录后，属于自己账号的域名就不用再填授权码了。'}
        </AlertDescription>
      </Alert>

      <div className="grid gap-2">
        <Label htmlFor="manage-sub">前缀</Label>
        <div className="flex items-stretch">
          <Input
            id="manage-sub"
            className="mono-value"
            value={sub}
            onChange={(e) => setSub(e.target.value)}
            placeholder="生成时返回的前缀，例如 mc-a1b2c3"
            autoComplete="off"
            autoCapitalize="off"
            spellCheck={false}
            aria-invalid={sub.trim() !== '' && !parsedPrefix.ok}
          />
          {config.baseDomain && (
            <span className="border-input text-muted-foreground bg-muted -ml-px flex shrink-0 items-center border px-3 text-xs">
              .{config.baseDomain}
            </span>
          )}
        </div>
        {domainPreview && (
          <p className="text-muted-foreground text-xs">
            要操作的是 <span className="mono-value text-foreground">{domainPreview}</span>
          </p>
        )}
      </div>

      <div className="grid gap-2">
        <Label htmlFor="manage-address">新地址</Label>
        <Input
          id="manage-address"
          className="mono-value"
          value={address}
          onChange={(e) => setAddress(e.target.value)}
          placeholder="play.example.com:25565"
          autoComplete="off"
        />
        {address.trim() !== '' && !parsedAddress.ok && (
          <p className="text-destructive text-xs">{parsedAddress.reason}</p>
        )}
      </div>

      <div className="grid gap-2">
        <Label htmlFor="manage-authcode">
          授权码
          <span className="text-muted-foreground font-normal">
            {loggedIn ? '（自己的域名可留空）' : ''}
          </span>
        </Label>
        <Input
          id="manage-authcode"
          className="mono-value"
          value={authCode}
          onChange={(e) => setAuthCode(e.target.value)}
          placeholder={loggedIn ? '留空即按账号绑定关系校验' : '生成时返回的 16 位授权码'}
          autoComplete="off"
          spellCheck={false}
        />
      </div>

      <div className="flex flex-wrap gap-2">
        <Button type="submit" loading={busy}>
          修改解析
        </Button>
        <Button
          type="button"
          variant="outline"
          className="text-destructive hover:text-destructive"
          onClick={() => setConfirmDelete(true)}
          disabled={busy}
        >
          <Trash2 className="size-4" />
          删除解析
        </Button>
      </div>

      <AlertDialog open={confirmDelete} onOpenChange={(open) => !busy && setConfirmDelete(open)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>删除这条解析？</AlertDialogTitle>
            <AlertDialogDescription>
              {domainPreview ? (
                <>
                  <span className="mono-value text-foreground">{domainPreview}</span>{' '}
                  的 A / SRV 记录会被删除。
                </>
              ) : (
                '该前缀对应的 A / SRV 记录会被删除。'
              )}
              删除后玩家将无法再用这个域名进入服务器。
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={busy}>取消</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={(e) => {
                e.preventDefault();
                void handleDelete();
              }}
            >
              确认删除
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </form>
  );
}
