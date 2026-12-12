/**
 * 本浏览器本地记录。
 *
 * 不登录时，服务器不会保存授权码（Authkey）——这是设计如此，不是 bug。
 * 但「生成完关掉页面就再也找不到授权码」对用户太不友好，所以在**浏览器本地**
 * 留一份最近生成的记录（含授权码），仅存于本机 localStorage：
 *   - 换设备 / 换浏览器 / 清缓存即丢失；
 *   - 绝不会上传到服务器。
 * 登录用户不需要它（域名绑在论坛账号上，任何设备都能管理）。
 */
import type { CreatedDomain } from './types';

const KEY = 'mc_created_domains';
const MAX_ITEMS = 30;

function read(): CreatedDomain[] {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return [];
    const data = JSON.parse(raw);
    if (!Array.isArray(data)) return [];
    return data.filter(
      (r): r is CreatedDomain =>
        Boolean(r) && typeof r.sub === 'string' && typeof r.authCode === 'string',
    );
  } catch {
    return [];
  }
}

function write(list: CreatedDomain[]) {
  try {
    localStorage.setItem(KEY, JSON.stringify(list.slice(0, MAX_ITEMS)));
  } catch {
    // 存储不可用（隐私模式/超额）时静默失败，不影响主流程
  }
}

export function listLocalRecords(): CreatedDomain[] {
  return read();
}

/** 新增或覆盖同前缀记录，返回最新列表 */
export function saveLocalRecord(record: CreatedDomain): CreatedDomain[] {
  const list = read().filter((r) => r.sub !== record.sub);
  list.unshift(record);
  write(list);
  return list.slice(0, MAX_ITEMS);
}

export function removeLocalRecord(sub: string): CreatedDomain[] {
  const list = read().filter((r) => r.sub !== sub);
  write(list);
  return list;
}

export function clearLocalRecords(): void {
  try {
    localStorage.removeItem(KEY);
  } catch {
    // ignore
  }
}
