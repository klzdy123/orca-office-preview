import { assert, test } from 'orca/testing'
import { routeBytes } from './sniff'

test('routes an OLE Word stream in a .wps to the Word binary preview', () => {
  const route = routeBytes(compoundFile('WordDocument'), 'wps')
  assert.equal(route.ok, true)
  if (route.ok) assert.equal(route.name, 'preview.doc')
})

test('routes Workbook and PowerPoint streams by the WPS suffix', () => {
  const sheet = routeBytes(compoundFile('Workbook'), 'et')
  const slides = routeBytes(compoundFile('PowerPoint Document'), 'dps')
  assert.equal(sheet.ok && sheet.name, 'preview.xls')
  assert.equal(slides.ok && slides.name, 'preview.ppt')
})

test('routes OOXML packages saved under WPS suffixes', () => {
  const writer = routeBytes(storedZip({ 'word/document.xml': '<w/>' }), 'wpt')
  const sheet = routeBytes(storedZip({ 'xl/workbook.xml': '<x/>' }), 'ett')
  const slides = routeBytes(storedZip({ 'ppt/presentation.xml': '<p/>' }), 'dpt')
  if (!writer.ok || !sheet.ok || !slides.ok) throw new Error('expected the packages to route')
  assert.equal(writer.name, 'preview.docx')
  assert.equal(sheet.name, 'preview.xlsx')
  assert.equal(slides.name, 'preview.pptx')
})

test('routes Word, Excel and PowerPoint suffixes to their own preview', () => {
  const docx = routeBytes(storedZip({ 'word/document.xml': '<w/>' }), 'docx')
  const xlsx = routeBytes(storedZip({ 'xl/workbook.xml': '<x/>' }), 'xlsx')
  const pptx = routeBytes(storedZip({ 'ppt/presentation.xml': '<p/>' }), 'pptx')
  const xls = routeBytes(compoundFile('Workbook'), 'xls')
  const ppt = routeBytes(compoundFile('PowerPoint Document'), 'ppt')
  if (!docx.ok || !xlsx.ok || !pptx.ok || !xls.ok || !ppt.ok) throw new Error('expected Office routes')
  assert.equal(docx.name, 'preview.docx')
  assert.equal(docx.label, 'Word 文档')
  assert.equal(xlsx.label, 'Excel 工作簿')
  assert.equal(pptx.label, 'PowerPoint 演示文稿')
  assert.equal(xls.name, 'preview.xls')
  assert.equal(ppt.name, 'preview.ppt')
})

test('routes a Word binary .doc and a draw.io file', () => {
  const doc = routeBytes(compoundFile('WordDocument'), 'doc')
  const drawing = routeBytes(new TextEncoder().encode('<mxfile><diagram id="1"/></mxfile>'), 'drawio')
  if (!doc.ok || !drawing.ok) throw new Error('expected doc and drawio')
  assert.equal(doc.name, 'preview.doc')
  assert.equal(doc.label, 'Word 97–2003 文档')
  assert.equal(drawing.kind, 'drawio')
})

test('stops on encryption, Works-like .wps, and unknown bytes', () => {
  const encrypted = routeBytes(compoundFile('EncryptedPackage'), 'wps')
  const works = routeBytes(compoundFile('CONTENTS'), 'wps')
  const unknown = routeBytes(new Uint8Array([1, 2, 3, 4]), 'et')
  assert.equal(encrypted.ok, false)
  assert.equal(works.ok, false)
  assert.equal(unknown.ok, false)
  if (!encrypted.ok) assert.equal(encrypted.message.includes('加密'), true)
  if (!works.ok) assert.equal(works.message.includes('Works'), true)
})

function compoundFile(streamName: string): Uint8Array {
  const header = new Uint8Array(512)
  const view = new DataView(header.buffer)
  header.set([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1])
  view.setUint16(0x18, 0x003e, true)
  view.setUint16(0x1a, 3, true)
  view.setUint16(0x1c, 0xfffe, true)
  view.setUint16(0x1e, 9, true)
  view.setUint16(0x20, 6, true)
  view.setUint32(0x2c, 1, true)
  view.setUint32(0x30, 1, true)
  view.setUint32(0x38, 4096, true)
  view.setUint32(0x3c, 0xfffffffe, true)
  view.setUint32(0x44, 0xfffffffe, true)
  view.setUint32(0x4c, 0, true)

  const fat = new Uint8Array(512)
  fat.fill(0xff)
  const fatView = new DataView(fat.buffer)
  fatView.setUint32(0, 0xfffffffd, true)
  fatView.setUint32(4, 0xfffffffe, true)

  const directory = new Uint8Array(512)
  writeEntry(directory, 0, 'Root Entry', 5, 1)
  writeEntry(directory, 1, streamName, 2, 0xffffffff)
  return concat(header, fat, directory)
}

function writeEntry(directory: Uint8Array, index: number, name: string, type: number, child: number) {
  const offset = index * 128
  const view = new DataView(directory.buffer)
  for (let i = 0; i <= name.length; i += 1) {
    view.setUint16(offset + i * 2, i === name.length ? 0 : name.charCodeAt(i), true)
  }
  view.setUint16(offset + 64, (name.length + 1) * 2, true)
  view.setUint8(offset + 66, type)
  view.setUint32(offset + 68, 0xffffffff, true)
  view.setUint32(offset + 72, 0xffffffff, true)
  view.setUint32(offset + 76, child, true)
  view.setUint32(offset + 116, 0xfffffffe, true)
}

function storedZip(files: Record<string, string>): Uint8Array {
  const encoder = new TextEncoder()
  const locals: Uint8Array[] = []
  const centrals: Uint8Array[] = []
  let offset = 0
  for (const [name, text] of Object.entries(files)) {
    const nameBytes = encoder.encode(name)
    const data = encoder.encode(text)
    const local = new Uint8Array(30 + nameBytes.length + data.length)
    const localView = new DataView(local.buffer)
    localView.setUint32(0, 0x04034b50, true)
    localView.setUint32(18, data.length, true)
    localView.setUint32(22, data.length, true)
    localView.setUint16(26, nameBytes.length, true)
    local.set(nameBytes, 30)
    local.set(data, 30 + nameBytes.length)
    locals.push(local)
    const central = new Uint8Array(46 + nameBytes.length)
    const centralView = new DataView(central.buffer)
    centralView.setUint32(0, 0x02014b50, true)
    centralView.setUint32(20, data.length, true)
    centralView.setUint32(24, data.length, true)
    centralView.setUint16(28, nameBytes.length, true)
    centralView.setUint32(42, offset, true)
    central.set(nameBytes, 46)
    centrals.push(central)
    offset += local.length
  }
  const centralSize = centrals.reduce((sum, part) => sum + part.length, 0)
  const eocd = new Uint8Array(22)
  const end = new DataView(eocd.buffer)
  end.setUint32(0, 0x06054b50, true)
  end.setUint16(8, centrals.length, true)
  end.setUint16(10, centrals.length, true)
  end.setUint32(12, centralSize, true)
  end.setUint32(16, offset, true)
  return concat(...locals, ...centrals, eocd)
}

function concat(...parts: Uint8Array[]): Uint8Array {
  const out = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0))
  let offset = 0
  for (const part of parts) {
    out.set(part, offset)
    offset += part.length
  }
  return out
}
