/** Reads one file out of a ZIP. Supports stored entries and deflate. */

const EOCD = 0x06054b50
const CENTRAL = 0x02014b50
const LOCAL = 0x04034b50

export async function readZipEntry(bytes: Uint8Array, wanted: string): Promise<Uint8Array | null> {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const eocd = findEocd(bytes)
  if (eocd < 0) return null
  const count = view.getUint16(eocd + 10, true)
  const size = view.getUint32(eocd + 12, true)
  const offset = view.getUint32(eocd + 16, true)
  if (offset === 0xffffffff || size === 0xffffffff || offset + size > bytes.byteLength) return null
  let cursor = offset
  const end = offset + size
  const target = wanted.replaceAll('\\', '/').toLowerCase()
  for (let index = 0; index < count && cursor + 46 <= end; index += 1) {
    if (view.getUint32(cursor, true) !== CENTRAL) break
    const method = view.getUint16(cursor + 10, true)
    const compressed = view.getUint32(cursor + 20, true)
    const nameLength = view.getUint16(cursor + 28, true)
    const extra = view.getUint16(cursor + 30, true)
    const comment = view.getUint16(cursor + 32, true)
    const localAt = view.getUint32(cursor + 42, true)
    const name = new TextDecoder().decode(bytes.subarray(cursor + 46, cursor + 46 + nameLength)).replaceAll('\\', '/')
    cursor += 46 + nameLength + extra + comment
    if (name.toLowerCase() !== target) continue
    return inflateLocal(bytes, view, localAt, method, compressed)
  }
  return null
}

async function inflateLocal(
  bytes: Uint8Array,
  view: DataView,
  localAt: number,
  method: number,
  compressed: number
): Promise<Uint8Array | null> {
  if (localAt + 30 > bytes.byteLength || view.getUint32(localAt, true) !== LOCAL) return null
  const nameLength = view.getUint16(localAt + 26, true)
  const extra = view.getUint16(localAt + 28, true)
  const start = localAt + 30 + nameLength + extra
  const data = bytes.subarray(start, start + compressed)
  if (method === 0) return data
  if (method !== 8) return null
  const stream = new Blob([data.slice()]).stream().pipeThrough(new DecompressionStream('deflate-raw'))
  return new Uint8Array(await new Response(stream).arrayBuffer())
}

function findEocd(bytes: Uint8Array): number {
  const stop = Math.max(0, bytes.byteLength - 22 - 65535)
  for (let index = bytes.byteLength - 22; index >= stop; index -= 1) {
    if (
      bytes[index] === 0x50 &&
      bytes[index + 1] === 0x4b &&
      bytes[index + 2] === 0x05 &&
      bytes[index + 3] === 0x06 &&
      new DataView(bytes.buffer, bytes.byteOffset + index, 4).getUint32(0, true) === EOCD
    ) {
      return index
    }
  }
  return -1
}
