# CC Team 控制面 · 设计系统 v2

目标：后台是给「天天看数据、改配置」的人用的工作台。信息密度高但不拥挤，层级清晰，控件对齐，
颜色只表达状态。所有页面必须使用本文件的 token 与组件类，不新增一套视觉语言。

## 1. 基础 token（src/styles/main.css `:root`）

- 画布 `--canvas #f4f3ee`，卡片 `--surface #fffefb`，边框 `--border #e0ded5`
- 文字 `--text #161714` / `--dim #5f615a` / `--dim2 #8b8d84`
- 主色 `--accent #1e5c43`（墨绿，仅按钮/选中/链接），红色仅错误，琥珀仅告警
- 圆角 `--radius 12px`（卡片）/ `--radius-sm 8px`（控件），阴影 `--shadow`
- 间距节奏 4/8/12/16/20/24/32；页面纵向 gap 16–20
- 字体：正文 14px/1.6，标题 22/16/13.5，数字 `font-variant-numeric: tabular-nums`
- 控件高度：按钮 34 / 小按钮 30 / 输入 34 / 登录 42

## 2. 页面骨架（必须一致）

```
.page
  .page-head        ← h1.page-title + p.page-sub（左），操作按钮组（右）
  <section class="card">…</section>   每个功能区块一张卡
  ...
```

- 页面标题只出现一次（`.page-head`），卡片标题用 `.card-title`，不要 h1/h2 重复。
- 区块卡：`.card` + `.card-head`（标题/说明在左，`.card-tools` 在右），内容区不与卡头重复边框。
- 表格：`.table-wrap` > `.table`，数值列 `.num` 右对齐，空数据用 `.empty` 或 `.table-empty`。
- 指标卡：`.metrics` > `.metric-card`（`.metric-label/.metric-value/.metric-sub`），一行 4–7 个，等高。
- 工具条：`.toolbar`（左筛选右操作）或 `.row` + `.grow`，一行放不下才换行。
- 空状态：`.empty`（标题 + 一句说明 + 可操作按钮）。
- 危险操作：`.btn-danger`，二次确认用 `AppDialog`。

## 3. 组件约定

| 场景 | 用法 |
|------|------|
| 主要动作 | `.btn.btn-primary`（黑） |
| 次要动作 | `.btn`（白底描边） |
| 弱动作/导航 | `.btn.btn-ghost` |
| 危险 | `.btn.btn-danger` |
| 状态 | `.badge` + `.badge-ok/.badge-warn/.badge-bad/.badge-info/.badge-plain` |
| 表单 | `.field` > `.label` + `.input/.select/.textarea`；两列用 `.form-grid.two`；开关 `.check-line` |
| 分段筛选 | `.seg` > `.seg-item.is-active` |
| 弹窗 | `AppDialog`（宽度 480/560/720） |
| 分页 | `Pagination` 组件 |

## 4. 交互与文案

- 所有写操作按钮必须标明「保存/创建/删除」；保存中 `disabled` + 文案「保存中…」。
- 每张表单卡底部右侧放主操作，左侧放说明或空。
- 数字单位统一：Token 用「Token / M / B」，时间北京时间 `YYYY-MM-DD HH:mm`，百分比一位小数。
- 中文文案优先；`cli` 相关字段名（suffix、model）保留英文。
- 禁止：内联 `style` 做布局、emoji 图标、超过 3 层卡片嵌套、表格里放表单。

## 5. 响应式

- ≥1280：完整两栏/多列；1024–1280：侧栏收窄、卡片两列；<1024：侧栏置顶、表格横向滚动。
- 表格必须包 `.table-scroll` 或 `.table-wrap`，页面不得横向溢出。
