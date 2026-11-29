import * as tasksSchema from '../../../db/schema'
import { deleteTemplate } from '../../../lib/engine'

export default defineEventHandler(async (event) => {
  await ensureSqlitePragmas()
  const db = useSqliteDb(tasksSchema)

  const id = getRouterParam(event, 'id')
  if (!id) {
    throw createError({ statusCode: 400, statusMessage: '缺少模板 ID' })
  }

  const ok = await deleteTemplate(db, id)
  if (!ok) {
    throw createError({ statusCode: 404, statusMessage: '未找到对应模板' })
  }
  return { ok: true, id }
})
