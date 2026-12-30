import { deflateRawSync } from 'node:zlib'
import { assert, test } from 'orca/testing'
import { readMindMap } from './mindmap'

test('reads an XMind Zen workbook and a FreeMind map', async () => {
  const xmind = await readMindMap(
    storedZip({
      'content.json': JSON.stringify([
        {
          title: '支付',
          rootTopic: {
            title: '支付',
            children: { attached: [{ title: '小程序' }, { title: '扫码', children: { attached: [{ title: '结果' }] } }] }
          }
        }
      ])
    }),
    'xmind'
  )
  assert.equal(xmind[0].root.title, '支付')
  assert.equal(xmind[0].root.children[1].children[0].title, '结果')

  const freemind = await readMindMap(
    new TextEncoder().encode('<map><node TEXT="根"><node TEXT="子&amp;项"/></node></map>'),
    'mm'
  )
  assert.equal(freemind[0].root.children[0].title, '子&项')
})

function storedZip(files: Record<string, string>): Uint8Array {
  const encoder = new TextEncoder()
  const locals: Uint8Array[] = []
  const centrals: Uint8Array[] = []
  let offset = 0
  for (const [name, text] of Object.entries(files)) {
    const nameBytes = encoder.encode(name)
    const raw = encoder.encode(text)
    const data = deflateRawSync(raw)
    const local = new Uint8Array(30 + nameBytes.length + data.length)
    const localView = new DataView(local.buffer)
    localView.setUint32(0, 0x04034b50, true)
    localView.setUint16(8, 8, true)
    localView.setUint32(18, data.length, true)
    localView.setUint32(22, raw.length, true)
    localView.setUint16(26, nameBytes.length, true)
    local.set(nameBytes, 30)
    local.set(data, 30 + nameBytes.length)
    locals.push(local)
    const central = new Uint8Array(46 + nameBytes.length)
    const centralView = new DataView(central.buffer)
    centralView.setUint32(0, 0x02014b50, true)
    centralView.setUint16(10, 8, true)
    centralView.setUint32(20, data.length, true)
    centralView.setUint32(24, raw.length, true)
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
