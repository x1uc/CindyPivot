import { asc, eq } from 'drizzle-orm'
import * as feedSchema from '../../../db/schema'
import { feedAttachments, feedPosts } from '../../../db/schema'
import { serializeFeedPost } from '../../../lib/media'

export default defineEventHandler(async (event) => {
  await ensureSqlitePragmas()
  const db = useSqliteDb(feedSchema)

  const id = getRouterParam(event, 'id')
  if (!id) {
    throw createError({ statusCode: 400, statusMessage: '缺少博文 ID' })
  }

  const rows = await db
    .select()
    .from(feedPosts)
    .where(eq(feedPosts.id, id))
    .limit(1)

  const post = rows[0]
  if (!post) {
    throw createError({ statusCode: 404, statusMessage: '未找到对应博文' })
  }

  const attachments = await db
    .select()
    .from(feedAttachments)
    .where(eq(feedAttachments.postId, post.id))
    .orderBy(asc(feedAttachments.sortOrder), asc(feedAttachments.createdAt))

  return {
    item: serializeFeedPost(post, attachments)
  }
})
