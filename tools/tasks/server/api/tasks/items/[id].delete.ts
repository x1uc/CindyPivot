import { eq } from 'drizzle-orm'
import * as tasksSchema from '../../../db/schema'
import { tasksItems } from '../../../db/schema'

export default defineEventHandler(async (event) => {
  await ensureSqlitePragmas()
  const db = useSqliteDb(tasksSchema)

  const id = getRouterParam(event, 'id')
  if (!id) {
    throw createError({ statusCode: 400, statusMessage: '缺少任务 ID' })
  }

  const existing = await db.select({ id: tasksItems.id }).from(tasksItems).where(eq(tasksItems.id, id)).limit(1)
  if (!existing[0]) {
    throw createError({ statusCode: 404, statusMessage: '未找到对应任务' })
  }

  await db.delete(tasksItems).where(eq(tasksItems.id, id))
  return { ok: true, id }
})
