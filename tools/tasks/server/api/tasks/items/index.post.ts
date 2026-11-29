import * as tasksSchema from '../../../db/schema'
import { createAdhocTask, getTodayDateStr, isValidDateStr, normalizeRemindTime } from '../../../lib/engine'

export default defineEventHandler(async (event) => {
  await ensureSqlitePragmas()
  const db = useSqliteDb(tasksSchema)

  const body = await readBody<Record<string, unknown>>(event)
  const title = typeof body?.title === 'string' ? body.title.trim() : ''
  if (!title) {
    throw createError({ statusCode: 400, statusMessage: '请输入任务标题' })
  }

  const rawDate = typeof body?.taskDate === 'string'
    ? body.taskDate
    : typeof body?.date === 'string'
      ? body.date
      : getTodayDateStr()
  const taskDate = rawDate.trim() || getTodayDateStr()
  if (!isValidDateStr(taskDate)) {
    throw createError({ statusCode: 400, statusMessage: '日期格式应为 YYYY-MM-DD' })
  }

  const rawTime = typeof body?.remindTime === 'string'
    ? body.remindTime
    : typeof body?.remind_time === 'string'
      ? body.remind_time
      : ''
  const remindTime = normalizeRemindTime(rawTime)
  if (!remindTime) {
    throw createError({ statusCode: 400, statusMessage: '提醒时间格式应为 HH:mm（例如 09:30）' })
  }

  const notes = typeof body?.notes === 'string' ? body.notes : null
  const item = await createAdhocTask(db, { taskDate, title, remindTime, notes })

  setResponseStatus(event, 201)
  return { item }
})
