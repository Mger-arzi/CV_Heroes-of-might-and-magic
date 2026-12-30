import { BufferAttribute, BufferGeometry, type TypedArray } from 'three'

/** Раздаёт порядковые номера: одинаковые числа — один номер. Составной ключ собирается цепочкой. */
class Numbers {
  private known = new Map<number, number>()
  size = 0

  of(key: number): number {
    const number = this.known.get(key)
    if (number !== undefined) return number
    this.known.set(key, this.size)
    this.size += 1
    return this.size - 1
  }
}

const SPAN = 2 ** 22
/** Нумерует наборы целых чисел одинаковой длины. */
function numbering(length: number) {
  const steps = Array.from({ length }, () => new Numbers())
  return {
    of: (...keys: number[]) => keys.reduce((id, key, step) => steps[step].of(id * SPAN + key + SPAN / 2), 0),
    get size() {
      return steps[length - 1].size
    },
  }
}

/** Тонкая деталь, которая при слиянии теряет больше этой доли поверхности, остаётся подробнее. */
const KEEP = 0.72
const FINER = 2.6

/**
 * Лёгкая копия фигуры для дальнего плана: точки ближе `cell` сливаются в одну.
 * Каждая отдельная деталь упрощается сама по себе, прутья и жерди не исчезают, совсем мелкое пропадает.
 */
