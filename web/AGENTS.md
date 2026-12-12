# AGENTS.md — web（MC 免端口域名生成器前端）

React 19 + Vite 7 + TypeScript + Tailwind v4 + shadcn/ui（Radix）的单页工具前端。
设计令牌、组件风格与 `starlr-forum-frontend` 保持一致（直角、靛蓝主色、`.surface` 卡片入口）。

## 命令

```bash
npm install              # 首次
npm run dev              # Vite @ :5173，/api 代理到 127.0.0.1:8788（wrangler dev）
npm run build            # tsc -b && vite build → dist/（wrangler 的 [build] 会调用它）
npm run typecheck
npm test                 # vitest（jsdom），27 个用例
```

## 代码地图

```
src/
  App.tsx                  # 页面骨架：hero + 创建 + 管理 + 页脚
  components/
    create-panel.tsx       # 创建表单 + 就地结果卡片（域名/授权码复制、匿名提醒）
    manage-panel.tsx       # 三个 Tab：我的域名 / 授权码管理 / 本机记录
    my-records.tsx         # 登录后账号绑定的域名（修改用 Dialog、删除用 AlertDialog）
    authcode-manager.tsx   # 未登录用「前缀 + 授权码」改/删
    local-records.tsx      # 仅存于本浏览器的匿名记录
    claim-form.tsx         # 认领历史域名（需登录）
    login-dialog.tsx       # 论坛账号登录 + SSO 同步
    turnstile.tsx          # 人机验证（仅匿名创建时渲染，靠 resetKey 重挂载拿新令牌）
    site-header.tsx / theme-toggle.tsx / theme-provider.tsx / copy-button.tsx
    ui/                    # shadcn 原语（button/card/tabs/dialog/alert-dialog/alert/…）
  lib/
    api.ts                 # 统一 fetch：超时、错误归一化成 ApiError、friendlyMessage
    auth.tsx               # 登录态 + 401 刷新重试（并发单飞）+ SSO 回跳兑换
    site-config.tsx        # /api/config 单次拉取，全站共享
    address.ts             # 地址/前缀宽容解析（补默认端口、去协议、全角冒号）
    local-records.ts       # 本机记录（localStorage，最多 30 条）
    utils.ts               # cn / 复制 / 时间格式化 / JWT 解码
```

## 约定

- **不登录是默认路径**：任何新功能都要先保证匿名可用；登录只作为「保存与管理」的增强。
  文案里必须保持「不登录时服务器不会保存授权码（Authkey）」这一事实的可见性。
- **卡片只有一个入口**：`.surface`（`index.css` 的 `@layer components`），页面里不要手写 `bg-card border`。
- **状态三件套**：`Alert`（提示/警告）、`Skeleton`（加载）、`Button loading`（提交态）。
- **错误提示必须可执行**：后端 `code`（`SUB_TAKEN` / `QUOTA_EXCEEDED` / `AUTH_INVALID`）在
  `lib/api.ts` 的 `friendlyMessage` 里翻译成「下一步该做什么」，不要在组件里散写。
- **不要用 `confirm()`**：删除一律用 `AlertDialog`，并写清删除的对象与后果。
- **CSP 禁止内联脚本**：`public/_headers` 的 `script-src` 没有 `'unsafe-inline'`，
  脚本只能放 `public/*.js` 或走构建产物；主题初始化在 `public/theme-init.js`。
- 依赖变更后要同步 `_headers` 的 `connect-src`（论坛 API 在 `i.182030.xyz` / `x.182030.xyz`）。

## 测试注意

- `src/test/setup.ts` 里补了 jsdom 缺失的 `matchMedia` 与 `scrollIntoView`。
- Radix Tabs 在 jsdom 里不响应原生 `.click()`；需要交互时用 `@testing-library/user-event`。
- 测试里 mock `fetch` 时要覆盖 `/api/config`，否则 `SiteConfigProvider` 会走兜底配置。
