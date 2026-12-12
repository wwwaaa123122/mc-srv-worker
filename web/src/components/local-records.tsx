import { useState } from 'react';
import { HardDrive, Trash2 } from 'lucide-react';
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
import { Button } from '@/components/ui/button';
import { CopyButton } from '@/components/copy-button';
import { clearLocalRecords, listLocalRecords, removeLocalRecord } from '@/lib/local-records';
import { formatDateTime } from '@/lib/utils';
import type { CreatedDomain } from '@/lib/types';
import type { ManagePrefill } from '@/components/authcode-manager';

/**
 * 本机记录：只在当前浏览器里的一份备份。
 * 说明清楚「服务器没保存」，避免用户误以为换设备还能找回。
 */
export function LocalRecords({ onManage }: { onManage: (prefill: ManagePrefill) => void }) {
  const [records, setRecords] = useState<CreatedDomain[]>(() => listLocalRecords());
  const [confirmClear, setConfirmClear] = useState(false);

  return (
    <div className="grid gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-muted-foreground flex items-center gap-1.5 text-xs">
          <HardDrive className="size-3.5" />
          仅保存在当前浏览器，服务器不保存授权码；换设备或清缓存即丢失。
        </p>
        {records.length > 0 && (
          <Button variant="ghost" size="sm" onClick={() => setConfirmClear(true)}>
            <Trash2 className="size-3.5" />
            清空
          </Button>
        )}
      </div>

      {records.length === 0 ? (
        <div className="text-muted-foreground px-2 py-10 text-center text-sm">
          这里还没有记录。匿名生成的域名会出现在这里，方便你回来复制授权码。
        </div>
      ) : (
        records.map((r) => (
          <div key={r.sub} className="surface grid gap-2 px-4 py-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="mono-value font-medium">{r.domain}</span>
              <div className="flex gap-2">
                <CopyButton value={r.domain} label="域名已复制" />
                <CopyButton value={r.authCode} label="授权码已复制">
                  复制授权码
                </CopyButton>
              </div>
            </div>
            <p className="text-muted-foreground text-xs">
              指向 <span className="mono-value">{r.target}:{r.port}</span> ·{' '}
              {formatDateTime(r.createdAt)}
            </p>
            <div className="flex flex-wrap gap-2">
              <Button
                variant="ghost"
                size="sm"
                onClick={() =>
                  onManage({ sub: r.sub, target: r.target, port: r.port, authCode: r.authCode })
                }
              >
                去修改 / 删除
              </Button>
              <Button
                variant="ghost"
                size="sm"
                className="text-muted-foreground"
                onClick={() => {
                  setRecords(removeLocalRecord(r.sub));
                  toast.success('已从本机记录中移除');
                }}
              >
                从本机记录移除
              </Button>
            </div>
          </div>
        ))
      )}

      <AlertDialog open={confirmClear} onOpenChange={setConfirmClear}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>清空本机记录？</AlertDialogTitle>
            <AlertDialogDescription>
              只是删掉这份浏览器里的备份，不会删除 DNS 解析。清空后如果没登录，就再也找不回这些授权码了。
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>取消</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={() => {
                clearLocalRecords();
                setRecords([]);
                toast.success('已清空本机记录');
              }}
            >
              确认清空
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
