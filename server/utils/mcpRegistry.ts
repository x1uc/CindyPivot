import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'

export type McpPluginRegistrar = (server: McpServer) => void

const pluginRegistrars = new Map<string, McpPluginRegistrar>()

export function registerMcpPlugin(toolId: string, registrar: McpPluginRegistrar): void {
  pluginRegistrars.set(toolId, registrar)
}

export function listRegisteredMcpPlugins(): string[] {
  return Array.from(pluginRegistrars.keys()).sort()
}

function readInstalledToolSummaries(): Array<Record<string, unknown>> {
  const toolsRoot = resolve(process.cwd(), 'tools')
  if (!existsSync(toolsRoot)) return []

  return readdirSync(toolsRoot, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => {
      const dir = resolve(toolsRoot, entry.name)
      const skillPath = resolve(dir, 'SKILL.md')
      const info: Record<string, unknown> = {
        toolId: entry.name,
        hasMcpTools: pluginRegistrars.has(entry.name)
      }

      if (existsSync(skillPath)) {
        const raw = readFileSync(skillPath, 'utf8').replace(/\r\n/g, '\n')
        const fm = /^---\n([\s\S]*?)\n---/.exec(raw)
        if (fm) {
          for (const line of fm[1].split('\n')) {
            const idx = line.indexOf(':')
            if (idx === -1) continue
            const k = line.slice(0, idx).trim()
            const v = line.slice(idx + 1).trim().replace(/^["']|["']$/g, '')
            if (['name', 'route', 'api_base', 'summary'].includes(k)) {
              info[k] = v
            }
          }
        }
      }

      return info
    })
    .sort((a, b) => String(a.toolId).localeCompare(String(b.toolId)))
}

export function createWorkbenchMcpServer(): McpServer {
  const server = new McpServer({
    name: 'personal-workbench',
    version: '1.0.0'
  })

  server.registerTool(
    'workbench_list_tools',
    {
      title: '列出工作台已安装工具',
      description: '返回当前 Personal Workbench 中所有已安装的插件工具清单及其是否提供 MCP 能力。'
    },
    async () => {
      const tools = readInstalledToolSummaries()
      return {
        content: [
          {
            type: 'text',
            text: JSON.stringify({
              toolCount: tools.length,
              mcpPlugins: listRegisteredMcpPlugins(),
              tools
            }, null, 2)
          }
        ]
      }
    }
  )

  for (const toolId of listRegisteredMcpPlugins()) {
    const register = pluginRegistrars.get(toolId)
    if (register) {
      register(server)
    }
  }

  return server
}
