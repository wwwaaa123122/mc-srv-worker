import { LogOut, Server, UserRound } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { ThemeToggle } from '@/components/theme-toggle';
import { avatarUrl, displayName, useAuth } from '@/lib/auth';
import { useSiteConfig } from '@/lib/site-config';

export function SiteHeader({ onLogin }: { onLogin: () => void }) {
  const { config } = useSiteConfig();
  const { loggedIn, user, logout } = useAuth();
  const avatar = avatarUrl(user, config.forum.apiBase);

  async function handleLogout() {
    await logout();
    toast.success('已退出登录');
  }

  return (
    <header className="border-b bg-background/95 sticky top-0 z-40 backdrop-blur">
      <div className="mx-auto flex h-14 w-full max-w-4xl items-center justify-between gap-3 px-4">
        <div className="flex min-w-0 items-center gap-2">
          <span className="bg-primary text-primary-foreground flex size-8 shrink-0 items-center justify-center">
            <Server className="size-4" />
          </span>
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold leading-tight">MC 免端口域名</p>
            <p className="text-muted-foreground hidden truncate text-xs leading-tight sm:block">
              给服务器一个玩家直接能输入的地址
            </p>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1">
          <ThemeToggle />
          {loggedIn ? (
            <div className="flex items-center gap-2">
              <div className="flex min-w-0 items-center gap-2">
                {avatar ? (
                  <img src={avatar} alt="" className="size-6 shrink-0 object-cover" />
                ) : (
                  <span className="bg-secondary flex size-6 shrink-0 items-center justify-center">
                    <UserRound className="size-3.5" />
                  </span>
                )}
                <span className="max-w-[7rem] truncate text-sm sm:max-w-[10rem]">
                  {displayName(user)}
                </span>
                <Badge variant="success" className="hidden sm:inline-flex">
                  已登录
                </Badge>
              </div>
              <Button
                variant="ghost"
                size="icon-sm"
                onClick={handleLogout}
                title="退出登录"
                aria-label="退出登录"
              >
                <LogOut className="size-4" />
              </Button>
            </div>
          ) : (
            <Button variant="outline" size="sm" onClick={onLogin}>
              <UserRound className="size-3.5" />
              登录
              <span className="text-muted-foreground hidden text-xs sm:inline">（可选）</span>
            </Button>
          )}
        </div>
      </div>
    </header>
  );
}
