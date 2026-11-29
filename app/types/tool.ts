export interface SvgPrimitive {
  tag: 'path' | 'rect' | 'circle' | 'line' | 'polyline'
  attrs: Record<string, string | number>
}

export interface ToolManifest {
  id: string
  name: string
  summary: string
  route: string
  order: number
  /** Optional Nuxt useState<boolean> key to show a live indicator dot on the rail avatar */
  liveStateKey?: string
  avatar: {
    bg: string
    fg: string
    imageUrl?: string
    monogram?: string
    icon?: SvgPrimitive[]
  }
}
