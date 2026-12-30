/** Turns XMind and FreeMind bytes into a title tree. */

import { readZipEntry } from './zip'

export type MindNode = { title: string; children: MindNode[] }
export type MindSheet = { title: string; root: MindNode }

export function renderMindMap(host: HTMLElement, sheets: MindSheet[]) {
  host.replaceChildren()
  const bar = document.createElement('div')
  bar.className = 'mind-bar'
  const stage = document.createElement('div')
  stage.className = 'mind-stage'
  let current = 0
  const paint = () => {
    stage.replaceChildren(branch(sheets[current].root, true))
    for (const button of bar.querySelectorAll('button')) {
      button.classList.toggle('is-current', Number(button.dataset.index) === current)
    }
  }
  if (sheets.length > 1) {
    sheets.forEach((sheet, index) => {
      const button = document.createElement('button')
      button.type = 'button'
      button.dataset.index = String(index)
      button.textContent = sheet.title
      button.addEventListener('click', () => {
        current = index
        paint()
      })
      bar.append(button)
    })
    host.append(bar)
  }
  host.append(stage)
  paint()
}

function branch(node: MindNode, root: boolean): HTMLElement {
  const row = document.createElement('div')
  row.className = 'mind-row'
  const label = document.createElement('div')
  label.className = root ? 'mind-node mind-root' : 'mind-node'
  label.textContent = node.title
  row.append(label)
  if (node.children.length > 0) {
    const column = document.createElement('div')
    column.className = 'mind-children'
    for (const child of node.children) column.append(branch(child, false))
    row.append(column)
  }
  return row
}

export async function readMindMap(bytes: Uint8Array, fileType: string): Promise<MindSheet[]> {
  const suffix = fileType.replace(/^\./, '').toLowerCase()
  if (suffix === 'mm') return [freemindSheet(new TextDecoder().decode(bytes))]
  const json = await readZipEntry(bytes, 'content.json')
  if (json) return xmindJson(new TextDecoder().decode(json))
  const xml = await readZipEntry(bytes, 'content.xml')
  if (xml) return xmindXml(new TextDecoder().decode(xml))
  throw new Error('这个脑图里没有 content.json 或 content.xml。')
}

function xmindJson(text: string): MindSheet[] {
  const sheets = JSON.parse(text) as unknown
  const list = Array.isArray(sheets) ? sheets : [sheets]
  return list.flatMap((sheet) => {
    if (!sheet || typeof sheet !== 'object') return []
    const record = sheet as { title?: unknown; rootTopic?: unknown }
    const root = topicNode(record.rootTopic)
    if (!root) return []
    return [{ title: textValue(record.title) || root.title, root }]
  })
}

function topicNode(value: unknown): MindNode | null {
  if (!value || typeof value !== 'object') return null
  const topic = value as { title?: unknown; children?: { attached?: unknown } }
  const attached = Array.isArray(topic.children?.attached) ? topic.children.attached : []
  return {
    title: textValue(topic.title) || '未命名',
    children: attached.flatMap((child) => {
      const node = topicNode(child)
      return node ? [node] : []
    })
  }
}

function textValue(value: unknown): string {
  return typeof value === 'string' ? value.trim() : ''
}

function xmindXml(xml: string): MindSheet[] {
  const sheets: MindSheet[] = []
  for (const sheet of blocks(xml, 'sheet')) {
    const topic = blocks(sheet, 'topic')[0]
    if (!topic) continue
    const root = xmlTopic(topic)
    const title = firstText(sheet, 'title')
    sheets.push({ title: title || root.title, root })
  }
  if (sheets.length === 0) throw new Error('content.xml 里没有主题。')
  return sheets
}

function xmlTopic(block: string): MindNode {
  const inner = innerXml(block)
  const title = firstText(inner, 'title') || '未命名'
  const children = blocks(inner, 'topic').map(xmlTopic)
  return { title, children }
}

function freemindSheet(xml: string): MindSheet {
  const node = blocks(xml, 'node').map(mmNode)[0]
  if (!node) throw new Error('这个 .mm 里没有节点。')
  return { title: node.title, root: node }
}

function mmNode(block: string): MindNode {
  const open = /^<node\b([^>]*?)\/?>/i.exec(block)
  const attrs = attributes(open?.[1] ?? '')
  const children = block.endsWith('/>') ? [] : blocks(innerXml(block), 'node').map(mmNode)
  return { title: attrs.TEXT || attrs.text || '未命名', children }
}

function blocks(xml: string, tag: string): string[] {
  const found: string[] = []
  const open = new RegExp(`<${tag}\\b[^>]*>`, 'gi')
  let from = 0
  while (from < xml.length) {
    open.lastIndex = from
    const match = open.exec(xml)
    if (!match) break
    const start = match.index
    if (match[0].endsWith('/>')) {
      found.push(match[0])
      from = start + match[0].length
      continue
    }
    const closeAt = findClose(xml, tag, start + match[0].length)
    if (closeAt < 0) break
    found.push(xml.slice(start, closeAt))
    from = closeAt
  }
  return found
}

function findClose(xml: string, tag: string, from: number): number {
  const token = new RegExp(`<(/?)${tag}\\b[^>]*>`, 'gi')
  token.lastIndex = from
  let depth = 1
  for (const match of xml.matchAll(token)) {
    if (match[0].endsWith('/>')) continue
    depth += match[1] ? -1 : 1
    if (depth === 0) return (match.index ?? 0) + match[0].length
  }
  return -1
}

function innerXml(block: string): string {
  const openEnd = block.indexOf('>') + 1
  const close = block.lastIndexOf('</')
  return close > openEnd ? block.slice(openEnd, close) : ''
}

function firstText(xml: string, tag: string): string {
  const match = new RegExp(`<${tag}\\b[^>]*>([\\s\\S]*?)</${tag}>`, 'i').exec(xml)
  return match ? decode(match[1].replace(/<[^>]+>/g, '')).trim() : ''
}

function attributes(source: string): Record<string, string> {
  const attrs: Record<string, string> = {}
  for (const match of source.matchAll(/([\w:-]+)="([^"]*)"/g)) attrs[match[1]] = decode(match[2])
  return attrs
}

function decode(value: string): string {
  return value
    .replaceAll('&lt;', '<')
    .replaceAll('&gt;', '>')
    .replaceAll('&quot;', '"')
    .replaceAll('&apos;', "'")
    .replaceAll('&amp;', '&')
}
