import { useCallback, useEffect, useState } from 'react';
import { Pencil, RefreshCw, ServerCrash, Trash2 } from 'lucide-react';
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
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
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
import { Skeleton } from '@/components/ui/skeleton';
import { ApiError, deleteRecord, friendlyMessage, listMyRecords, updateRecord } from '@/lib/api';
import { parseAddress } from '@/lib/address';
import { useAuth } from '@/lib/auth';
import { formatDateTime } from '@/lib/utils';
import type { DnsRecord } from '@/lib/types';

/** 未登录时的占位：说明这里登录后才有内容，而不是整块消失 */
export function MyRecordsPlaceholder({ onLogin }: { onLogin: () => void }) {
  return (
    <div className="flex flex-col items-center gap-3 px-4 py-14 text-center">
      <ServerCrash className="text-muted-foreground size-8" />
      <p className="text-sm font-medium">登录后这里会列出绑定到你账号的域名</p>
      <p className="text-muted-foreground max-w-sm text-xs leading-relaxed">
        不登录也能生成域名，只是域名不会保存到账号，需要自己保管授权码。登录一次就省心了。
      </p>
      <Button size="sm" variant="outline" onClick={onLogin}>
        登录论坛账号
      </Button>
    </div>
  );
}

export function MyRecords({ refreshKey, onLogin }: { refreshKey: number; onLogin: () => void }) {
  const { loggedIn, freshToken } = useAuth();
  const [records, setRecords] = useState<DnsRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [editing, setEditing] = useState<DnsRecord | null>(null);
  const [editAddress, setEditAddress] = useState('');
  const [deleting, setDeleting] = useState<DnsRecord | null>(null);
  const [pending, setPending] = useState(false);

  const load = useCallback(async () => {
    if (!loggedIn) return;
    setLoading(true);
    setError('');
    try {
      const token = await freshToken();
      if (!token) {
        setError('登录状态已失效，请重新登录');
        return;
      }
      setRecords(await listMyRecords(token));
    } catch (e) {
      if (e instanceof ApiError && (e.status === 401 || e.code === 'AUTH_INVALID')) {
        const retry = await freshToken();
        if (retry) {
          try {
            setRecords(await listMyRecords(retry));
            return;
          } catch (e2) {
            setError(friendlyMessage(e2));
            return;
          }
        }
        setError('登录状态已失效，请重新登录');
        return;
      }
      setError(friendlyMessage(e));
    } finally {
      setLoading(false);
    }
  }, [loggedIn, freshToken]);

  useEffect(() => {
    if (loggedIn) void load();
    else setRecords([]);
  }, [loggedIn, load, refreshKey]);

  async function handleUpdate() {
    if (!editing) return;
    const parsed = parseAddress(editAddress);
    if (!parsed.ok) {
      toast.error(parsed.reason);
      return;
    }
    setPending(true);
    try {
      const token = await freshToken();
      if (!token) throw new Error('登录状态已失效，请重新登录');
      await updateRecord(token, {
        sub: editing.sub,
        target: parsed.value.host,
        port: parsed.value.port,
      });
      toast.success('解析已更新');
      setEditing(null);
      void load();
    } catch (e) {
      toast.error(friendlyMessage(e));
    } finally {
      setPending(false);
    }
  }

  async function handleDelete() {
    if (!deleting) return;
    setPending(true);
    try {
      const token = await freshToken();
      if (!token) throw new Error('登录状态已失效，请重新登录');
      await deleteRecord(token, { sub: deleting.sub });
      toast.success('解析已删除');
      setDeleting(null);
      void load();
    } catch (e) {
      toast.error(friendlyMessage(e));
    } finally {
      setPending(false);
    }
  }

  if (!loggedIn) return <MyRecordsPlaceholder onLogin={onLogin} />;

  return (
    <div className="grid gap-3">
      <div className="flex items-center justify-between gap-2">
        <p className="text-muted-foreground text-xs">
          绑定在账号上的域名，换设备登录也能管理。
        </p>
        <Button variant="ghost" size="sm" onClick={() => void load()} disabled={loading}>
          <RefreshCw className={loading ? 'size-3.5 animate-spin' : 'size-3.5'} />
          刷新
        </Button>
      </div>

      {error && (
        <Alert variant="destructive">
          <AlertTitle>加载失败</AlertTitle>
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}

      {loading && records.length === 0 && (
        <div className="grid gap-2">
          <Skeleton className="h-16 w-full" />
          <Skeleton className="h-16 w-full" />
        </div>
      )}

      {!loading && !error && records.length === 0 && (
        <div className="text-muted-foreground px-2 py-10 text-center text-sm">
          还没有绑定任何域名。在上面生成一个，或者用授权码认领之前创建的域名。
        </div>
      )}

      {records.map((r) => (
        <div
          key={r.sub}
          className="surface row-interactive flex flex-wrap items-center justify-between gap-3 px-4 py-3"
        >
          <div className="min-w-0">
            <p className="mono-value font-medium">{r.domain}</p>
            <p className="text-muted-foreground mt-0.5 text-xs">
              指向 <span className="mono-value">{r.target}:{r.port}</span> · 创建于{' '}
              {formatDateTime(r.created)}
            </p>
          </div>
          <div className="flex shrink-0 gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                setEditing(r);
                setEditAddress(`${r.target}:${r.port}`);
              }}
            >
              <Pencil className="size-3.5" />
              修改
            </Button>
            <Button
              variant="ghost"
              size="sm"
              className="text-destructive hover:text-destructive"
              onClick={() => setDeleting(r)}
            >
              <Trash2 className="size-3.5" />
              删除
            </Button>
          </div>
        </div>
      ))}

      {/* 修改解析 */}
      <Dialog open={Boolean(editing)} onOpenChange={(open) => !open && !pending && setEditing(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>修改解析</DialogTitle>
            <DialogDescription>
              把 <span className="mono-value">{editing?.domain}</span> 指向新的地址。
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-2">
            <Label htmlFor="edit-address">新地址</Label>
            <Input
              id="edit-address"
              className="mono-value"
              value={editAddress}
              onChange={(e) => setEditAddress(e.target.value)}
              placeholder="play.example.com:25565"
              autoComplete="off"
            />
            <p className="text-muted-foreground text-xs">端口可以省略，默认 25565。</p>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditing(null)} disabled={pending}>
              取消
            </Button>
            <Button onClick={handleUpdate} loading={pending}>
              保存
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* 删除确认：明确写清删的是什么，而不是浏览器原生 confirm */}
      <AlertDialog open={Boolean(deleting)} onOpenChange={(open) => !open && !pending && setDeleting(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>删除这条解析？</AlertDialogTitle>
            <AlertDialogDescription>
              <span className="mono-value text-foreground">{deleting?.domain}</span> 的 A / SRV
              记录会被删除，删除后玩家将无法再用这个域名进入服务器。
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={pending}>取消</AlertDialogCancel>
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
    </div>
  );
}
