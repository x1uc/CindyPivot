---
tool_id: tasks
name: 任务
route: /tools/tasks
api_base: /api/tasks
has_api: true
mcp_tools: [tasks_create, tasks_complete, tasks_cancel, tasks_get_due_reminders, tasks_list]
summary: 周一至周日重复任务模板、指定日期临时任务与 AI 定时提醒。
---

### 何时使用

- 用户让你记录某天的临时任务，或设置周一 ~ 周日的每周重复任务模板（每条任务必须带 `remindTime`，格式 `HH:mm`）。
- 用户说“某某任务做完了”或“取消/跳过某某任务”时，调用完成或取消接口。
- 定时巡检/提醒任务触发时，调用 `tasks_get_due_reminders` 获取“已到提醒时间、尚未提醒过、且未完成”的任务并推送提醒给用户。

### MCP 工具（优先使用）

接入 `{{BASE_URL}}/api/mcp` 后，可直接调用以下工具：

- `tasks_create`：新增任务
  - 临时任务：传 `title`、`remindTime`（`HH:mm`）、可选 `date`（`YYYY-MM-DD`，默认今天）、可选 `notes`
  - 周模板：传 `title`、`remindTime`（`HH:mm`）、`weekday`（`1`=周一 … `7`=周日）或 `weekdays`（如 `[1,2,3,4,5]`）
- `tasks_complete`：完成任务（传 `id: "tsk_..."`）
- `tasks_cancel`：取消任务（传 `tsk_...` 取消当天实例且不影响下周模板；传 `tpl_...` 停用对应周模板）
- `tasks_get_due_reminders`：获取**到点、未提醒、未完成**的任务（自动先展开当天周模板；默认 `markAsReminded: true` 拿到后立即标为已提醒防重复；`onlyToday` 默认 `true`）
- `tasks_list`：查看某天全部任务（默认今天），传 `includeTemplates: true` 可同时查看周一 ~ 周日模板

### HTTP REST 接口（备用）

- `GET {{BASE_URL}}/api/tasks/items?date=YYYY-MM-DD`：获取某天全部任务（自动展开当天周模板）
- `POST {{BASE_URL}}/api/tasks/items`：新增某天临时任务 `{ title, remindTime, taskDate?, notes? }`
- `PATCH {{BASE_URL}}/api/tasks/items/:id`：修改任务或变更状态 `{ status: "pending" | "done" | "cancelled", title?, remindTime?, notes? }`
- `DELETE {{BASE_URL}}/api/tasks/items/:id`：删除任务实例
- `GET {{BASE_URL}}/api/tasks/reminders/due?mark=true&onlyToday=true`：获取需要提醒且未提醒的任务
- `GET / POST {{BASE_URL}}/api/tasks/templates` 与 `PATCH / DELETE {{BASE_URL}}/api/tasks/templates/:id`：管理周一 ~ 周日重复模板

### 给 AI 助手的操作约定

- 定时轮询提醒时，直接调用 `tasks_get_due_reminders`（保持默认 `markAsReminded: true`）；如果返回的 `items` 为空则静默不打扰用户，有任务时把标题、提醒时间和备注发给用户。
- 如果用户说“把刚才那个任务完成了”但没给 ID，先调用 `tasks_list` 拿到当天任务的 `id`（`tsk_...`），再调用 `tasks_complete` 或 `tasks_cancel`。
- 所有提醒时间均按服务器配置的本地时区（默认 `Asia/Shanghai`）解析，传入 24 小时制 `HH:mm`。
