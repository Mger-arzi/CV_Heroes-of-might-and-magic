import { BufferAttribute, BufferGeometry, CatmullRomCurve3, Vector3 } from 'three'

export type Vec = [number, number, number]
/** Точка гладкой поверхности по двум координатам от 0 до 1. */
export type Patch = (u: number, v: number) => Vec

interface SheetOptions {
  /** Какую часть поверхности взять. */
  u?: [number, number]
  v?: [number, number]
  /** Насколько отодвинуть наружу по нормали. */
  lift?: number
  /** Куда смотрит лицевая сторона. Без подсказки — от середины фигуры. */
  out?: Vec
  /** Затенение от 0 до 1: у стыков пластин темнее. */
  shade?: (u: number, v: number) => number
}

const du = new Vector3()
const dv = new Vector3()
const normal = new Vector3()

function normalAt(patch: Patch, u: number, v: number): Vector3 {
  const e = 0.002
  du.set(...patch(u + e, v)).sub(dv.set(...patch(u - e, v)))
  dv.set(...patch(u, v + e)).sub(normal.set(...patch(u, v - e)))
  return normal.crossVectors(du, dv)
}

/** Точка поверхности и направление наружу от `core`. */
export function spot(patch: Patch, u: number, v: number, core: Vec): { point: Vec; face: Vec } {
  const point = patch(u, v)
  normalAt(patch, u, v).normalize()
  const away = normal.x * (point[0] - core[0]) + normal.y * (point[1] - core[1]) + normal.z * (point[2] - core[2])
  if (away < 0) normal.negate()
  return { point, face: [normal.x, normal.y, normal.z] }
}

/**
 * Гладкая сетка по поверхности. Нормали берутся по соседним точкам, у края куска — только изнутри:
 * граней не видно, а на стыке двух кусков остаётся чёткое ребро.
 */
export function sheet(patch: Patch, across: number, along: number, { u: [u0, u1] = [0, 1], v: [v0, v1] = [0, 1], lift = 0, out, shade }: SheetOptions = {}): BufferGeometry {
  const row = across + 1
  const count = row * (along + 1)
  const position = new Float32Array(count * 3)
  const normals = new Float32Array(count * 3)
  const uv = new Float32Array(count * 2)
  const color = new Float32Array(count * 3).fill(1)
  const middle = [0, 0, 0]
  for (let j = 0; j <= along; j += 1) {
    for (let i = 0; i <= across; i += 1) {
      const at = j * row + i
      const point = patch(u0 + ((u1 - u0) * i) / across, v0 + ((v1 - v0) * j) / along)
      for (let k = 0; k < 3; k += 1) {
        position[at * 3 + k] = point[k]
        middle[k] += point[k] / count
      }
      uv[at * 2] = i / across
      uv[at * 2 + 1] = 1 - j / along
      if (shade) color.fill(shade(i / across, j / along), at * 3, at * 3 + 3)
    }
  }
  const closed = Math.abs(Math.abs(u1 - u0) - 1) < 0.001 && Math.hypot(position[0] - position[across * 3], position[1] - position[across * 3 + 1], position[2] - position[across * 3 + 2]) < 1e-6 * Math.max(1, Math.abs(position[1]))
  /** Наклон вдоль строки или столбца: внутри по двум соседям, у края по трём точкам. */
  const slope = (at: number, index: number, last: number, step: number, k: number, wrap: boolean) => {
    if (index > 0 && index < last) return position[(at + step) * 3 + k] - position[(at - step) * 3 + k]
    if (wrap) return index === 0 ? position[(at + step) * 3 + k] - position[(at + (last - 1) * step) * 3 + k] : position[(at - (last - 1) * step) * 3 + k] - position[(at - step) * 3 + k]
    const way = index === 0 ? step : -step
    const near = position[(at + way) * 3 + k]
    const far = last > 1 ? position[(at + 2 * way) * 3 + k] : 2 * near - position[at * 3 + k]
    return ((4 * near - 3 * position[at * 3 + k] - far) * way) / step
  }
  for (let j = 0; j <= along; j += 1) {
    for (let i = 0; i <= across; i += 1) {
      const at = j * row + i
      const [ax, ay, az] = [slope(at, i, across, 1, 0, closed), slope(at, i, across, 1, 1, closed), slope(at, i, across, 1, 2, closed)]
      const [bx, by, bz] = [slope(at, j, along, row, 0, false), slope(at, j, along, row, 1, false), slope(at, j, along, row, 2, false)]
      const [x, y, z] = [ay * bz - az * by, az * bx - ax * bz, ax * by - ay * bx]
      const size = Math.hypot(x, y, z)
      // На полюсе купола строка стянута в точку: нормаль туда придёт от соседней строки.
      if (size > 1e-6 * (bx * bx + by * by + bz * bz)) normals.set([x / size, y / size, z / size], at * 3)
    }
  }
  /** Ширина строки: у полюса она почти нулевая. */
  const spread = (line: number) => {
    const [from, to] = [line * row * 3, (line * row + (across >> 1)) * 3]
    return Math.hypot(position[from] - position[to], position[from + 1] - position[to + 1], position[from + 2] - position[to + 2])
  }
  for (const [pole, next] of [[0, 1], [along, along - 1]]) {
    if (spread(pole) > 0.002 * spread(next)) continue
    let [x, y, z] = [0, 0, 0]
    for (let i = 0; i < across; i += 1) {
      x += normals[(next * row + i) * 3]
      y += normals[(next * row + i) * 3 + 1]
      z += normals[(next * row + i) * 3 + 2]
    }
    const size = Math.hypot(x, y, z) || 1
    for (let i = 0; i <= across; i += 1) normals.set([x / size, y / size, z / size], (pole * row + i) * 3)
  }
  let facing = 0
  for (let k = 0; k < count * 3; k += 3) {
    if (out) facing += normals[k] * out[0] + normals[k + 1] * out[1] + normals[k + 2] * out[2]
    else facing += normals[k] * (position[k] - middle[0]) + normals[k + 1] * (position[k + 1] - middle[1]) + normals[k + 2] * (position[k + 2] - middle[2])
  }
  const sign = facing < 0 ? -1 : 1
  for (let k = 0; k < count * 3; k += 1) {
    normals[k] *= sign
    position[k] += normals[k] * lift
  }
  const index: number[] = []
  for (let j = 0; j < along; j += 1) {
    for (let i = 0; i < across; i += 1) {
      const at = j * row + i
      if (sign > 0) index.push(at, at + 1, at + row, at + 1, at + row + 1, at + row)
      else index.push(at, at + row, at + 1, at + 1, at + row, at + row + 1)
    }
  }
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new BufferAttribute(position, 3))
  geometry.setAttribute('normal', new BufferAttribute(normals, 3))
  geometry.setAttribute('uv', new BufferAttribute(uv, 2))
  geometry.setAttribute('color', new BufferAttribute(color, 3))
  geometry.setIndex(index)
  return geometry
}

