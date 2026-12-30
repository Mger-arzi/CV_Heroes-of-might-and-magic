import { BufferAttribute, BufferGeometry, type TypedArray } from 'three'

/**
 * Та же фигура без повторов: одинаковые точки хранятся один раз, треугольники ссылаются на них по номеру.
 * Картинка не меняется, а видеокарта считает каждую точку однажды, а не по разу на треугольник.
 */
export function woven(source: BufferGeometry): BufferGeometry {
  const attributes = Object.entries(source.attributes)
  if (source.index || source.groups.length > 1 || attributes.some(([, attribute]) => 'isInterleavedBufferAttribute' in attribute || 'isInstancedBufferAttribute' in attribute)) return source
  const total = source.getAttribute('position').count
  // Точка сравнивается по битам всех своих данных.
  const words = attributes.map(([, { array, itemSize }]) => {
    const bytes = array.BYTES_PER_ELEMENT * itemSize
    return bytes % 4 ? null : { bits: new Uint32Array(array.buffer, array.byteOffset, array.byteLength / 4), width: bytes / 4 }
  })
  if (words.includes(null)) return source
  const data = words as { bits: Uint32Array; width: number }[]

  const room = 2 ** Math.ceil(Math.log2(total * 2 + 1))
  const table = new Int32Array(room).fill(-1)
  const first = new Uint32Array(total)
  const index = new Uint32Array(total)
  let count = 0
  const same = (a: number, b: number) => {
    for (const { bits, width } of data) for (let k = 0; k < width; k += 1) if (bits[a * width + k] !== bits[b * width + k]) return false
    return true
  }
  for (let v = 0; v < total; v += 1) {
    let hash = 0x811c9dc5
    for (const { bits, width } of data) for (let k = 0; k < width; k += 1) hash = Math.imul(hash ^ bits[v * width + k], 0x01000193) ^ (hash >>> 15)
    let slot = (hash >>> 0) & (room - 1)
    while (table[slot] >= 0 && !same(first[table[slot]], v)) slot = (slot + 1) & (room - 1)
    if (table[slot] < 0) {
      table[slot] = count
      first[count] = v
      count += 1
    }
    index[v] = table[slot]
  }
  if (count > total * 0.9) return source

  const tight = new BufferGeometry()
  for (const [name, attribute] of attributes) {
    const { itemSize, normalized } = attribute
    const from = attribute.array as TypedArray
    const Kind = from.constructor as new (length: number) => TypedArray
    const array = new Kind(count * itemSize)
    for (let i = 0; i < count; i += 1) for (let k = 0; k < itemSize; k += 1) array[i * itemSize + k] = from[first[i] * itemSize + k]
    tight.setAttribute(name, new BufferAttribute(array, itemSize, normalized))
  }
  tight.setIndex(new BufferAttribute(count > 65535 ? index : Uint16Array.from(index), 1))
  return tight
}
