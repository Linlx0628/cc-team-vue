# cc-team-vue

CC Team 前端仓库：Vue 3 + TypeScript + Vite SPA（管理后台 dashboard/settings、成员用量页、setup/落地页）。

> 状态：**P0 骨架**（可启动、类型检查、构建、单测通过）。后端仓库为独立的 `../cc-team-go`；两端只通过 OpenAPI 契约通信，本仓库不含任何 Go/SQL。

## 需求

- Node.js >= 20.19（本机 25.8.2 验证）
- pnpm 9+

## 快速开始

```bash
pnpm install
pnpm dev             # http://localhost:5173 ，/api /v1 /health 代理到 :6789
pnpm typecheck
pnpm test
pnpm build
pnpm gen:api         # 由后端 OpenAPI 生成 src/api/generated/schema.d.ts
```

后端骨架启动：`cd ../cc-team-go && make run`。

## 目录

```
src/
  app/          路由、查询客户端、布局与守卫
  api/          fetch 封装、领域 API、generated/（OpenAPI 生成，禁止手改）
  stores/       Pinia（会话、配置、筛选）
  components/   共享 UI 组件
  views/        dashboard / settings / my-usage / login / setup（按旧版页面迁移）
  styles/       设计令牌（editorial-light）与基础样式
e2e/            Playwright 验收与视觉回归（P0-06 起补充）
```

## 约定

- TS strict；禁止 `innerHTML` 拼接；所有用户可见文案中文化、时间按北京时间展示。
- API 类型只来自 `src/api/generated/`；契约变更由后端仓库驱动，前端只跟进生成物。
- 图表一期保持 Chart.js 4.4.7 的视觉与桶规则（旧版兼容），二期再评估替换。

## 路线图

P0 契约冻结与基线 → P4 页面迁移（dashboard 15 区 / settings 10 视图 / 成员页 10 section）→ P6 切换。详见后端仓库 `docs/` 与旧仓库 `token-monitor/refactor-plan/REFACTOR-PLAN.md` v1.2。
