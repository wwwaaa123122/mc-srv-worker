import { HardDrive, KeyRound, Server } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Badge } from '@/components/ui/badge';
import { AuthCodeManager, type ManagePrefill } from '@/components/authcode-manager';
import { ClaimForm } from '@/components/claim-form';
import { LocalRecords } from '@/components/local-records';
import { MyRecords } from '@/components/my-records';
import { useAuth } from '@/lib/auth';

export type ManageTab = 'mine' | 'authcode' | 'local';

interface ManagePanelProps {
  tab: ManageTab;
  onTabChange: (tab: ManageTab) => void;
  /** 填入「授权码管理」表单的内容 */
  prefill: ManagePrefill | null;
  onPrefill: (prefill: ManagePrefill) => void;
  /** 新建 / 修改 / 删除后自增，触发「我的域名」重新拉取 */
  refreshKey: number;
  onLogin: () => void;
}

export function ManagePanel({
  tab,
  onTabChange,
  prefill,
  onPrefill,
  refreshKey,
  onLogin,
}: ManagePanelProps) {
  const { loggedIn } = useAuth();

  return (
    <Card className="gap-4">
      <CardHeader>
        <CardTitle className="flex flex-wrap items-center gap-2 text-base">
          管理已有域名
          {!loggedIn && (
            <Badge variant="secondary" className="font-normal">
              未登录也能用授权码管理
            </Badge>
          )}
        </CardTitle>
      </CardHeader>
      <CardContent>
        <Tabs value={tab} onValueChange={(v) => onTabChange(v as ManageTab)} className="gap-4">
          <TabsList className="grid w-full grid-cols-3">
            <TabsTrigger value="mine">
              <Server className="hidden sm:block" />
              我的域名
            </TabsTrigger>
            <TabsTrigger value="authcode">
              <KeyRound className="hidden sm:block" />
              授权码管理
            </TabsTrigger>
            <TabsTrigger value="local">
              <HardDrive className="hidden sm:block" />
              本机记录
            </TabsTrigger>
          </TabsList>

          <TabsContent value="mine" className="grid gap-4">
            <MyRecords refreshKey={refreshKey} onLogin={onLogin} />
            {loggedIn && <ClaimForm onClaimed={() => onTabChange('mine')} />}
          </TabsContent>

          <TabsContent value="authcode">
            <AuthCodeManager prefill={prefill} onChanged={() => onTabChange('mine')} />
          </TabsContent>

          <TabsContent value="local">
            <LocalRecords
              onManage={(next) => {
                onPrefill(next);
                onTabChange('authcode');
              }}
            />
          </TabsContent>
        </Tabs>
      </CardContent>
    </Card>
  );
}
