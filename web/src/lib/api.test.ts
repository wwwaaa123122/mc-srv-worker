import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiError, createDomain, friendlyMessage, listMyRecords } from './api';

function mockFetchOnce(body: unknown, init: { status?: number } = {}) {
  const status = init.status ?? 200;
  const fn = vi.fn().mockResolvedValue({
    ok: status >= 200 && status < 300,
    status,
    text: async () => (typeof body === 'string' ? body : JSON.stringify(body)),
  });
  vi.stubGlobal('fetch', fn);
  return fn;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('friendlyMessage', () => {
  it('前缀被占用时给出可操作提示', () => {
    expect(friendlyMessage(new ApiError('该前缀已被占用', 409, 'SUB_TAKEN'))).toContain('换一个');
  });

  it('429 统一翻译成频率提示', () => {
    expect(friendlyMessage(new ApiError('rate limited', 429))).toContain('太频繁');
  });

  it('5xx 带上状态码', () => {
    expect(friendlyMessage(new ApiError('boom', 500))).toContain('500');
  });

  it('普通错误原样透传', () => {
    expect(friendlyMessage(new ApiError('端口需在 1~65535 之间', 400))).toBe('端口需在 1~65535 之间');
  });

  it('人机验证的技术细节被翻译成可操作提示', () => {
    expect(friendlyMessage(new ApiError('人机验证失败（action 不匹配）', 403))).toContain('重新验证');
    expect(friendlyMessage(new ApiError('人机验证失败（域名不匹配）', 403))).toContain('重新验证');
  });
});

describe('createDomain', () => {
  it('成功时返回域名与授权码', async () => {
    const fetchMock = mockFetchOnce({ success: true, domain: 'mc-a.zako.mom', authCode: 'XYZ', bound: false });
    const res = await createDomain({ address: 'play.example.com:25565' });
    expect(res).toEqual({ domain: 'mc-a.zako.mom', authCode: 'XYZ', bound: false });
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/create',
      expect.objectContaining({ method: 'POST' }),
    );
  });

  it('带 error 字段的 200 响应也按失败处理', async () => {
    mockFetchOnce({ error: '该前缀已被占用，请换一个', code: 'SUB_TAKEN' });
    await expect(createDomain({ address: 'a.com:25565' })).rejects.toMatchObject({
      code: 'SUB_TAKEN',
    });
  });

  it('嵌套 error 对象也能取出 message 与 code', async () => {
    mockFetchOnce({ error: { message: '登录状态无效', code: 'AUTH_INVALID' } }, { status: 401 });
    await expect(listMyRecords('token')).rejects.toMatchObject({
      status: 401,
      code: 'AUTH_INVALID',
      message: '登录状态无效',
    });
  });

  it('非 JSON 响应回退到 HTTP 状态提示', async () => {
    mockFetchOnce('<html>oops</html>', { status: 502 });
    await expect(listMyRecords('token')).rejects.toMatchObject({ status: 502 });
  });
});
