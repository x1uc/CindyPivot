import * as tasksSchema from '../../../db/schema'
import { normalizeRemindTime, updateTemplate } from '../../../lib/engine'

export default defineEventHandler(async (event) => {
  await ensureSqlitePragmas()
  const db = useSqliteDb(tasksSchema)

  const id = getRouterParam(event, 'id')
  if (!id) {
    throw createError({ statusCode: 400, statusMessage: '缺少模板 ID' })
  }

  const body = await readBody<Record<string, unknown>>(event)
  const patch: Parameters<typeof updateTemplate>[2] = {}

  if (typeof body?.title === 'string') {
    if (!body.title.trim()) throw createError({ statusCode: 400, statusMessage: '模板标题不能为空' })
    patch.title = body.title
  }
  if (body && 'notes' in body) {
    patch.notes = typeof body.notes === 'string' ? body.notes : null
  }
  if (body?.weekday !== undefined) {
    const d = Number(body.weekday)
    if (!Number.isInteger(d) || d < 1 || d > 7) {
      throw createError({ statusCode: 400, statusMessage: 'weekday 必须在 1 到 7 之间' })
    }
    patch.weekday = d
  }
  if (typeof body?.remindTime === 'string' || typeof body?.remind_time === 'string') {
    const t = normalizeRemindTime(String(body.remindTime ?? body.remind_time))
    if (!t) throw createError({ statusCode: 400, statusMessage: '提醒时间格式应为 HH:mm' })
    patch.remindTime = t
  }
  if (typeof body?.isActive === 'boolean') {
    patch.isActive = body.isActive
  }

  const item = await updateTemplate(db, id, patch)
  if (!item) {
    throw createError({ statusCode: 404, statusMessage: '未找到对应模板' })
  }
  return { item }
})
