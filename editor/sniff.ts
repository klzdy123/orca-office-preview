/** Routes WPS suffix bytes to the Office structure actually inside them. */

const OLE = [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]
const END = 0xfffffffe
const MARK = 0xfffffffc
const MAX_SECTORS = 4096
const MAX_ZIP_ENTRIES = 4000
const MAX_CENTRAL = 8 * 1024 * 1024

export type PreviewKind = 'doc' | 'xls' | 'ppt' | 'docx' | 'xlsx' | 'pptx' | 'drawio'

export type PreviewRoute =
  | { ok: true; name: string; kind: PreviewKind; label: string }
  | { ok: false; message: string }

const LABEL: Record<PreviewKind, string> = {
  doc: 'WPS 文字，结构与 Word 97–2003 相同',
  xls: 'WPS 表格，结构与 Excel 97–2003 相同',
  ppt: 'WPS 演示，结构与 PowerPoint 97–2003 相同',
  docx: 'WPS 文字，结构是 Office Open XML',
  xlsx: 'WPS 表格，结构是 Office Open XML',
  pptx: 'WPS 演示，结构是 Office Open XML',
  drawio: 'draw.io 图'
}

const FILE_NAME: Record<PreviewKind, string> = {
  doc: 'preview.doc',
  xls: 'preview.xls',
  ppt: 'preview.ppt',
  docx: 'preview.docx',
  xlsx: 'preview.xlsx',
  pptx: 'preview.pptx',
  drawio: 'preview.drawio'
}

const UNREADABLE =
  '没有找到文字、表格或演示的文档结构。加密文件，以及不是 WPS 2005 之后那种与 Office 二进制或 OOXML 相同的文件，这里不会当成已经打开。'

export function routeBytes(bytes: Uint8Array, fileType = ''): PreviewRoute {
  try {
    if (looksDrawio(bytes)) return done('drawio', fileType)
    if (isOle(bytes)) return fromKinds(oleKinds(bytes), fileType, true)
    if (isZip(bytes)) return fromKinds(zipKinds(bytes), fileType, false)
  } catch {
    return { ok: false, message: '文件结构不完整，预览停在这里，没有继续猜内容。' }
  }
  return { ok: false, message: UNREADABLE }
}

function looksDrawio(bytes: Uint8Array): boolean {
  const sample = new TextDecoder().decode(bytes.subarray(0, Math.min(bytes.byteLength, 4096)))
  return sample.includes('<mxfile') || sample.includes('<mxGraphModel')
}

function fromKinds(kinds: PreviewKind[] | 'encrypted', fileType: string, ole: boolean): PreviewRoute {
  if (kinds === 'encrypted') {
    return { ok: false, message: '文件带有加密标记。这个预览不询问密码，也不解密。' }
  }
  const kind = pick(kinds, fileType)
  if (!kind) {
    const suffix = fileType.replace(/^\./, '').toLowerCase()
    if (ole && (suffix === 'wps' || suffix === 'wpt')) {
      return {
        ok: false,
        message:
          '这个 .wps 里没有 Word 文档流。它可能是微软 Works 的同名格式，或更早的金山私有包，这里不把它显示成正文。'
      }
    }
    return { ok: false, message: UNREADABLE }
  }
  return done(kind, fileType)
}

function done(kind: PreviewKind, fileType: string): PreviewRoute {
  return { ok: true, kind, name: FILE_NAME[kind], label: labelFor(kind, fileType) }
}

function labelFor(kind: PreviewKind, fileType: string): string {
  const suffix = fileType.replace(/^\./, '').toLowerCase()
  const microsoft: Record<string, string> = {
    doc: 'Word 97–2003 文档',
    docx: 'Word 文档',
    docm: 'Word 文档，宏不执行',
    xls: 'Excel 97–2003 工作簿',
    xlsx: 'Excel 工作簿',
    xlsm: 'Excel 工作簿，宏不执行',
    ppt: 'PowerPoint 97–2003 演示文稿',
    pptx: 'PowerPoint 演示文稿',
    pptm: 'PowerPoint 演示文稿，宏不执行'
  }
  return microsoft[suffix] ?? LABEL[kind]
}

