import * as tasksSchema from '../../../db/schema'
import { createTemplates, normalizeRemindTime } from '../../../lib/engine'

export default defineEventHandler(async (event) => {
  await ensureSqlitePragmas()
  const db = useSqliteDb(tasksSchema)

  const body = await readBody<Record<string, unknown>>(event)
  const title = typeof body?.title === 'string' ? body.title.trim() : ''
  if (!title) {
    throw createError({ statusCode: 400, statusMessage: '请输入模板任务标题' })
  }

  const rawTime = typeof body?.remindTime === 'string'
    ? body.remindTime
    : typeof body?.remind_time === 'string'
      ? body.remind_time
      : ''
  const remindTime = normalizeRemindTime(rawTime)
  if (!remindTime) {
    throw createError({ statusCode: 400, statusMessage: '提醒时间格式应为 HH:mm（例如 09:00）' })
  }

  let weekdays: number[] = []
  if (Array.isArray(body?.weekdays)) {
    weekdays = body.weekdays.map(Number)
  } else if (body?.weekday !== undefined) {
    weekdays = [Number(body.weekday)]
  }

  if (weekdays.length === 0 || weekdays.some((d) => !Number.isInteger(d) || d < 1 || d > 7)) {
    throw createError({ statusCode: 400, statusMessage: '请指定有效的星期（1=周一 ... 7=周日）' })
  }

  const notes = typeof body?.notes === 'string' ? body.notes : null
  const items = await createTemplates(db, { weekdays, title, remindTime, notes })

  setResponseStatus(event, 201)
  return { items }
})
