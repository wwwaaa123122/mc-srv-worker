import { beforeEach, describe, expect, it } from 'vitest';
import { clearLocalRecords, listLocalRecords, removeLocalRecord, saveLocalRecord } from './local-records';
import type { CreatedDomain } from './types';

function record(sub: string, overrides: Partial<CreatedDomain> = {}): CreatedDomain {
  return {
    sub,
    domain: `${sub}.zako.mom`,
    authCode: 'A'.repeat(16),
    target: 'play.example.com',
    port: 25565,
    bound: false,
    createdAt: 1_700_000_000_000,
    ...overrides,
  };
}

describe('local-records', () => {
  beforeEach(() => clearLocalRecords());

  it('新增后可按最近优先读出', () => {
    saveLocalRecord(record('mc-a'));
    saveLocalRecord(record('mc-b'));
    expect(listLocalRecords().map((r) => r.sub)).toEqual(['mc-b', 'mc-a']);
  });

  it('同前缀覆盖而不是重复', () => {
    saveLocalRecord(record('mc-a', { authCode: 'OLD' }));
    saveLocalRecord(record('mc-a', { authCode: 'NEW' }));
    const list = listLocalRecords();
    expect(list).toHaveLength(1);
    expect(list[0].authCode).toBe('NEW');
  });

  it('删除与清空', () => {
    saveLocalRecord(record('mc-a'));
    saveLocalRecord(record('mc-b'));
    expect(removeLocalRecord('mc-a').map((r) => r.sub)).toEqual(['mc-b']);
    clearLocalRecords();
    expect(listLocalRecords()).toEqual([]);
  });

  it('最多保留 30 条', () => {
    for (let i = 0; i < 35; i += 1) saveLocalRecord(record(`mc-${i}`));
    expect(listLocalRecords()).toHaveLength(30);
  });

  it('存储内容损坏时返回空数组而不是抛错', () => {
    localStorage.setItem('mc_created_domains', '{not json');
    expect(listLocalRecords()).toEqual([]);
  });
});