function pick(kinds: PreviewKind[], fileType: string): PreviewKind | null {
  if (kinds.length === 0) return null
  const suffix = fileType.replace(/^\./, '').toLowerCase()
  const family =
    suffix === 'et' || suffix === 'ett' || suffix === 'xls' || suffix === 'xlsx' || suffix === 'xlsm'
      ? ['xlsx', 'xls']
      : suffix === 'dps' || suffix === 'dpt' || suffix === 'ppt' || suffix === 'pptx' || suffix === 'pptm'
        ? ['pptx', 'ppt']
        : suffix === 'wps' || suffix === 'wpt' || suffix === 'doc' || suffix === 'docx' || suffix === 'docm'
          ? ['docx', 'doc']
          : []
  for (const wanted of family) {
    if (kinds.includes(wanted as PreviewKind)) return wanted as PreviewKind
  }
  return kinds[0]
}

function isOle(bytes: Uint8Array): boolean {
  return OLE.every((byte, index) => bytes[index] === byte)
}

function isZip(bytes: Uint8Array): boolean {
  return bytes[0] === 0x50 && bytes[1] === 0x4b && (bytes[2] === 0x03 || bytes[2] === 0x05 || bytes[2] === 0x07)
}

function oleKinds(bytes: Uint8Array): PreviewKind[] | 'encrypted' {
  const names = oleNames(bytes).map((name) => name.toLowerCase())
  if (names.some((name) => name === 'encryptioninfo' || name === 'encryptedpackage')) return 'encrypted'
  const kinds: PreviewKind[] = []
  if (names.includes('worddocument')) kinds.push('doc')
  if (names.includes('workbook') || names.includes('book')) kinds.push('xls')
  if (names.includes('powerpoint document')) kinds.push('ppt')
  return kinds
}

function zipKinds(bytes: Uint8Array): PreviewKind[] | 'encrypted' {
  const names = zipNames(bytes).map((name) => name.toLowerCase())
  if (names.some((name) => name === 'encryptioninfo' || name.endsWith('/encryptioninfo'))) return 'encrypted'
  const kinds: PreviewKind[] = []
  if (names.includes('word/document.xml')) kinds.push('docx')
  if (names.includes('xl/workbook.xml')) kinds.push('xlsx')
  if (names.includes('ppt/presentation.xml')) kinds.push('pptx')
  return kinds
}

function oleNames(bytes: Uint8Array): string[] {
  if (bytes.byteLength < 512) return []
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const shift = view.getUint16(0x1e, true)
  if (shift !== 9 && shift !== 12) return []
  const sectorSize = 1 << shift
  // MS-CFB: 0x28 is unused on v3. FAT count is 0x2C, first directory sector is 0x30.
  const numFat = view.getUint32(0x2c, true)
  if (numFat === 0 || numFat > MAX_SECTORS) return []
  const fat = readFat(bytes, difat(view, bytes, sectorSize, numFat), sectorSize)
  const directory = chain(bytes, fat, view.getUint32(0x30, true), sectorSize)
  const names: string[] = []
  const dir = new DataView(directory.buffer, directory.byteOffset, directory.byteLength)
  for (let offset = 0; offset + 128 <= directory.byteLength; offset += 128) {
    const type = dir.getUint8(offset + 66)
    if (type === 0) continue
    const length = dir.getUint16(offset + 64, true)
    if (length < 2 || length > 64 || length % 2 !== 0) continue
    let name = ''
    for (let index = 0; index < length - 2; index += 2) {
      name += String.fromCharCode(dir.getUint16(offset + index, true))
    }
    names.push(name)
  }
  return names
}

