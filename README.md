# cc-team-vue

CC Team 前端：Vue 3.5 + TypeScript + Vite 6 + Pinia + Vue Router + TanStack Query + Chart.js 4。

面向 AI 编码网关的管理后台与成员页：

- **管理后台**：登录、Dashboard 15 个工作区（6 张 Chart.js 图、30s 轮询）、Settings 12 个视图（方案表单、额度池、点数预算、调度、代码评审、数据管理等）。
- **成员页** `/my-usage`：Key 查询、10 个分区（概览/点数/价目/分析/请求明细/会话/排行榜/评审/通知/接入 Agent）、371 天热力图、签到与加量申请。
- **公开页**：`/setup`、`/setup/:vk` 接入指南（Claude Code / Codex 安装脚本），`/usage/:vk` 兼容旧链接。

后端是独立的 `../cc-team-go`，两端只通过 OpenAPI 契约通信；本仓库不含 Go/SQL。

## 环境要求

- Node.js >= 20.19（本机 25.8.2 验证）
- pnpm 9+

## 快速开始

```bash
pnpm install
pnpm dev              # http://localhost:5173；/api /v1 /health /mcp /wiki 代理到 :6789
```

后端启动：`cd ../cc-team-go && make run`。若后端不可用，前端自动回退到内置 mock（见下）。

## 演示模式（mock 后端）

`src/api/mock/` 内置一套确定性演示数据，覆盖管理面与成员面的主要端点与错误分支。

| 模式                       | 行为                                                        |
| -------------------------- | ----------------------------------------------------------- |
| `VITE_USE_MOCK=1 pnpm dev` | 强制使用 mock，不发起真实请求                               |
| `pnpm dev`（不设置）       | 优先真实请求；仅在网络层失败（后端未启动）时自动切换到 mock |
| `VITE_USE_MOCK=0 pnpm dev` | 禁用 mock，后端不可用时报错                                 |

- 管理后台：任意非空口令即可登录（mock 登录不校验口令）。
- 成员页：mock 提供 4 个演示虚拟 Key，登录后可在「更换 Key」中查看；任意一个 Key 都能打开 10 个分区。
- 顶部出现「演示数据」徽标时表示当前处于 mock 模式。

## 常用命令

```bash
pnpm typecheck   # vue-tsc --noEmit
pnpm test        # vitest（工具函数、会话 store、mock 契约）
pnpm build       # 类型检查 + vite build
pnpm format      # prettier --write .
pnpm format:check
pnpm gen:api     # 由 ../cc-team-go/contracts/openapi/openapi.yaml 生成 src/api/generated/schema.d.ts
```

`OPENAPI_SPEC=/path/to/openapi.yaml pnpm gen:api` 可指向其他契约文件。

## 目录

```
src/
  app/          路由、QueryClient、可见性钩子
  api/          client.ts（fetch/CSRF/mock 回退）、endpoints.ts（按 OpenAPI + 实际实现封装）、
                adapters.ts（实际响应→视图模型）、types.ts（手写业务类型）、
                settings-model.ts（配置↔设置视图模型）、
                generated/（openapi-typescript 生成，禁止手改）、mock/
  stores/       session（登录探针 /api/session）、ui（toast）
  components/   layout/（AppShell）、charts/（ChartCanvas：按需注册、destroy 重建、隐藏恢复）、ui/
  views/        login / dashboard（15 工作区）/ settings（12 视图）/ my-usage（10 section）/
                setup / errors
  styles/       editorial-light 设计令牌与全局样式
  utils/        format / time（北京时间、15 分钟桶、峰谷）/ browser（复制、下载、防抖）
e2e/            Playwright 冒烟（需先安装浏览器，见下）
```

## 设计约定

- 视觉沿用旧版 editorial-light：`#f7f7f3` 画布、白卡片、细边框、黑色主文字、`#2f6e50` 强调色；无 emoji、无发光、无像素字体。
- 图表颜色/标签/桶规则与旧版一致：12 色调色板、最近 30 桶趋势、24h 96 个 15 分钟桶、模型横条按行数算高。
- 全部时间按北京时间（UTC+8）展示；周起点周一。
- 轮询只在当前菜单可见且页面未隐藏时进行（Dashboard 30s、并发 5s/30s、成员页 30s、评审通知 60s）。
- 写接口自动从 `tm_csrf` cookie 读取 CSRF token，放入 `X-CSRF-Token`；401 统一跳转登录（成员页回到 Key 门）。
- 路由级 code-split；图表按需注册 Chart.js 组件。

## 测试与验收

```bash
pnpm typecheck && pnpm test && pnpm build && pnpm format:check
```

- Vitest 覆盖：格式/时间工具、会话 store 登录与 401、mock 后端契约（登录探针、stats、Bearer 成员接口、导出周期、调度、通知、审计）。
- Playwright（可选）：

```bash
pnpm exec playwright install chromium
VITE_USE_MOCK=1 pnpm e2e
```

## OpenAPI 对齐

- `src/api/generated/schema.d.ts` 由 `pnpm gen:api` 生成；`src/api/endpoints.ts` 的路径、方法、请求体以 `../cc-team-go/contracts/openapi/openapi.yaml` 为准。
- 部分响应 schema 在契约中是宽松对象（`additionalProperties: true`），`src/api/types.ts` 保留了更具体的业务形状；契约升级后优先使用生成类型。
- **实际 HTTP 行为与契约的差异**（如 `GET /api/session`、`/api/settings` 配置视图、plan-export/upstream/schedule 的响应包装、
  成员 `/api/my-usage` 分区式载荷）统一在 `src/api/adapters.ts` 归一，并在
  [`docs/CONTRACT-NOTES.md`](docs/CONTRACT-NOTES.md) 记录；后端改回契约形状时删除对应适配即可。
- 后端尚未落地的运行时行为（如 `console-login` 501、历史导出文件内容）以 mock 作为占位，不阻塞前端开发。
