# 业务需求智能提交平台

本目录包含「业务需求智能提交平台」的评审原型、本地全栈服务与 Shanhs Docs 静态发布包构建脚本。

## 交付范围

- 授权登录：本地全栈模式使用服务端会话与 HttpOnly Cookie；Shanhs Docs 发布版在访问层启用公司 Boss 授权登录，并在页面内提供演示账号会话。
- 四层分析确认：支持编辑四层需求分析、保留历史版本、修改后使旧确认失效并重新生成版本。
- 正式提交：校验登录态、字段、关联产品经理与确认勾选；服务端使用幂等键避免重复创建需求。
- 提交回执：展示需求编号、提交时间、关联产品经理、状态和不接入外部系统的边界。
- 进度查询：展示本地提交记录和后续待集成节点；静态模式可通过分享链接回放提交回执。
- 权限边界：业务人员仅可查看本人提交的需求，产品经理可查看关联给自己或本人提交的需求，系统管理员可查看全部需求。

当前版本只用于流程评审，使用合成演示数据，不连接真实云效、钉钉需求表、机器人或 OpenAI。

## 运行模式

### 本地全栈模式

Node 服务提供静态页面、登录会话、SQLite 持久化、服务端校验、幂等提交和按角色查询能力。

```bash
npm start
```

访问 `http://127.0.0.1:8788/`。默认数据库位于 `work/portal-data/portal.sqlite`，可通过 `PORTAL_DB_PATH` 指定其他路径。

### 静态发布模式

静态模式不需要后端服务。草稿、演示会话和提交记录保存在当前浏览器，提交后可通过“复制分享链接”生成可回放的回执链接。

```bash
python3 -m http.server 8790 --bind 127.0.0.1
```

访问 `http://127.0.0.1:8790/prototype/#analysis`。

## 演示账号

以下账号仅用于原型演示，密码均为 `prototype`：

| 账号 | 姓名 | 角色 |
| --- | --- | --- |
| `li.na` | 李娜 | 业务人员 |
| `zhou.yuan` | 周远 | 产品经理 |
| `sun.qi` | 孙琦 | 系统管理员 |

## 验证与构建

```bash
node --check assets/prototype.js
node --check server.mjs
npm test
npm run build:shanhs
```

`npm run build:shanhs` 会生成：

- `work/shanhs-site/`：可直接检查的静态站点目录
- `work/requirement-portal-shanhs.zip`：根目录包含 `index.html` 的 Shanhs Docs 发布包

静态资源使用内容哈希命名，避免 Shanhs Docs 一年缓存导致更新后继续加载旧文件。

## Shanhs Docs 发布

发布前需在 `~/.shanhs-docs.conf` 配置个人 API Key 和 `SHANHS_DOCS_BASE_URL`，不得将密钥写入仓库或日志。

首次发布使用 `access_type=company`，访问者需通过公司 Boss 授权登录：

```bash
source ~/.shanhs-docs.conf
curl -fsS -X POST "$SHANHS_DOCS_BASE_URL/api/v1/artifacts/upload" \
  -H "Authorization: Bearer $SHANHS_DOCS_API_KEY" \
  -F "title=业务需求智能提交平台全栈提交版" \
  -F "summary=补齐授权登录、四层分析确认、正式提交回执与进度查询的可交互原型" \
  -F "expire=7776000" \
  -F "access_type=company" \
  -F "archive=@work/requirement-portal-shanhs.zip;type=application/zip"
```

后续迭代使用 `PUT /api/v1/artifacts/<artifact_id>/upload` 更新同一 Artifact。

## 接口概览

| 方法与路径 | 用途 |
| --- | --- |
| `GET /api/health` | 本地服务健康检查 |
| `GET /api/session` | 查询当前登录会话 |
| `POST /api/login` | 登录并创建 HttpOnly 会话 Cookie |
| `POST /api/logout` | 注销当前会话 |
| `GET /api/requirements` | 按当前用户角色查询可见需求 |
| `POST /api/requirements` | 校验并正式提交需求，要求 `Idempotency-Key` |
| `GET /api/requirements/:id` | 按权限查询需求回执与进度 |
