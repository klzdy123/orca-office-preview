import { readMindMap, renderMindMap } from './mindmap'
import { routeBytes, type PreviewRoute } from './sniff'

type Mounted = {
  destroy(): void
  update(next: { theme?: 'light' | 'dark' }): void
}

type Engine = {
  mount(
    element: HTMLElement,
    options: {
      src: ArrayBuffer
      name: string
      editable: false
      allowEdit: false
      allowSave: false
      allowDownload: false
      fileMenu: false
      allowOpen: false
      worker: false
      toolbar: false
      theme: 'light' | 'dark'
      onError: (error: Error) => void
    }
  ): Mounted
}

const style = document.createElement('style')
style.textContent = `
  html, body { height: 100%; }
  body {
    margin: 0;
    display: flex;
    flex-direction: column;
    background: var(--orca-background);
    color: var(--orca-foreground);
    font: 13px/1.4 var(--orca-font-family, ui-sans-serif, sans-serif);
  }
  #banner {
    padding: 8px 12px;
    border-bottom: 1px solid color-mix(in srgb, var(--orca-foreground) 18%, transparent);
  }
  #view { flex: 1; min-height: 0; overflow: auto; position: relative; }
  #fallback { margin: 0; padding: 16px 12px; white-space: pre-wrap; }
  .mxgraph { width: 100%; min-height: 100%; background: #fff; }
  .mind-bar { display: flex; gap: 8px; padding: 8px 12px; }
  .mind-bar button { border: 1px solid #ccc; background: #fff; border-radius: 6px; padding: 4px 8px; }
  .mind-bar button.is-current { border-color: #1a73e8; color: #1a73e8; }
  .mind-stage { padding: 24px; }
  .mind-row { display: flex; align-items: center; gap: 28px; }
  .mind-children { display: flex; flex-direction: column; gap: 10px; border-left: 1px solid #bbb; padding-left: 28px; }
  .mind-node { max-width: 240px; padding: 6px 10px; border: 1px solid #888; border-radius: 8px; background: #fff; color: #111; white-space: pre-wrap; }
  .mind-root { background: #e8f0fe; border-color: #1a73e8; font-weight: 600; }
`
document.head.append(style)

const banner = document.createElement('div')
banner.id = 'banner'
const view = document.createElement('div')
view.id = 'view'
const fallback = document.createElement('p')
fallback.id = 'fallback'
fallback.hidden = true
document.body.append(banner, view, fallback)

const engineReady = loadEngine()
type OpenDoc = { mode: 'text'; text: string } | { mode: 'bytes'; bytes: ArrayBuffer }
const session = await orca.document.session<OpenDoc>({
  decode: (content) =>
    content.kind === 'text' ? { mode: 'text', text: content.text } : { mode: 'bytes', bytes: content.bytes },
  encode: (doc) => (doc.mode === 'text' ? { kind: 'text', text: doc.text } : { kind: 'bytes', bytes: doc.bytes })
})
const fileType = (await orca.document.get()).fileType ?? ''
let mounted: Mounted | null = null
let drawioViewerReady: Promise<void> | null = null

function theme(): 'light' | 'dark' {
  return document.documentElement.classList.contains('dark') ? 'dark' : 'light'
}

function showMessage(title: string, detail: string) {
  mounted?.destroy()
  mounted = null
  banner.textContent = title
  view.hidden = true
  fallback.hidden = false
  fallback.textContent = detail
}

async function show(doc: OpenDoc) {
  const kind = fileType.replace(/^\./, '').toLowerCase()
  if (doc.mode === 'text') {
    if (kind === 'mm') {
      await showMind(new TextEncoder().encode(doc.text))
      return
    }
    await showDrawio(doc.text)
    return
  }
  if (kind === 'xmind') {
    await showMind(new Uint8Array(doc.bytes))
    return
  }
  const bytes = doc.bytes
  let route: PreviewRoute
  try {
    route = routeBytes(new Uint8Array(bytes), fileType)
  } catch (error) {
    showMessage('打不开', error instanceof Error ? error.message : '预览没有开始')
    return
  }
  if (!route.ok) {
    showMessage('打不开', route.message)
    return
  }
  try {
    await engineReady
  } catch (error) {
    showMessage('打不开', error instanceof Error ? error.message : '预览组件没有载入')
    return
  }
  const engine = (globalThis as { OfficeEngine?: Engine }).OfficeEngine
  if (!engine) {
    showMessage('打不开', '预览组件没有载入。')
    return
  }
  mounted?.destroy()
  view.replaceChildren()
  view.hidden = false
  fallback.hidden = true
  banner.textContent = `只读 · ${route.label}`
  const copy = bytes.slice(0)
  try {
    mounted = engine.mount(view, {
      src: copy,
      name: route.name,
      editable: false,
      allowEdit: false,
      allowSave: false,
      allowDownload: false,
      fileMenu: false,
      allowOpen: false,
      worker: false,
      toolbar: false,
      theme: theme(),
      onError: (error) => {
        fallback.hidden = false
        fallback.textContent = `这一页没有排出来：${error.message}`
      }
    })
  } catch (error) {
    showMessage('打不开', error instanceof Error ? error.message : '预览没有开始')
  }
}

