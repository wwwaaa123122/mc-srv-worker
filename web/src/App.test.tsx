import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { TooltipProvider } from '@/components/ui/tooltip';
import { ThemeProvider } from '@/components/theme-provider';
import { AuthProvider } from '@/lib/auth';
import { SiteConfigProvider } from '@/lib/site-config';
import App from './App';

const CONFIG = {
  baseDomain: 'zako.mom',
  turnstile: { enabled: false, siteKey: '', action: 'create' },
  forum: {
    apiBase: 'https://i.182030.xyz',
    turnstileSiteKey: null,
    registerUrl: 'https://forum.182030.xyz/register',
    ssoOrigin: 'https://forum.182030.xyz',
  },
};

function renderApp() {
  return render(
    <ThemeProvider>
      <SiteConfigProvider>
        <TooltipProvider>
          <AuthProvider>
            <App />
          </AuthProvider>
        </TooltipProvider>
      </SiteConfigProvider>
    </ThemeProvider>,
  );
}

function installFetch(createResult: unknown = { success: true, domain: 'mc-abc123.zako.mom', authCode: 'ABCDEFGH12345678', bound: false }) {
  const fn = vi.fn(async (input: RequestInfo | URL, _init?: RequestInit) => {
    const url = String(input);
    if (url === '/api/config') {
      return { ok: true, status: 200, text: async () => JSON.stringify(CONFIG) } as Response;
    }
    if (url === '/api/create') {
      return { ok: true, status: 200, text: async () => JSON.stringify(createResult) } as Response;
    }
    return { ok: true, status: 200, text: async () => '{}' } as Response;
  });
  vi.stubGlobal('fetch', fn);
  return fn;
}

beforeEach(() => {
  localStorage.clear();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('App', () => {
  it('首屏明确写出「不登录也能直接生成」并给出创建入口', async () => {
    installFetch();
    renderApp();
    expect(await screen.findByText('不登录也能直接生成')).toBeTruthy();
    expect(screen.getByRole('button', { name: /生成域名/ })).toBeTruthy();
    // 未登录时管理区仍然可用（授权码管理 / 本机记录）
    expect(screen.getByRole('tab', { name: /授权码管理/ })).toBeTruthy();
  });

  it('地址留空时给出中文提示而不是发请求', async () => {
    const fetchMock = installFetch();
    const user = userEvent.setup();
    renderApp();

    await user.click(await screen.findByRole('button', { name: /生成域名/ }));
    expect(await screen.findByText('请填写服务器地址')).toBeTruthy();
    expect(fetchMock.mock.calls.some(([url]) => String(url) === '/api/create')).toBe(false);
  });

  it('省略端口时自动补 25565，并把结果和授权码就地展示', async () => {
    const fetchMock = installFetch();
    const user = userEvent.setup();
    renderApp();

    await user.type(await screen.findByLabelText('服务器地址'), 'play.example.com');
    expect(await screen.findByText(/按默认 25565 处理/)).toBeTruthy();

    await user.click(screen.getByRole('button', { name: /生成域名/ }));

    await waitFor(() => {
      const call = fetchMock.mock.calls.find(([url]) => String(url) === '/api/create');
      expect(call).toBeTruthy();
      expect(JSON.parse(String((call?.[1] as RequestInit).body))).toMatchObject({
        address: 'play.example.com:25565',
      });
    });

    expect(await screen.findByText('mc-abc123.zako.mom')).toBeTruthy();
    expect(await screen.findByText('ABCDEFGH12345678')).toBeTruthy();
    // 匿名创建：提示授权码没存在服务器上，同时本机留了一份
    expect(await screen.findByText('现在就把授权码存好')).toBeTruthy();
    expect(localStorage.getItem('mc_created_domains')).toContain('mc-abc123');
  });

  it('前缀预览实时拼接根域名', async () => {
    installFetch();
    const user = userEvent.setup();
    renderApp();

    await user.type(await screen.findByLabelText(/自定义前缀/), 'MYSERVER');
    expect(await screen.findByText('myserver.zako.mom')).toBeTruthy();
  });
});
