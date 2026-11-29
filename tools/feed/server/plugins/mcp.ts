import { existsSync, readFileSync } from 'node:fs'
import { basename } from 'node:path'
import { and, asc, desc, eq, gte, inArray, isNotNull, isNull, like, lte, notInArray, or, sql, type SQL } from 'drizzle-orm'
import { z } from 'zod'
import * as feedSchema from '../db/schema'
import { feedAttachmentBlobs, feedAttachments, feedPosts, type FeedAttachmentKind } from '../db/schema'
import {
  classifyFeedAttachmentKind,
  generateFeedId,
  hashBufferSha256,
  resolveFeedMimeType,
  serializeFeedPost,
  type SerializedFeedPost
} from '../lib/media'

const MAX_FILE_BYTES = Number(process.env.MAX_ATTACHMENT_BYTES || 100 * 1024 * 1024)

function parseOptionalTimestamp(value: string | number | undefined): Date | null {
  if (value === undefined) return null
  if (typeof value === 'number' && Number.isFinite(value)) {
    const d = new Date(value)
    return Number.isNaN(d.getTime()) ? null : d
  }
  const raw = String(value).trim()
  if (!raw) return null
  const asNum = Number(raw)
  if (Number.isFinite(asNum)) {
    const d = new Date(asNum)
    return Number.isNaN(d.getTime()) ? null : d
  }
  const d = new Date(raw)
  return Number.isNaN(d.getTime()) ? null : d
}

function formatPostsAsMarkdown(items: SerializedFeedPost[]): string {
  if (items.length === 0) return '（无匹配博文）'
  return items
    .map((post) => {
      const lines: string[] = [
        `## ${post.publishedAt} [${post.source}]${post.isPinned ? ' [置顶]' : ''} (${post.id})`
      ]
      if (post.content) lines.push('', post.content)
      if (post.aiInsight) {
        const meta = [post.aiInsightModel, post.aiInsightAt].filter(Boolean).join(' · ')
        lines.push('', `AI 见解${meta ? ` (${meta})` : ''}:`, post.aiInsight)
      }
      if (post.attachments.length > 0) {
        lines.push('', '附件:')
        for (const att of post.attachments) {
          lines.push(`- [${att.kind}] ${att.originalName} (${att.sizeBytes} bytes) -> ${att.url}`)
          if (att.transcript) lines.push(`  转写/摘要: ${att.transcript}`)
        }
      }
      return lines.join('\n')
    })
    .join('\n\n---\n\n')
}

