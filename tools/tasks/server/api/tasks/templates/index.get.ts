import * as tasksSchema from '../../../db/schema'
import { listTemplates } from '../../../lib/engine'

export default defineEventHandler(async (event) => {
  await ensureSqlitePragmas()
  const db = useSqliteDb(tasksSchema)

  const query = getQuery(event)
  const rawDay = query.weekday !== undefined ? Number(query.weekday) : undefined
  if (rawDay !== undefined && (!Number.isInteger(rawDay) || rawDay < 1 || rawDay > 7)) {
    throw createError({ statusCode: 400, statusMessage: 'weekday 必须在 1（周一）到 7（周日）之间' })
  }

  const items = await listTemplates(db, rawDay)
  return { items }
})
