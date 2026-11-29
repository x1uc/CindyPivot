import * as tasksSchema from '../../../db/schema'
import type { TaskStatus } from '../../../db/schema'
import { isValidDateStr, normalizeRemindTime, updateTaskItem } from '../../../lib/engine'

const VALID_STATUSES = new Set<TaskStatus>(['pending', 'done', 'cancelled'])

export default defineEventHandler(async (event) => {
  await ensureSqlitePragmas()
  const db = useSqliteDb(tasksSchema)

  const id = getRouterParam(event, 'id')
  if (!id) {
    throw createError({ statusCode: 400, statusMessage: '缺少任务 ID' })
  }

  const body = await readBody<Record<string, unknown>>(event)
  const patch: Parameters<typeof updateTaskItem>[2] = {}

  if (typeof body?.title === 'string') {
    if (!body.title.trim()) throw createError({ statusCode: 400, statusMessage: '任务标题不能为空' })
    patch.title = body.title
  }
  if (body && 'notes' in body) {
    patch.notes = typeof body.notes === 'string' ? body.notes : null
  }
  if (typeof body?.taskDate === 'string' || typeof body?.date === 'string') {
    const d = String(body.taskDate ?? body.date).trim()
    if (!isValidDateStr(d)) throw createError({ statusCode: 400, statusMessage: '日期格式应为 YYYY-MM-DD' })
    patch.taskDate = d
  }
  if (typeof body?.remindTime === 'string' || typeof body?.remind_time === 'string') {
    const t = normalizeRemindTime(String(body.remindTime ?? body.remind_time))
    if (!t) throw createError({ statusCode: 400, statusMessage: '提醒时间格式应为 HH:mm' })
    patch.remindTime = t
  }
  if (typeof body?.status === 'string') {
    if (!VALID_STATUSES.has(body.status as TaskStatus)) {
      throw createError({ statusCode: 400, statusMessage: '无效的状态值' })
    }
    patch.status = body.status as TaskStatus
  }
  if (body && 'remindedAt' in body) {
    patch.remindedAt = body.remindedAt ? new Date(String(body.remindedAt)) : null
  }

  const item = await updateTaskItem(db, id, patch)
  if (!item) {
    throw createError({ statusCode: 404, statusMessage: '未找到对应任务' })
  }
  return { item }
})