export default defineNitroPlugin(() => {
  registerMcpPlugin('feed', (server) => {
    // 1. feed_create_post
    server.registerTool(
      'feed_create_post',
      {
        title: '发布时间线博文',
        description: '将用户发来的文字与多媒体/文档（即使分多条消息发送）合并为一条个人时间线博文。务必原封不动保留用户的原始文字内容，不要改写或润色原文；AI 自己的评价请写入 aiInsight 字段。',
        inputSchema: {
          content: z.string().optional().describe('用户的原始正文文本（不要改写、润色或总结原文；仅把分多条消息发来的文字与附件合并为同一条博文，与 attachments 至少填一项）'),
          source: z.string().optional().describe('来源渠道，如 telegram / twitter / mcp（默认 mcp）'),
          sourceRef: z.string().optional().describe('外部消息唯一 ID 或链接，用于幂等去重'),
          publishedAt: z.union([z.string(), z.number()]).optional().describe('自定义发布时间（ISO 8601 或毫秒时间戳）'),
          aiInsight: z.string().optional().describe('AI 对用户这条观点的独立见解与评价（不会改动正文，用户在右侧见解面板中查看）'),
          aiInsightModel: z.string().optional().describe('生成该见解的模型名称，如 claude-sonnet-4'),
          aiInsightAt: z.union([z.string(), z.number()]).optional().describe('见解生成时间（ISO 8601 或毫秒时间戳）'),
          metadata: z.record(z.string(), z.unknown()).optional().describe('可选扩展 JSON 元数据'),
          attachments: z.array(
            z.object({
              filename: z.string().optional().describe('原始文件名（传 base64 时必填；传 filePath 时默认取路径文件名）'),
              filePath: z.string().optional().describe('服务端本机文件绝对路径（与 base64 二选一）'),
              base64: z.string().optional().describe('文件内容的 Base64 编码（与 filePath 二选一）'),
              mimeType: z.string().optional().describe('可选 MIME 类型，不传自动按后缀推断'),
              transcript: z.string().optional().describe('可选，AI 生成的语音转写或文档摘要')
            })
          ).optional().describe('可选附件列表（存入单文件 SQLite）')
        }
      },
      async (args) => {
        await ensureSqlitePragmas()
        const db = useSqliteDb(feedSchema)

        const content = (args.content ?? '').trim()
        const rawAttachments = args.attachments ?? []
        if (!content && rawAttachments.length === 0) {
          return {
            isError: true,
            content: [{ type: 'text', text: 'content 和 attachments 不能同时为空。' }]
          }
        }

        const sourceRef = args.sourceRef?.trim() || null
        if (sourceRef) {
          const existing = await db
            .select()
            .from(feedPosts)
            .where(eq(feedPosts.sourceRef, sourceRef))
            .limit(1)
          if (existing[0]) {
            const existingAtts = await db
              .select()
              .from(feedAttachments)
              .where(eq(feedAttachments.postId, existing[0].id))
              .orderBy(asc(feedAttachments.sortOrder))
            return {
              content: [{
                type: 'text',
                text: JSON.stringify({ deduplicated: true, item: serializeFeedPost(existing[0], existingAtts) }, null, 2)
              }]
            }
          }
        }

        const resolvedFiles: Array<{
          filename: string
          mimeType: string
          data: Buffer
          transcript: string | null
        }> = []

        for (const item of rawAttachments) {
          let data: Buffer
          let filename: string

          if (item.filePath) {
            if (!existsSync(item.filePath)) {
              return {
                isError: true,
                content: [{ type: 'text', text: `附件文件不存在：${item.filePath}` }]
              }
            }
            data = readFileSync(item.filePath)
            filename = item.filename?.trim() || basename(item.filePath)
          } else if (item.base64) {
            const cleaned = item.base64.includes(',') ? item.base64.slice(item.base64.indexOf(',') + 1) : item.base64
            data = Buffer.from(cleaned, 'base64')
            filename = item.filename?.trim() || `attachment-${resolvedFiles.length + 1}.bin`
          } else {
            return {
              isError: true,
              content: [{ type: 'text', text: '每个附件必须提供 filePath 或 base64 之一。' }]
            }
          }

          if (data.byteLength > MAX_FILE_BYTES) {
            return {
              isError: true,
              content: [{ type: 'text', text: `附件「${filename}」超出大小限制（${MAX_FILE_BYTES} bytes）。` }]
            }
          }

          resolvedFiles.push({
            filename,
            mimeType: resolveFeedMimeType(filename, item.mimeType),
            data,
            transcript: item.transcript?.trim() || null
          })
        }

        const now = new Date()
        const publishedAt = parseOptionalTimestamp(args.publishedAt) ?? now
        const aiInsight = args.aiInsight?.trim() || null
        const aiInsightModel = args.aiInsightModel?.trim() || null
        const aiInsightAt = aiInsight ? (parseOptionalTimestamp(args.aiInsightAt) ?? now) : null
        const postId = generateFeedId('post')

        const createdPost = {
          id: postId,
          content,
          source: args.source?.trim() || 'mcp',
          sourceRef,
          isPinned: false,
          isArchived: false,
          aiInsight,
          aiInsightModel,
          aiInsightAt,
          metadata: args.metadata ?? null,
          publishedAt,
          createdAt: now,
          updatedAt: now
        }

        await db.insert(feedPosts).values(createdPost)

        const insertedAtts = []
        for (let i = 0; i < resolvedFiles.length; i += 1) {
          const f = resolvedFiles[i]!
          const attId = generateFeedId('att')
          const attRow = {
            id: attId,
            postId,
            kind: classifyFeedAttachmentKind(f.mimeType, f.filename),
            storageDriver: 'sqlite' as const,
            storageKey: null,
            originalName: f.filename,
            mimeType: f.mimeType,
            sizeBytes: f.data.byteLength,
            width: null,
            height: null,
            durationMs: null,
            transcript: f.transcript,
            sortOrder: i,
            createdAt: now
          }
          await db.insert(feedAttachments).values(attRow)
          await db.insert(feedAttachmentBlobs).values({
            attachmentId: attId,
            data: f.data,
            sha256: hashBufferSha256(f.data)
          })
          insertedAtts.push(attRow)
        }

        return {
          content: [{
            type: 'text',
            text: JSON.stringify({ deduplicated: false, item: serializeFeedPost(createdPost, insertedAtts) }, null, 2)
          }]
        }
      }
    )

    // 2. feed_list_posts
    server.registerTool(
      'feed_list_posts',
      {
        title: '查询时间线博文列表',
        description: '按关键词、时间区间、来源、附件类型、是否有 AI 见解等条件检索个人时间线博文。默认返回省 Token 的 Markdown 格式，也可返回完整 JSON。',
        inputSchema: {
          q: z.string().optional().describe('关键词搜索（匹配正文、AI 见解、附件名、转写）'),
          since: z.union([z.string(), z.number()]).optional().describe('起始发布时间（ISO 8601 或毫秒时间戳）'),
          until: z.union([z.string(), z.number()]).optional().describe('截止发布时间（ISO 8601 或毫秒时间戳）'),
          source: z.string().optional().describe('按来源筛选，如 telegram / web / mcp'),
          kind: z.enum(['image', 'video', 'audio', 'document', 'other']).optional().describe('按附件类型筛选'),
          hasAttachments: z.boolean().optional().describe('是否仅筛选带附件/不带附件的博文'),
          hasInsight: z.boolean().optional().describe('是否已有 AI 见解（传 false 可找出尚未写过见解的博文）'),
          pinned: z.boolean().optional().describe('是否仅筛选置顶博文'),
          includeArchived: z.boolean().optional().describe('是否包含已归档博文（默认 false）'),
          limit: z.number().int().min(1).max(200).optional().describe('返回条数（默认 20，最大 200）'),
          offset: z.number().int().min(0).optional().describe('分页偏移量（默认 0）'),
          format: z.enum(['markdown', 'json']).optional().describe('返回格式，默认 markdown（省 Token），需要精确字段时选 json')
        }
      },
      async (args) => {
        await ensureSqlitePragmas()
        const db = useSqliteDb(feedSchema)

        const conditions: SQL[] = []
        if (!args.includeArchived) conditions.push(eq(feedPosts.isArchived, false))
        if (args.source?.trim()) conditions.push(eq(feedPosts.source, args.source.trim()))
        if (args.pinned !== undefined) conditions.push(eq(feedPosts.isPinned, args.pinned))

        const since = parseOptionalTimestamp(args.since)
        const until = parseOptionalTimestamp(args.until)
        if (since) conditions.push(gte(feedPosts.publishedAt, since))
        if (until) conditions.push(lte(feedPosts.publishedAt, until))

        if (args.hasInsight === true) conditions.push(isNotNull(feedPosts.aiInsight))
        else if (args.hasInsight === false) conditions.push(isNull(feedPosts.aiInsight))

        const format = args.format ?? 'markdown'
        const limit = args.limit ?? 20
        const offset = args.offset ?? 0

        if (args.kind) {
          const matched = await db
            .select({ postId: feedAttachments.postId })
            .from(feedAttachments)
            .where(eq(feedAttachments.kind, args.kind as FeedAttachmentKind))
          const ids = Array.from(new Set(matched.map((r) => r.postId)))
          if (ids.length === 0) {
            const emptyText = format === 'markdown' ? formatPostsAsMarkdown([]) : JSON.stringify({ items: [], total: 0, hasMore: false }, null, 2)
            return { content: [{ type: 'text', text: emptyText }] }
          }
          conditions.push(inArray(feedPosts.id, ids))
        } else if (args.hasAttachments !== undefined) {
          const withAtts = await db.select({ postId: feedAttachments.postId }).from(feedAttachments)
          const ids = Array.from(new Set(withAtts.map((r) => r.postId)))
          if (args.hasAttachments) {
            if (ids.length === 0) {
              const emptyText = format === 'markdown' ? formatPostsAsMarkdown([]) : JSON.stringify({ items: [], total: 0, hasMore: false }, null, 2)
              return { content: [{ type: 'text', text: emptyText }] }
            }
            conditions.push(inArray(feedPosts.id, ids))
          } else if (ids.length > 0) {
            conditions.push(notInArray(feedPosts.id, ids))
          }
        }

        if (args.q?.trim()) {
          const pattern = `%${args.q.trim()}%`
          const matchedAtts = await db
            .select({ postId: feedAttachments.postId })
            .from(feedAttachments)
            .where(
              or(
                like(feedAttachments.originalName, pattern),
                like(feedAttachments.transcript, pattern)
              )
            )
          const attPostIds = Array.from(new Set(matchedAtts.map((r) => r.postId)))
          const searchCond = attPostIds.length > 0
            ? or(
                like(feedPosts.content, pattern),
                like(feedPosts.aiInsight, pattern),
                inArray(feedPosts.id, attPostIds)
              )
            : or(
                like(feedPosts.content, pattern),
                like(feedPosts.aiInsight, pattern)
              )
          if (searchCond) conditions.push(searchCond)
        }

        const whereClause = conditions.length > 0 ? and(...conditions) : undefined

        const [rows, countRows] = await Promise.all([
          db
            .select()
            .from(feedPosts)
            .where(whereClause)
            .orderBy(desc(feedPosts.isPinned), desc(feedPosts.publishedAt), desc(feedPosts.createdAt))
            .limit(limit)
            .offset(offset),
          db
            .select({ count: sql<number>`count(*)` })
            .from(feedPosts)
            .where(whereClause)
        ])

        const total = Number(countRows[0]?.count ?? 0)
        const postIds = rows.map((r) => r.id)
        const atts = postIds.length > 0
          ? await db
              .select()
              .from(feedAttachments)
              .where(inArray(feedAttachments.postId, postIds))
              .orderBy(asc(feedAttachments.sortOrder), asc(feedAttachments.createdAt))
          : []

        const attsByPost = new Map<string, typeof atts>()
        for (const a of atts) {
          const list = attsByPost.get(a.postId) ?? []
          list.push(a)
          attsByPost.set(a.postId, list)
        }

        const items = rows.map((r) => serializeFeedPost(r, attsByPost.get(r.id) ?? []))
        const hasMore = offset + rows.length < total

        const text = format === 'markdown'
          ? `共 ${total} 条（当前展示 ${items.length} 条${hasMore ? '，还有更多' : ''}）\n\n${formatPostsAsMarkdown(items)}`
          : JSON.stringify({ items, total, hasMore }, null, 2)

        return { content: [{ type: 'text', text }] }
      }
    )

    // 3. feed_get_post
    server.registerTool(
      'feed_get_post',
      {
        title: '获取单篇时间线博文',
        description: '按 ID 精确获取单篇博文的完整内容、AI 见解与附件列表。',
        inputSchema: {
          id: z.string().min(1).describe('博文 ID，如 post_xxxxxxxxxxxx')
        }
      },
      async ({ id }) => {
        await ensureSqlitePragmas()
        const db = useSqliteDb(feedSchema)
        const rows = await db.select().from(feedPosts).where(eq(feedPosts.id, id)).limit(1)
        if (!rows[0]) {
          return {
            isError: true,
            content: [{ type: 'text', text: `未找到博文：${id}` }]
          }
        }
        const atts = await db
          .select()
          .from(feedAttachments)
          .where(eq(feedAttachments.postId, id))
          .orderBy(asc(feedAttachments.sortOrder), asc(feedAttachments.createdAt))

        return {
          content: [{ type: 'text', text: JSON.stringify({ item: serializeFeedPost(rows[0], atts) }, null, 2) }]
        }
      }
    )

    // 4. feed_update_post
    server.registerTool(
      'feed_update_post',
      {
        title: '更新博文或补写 AI 见解',
        description: '更新已有博文的正文、置顶状态，或为其补写/修改 AI 见解（aiInsight、aiInsightModel、aiInsightAt）。',
        inputSchema: {
          id: z.string().min(1).describe('博文 ID'),
          content: z.string().optional().describe('新的博文正文'),
          isPinned: z.boolean().optional().describe('是否置顶'),
          aiInsight: z.string().nullable().optional().describe('AI 见解内容（传 null 可清空）'),
          aiInsightModel: z.string().nullable().optional().describe('生成该见解的模型名'),
          aiInsightAt: z.union([z.string(), z.number()]).nullable().optional().describe('见解生成时间')
        }
      },
      async (args) => {
        await ensureSqlitePragmas()
        const db = useSqliteDb(feedSchema)
        const existing = await db.select().from(feedPosts).where(eq(feedPosts.id, args.id)).limit(1)
        if (!existing[0]) {
          return {
            isError: true,
            content: [{ type: 'text', text: `未找到博文：${args.id}` }]
          }
        }

        const now = new Date()
        const updates: Partial<typeof feedPosts.$inferInsert> = { updatedAt: now }
        if (args.content !== undefined) updates.content = args.content.trim()
        if (args.isPinned !== undefined) updates.isPinned = args.isPinned
        if (args.aiInsight !== undefined) {
          updates.aiInsight = args.aiInsight && args.aiInsight.trim() ? args.aiInsight.trim() : null
          if (updates.aiInsight && args.aiInsightAt === undefined) updates.aiInsightAt = now
          if (!updates.aiInsight) updates.aiInsightAt = null
        }
        if (args.aiInsightModel !== undefined) {
          updates.aiInsightModel = args.aiInsightModel && args.aiInsightModel.trim() ? args.aiInsightModel.trim() : null
        }
        if (args.aiInsightAt !== undefined) {
          updates.aiInsightAt = args.aiInsightAt === null ? null : parseOptionalTimestamp(args.aiInsightAt)
        }

        await db.update(feedPosts).set(updates).where(eq(feedPosts.id, args.id))

        const [updatedRows, atts] = await Promise.all([
          db.select().from(feedPosts).where(eq(feedPosts.id, args.id)).limit(1),
          db
            .select()
            .from(feedAttachments)
            .where(eq(feedAttachments.postId, args.id))
            .orderBy(asc(feedAttachments.sortOrder))
        ])

        return {
          content: [{ type: 'text', text: JSON.stringify({ item: serializeFeedPost(updatedRows[0]!, atts) }, null, 2) }]
        }
      }
    )

    // 5. feed_archive_post
    server.registerTool(
      'feed_archive_post',
      {
        title: '归档或删除博文',
        description: '默认软归档隐藏指定博文；传 hard=true 时物理删除并级联清理附件与 BLOB。',
        inputSchema: {
          id: z.string().min(1).describe('博文 ID'),
          hard: z.boolean().optional().describe('是否物理删除（默认 false 软归档）')
        }
      },
      async ({ id, hard }) => {
        await ensureSqlitePragmas()
        const db = useSqliteDb(feedSchema)
        const existing = await db.select({ id: feedPosts.id }).from(feedPosts).where(eq(feedPosts.id, id)).limit(1)
        if (!existing[0]) {
          return {
            isError: true,
            content: [{ type: 'text', text: `未找到博文：${id}` }]
          }
        }

        const hardDelete = Boolean(hard)
        if (hardDelete) {
          await db.delete(feedPosts).where(eq(feedPosts.id, id))
        } else {
          await db.update(feedPosts).set({ isArchived: true, updatedAt: new Date() }).where(eq(feedPosts.id, id))
        }

        return {
          content: [{ type: 'text', text: JSON.stringify({ ok: true, id, hardDelete }, null, 2) }]
        }
      }
    )
  })
})