const path = new CatmullRomCurve3([], false, 'centripetal')
const here = new Vector3()
const ahead = new Vector3()
const side = new Vector3()
const up = new Vector3()

/** Валик по кривой: загнутый край пластины, кант, цепь. Опорные точки стоят примерно ровно, поэтому длина дуги не нужна. */
export function cord(points: Vec[], radius: number, { closed = false, sides = 5, steps = Math.ceil(points.length * 1.25) }: { closed?: boolean; sides?: number; steps?: number } = {}): BufferGeometry {
  let spine = points
  if (steps !== (closed ? points.length : points.length - 1)) {
    path.points = points.map((point) => new Vector3(...point))
    path.closed = closed
    spine = Array.from({ length: closed ? steps : steps + 1 }, (_, i): Vec => path.getPoint(i / steps, here).toArray() as Vec)
  }
  const count = spine.length
  const rings = closed ? count + 1 : count
  const position = new Float32Array(rings * (sides + 1) * 3)
  const normals = new Float32Array(position.length)
  side.set(0, 0, 0)
  for (let ring = 0; ring < rings; ring += 1) {
    const i = ring % count
    const before = spine[closed ? (i + count - 1) % count : Math.max(0, i - 1)]
    const after = spine[closed ? (i + 1) % count : Math.min(count - 1, i + 1)]
    ahead.set(after[0] - before[0], after[1] - before[1], after[2] - before[2]).normalize()
    // Рамка переносится вдоль кривой, чтобы валик не перекручивался.
    if (side.lengthSq() < 1e-9) side.set(Math.abs(ahead.x) < 0.9 ? 1 : 0, 0, Math.abs(ahead.x) < 0.9 ? 0 : 1)
    side.addScaledVector(ahead, -side.dot(ahead)).normalize()
    up.crossVectors(ahead, side)
    for (let k = 0; k <= sides; k += 1) {
      const at = (ring * (sides + 1) + k) * 3
      const [c, s] = [Math.cos((k / sides) * Math.PI * 2), Math.sin((k / sides) * Math.PI * 2)]
      const [x, y, z] = [side.x * c + up.x * s, side.y * c + up.y * s, side.z * c + up.z * s]
      normals.set([x, y, z], at)
      position.set([spine[i][0] + x * radius, spine[i][1] + y * radius, spine[i][2] + z * radius], at)
    }
  }
  const index: number[] = []
  for (let ring = 0; ring < rings - 1; ring += 1) {
    for (let k = 0; k < sides; k += 1) {
      const at = ring * (sides + 1) + k
      index.push(at, at + 1, at + sides + 1, at + 1, at + sides + 2, at + sides + 1)
    }
  }
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new BufferAttribute(position, 3))
  geometry.setAttribute('normal', new BufferAttribute(normals, 3))
  geometry.setIndex(index)
  return geometry
}