export function coarse(source: BufferGeometry, cell: number): BufferGeometry {
  const position = source.getAttribute('position')
  const normal = source.getAttribute('normal')
  const color = source.getAttribute('color')
  const uv = source.getAttribute('uv')
  const total = position.count
  const corners = source.index ? source.index.count : total
  if (source.groups.length > 1 || corners < 90) return source
  const corner = source.index ? (i: number) => source.index!.getX(i) : (i: number) => i

  // Детали: точки в одном месте срастаются, треугольник связывает свои три угла.
  const weld = numbering(3)
  const spot = new Uint32Array(total)
  for (let v = 0; v < total; v += 1) spot[v] = weld.of(Math.round(position.getX(v) * 5000), Math.round(position.getY(v) * 5000), Math.round(position.getZ(v) * 5000))
  const parent = Uint32Array.from({ length: weld.size }, (_, i) => i)
  const root = (id: number) => {
    let top = id
    while (parent[top] !== top) {
      parent[top] = parent[parent[top]]
      top = parent[top]
    }
    return top
  }
  for (let i = 0; i < corners; i += 3) {
    const a = root(spot[corner(i)])
    parent[root(spot[corner(i + 1)])] = a
    parent[root(spot[corner(i + 2)])] = a
  }
  const names = new Numbers()
  const part = Uint32Array.from({ length: total }, (_, v) => names.of(root(spot[v])))
  const parts = names.size

  const low = new Float32Array(parts * 3).fill(Infinity)
  const high = new Float32Array(parts * 3).fill(-Infinity)
  const at = (v: number, axis: number) => (axis === 0 ? position.getX(v) : axis === 1 ? position.getY(v) : position.getZ(v))
  for (let v = 0; v < total; v += 1) {
    for (let axis = 0; axis < 3; axis += 1) {
      const k = part[v] * 3 + axis
      low[k] = Math.min(low[k], at(v, axis))
      high[k] = Math.max(high[k], at(v, axis))
    }
  }
  /** Ячейка каждой детали. Ноль — деталь не упрощается, минус один — на таком расстоянии её не видно. */
  const size = Float32Array.from({ length: parts }, (_, p) => (Math.hypot(high[p * 3] - low[p * 3], high[p * 3 + 1] - low[p * 3 + 1], high[p * 3 + 2] - low[p * 3 + 2]) < cell * 1.5 ? -1 : cell))

  const area = (a: number[], b: number[], c: number[]) => {
    const [ux, uy, uz, vx, vy, vz] = [b[0] - a[0], b[1] - a[1], b[2] - a[2], c[0] - a[0], c[1] - a[1], c[2] - a[2]]
    return Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx)
  }
  const real = (v: number) => [position.getX(v), position.getY(v), position.getZ(v)]
  const before = new Float64Array(parts)
  for (let i = 0; i < corners; i += 3) before[part[corner(i)]] += area(real(corner(i)), real(corner(i + 1)), real(corner(i + 2)))

  const cluster = new Uint32Array(total)
  let middle = new Float32Array(0)
  const gather = () => {
    const cells = numbering(4)
    for (let v = 0; v < total; v += 1) {
      const step = size[part[v]]
      cluster[v] = step > 0 ? cells.of(part[v], Math.floor(position.getX(v) / step), Math.floor(position.getY(v) / step), Math.floor(position.getZ(v) / step)) : cells.of(part[v], spot[v] % (SPAN / 2), Math.floor(spot[v] / (SPAN / 2)), -7)
    }
    middle = new Float32Array(cells.size * 3)
    const share = new Uint32Array(cells.size)
    for (let v = 0; v < total; v += 1) {
      share[cluster[v]] += 1
      for (let axis = 0; axis < 3; axis += 1) middle[cluster[v] * 3 + axis] += at(v, axis)
    }
    for (let k = 0; k < middle.length; k += 1) middle[k] /= share[Math.floor(k / 3)]
  }
  const merged = (v: number) => [middle[cluster[v] * 3], middle[cluster[v] * 3 + 1], middle[cluster[v] * 3 + 2]]
  // Две попытки: крупной ячейкой, затем мелкой. Что и так рассыпается, остаётся как было.
  for (const next of [cell / FINER, 0]) {
    gather()
    const after = new Float64Array(parts)
    for (let i = 0; i < corners; i += 3) after[part[corner(i)]] += area(merged(corner(i)), merged(corner(i + 1)), merged(corner(i + 2)))
    let lost = false
    for (let p = 0; p < parts; p += 1) {
      if (size[p] <= 0 || after[p] >= before[p] * KEEP) continue
      size[p] = next
      lost = true
    }
    if (!lost) break
    if (next === 0) gather()
    else continue
  }
  gather()

  // Точки одной ячейки остаются раздельными, если у них разный наклон, цвет или место на рисунке.
  const kinds = numbering(6)
  const chosen: number[] = []
  const vertex = (v: number) => {
    const slope = normal ? Math.round(normal.getX(v) * 2.4) * 100 + Math.round(normal.getY(v) * 2.4) * 10 + Math.round(normal.getZ(v) * 2.4) : 0
    const tone = color ? Math.round(color.getX(v) * 7) * 100 + Math.round(color.getY(v) * 7) * 10 + Math.round(color.getZ(v) * 7) : 0
    const id = kinds.of(cluster[v], slope, tone, uv ? Math.round(uv.getX(v) / cell / 2) : 0, uv ? Math.round(uv.getY(v) / cell / 2) : 0, 0)
    if (id === chosen.length) chosen.push(v)
    return id
  }
  const index: number[] = []
  for (let i = 0; i < corners; i += 3) {
    const [a, b, c] = [corner(i), corner(i + 1), corner(i + 2)]
    if (size[part[a]] < 0 || cluster[a] === cluster[b] || cluster[b] === cluster[c] || cluster[a] === cluster[c]) continue
    index.push(vertex(a), vertex(b), vertex(c))
  }
  if (index.length > corners * 0.85) return source

  const light = new BufferGeometry()
  for (const [name, attribute] of Object.entries(source.attributes)) {
    const width = attribute.itemSize
    const Kind = (attribute.array as TypedArray).constructor as new (length: number) => TypedArray
    const copy = new BufferAttribute(new Kind(chosen.length * width), width, attribute.normalized)
    chosen.forEach((v, i) => {
      for (let k = 0; k < width; k += 1) copy.array[i * width + k] = name === 'position' ? middle[cluster[v] * 3 + k] : 'isInterleavedBufferAttribute' in attribute ? attribute.getComponent(v, k) : attribute.array[v * width + k]
    })
    light.setAttribute(name, copy)
  }
  light.setIndex(index)
  return light
}