function difat(view: DataView, bytes: Uint8Array, sectorSize: number, numFat: number): number[] {
  const list: number[] = []
  for (let index = 0; index < 109 && list.length < numFat; index += 1) {
    const sector = view.getUint32(0x4c + index * 4, true)
    if (sector >= MARK) break
    list.push(sector)
  }
  let next = view.getUint32(0x40, true)
  const perSector = sectorSize / 4 - 1
  for (let guard = 0; next < MARK && list.length < numFat && guard < MAX_SECTORS; guard += 1) {
    const offset = 512 + next * sectorSize
    if (offset + sectorSize > bytes.byteLength) break
    const sector = new DataView(bytes.buffer, bytes.byteOffset + offset, sectorSize)
    for (let index = 0; index < perSector && list.length < numFat; index += 1) {
      const fatSector = sector.getUint32(index * 4, true)
      if (fatSector >= MARK) break
      list.push(fatSector)
    }
    next = sector.getUint32(perSector * 4, true)
  }
  return list
}

function readFat(bytes: Uint8Array, sectors: number[], sectorSize: number): Uint32Array {
  const perSector = sectorSize / 4
  const fat = new Uint32Array(sectors.length * perSector)
  sectors.forEach((sector, index) => {
    const offset = 512 + sector * sectorSize
    if (offset + sectorSize > bytes.byteLength) return
    const view = new DataView(bytes.buffer, bytes.byteOffset + offset, sectorSize)
    for (let entry = 0; entry < perSector; entry += 1) {
      fat[index * perSector + entry] = view.getUint32(entry * 4, true)
    }
  })
  return fat
}

function chain(bytes: Uint8Array, fat: Uint32Array, start: number, sectorSize: number): Uint8Array {
  const parts: Uint8Array[] = []
  const seen = new Set<number>()
  let sector = start
  while (sector < MARK && !seen.has(sector) && seen.size < MAX_SECTORS) {
    seen.add(sector)
    const offset = 512 + sector * sectorSize
    if (offset + sectorSize > bytes.byteLength) break
    parts.push(bytes.subarray(offset, offset + sectorSize))
    sector = fat[sector] ?? END
  }
  const out = new Uint8Array(parts.reduce((sum, part) => sum + part.byteLength, 0))
  let offset = 0
  for (const part of parts) {
    out.set(part, offset)
    offset += part.byteLength
  }
  return out
}

function zipNames(bytes: Uint8Array): string[] {
  const eocd = findEocd(bytes)
  if (eocd < 0 || eocd + 22 > bytes.byteLength) return []
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const count = view.getUint16(eocd + 10, true)
  const size = view.getUint32(eocd + 12, true)
  const offset = view.getUint32(eocd + 16, true)
  if (count > MAX_ZIP_ENTRIES || size > MAX_CENTRAL || offset === 0xffffffff || size === 0xffffffff) {
    throw new Error('zip too large')
  }
  if (offset + size > bytes.byteLength) return []
  const names: string[] = []
  let cursor = offset
  const end = offset + size
  const decoder = new TextDecoder()
  while (cursor + 46 <= end && names.length < count) {
    if (view.getUint32(cursor, true) !== 0x02014b50) break
    const nameLength = view.getUint16(cursor + 28, true)
    const extra = view.getUint16(cursor + 30, true)
    const comment = view.getUint16(cursor + 32, true)
    const nameAt = cursor + 46
    if (nameAt + nameLength > bytes.byteLength) break
    names.push(decoder.decode(bytes.subarray(nameAt, nameAt + nameLength)).replaceAll('\\', '/'))
    cursor = nameAt + nameLength + extra + comment
  }
  return names
}

function findEocd(bytes: Uint8Array): number {
  const stop = Math.max(0, bytes.byteLength - 22 - 65535)
  for (let index = bytes.byteLength - 22; index >= stop; index -= 1) {
    if (
      bytes[index] === 0x50 &&
      bytes[index + 1] === 0x4b &&
      bytes[index + 2] === 0x05 &&
      bytes[index + 3] === 0x06
    ) {
      return index
    }
  }
  return -1
}
