# 契约差异记录（OpenAPI ↔ cc-team-go 实际实现）

记录前端对接 `cc-team-go`（HEAD `24b0b17`）时发现的实际 HTTP 行为与
`contracts/openapi/openapi.yaml` 不一致之处，以及 `src/api/adapters.ts` 的处理方式。
后续如果后端把行为改回契约形状，删除对应适配即可。

## 登录与会话

| 契约                | 实际实现                                                           | 前端处理                                         |
| ------------------- | ------------------------------------------------------------------ | ------------------------------------------------ |
| 无 GET /api/session | `GET /api/session` 恒 200：`{authenticated,username,authDisabled}` | `getSessionProbe()` 用它做登录探针；401 不再误判 |

## 设置（/api/settings）

- 实际返回的是**配置视图**：`{ok,authDisabled,username,configVersion,settings:{port,proxy,…,schedule},profiles:{name:{…}},users,quotaPools,defaultProfileGroup,…}`，
  与旧版扁平 `SettingsView` 完全不同。
- `src/api/adapters.ts#adaptAdminSettings` 把配置视图转成 12 个设置视图消费的扁平模型；
  `profileSavePayload()` 再按 `POST /api/profile/save` 的扁平 body 保存。

## 方案与调度

| 契约                                  | 实际实现                                                 | 前端处理                                           |
| ------------------------------------- | -------------------------------------------------------- | -------------------------------------------------- |
| POST /api/schedule/groups/delete      | rename                                                   | `groups-delete` / `groups-rename`                  | `endpoints.ts` 使用实际路径 |
| GET /api/schedule → `{protocols:{…}}` | `{groups,rules,override,effective,…}`                    | `adaptScheduleResponse()` 归一为 `protocols`       |
| POST /api/profile/switch 语义         | 设为「对应协议默认方案」，非运行时切换                   | 前端只作为「设为默认」，不做方案切换               |
| Profile 含 `contextWindow`            | Go `config.Profile` 无该字段（有 `modelContextWindows`） | 表单保留输入但后端不落库，需以逐模型上下文字段为准 |

## 点数

| 契约                              | 实际实现                                                  | 前端处理                          |
| --------------------------------- | --------------------------------------------------------- | --------------------------------- |
| GET /api/point-budgets → `{rows}` | `{ok,budgets:[…],settings,unitTokens,maxBudgetPoints}`    | `adaptPointBudgets()` 转成 `rows` |
| grant 的 expiresAt 可选           | **必填** `YYYY-MM-DD`（还有 startsAt 默认今天、note≤200） | 发放弹窗默认填「今天 +30 天」     |

## 导出（plan-export）

| 契约                      | 实际实现                                                                | 前端处理                                                             |
| ------------------------- | ----------------------------------------------------------------------- | -------------------------------------------------------------------- |
| periods → `{periods:[…]}` | `{ok,suffix,months:[…],weeks:[{start,end,label}],current:{month,week}}` | `adaptPlanExportPeriods()`；week 的 value 取周一日期，月取 `YYYY-MM` |
| jobs → `{rows:[…]}`       | `{ok,jobs:[…],total,page,pageSize,pages}`                               | `adaptPlanExportJobs()`；`Job.kind` 取 `files[0].kind`               |
| —                         | 另有 `GET /api/plan-export/job?id=`                                     | `getExportJob()`，任务详情/调试可用                                  |

## 上游额度

- 实际 `GET /api/upstream-quota` 是 `{ok,snapshot:{providers:[Status],sites:[Status],summary,fetchedAt},catalog}`，
  契约里写的是 `providers` 映射。`adaptUpstreamQuota()` 兼容两者。
- `console-login/start|poll|clear` 实际返回 **501**（进程内浏览器登录桥未迁移），
  前端保留入口并展示后端错误信息，不做假成功。
- 保存配置只接受白名单字段（`enabled/autoRefreshMinutes/cacheSeconds/timeoutMs/alertPercent/providers/sites`）。

## 其它

| 契约                         | 实际实现                                                                                   | 前端处理                                     |
| ---------------------------- | ------------------------------------------------------------------------------------------ | -------------------------------------------- |
| /api/sessions 行含 grade 等  | 实际无 `grade/failRate/durationMs/model`                                                   | `adaptSessions()` + 会话表列改为后端字段     |
| /api/concurrency 窗口数字    | 只接受 `today/7d/30d/2h/30m/5m`，`second` 粒度被压成 minute                                | 并发页用字符串窗口                           |
| /api/leaderboard 7 维度      | 仅 `requests/tokens/cacheRate/output`；后两个维度显示口径见后端                            | 排行榜只暴露 4 维 + `today/week/30d`         |
| /api/rate-limit-reset        | 后端无此路由（有 `/api/circuit-breaker-reset`、`/api/rate-limit/clear`）                   | 删除该封装，数据管理页改用现有端点           |
| /api/data-import/* 简化 body | preview/apply 需 `data`，apply 还要 `sourceHash` 校验、replace 需口令                      | DataView 同时保存原始 JSON 与 sourceHash     |
| /api/stats-cleanup/list 形状 | `{users:[{key,name,requests,lastActive,existsInConfig}],models:[{model,tokens,requests}]}` | 端点内归一成 `items` 供表格使用              |
| /api/notifications item      | 含 `content/body/title/targetType/targetKeys/status` 等                                    | 前端按 `content` 编辑、`targetKeys` 选择成员 |

## 已知后端小问题（不影响前端联调，先记录）

- `POST /api/code-review/runs/notify` 的 handler 使用 `pathInt(r,"id")`，但路由没有 path 参数，
  实际请求很可能返回 400；前端按钮会展示后端错误。
- `GET /api/code-review/report?id=` 返回 `text/html`（附件/内联），不是 JSON；
  前端改用 `apiText` 取回并在新窗口展示。
- `/api/upstream-quota/console-login/*` 全部 501，属未迁移能力。
