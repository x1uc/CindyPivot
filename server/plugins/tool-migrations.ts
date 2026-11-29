import { createHash } from 'node:crypto'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { ensureSqlitePragmas, getSqliteClient } from '../utils/sqlite'

const MIGRATION_DIR_NAME = 'migration_sql'

function splitSqlStatements(sqlText: string): string[] {
  if (sqlText.includes('--> statement-breakpoint')) {
    return sqlText
      .split('--> statement-breakpoint')
      .map((stmt) => stmt.trim())
      .filter(Boolean)
  }

  // Fallback for hand-written multi-statement SQL files
  const statements: string[] = []
  let current = ''
  let inSingleQuote = false
  let inDoubleQuote = false

  for (let i = 0; i < sqlText.length; i += 1) {
    const ch = sqlText[i]!
    const prev = i > 0 ? sqlText[i - 1] : ''
    if (ch === '\'' && !inDoubleQuote && prev !== '\\') inSingleQuote = !inSingleQuote
    else if (ch === '"' && !inSingleQuote && prev !== '\\') inDoubleQuote = !inDoubleQuote

    if (ch === ';' && !inSingleQuote && !inDoubleQuote) {
      const trimmed = current.trim()
      if (trimmed) statements.push(trimmed)
      current = ''
    } else {
      current += ch
    }
  }

  const tail = current.trim()
  if (tail) statements.push(tail)
  return statements
}

export default defineNitroPlugin(async () => {
  await ensureSqlitePragmas()
  const client = getSqliteClient()

  await client.execute(`
    CREATE TABLE IF NOT EXISTS _tool_migrations (
      tool_id TEXT NOT NULL,
      filename TEXT NOT NULL,
      sha256 TEXT NOT NULL,
      applied_at INTEGER NOT NULL,
      PRIMARY KEY (tool_id, filename)
    )
  `)

  const toolsRoot = resolve(process.cwd(), 'tools')
  if (!existsSync(toolsRoot)) return

  const appliedRes = await client.execute('SELECT tool_id, filename FROM _tool_migrations')
  const appliedSet = new Set(
    appliedRes.rows.map((row) => `${String(row.tool_id)}::${String(row.filename)}`)
  )

  const toolDirs = readdirSync(toolsRoot, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort()

  for (const toolId of toolDirs) {
    const migrationDir = resolve(toolsRoot, toolId, MIGRATION_DIR_NAME)
    if (!existsSync(migrationDir)) continue

    const sqlFiles = readdirSync(migrationDir)
      .filter((name) => name.endsWith('.sql'))
      .sort()

    for (const filename of sqlFiles) {
      const key = `${toolId}::${filename}`
      if (appliedSet.has(key)) continue

      const fullPath = resolve(migrationDir, filename)
      const content = readFileSync(fullPath, 'utf8')
      const hash = createHash('sha256').update(content).digest('hex')
      const statements = splitSqlStatements(content)

      const tx = await client.transaction('write')
      try {
        for (const stmt of statements) {
          await tx.execute(stmt)
        }
        await tx.execute({
          sql: 'INSERT INTO _tool_migrations (tool_id, filename, sha256, applied_at) VALUES (?, ?, ?, ?)',
          args: [toolId, filename, hash, Date.now()]
        })
        await tx.commit()
        appliedSet.add(key)
      } catch (err) {
        await tx.rollback()
        throw new Error(`[tool-migrations] Failed applying ${toolId}/${MIGRATION_DIR_NAME}/${filename}: ${String(err)}`)
      }
    }
  }
})
