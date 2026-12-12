import { useState } from 'react';
import { Link2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { claimRecord, friendlyMessage } from '@/lib/api';
import { useAuth } from '@/lib/auth';

/** 把登录前（匿名）创建的域名认领到当前账号 */
export function ClaimForm({ onClaimed }: { onClaimed: () => void }) {
  const { freshToken } = useAuth();
  const [sub, setSub] = useState('');
  const [authCode, setAuthCode] = useState('');
  const [busy, setBusy] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!sub.trim() || !authCode.trim()) {
      toast.error('前缀和授权码都要填');
      return;
    }
    setBusy(true);
    try {
      const token = await freshToken();
      if (!token) throw new Error('登录状态已失效，请重新登录');
      const record = await claimRecord(token, {
        sub: sub.trim().toLowerCase(),
        authCode: authCode.trim(),
      });
      toast.success(record?.domain ? `已认领 ${record.domain}` : '认领成功');
      setSub('');
      setAuthCode('');
      onClaimed();
    } catch (err) {
      toast.error(friendlyMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="border-t pt-4" onSubmit={handleSubmit}>
      <p className="mb-3 flex items-center gap-1.5 text-sm font-medium">
        <Link2 className="size-4" />
        认领之前创建的域名
      </p>
      <div className="grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
        <div className="grid gap-2">
          <Label htmlFor="claim-sub">前缀</Label>
          <Input
            id="claim-sub"
            className="mono-value"
            value={sub}
            onChange={(e) => setSub(e.target.value)}
            placeholder="mc-a1b2c3"
            autoComplete="off"
          />
        </div>
        <div className="grid gap-2">
          <Label htmlFor="claim-authcode">授权码</Label>
          <Input
            id="claim-authcode"
            className="mono-value"
            value={authCode}
            onChange={(e) => setAuthCode(e.target.value)}
            placeholder="生成时返回的授权码"
            autoComplete="off"
          />
        </div>
        <Button type="submit" variant="outline" loading={busy}>
          认领
        </Button>
      </div>
      <p className="text-muted-foreground mt-2 text-xs">
        登录前用授权码管理的域名，认领后就归到这个账号下，以后不用再记授权码。
      </p>
    </form>
  );
}
