/** Reads labels out of a draw.io model. The picture itself is drawn by vendor/drawio-viewer.js. */

export type DrawShape = {
  id: string
  parent: string
  vertex: boolean
  text: string
  x: number
  y: number
  w: number
  h: number
  fill: string
  stroke: string
  rounded: boolean
  source: string
  target: string
}

export async function drawioPages(bytes: Uint8Array): Promise<DrawShape[][]> {
  const text = new TextDecoder().decode(bytes).replace(/^\uFEFF/, '')
  const models = await modelXmls(text)
  return models.map(parseModel).filter((page) => page.length > 0)
}

export function parseModel(xml: string): DrawShape[] {
  const shapes: DrawShape[] = []
  const pattern = /<mxCell\b([^>]*?)(?:\/>|>([\s\S]*?)<\/mxCell>)/g
  for (const match of xml.matchAll(pattern)) {
    const attrs = attributes(match[1] ?? '')
    if (!attrs.id || attrs.id === '0' || attrs.id === '1') continue
    const geometry = attributes((match[2] ?? '').match(/<mxGeometry\b([^>]*?)\/?>/)?.[1] ?? '')
    const style = styleMap(attrs.style ?? '')
    shapes.push({
      id: attrs.id,
      parent: attrs.parent ?? '',
      vertex: attrs.vertex === '1',
      text: plainText(attrs.value ?? ''),
      x: numberAttr(geometry.x),
      y: numberAttr(geometry.y),
      w: numberAttr(geometry.width),
      h: numberAttr(geometry.height),
      fill: style.fillColor || '#ffffff',
      stroke: style.strokeColor || '#666666',
      rounded: style.rounded === '1',
      source: attrs.source ?? '',
      target: attrs.target ?? ''
    })
  }
  return shapes
}

export function place(shapes: DrawShape[]): Array<DrawShape & { ax: number; ay: number }> {
  const byId = new Map(shapes.map((shape) => [shape.id, shape]))
  const memo = new Map<string, { x: number; y: number }>()
  function absolute(id: string, stack: Set<string>): { x: number; y: number } {
    const cached = memo.get(id)
    if (cached) return cached
    const shape = byId.get(id)
    if (!shape || stack.has(id)) return { x: 0, y: 0 }
    stack.add(id)
    const parent =
      shape.parent && shape.parent !== '0' && shape.parent !== '1'
        ? absolute(shape.parent, stack)
        : { x: 0, y: 0 }
    const pos = { x: parent.x + shape.x, y: parent.y + shape.y }
    memo.set(id, pos)
    return pos
  }
  return shapes.map((shape) => {
    const pos = absolute(shape.id, new Set())
    return { ...shape, ax: pos.x, ay: pos.y }
  })
}

async function modelXmls(text: string): Promise<string[]> {
  if (!text.includes('<mxfile')) return text.includes('<mxGraphModel') ? [text] : []
  const diagrams = [...text.matchAll(/<diagram\b[^>]*>([\s\S]*?)<\/diagram>/g)]
  if (diagrams.length === 0) return text.includes('<mxGraphModel') ? [text] : []
  const models: string[] = []
  for (const diagram of diagrams) {
    const inner = diagram[1].trim()
    if (inner.startsWith('<')) {
      models.push(inner)
      continue
    }
    models.push(await inflateDiagram(inner))
  }
  return models.filter((model) => model.includes('<mxGraphModel') || model.includes('<mxCell'))
}

async function inflateDiagram(payload: string): Promise<string> {
  const raw = base64(payload)
  const stream = new Blob([raw]).stream().pipeThrough(new DecompressionStream('deflate-raw'))
  return new TextDecoder().decode(await new Response(stream).arrayBuffer())
}

function base64(value: string): Uint8Array {
  const binary = atob(value.replace(/\s/g, ''))
  const bytes = new Uint8Array(binary.length)
  for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index)
  return bytes
}

function attributes(source: string): Record<string, string> {
  const attrs: Record<string, string> = {}
  for (const match of source.matchAll(/([\w:-]+)="([^"]*)"/g)) attrs[match[1]] = match[2]
  return attrs
}

function styleMap(style: string): Record<string, string> {
  const map: Record<string, string> = {}
  for (const part of style.split(';')) {
    const eq = part.indexOf('=')
    if (eq > 0) map[part.slice(0, eq)] = part.slice(eq + 1)
  }
  return map
}

function numberAttr(value: string | undefined): number {
  const number = Number(value)
  return Number.isFinite(number) ? number : 0
}

function plainText(value: string): string {
  return value
    .replaceAll('&lt;', '<')
    .replaceAll('&gt;', '>')
    .replaceAll('&quot;', '"')
    .replaceAll('&#39;', "'")
    .replaceAll('&amp;', '&')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .trim()
}
