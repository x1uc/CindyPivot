import type { ToolManifest } from '~/types/tool'

const manifestModules = import.meta.glob<{ default: ToolManifest }>(
  '../../tools/*/tool.manifest.ts',
  { eager: true }
)

export const DISCOVERED_TOOLS: ToolManifest[] = Object.values(manifestModules)
  .map((mod) => mod.default)
  .filter((item): item is ToolManifest => Boolean(item && item.id && item.route))
  .sort((a, b) => a.order - b.order || a.id.localeCompare(b.id))