orca.on('theme', ({ colorScheme }) => mounted?.update({ theme: colorScheme }))
session.onReplace((bytes) => {
  void show(bytes)
})
await show(session.value)

async function showDrawio(xml: string) {
  mounted?.destroy()
  mounted = null
  view.hidden = false
  fallback.hidden = true
  banner.textContent = '只读 · 绘图'
  view.replaceChildren()
  try {
    await renderDrawio(view, xml)
  } catch (error) {
    showMessage('打不开', error instanceof Error ? error.message : '这张图没有排出来')
  }
}

async function showMind(bytes: Uint8Array) {
  mounted?.destroy()
  mounted = null
  try {
    const sheets = await readMindMap(bytes, fileType)
    if (sheets.length === 0) throw new Error('这张脑图是空的。')
    view.hidden = false
    fallback.hidden = true
    banner.textContent = '只读 · 脑图'
    renderMindMap(view, sheets)
  } catch (error) {
    showMessage('打不开', error instanceof Error ? error.message : '这张脑图没有排出来')
  }
}

async function renderDrawio(host: HTMLElement, xml: string) {
  xml = xml.replace(/^\uFEFF/, '')
  if (!xml.includes('<mxfile') && !xml.includes('<mxGraphModel')) {
    throw new Error('这不是 draw.io 图。')
  }
  await loadDrawioViewer()
  const viewer = (globalThis as { GraphViewer?: { processElements: () => void } }).GraphViewer
  if (!viewer) throw new Error('图形组件没有载入')
  host.replaceChildren()
  const node = document.createElement('div')
  node.className = 'mxgraph'
  node.setAttribute(
    'data-mxgraph',
    JSON.stringify({
      highlight: '#1a73e8',
      nav: true,
      resize: true,
      toolbar: 'zoom',
      'auto-fit': true,
      xml
    })
  )
  host.append(node)
  viewer.processElements()
}

function loadDrawioViewer(): Promise<void> {
  if ((globalThis as { GraphViewer?: unknown }).GraphViewer) return Promise.resolve()
  if (drawioViewerReady) return drawioViewerReady
  const asset = new URL('../vendor/', import.meta.url).href.replace(/\/$/, '')
  const globals = globalThis as Record<string, unknown>
  globals.DRAWIO_BASE_URL = asset
  globals.PROXY_URL = asset
  globals.STYLE_PATH = asset
  globals.SHAPES_PATH = asset
  globals.STENCIL_PATH = asset
  globals.DRAW_MATH_URL = asset
  globals.GRAPH_IMAGE_PATH = asset
  globals.mxImageBasePath = `${asset}/`
  globals.mxBasePath = `${asset}/`
  globals.mxLoadStylesheets = false
  drawioViewerReady = new Promise((resolve, reject) => {
    const script = document.createElement('script')
    script.src = new URL('../vendor/drawio-viewer.js', import.meta.url).href
    script.onload = () => resolve()
    script.onerror = () => reject(new Error('图形组件没有载入'))
    document.head.append(script)
  })
  return drawioViewerReady
}

function loadEngine(): Promise<void> {
  if ((globalThis as { OfficeEngine?: Engine }).OfficeEngine) return Promise.resolve()
  return new Promise((resolve, reject) => {
    const script = document.createElement('script')
    script.src = new URL('../vendor/office-engine.embed.js', import.meta.url).href
    script.onload = () => resolve()
    script.onerror = () => reject(new Error('预览组件没有载入'))
    document.head.append(script)
  })
}
