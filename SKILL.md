---
name: personal-workbench
description: 操作个人 AI 工作台（Personal Workbench）中的所有已安装工具，当前包含：时间线(feed)。需要向工作台写入用户想法/多媒体/AI 见解，或读取、检索用户历史数据时使用。
metadata:
  tool_count: 1
  api_tools: [feed]
  base_url: "http://raspberry.local:3000"
---

# Personal Workbench AI Skill

## 连接信息

- **数据存储**：所有带后端接口的工具数据均持久化在同一单文件 SQLite 数据库中。
- **原则**：优先调用 MCP 工具；仅调用下文明确列出的工具能力，对于标注为「无（纯前端）」的工具不要臆造请求。

## 已安装工具总览

| Tool ID | 工具名称 | 页面路由 | API 前缀 | 用途说明 |
| :--- | :--- | :--- | :--- | :--- |
| `feed` | 时间线 | `/tools/feed` | `/api/feed` | 个人想法、多媒体博文流与 AI 见解（单文件 SQLite 持久化）。 |

---

## 时间线 (`feed`)

> 工具 ID: `feed` | 页面: `/tools/feed` | API 前缀: `/api/feed`

### 何时使用

- 用户在即时通讯软件中发来想法、图片、音频、视频或文档（PDF / Word / Excel）——有时文字和图片/附件会分成多条消息发送——需要 AI 把它们**合并成同一条博文**存入个人时间线时（**保持用户原文不变，不要改写或润色**）。
- 用户希望 AI 回顾、检索或总结某段时间内的历史想法和附件时。
- AI 需要为已有博文补充预先准备好的 `aiInsight`（见解、模型名、时间）时。

### MCP 工具（优先使用）

接入 `http://raspberry.local:3000/api/mcp` 后，可直接调用以下强类型工具（无需手拼 `curl`）：

- `feed_create_post`：将用户的原文 `content` 与 `attachments`（支持本地 `filePath` 或 `base64`）合并发布为一条博文；支持 `source`、`sourceRef` 去重、`aiInsight`、`aiInsightModel`。
- `feed_list_posts`：按 `q`、`since`/`until`、`source`、`kind`、`hasAttachments`、`hasInsight` 检索（默认返回省 Token 的 `markdown`，可传 `format: "json"`）。
- `feed_get_post`：按 `id` 读取单篇完整博文与附件列表。
- `feed_update_post`：更新正文、置顶或补写 `aiInsight` / `aiInsightModel`。
- `feed_archive_post`：软归档（或 `hard: true` 级联物理删除）。

### HTTP REST 接口（备用）

#### 1. 发布博文：`POST http://raspberry.local:3000/api/feed/posts`

支持 `multipart/form-data`（带文件上传，推荐）或 `application/json`（纯文字）。

| 字段 | 必填 | 说明 |
| :--- | :--- | :--- |
| `content` | 与 `files` 二选一 | 用户的原始正文文本（不要改写或润色原话，仅负责将分多条消息发送的文字与附件合并入库） |
| `files` | 否（可重复传多个） | 图片、视频、音频、PDF / Word / Excel 等附件，自动按 MIME/后缀分类存储到 SQLite |
| `source` | 否 | 来源标识，建议传 `telegram` / `twitter` / `api`（默认 `web`） |
| `sourceRef` | 否 | 原消息唯一 ID 或链接，用于幂等去重（重复提交会返回 `deduplicated: true`） |
| `publishedAt` | 否 | 自定义展示时间（ISO 8601 或毫秒时间戳），默认当前时间 |
| `aiInsight` | 否 | AI 对这条观点的独立见解/评价（用户点击文章右上角见解图标在右侧面板查看） |
| `aiInsightModel` | 否 | 生成该见解的模型名称（如 `claude-sonnet-4`） |
| `aiInsightAt` | 否 | 见解生成时间（ISO 8601 或毫秒时间戳），传入 `aiInsight` 时默认自动填当前时间 |
| `metadata` | 否 | JSON 对象（multipart 模式下传 JSON 字符串） |

示例（`multipart/form-data` 带文件与 AI 见解）：

```bash
curl -X POST "http://raspberry.local:3000/api/feed/posts" \
  -F "content=用户原话，不要改写" \
  -F "source=telegram" \
  -F "sourceRef=tg-msg-1001" \
  -F "aiInsight=AI 对这条观点的独立评价与延展思考" \
  -F "aiInsightModel=claude-sonnet-4" \
  -F "files=@/path/to/photo.png" \
  -F "files=@/path/to/report.pdf"
```

#### 2. 查询博文列表：`GET http://raspberry.local:3000/api/feed/posts`

| 查询参数 | 说明 |
| :--- | :--- |
| `q` | 关键词搜索（匹配正文、`aiInsight`、附件文件名、转写摘要） |
| `since` / `until` | 按 `publishedAt` 区间筛选（ISO 时间或毫秒时间戳） |
| `source` | 按来源筛选（如 `telegram` / `web`） |
| `kind` | 按附件类型筛选：`image` / `video` / `audio` / `document` / `other` |
| `hasAttachments` | `true` / `false` |
| `hasInsight` | `true` / `false`（传 `false` 可查找尚未写过 AI 见解的博文） |
| `pinned` | `true` / `false` |
| `includeArchived` | 是否包含已归档记录（默认 `false`） |
| `limit` / `offset` | 分页（`limit` 默认 `30`，最大 `200`） |
| `format` | 默认 `json`；传 `markdown` 直接返回省 Token 的纯 Markdown 文本 |

#### 3. 获取单篇博文：`GET http://raspberry.local:3000/api/feed/posts/:id`

返回 `{ item }`，包含完整正文、AI 见解与全部附件直链（`attachments[].url` 与 `attachments[].downloadUrl`）。

#### 4. 更新 / 补写 AI 见解：`PATCH http://raspberry.local:3000/api/feed/posts/:id`

JSON body 支持任意子集：`{ "content", "isPinned", "aiInsight", "aiInsightModel", "aiInsightAt" }`。

#### 5. 归档或删除：`DELETE http://raspberry.local:3000/api/feed/posts/:id`

默认执行软归档（`is_archived = 1`）；加 `?hard=true` 执行物理删除并级联清理附件与 BLOB。

#### 6. 读取媒体与附件：`GET http://raspberry.local:3000/api/feed/media/:id`

支持 HTTP `Range` 分片（视频/音频可拖动），加 `?download=1` 强制下载。

### 给 AI 助手的操作约定

- **严禁改写用户原文**：`content` 必须原封不动保留用户原话，不要做润色、总结、扩写或改写；AI 的职责只是把用户分多条消息发来的文字与图片/音视频/文档**整合**成同一条博文。
- **AI 的观点放进 `aiInsight`**：如果你对用户的想法有评价、补充或反问，请独立写入 `aiInsight` 并标注 `aiInsightModel`，不要混进 `content`。
- 同一条外部消息重试发送时务必带上稳定的 `sourceRef`，避免重复入库。
- 回顾用户近期想法时，优先调用 `feed_list_posts`（默认 `markdown` 格式）以节省上下文。
