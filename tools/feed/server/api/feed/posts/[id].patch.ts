import { asc, eq } from 'drizzle-orm'
import * as feedSchema from '../../../db/schema'
import { feedAttachments, feedPosts } from '../../../db/schema'
import { normalizeAuthorHandle, resolveAuthorAvatar, serializeFeedPost } from '../../../lib/media'

function parseOptionalDate(value: unknown): Date | null {
  if (!value) return null
  if (typeof value === 'number' && Number.isFinite(value)) {
    const d = new Date(value)
    return Number.isNaN(d.getTime()) ? null : d
  }
  if (typeof value === 'string' && value.trim()) {
    const asNum = Number(value)
    if (Number.isFinite(asNum)) {
      const d = new Date(asNum)
      return Number.isNaN(d.getTime()) ? null : d
    }
    const d = new Date(value)
    return Number.isNaN(d.getTime()) ? null : d
  }
  return null
}

export default defineEventHandler(async (event) => {
  await ensureSqlitePragmas()
  const db = useSqliteDb(feedSchema)

  const id = getRouterParam(event, 'id')
  if (!id) {
    throw createError({ statusCode: 400, statusMessage: '缺少博文 ID' })
  }

  const body = await readBody<Record<string, unknown>>(event)
  const now = new Date()
  const updates: Partial<typeof feedPosts.$inferInsert> = {
    updatedAt: now
  }

  if (typeof body?.isPinned === 'boolean') updates.isPinned = body.isPinned
  if (typeof body?.content === 'string') updates.content = body.content.trim()

  if (body && ('sourceUrl' in body || 'source_url' in body)) {
    const rawUrl = body.sourceUrl ?? body.source_url
    updates.sourceUrl = typeof rawUrl === 'string' && rawUrl.trim() ? rawUrl.trim() : null
  }
  if (body && ('authorName' in body || 'author_name' in body)) {
    const rawName = body.authorName ?? body.author_name
    updates.authorName = typeof rawName === 'string' && rawName.trim() ? rawName.trim() : null
  }
  if (body && ('authorHandle' in body || 'author_handle' in body)) {
    const rawHandle = body.authorHandle ?? body.author_handle
    updates.authorHandle = typeof rawHandle === 'string' ? normalizeAuthorHandle(rawHandle) : null
  }
  if (body && ('authorAvatar' in body || 'author_avatar' in body)) {
    const rawAvatar = body.authorAvatar ?? body.author_avatar
    updates.authorAvatar = typeof rawAvatar === 'string' ? await resolveAuthorAvatar(rawAvatar) : null
  }

  const hasInsightField = body && ('aiInsight' in body || 'ai_insight' in body)
  if (hasInsightField) {
    const rawInsight = body.aiInsight ?? body.ai_insight
    updates.aiInsight = typeof rawInsight === 'string' && rawInsight.trim() ? rawInsight.trim() : null
    if (updates.aiInsight && !('aiInsightAt' in body) && !('ai_insight_at' in body)) {
      updates.aiInsightAt = now
    }
    if (!updates.aiInsight) updates.aiInsightAt = null
  }

  if (body && ('aiInsightModel' in body || 'ai_insight_model' in body)) {
    const rawModel = body.aiInsightModel ?? body.ai_insight_model
    updates.aiInsightModel = typeof rawModel === 'string' && rawModel.trim() ? rawModel.trim() : null
  }

  if (body && ('aiInsightAt' in body || 'ai_insight_at' in body)) {
    updates.aiInsightAt = parseOptionalDate(body.aiInsightAt ?? body.ai_insight_at)
  }

  const existing = await db.select().from(feedPosts).where(eq(feedPosts.id, id)).limit(1)
  if (!existing[0]) {
    throw createError({ statusCode: 404, statusMessage: '未找到对应博文' })
  }

  await db.update(feedPosts).set(updates).where(eq(feedPosts.id, id))

  const [updatedRows, atts] = await Promise.all([
    db.select().from(feedPosts).where(eq(feedPosts.id, id)).limit(1),
    db
      .select()
      .from(feedAttachments)
      .where(eq(feedAttachments.postId, id))
      .orderBy(asc(feedAttachments.sortOrder))
  ])

  return {
    item: serializeFeedPost(updatedRows[0]!, atts)
  }
})
