import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'

function parseArgs(argv) {
  let outPath = 'SKILL.md'
  let baseUrl = process.env.WORKBENCH_BASE_URL || 'http://raspberry.local:3000'

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i]
    if ((arg === '--out' || arg === '-o') && argv[i + 1]) {
      outPath = argv[i + 1]
      i += 1
    } else if (arg === '--base-url' && argv[i + 1]) {
      baseUrl = argv[i + 1]
      i += 1
    }
  }

  return {
    outPath: resolve(process.cwd(), outPath),
    baseUrl: baseUrl.replace(/\/+$/, '')
  }
}

function parseFrontmatter(raw) {
  const normalized = raw.replace(/\r\n/g, '\n')
  const match = /^---\n([\s\S]*?)\n---\n?([\s\S]*)$/.exec(normalized)
  if (!match) {
    return { meta: {}, body: normalized.trim() }
  }

  const meta = {}
  for (const line of match[1].split('\n')) {
    const trimmed = line.trim()
    if (!trimmed || trimmed.startsWith('#')) continue
    const sepIdx = trimmed.indexOf(':')
    if (sepIdx === -1) continue
    const key = trimmed.slice(0, sepIdx).trim()
    let val = trimmed.slice(sepIdx + 1).trim()
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1)
    }
    meta[key] = val
  }

  return { meta, body: match[2].trim() }
}

function readToolOrder(toolDir) {
  const manifestPath = resolve(toolDir, 'tool.manifest.ts')
  if (!existsSync(manifestPath)) return 999
  const text = readFileSync(manifestPath, 'utf8')
  const match = /\border\s*:\s*(\d+)/.exec(text)
  return match ? Number(match[1]) : 999
}

function main() {
  const { outPath, baseUrl } = parseArgs(process.argv.slice(2))
  const toolsRoot = resolve(process.cwd(), 'tools')

  if (!existsSync(toolsRoot)) {
    throw new Error(`未找到 tools 目录: ${toolsRoot}`)
  }

  const entries = readdirSync(toolsRoot, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => {
      const dir = resolve(toolsRoot, entry.name)
      const skillPath = resolve(dir, 'SKILL.md')
      if (!existsSync(skillPath)) return null

      const raw = readFileSync(skillPath, 'utf8')
      const { meta, body } = parseFrontmatter(raw)
      return {
        dirName: entry.name,
        order: readToolOrder(dir),
        toolId: meta.tool_id || entry.name,
        name: meta.name || entry.name,
        route: meta.route || `/tools/${entry.name}`,
        apiBase: meta.api_base || 'none',
        hasApi: meta.has_api === 'true',
        summary: meta.summary || '',
        body: body.replaceAll('{{BASE_URL}}', baseUrl)
      }
    })
    .filter(Boolean)
    .sort((a, b) => a.order - b.order || a.toolId.localeCompare(b.toolId))

  const apiToolIds = entries.filter((t) => t.hasApi).map((t) => t.toolId)
  const toolListSummary = entries.map((t) => `${t.name}(${t.toolId})`).join('、')

  const indexRows = entries.map((t) => {
    const apiCell = t.hasApi ? `\`${t.apiBase}\`` : '无（纯前端）'
    return `| \`${t.toolId}\` | ${t.name} | \`${t.route}\` | ${apiCell} | ${t.summary} |`
  })

  const sections = entries.map((t) => {
    const metaLine = [
      `工具 ID: \`${t.toolId}\``,
      `页面: \`${t.route}\``,
      t.hasApi ? `API 前缀: \`${t.apiBase}\`` : '类型: 纯前端工具'
    ].join(' | ')

    return `## ${t.name} (\`${t.toolId}\`)\n\n> ${metaLine}\n\n${t.body}`
  })

  const output = [
    '---',
    'name: personal-workbench',
    `description: 操作个人 AI 工作台（Personal Workbench）中的所有已安装工具，当前包含：${toolListSummary}。需要向工作台写入用户想法/多媒体/AI 见解，或读取、检索用户历史数据时使用。`,
    'metadata:',
    `  tool_count: ${entries.length}`,
    `  api_tools: [${apiToolIds.join(', ')}]`,
    `  base_url: "${baseUrl}"`,
    '---',
    '',
    '# Personal Workbench AI Skill',
    '',
    '## 连接信息',
    '',
    '- **数据存储**：所有带后端接口的工具数据均持久化在同一单文件 SQLite 数据库中。',
    '- **原则**：优先调用 MCP 工具；仅调用下文明确列出的工具能力，对于标注为「无（纯前端）」的工具不要臆造请求。',
    '',
    '## 已安装工具总览',
    '',
    '| Tool ID | 工具名称 | 页面路由 | API 前缀 | 用途说明 |',
    '| :--- | :--- | :--- | :--- | :--- |',
    ...indexRows,
    '',
    '---',
    '',
    ...sections.flatMap((section, idx) => (idx < sections.length - 1 ? [section, '', '---', ''] : [section])),
    ''
  ].join('\n')

  writeFileSync(outPath, output, 'utf8')
  console.log(`[skill:build] 已整合 ${entries.length} 个工具 (${entries.map((e) => e.toolId).join(', ')}) -> ${outPath}`)
}

main()
