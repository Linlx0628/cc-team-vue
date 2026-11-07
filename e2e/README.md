# e2e

Playwright 冒烟用例（`pnpm e2e`，默认 mock 后端，不依赖真实网关）：

- 登录 → 数据看板 → 工作区切换；
- 成员页用虚拟 Key 打开概览、热力图、排行榜。

首次运行需安装浏览器：

```bash
pnpm exec playwright install chromium
```

图表视觉快照与前后端联调用例待真实后端就绪后补充（CI 当前不跑 e2e）。
