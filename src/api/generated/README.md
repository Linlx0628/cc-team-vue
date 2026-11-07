# generated

由后端仓库 `contracts/openapi/openapi.yaml` 生成，**禁止手改**。

```bash
pnpm gen:api            # 默认读取 ../cc-team-go/contracts/openapi/openapi.yaml
OPENAPI_SPEC=/path/to/openapi.yaml pnpm gen:api
```

CI/发布时以版本 tag 对应的契约制品为准；生成物需提交，保证构建可复现。
