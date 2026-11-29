import * as tasksSchema from '../../../db/schema'
import { getConfiguredTimeZone, getIsoWeekday, getTodayDateStr, isValidDateStr, listTasksForDate } from '../../../lib/engine'

export default defineEventHandler(async (event) => {
  await ensureSqlitePragmas()
  const db = useSqliteDb(tasksSchema)

  const query = getQuery(event)
  const rawDate = typeof query.date === 'string' ? query.date.trim() : ''
  const date = rawDate || getTodayDateStr()

  if (!isValidDateStr(date)) {
    throw createError({ statusCode: 400, statusMessage: '日期格式应为 YYYY-MM-DD' })
  }

  const items = await listTasksForDate(db, date)
  return {
    date,
    today: getTodayDateStr(),
    weekday: getIsoWeekday(date),
    timeZone: getConfiguredTimeZone(),
    items
  }
})
