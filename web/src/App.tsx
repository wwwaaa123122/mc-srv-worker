import { useRef, useState } from 'react';
import { CircleAlert, Github, Mail, X } from 'lucide-react';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { CreatePanel } from '@/components/create-panel';
import { LoginDialog } from '@/components/login-dialog';
import { ManagePanel, type ManageTab } from '@/components/manage-panel';
import type { ManagePrefill } from '@/components/authcode-manager';
import { SiteHeader } from '@/components/site-header';
import { useAuth } from '@/lib/auth';
import { useSiteConfig } from '@/lib/site-config';
import type { CreatedDomain } from '@/lib/types';

const STEPS = [
  { title: '填服务器地址', desc: '域名或 IP 都行，端口默认 25565' },
  { title: '点「生成域名」', desc: '自动写好 A + SRV 记录' },
  { title: '玩家直接输入', desc: '不用带端口，复制即可发群' },
];

export default function App() {
  const { degraded } = useSiteConfig();
  const { notice, dismissNotice } = useAuth();

  const [loginOpen, setLoginOpen] = useState(false);
  const [tab, setTab] = useState<ManageTab>('mine');
  const [prefill, setPrefill] = useState<ManagePrefill | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);
  const manageRef = useRef<HTMLDivElement>(null);

  function openManage(next: ManagePrefill) {
    setPrefill({ ...next });
    setTab('authcode');
    requestAnimationFrame(() => {
      manageRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  }

  function handleCreated(record: CreatedDomain) {
    if (record.bound) setRefreshKey((k) => k + 1);
  }

  return (
    <div className="min-h-dvh">
      <div className="app-backdrop" aria-hidden />
      <SiteHeader onLogin={() => setLoginOpen(true)} />

      <main className="mx-auto w-full max-w-4xl px-4 py-8">
        <section className="mb-6">
          <div className="mb-3 flex flex-wrap items-center gap-2">
            <Badge variant="secondary" className="font-normal">
              无需登录
            </Badge>
            <Badge variant="secondary" className="font-normal">
              自动 SRV 记录
            </Badge>
            <Badge variant="secondary" className="font-normal">
              任意端口
            </Badge>
          </div>
          <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
            给 MC 服务器一个玩家能直接输入的地址
          </h1>
          <p className="text-muted-foreground mt-2 max-w-2xl text-sm leading-relaxed">
            Minecraft 默认连 25565 端口，非标准端口就得让玩家记 <span className="mono-value">地址:端口</span>。
            这里给域名加一条 SRV 记录，玩家在游戏里只输域名就能进——不用改客户端，也不用记端口。
          </p>

          <ol className="mt-5 hidden gap-2 sm:grid sm:grid-cols-3">
            {STEPS.map((step, i) => (
              <li key={step.title} className="surface flex items-start gap-3 px-3 py-2.5">
                <span className="bg-primary text-primary-foreground mt-0.5 flex size-5 shrink-0 items-center justify-center text-xs font-semibold">
                  {i + 1}
                </span>
                <div className="min-w-0">
                  <p className="text-sm font-medium">{step.title}</p>
                  <p className="text-muted-foreground text-xs">{step.desc}</p>
                </div>
              </li>
            ))}
          </ol>
        </section>

        {notice && (
          <Alert
            variant={notice.kind === 'error' ? 'destructive' : 'success'}
            className="mb-4 pr-10"
          >
            <CircleAlert />
            <AlertTitle>{notice.kind === 'error' ? '登录同步没成功' : '登录状态已同步'}</AlertTitle>
            <AlertDescription>{notice.text}</AlertDescription>
            <Button
              variant="ghost"
              size="icon-sm"
              className="absolute top-2 right-2"
              onClick={dismissNotice}
              aria-label="关闭提示"
            >
              <X className="size-3.5" />
            </Button>
          </Alert>
        )}

        {degraded && (
          <Alert variant="warning" className="mb-4">
            <CircleAlert />
            <AlertTitle>站点配置读取失败</AlertTitle>
            <AlertDescription>
              人机验证等增强功能可能不可用，创建时若被拒绝请刷新页面重试。
            </AlertDescription>
          </Alert>
        )}

        <div className="grid gap-5">
          <CreatePanel onCreated={handleCreated} onManage={openManage} />

          <div ref={manageRef} className="scroll-mt-16">
            <ManagePanel
              tab={tab}
              onTabChange={setTab}
              prefill={prefill}
              onPrefill={setPrefill}
              refreshKey={refreshKey}
              onLogin={() => setLoginOpen(true)}
            />
          </div>
        </div>

        <footer className="text-muted-foreground mt-10 grid gap-2 border-t pt-6 text-xs leading-relaxed">
          <p>授权码（Authkey）是修改 / 删除解析的凭证。</p>
          <p>
            <strong className="text-foreground font-medium">不登录时，服务器不会保存授权码</strong>
            ，它只在你自己的手里，丢了只能重新生成域名；登录论坛账号后域名直接绑在账号上，任何设备都能管理。
          </p>
          <p className="flex flex-wrap items-center gap-3">
            <a
              className="hover:text-foreground inline-flex items-center gap-1 underline-offset-4 hover:underline"
              href="mailto:wwwaaa123122@outlook.com"
            >
              <Mail className="size-3.5" />
              遇到问题联系作者
            </a>
            <a
              className="hover:text-foreground inline-flex items-center gap-1 underline-offset-4 hover:underline"
              href="https://github.com/wwwaaa123122/mc-srv-worker"
              target="_blank"
              rel="noopener noreferrer"
            >
              <Github className="size-3.5" />
              源码
            </a>
          </p>
        </footer>
      </main>

      <LoginDialog open={loginOpen} onOpenChange={setLoginOpen} />
    </div>
  );
}