/** Валик вдоль края поверхности: `v` задан, `u` пробегает от начала до конца. */
export function hem(patch: Patch, v: number, radius: number, { u: [u0, u1] = [0, 1], closed = false, steps = 28 }: { u?: [number, number]; closed?: boolean; steps?: number } = {}): BufferGeometry {
  const count = closed ? steps : steps + 1
  return cord(Array.from({ length: count }, (_, i) => patch(u0 + ((u1 - u0) * i) / steps, v)), radius, { closed, steps })
}

/** Плавная кривая через опорные строки: первая колонка — координата, остальные — значения. */
export function profile(keys: number[][], at: number): number[] {
  const last = keys.length - 1
  const width = keys[0].length - 1
  const result = new Array<number>(width)
  const x = Math.min(Math.max(at, keys[0][0]), keys[last][0])
  let i = 0
  while (i < last - 1 && x > keys[i + 1][0]) i += 1
  const [a, b] = [keys[i], keys[i + 1]]
  const span = b[0] - a[0]
  const t = (x - a[0]) / span
  const [t2, t3] = [t * t, t * t * t]
  for (let k = 1; k <= width; k += 1) {
    const before = i > 0 ? ((b[k] - keys[i - 1][k]) / (b[0] - keys[i - 1][0])) * span : b[k] - a[k]
    const after = i < last - 1 ? ((keys[i + 2][k] - a[k]) / (keys[i + 2][0] - a[0])) * span : b[k] - a[k]
    result[k - 1] = (2 * t3 - 3 * t2 + 1) * a[k] + (t3 - 2 * t2 + t) * before + (3 * t2 - 2 * t3) * b[k] + (t3 - t2) * after
  }
  return result
}

/** Трубка вокруг отрезка: рукав, поножь, наруч. `u` идёт вокруг, ноль смотрит в сторону `face`. */
export function limb(from: Vec, to: Vec, face: Vec, radius: (t: number, angle: number) => number): Patch {
  const start = new Vector3(...from)
  const axis = new Vector3(...to).sub(start)
  const along = axis.clone().normalize()
  const front = new Vector3(...face)
  front.addScaledVector(along, -front.dot(along)).normalize()
  const side = new Vector3().crossVectors(along, front)
  return (u, v) => {
    const angle = u * Math.PI * 2
    const r = radius(v, angle)
    const [c, s] = [Math.cos(angle) * r, Math.sin(angle) * r]
    return [start.x + axis.x * v + front.x * c + side.x * s, start.y + axis.y * v + front.y * c + side.y * s, start.z + axis.z * v + front.z * c + side.z * s]
  }
}

/** Чаша: полюс смотрит в сторону `face`, `v` от полюса к краю, `u` вокруг. */
export function dome(center: Vec, face: Vec, radii: Vec, spread: number, up: Vec = [0, 1, 0]): Patch {
  const pole = new Vector3(...face).normalize()
  const top = new Vector3(...up).addScaledVector(pole, -pole.dot(new Vector3(...up))).normalize()
  const side = new Vector3().crossVectors(top, pole)
  return (u, v) => {
    const angle = u * Math.PI * 2
    const fall = v * spread
    const out = Math.sin(fall)
    const [a, b, c] = [Math.cos(fall) * radii[2], Math.cos(angle) * out * radii[1], Math.sin(angle) * out * radii[0]]
    return [center[0] + pole.x * a + top.x * b + side.x * c, center[1] + pole.y * a + top.y * b + side.y * c, center[2] + pole.z * a + top.z * b + side.z * c]
  }
}
