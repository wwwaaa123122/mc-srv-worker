import { describe, expect, it } from 'vitest';
import { DEFAULT_MC_PORT, parseAddress, parsePrefix, previewDomain } from './address';

describe('parseAddress', () => {
  it('省略端口时补默认 25565', () => {
    const r = parseAddress('play.example.com');
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.value).toEqual({
        host: 'play.example.com',
        port: DEFAULT_MC_PORT,
        normalized: 'play.example.com:25565',
        portDefaulted: true,
      });
    }
  });

  it('保留显式端口', () => {
    const r = parseAddress('mc.example.com:25566');
    expect(r.ok && r.value.port).toBe(25566);
    expect(r.ok && r.value.portDefaulted).toBe(false);
  });

  it('吃掉协议前缀、结尾斜杠、全角冒号与空格', () => {
    const c = parseAddress('mc://1.2.3.4:25565/');
    expect(c.ok && c.value.normalized).toBe('1.2.3.4:25565');
    const a = parseAddress('  https://Play.Example.COM:25565/  ');
    expect(a.ok && a.value.host).toBe('play.example.com');
    const b = parseAddress('play.example.com：25565');
    expect(b.ok && b.value.port).toBe(25565);
    const d = parseAddress('play.example.com : 25565');
    expect(d.ok && d.value.normalized).toBe('play.example.com:25565');
  });

  it('拒绝 IPv6（SRV 目标不支持）', () => {
    const r = parseAddress('[::1]:25565');
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.reason).toContain('IPv6');
  });

  it('拒绝越界端口与非法主机名', () => {
    expect(parseAddress('a.com:0').ok).toBe(false);
    expect(parseAddress('a.com:70000').ok).toBe(false);
    expect(parseAddress('a.com:abc').ok).toBe(false);
    expect(parseAddress('a b.com:25565').ok).toBe(false);
    expect(parseAddress('').ok).toBe(false);
  });
});

describe('parsePrefix', () => {
  it('空值表示自动生成', () => {
    const r = parsePrefix('   ');
    expect(r.ok && r.value.value).toBeNull();
  });

  it('规范化为小写', () => {
    const r = parsePrefix('MC-A1B2C3');
    expect(r.ok && r.value.value).toBe('mc-a1b2c3');
  });

  it('拒绝非法前缀', () => {
    expect(parsePrefix('-abc').ok).toBe(false);
    expect(parsePrefix('abc-').ok).toBe(false);
    expect(parsePrefix('a'.repeat(21)).ok).toBe(false);
    expect(parsePrefix('中文').ok).toBe(false);
  });
});

describe('previewDomain', () => {
  it('有根域名时拼接完整域名', () => {
    expect(previewDomain('mc-abc', 'zako.mom')).toBe('mc-abc.zako.mom');
  });

  it('前缀为空时给出占位示例', () => {
    expect(previewDomain('', 'zako.mom')).toBe('mc-xxxxxx.zako.mom');
  });
});
