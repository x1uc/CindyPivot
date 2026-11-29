import type { ToolManifest } from '../../app/types/tool'

const manifest: ToolManifest = {
  id: 'feed',
  name: '时间线',
  summary: '个人想法、多媒体博文流',
  route: '/tools/feed',
  order: 1,
  avatar: {
    bg: '#1D9BF0',
    fg: '#FFFFFF',
    icon: [
      { tag: 'path', attrs: { d: 'M4 6h16' } },
      { tag: 'path', attrs: { d: 'M4 12h10' } },
      { tag: 'path', attrs: { d: 'M4 18h14' } },
      { tag: 'rect', attrs: { x: 17.5, y: 10.5, width: 3, height: 3, fill: 'currentColor', stroke: 'none' } }
    ]
  }
}

export default manifest
