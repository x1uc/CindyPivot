import { eq } from 'drizzle-orm'
import * as feedSchema from '../../../db/schema'
import { feedPosts } from '../../../db/schema'

export default defineEventHandler(async (event) => {
  await ensureSqlitePragmas()
  const db = useSqliteDb(feedSchema)

  const id = getRouterParam(event, 'id')
  if (!id) {
    throw createError({ statusCode: 400, statusMessage: '缺少博文 ID' })
  }

  const query = getQuery(event)
  const hardDelete = query.hard === 'true' || query.hard === '1'

  const existing = await db.select({ id: feedPosts.id }).from(feedPosts).where(eq(feedPosts.id, id)).limit(1)
  if (!existing[0]) {
    throw createError({ statusCode: 404, statusMessage: '未找到对应博文' })
  }

  if (hardDelete) {
    await db.delete(feedPosts).where(eq(feedPosts.id, id))
  } else {
    await db
      .update(feedPosts)
      .set({ isArchived: true, updatedAt: new Date() })
      .where(eq(feedPosts.id, id))
  }

  return { ok: true, id, hardDelete }
})
