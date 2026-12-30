import { BufferGeometry, Float32BufferAttribute, IcosahedronGeometry, Matrix4, Vector3 } from 'three'
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js'
import { mulberry32, once, smoothstep } from '../math.ts'

interface CragOptions {
  /** Полуразмеры глыбы. */
  size: [number, number, number]
  at: [number, number, number]
  /** Наклон вперёд и вбок, поворот. */
  lean?: [number, number, number]
  /** Сколько сколов у глыбы. Меньше — крупнее грани. */
  corners?: number
  /** Насколько верх уже низа: 0 — плоская глыба, 1 — остриё. */
  taper?: number
  moss?: number
}

/** Шар из ровных треугольников: заготовка, из которой вытёсываются глыбы. */
const blanks = new Map<number, BufferGeometry>()
function blank(detail: number): BufferGeometry {
  let ball = blanks.get(detail)
  if (!ball) {
    ball = new IcosahedronGeometry(1, detail)
    ball.deleteAttribute('uv')
    ball.deleteAttribute('normal')
    ball = mergeVertices(ball, 1e-4)
    blanks.set(detail, ball)
  }
  return ball
}

/** Глыба: шар, стёсанный плоскостями. Рёбра чуть скруглены и выщерблены, как у старого камня. */
export function crag(seed: number, { size, at, lean = [0, 0, 0], corners = 15, taper = 0.35, moss = 0.5 }: CragOptions): BufferGeometry {
  const rand = mulberry32(seed)
  const geometry = blank(Math.max(...size) > 0.55 ? 5 : Math.max(...size) > 0.2 ? 3 : 1).clone()
  const cuts = Array.from({ length: corners + 3 }, (_, i) => {
    const y = 1 - ((i + 0.5) / (corners + 3)) * 2
    const angle = i * 2.4 + rand() * 1.1
    const flat = Math.sqrt(1 - y * y)
    const out = new Vector3(Math.cos(angle) * flat, y + (rand() - 0.5) * 0.4, Math.sin(angle) * flat).normalize()
    return { out, far: 0.72 + rand() * 0.24 }
  })
  const bumps = Array.from({ length: 6 }, () => ({ out: new Vector3(rand() - 0.5, rand() - 0.5, rand() - 0.5).multiplyScalar(11), phase: rand() * 6.3 }))
  const position = geometry.getAttribute('position')
  const point = new Vector3()
  for (let i = 0; i < position.count; i += 1) {
    point.fromBufferAttribute(position, i)
    // Мягкий минимум по всем срезам: там, где сходятся две грани, ребро не острое.
    let sum = 0
    for (const { out, far } of cuts) sum += Math.exp(-46 * Math.min(4, far / Math.max(0.05, point.dot(out))))
    let radius = -Math.log(sum) / 46
    for (const { out, phase } of bumps) radius += Math.sin(point.dot(out) + phase) * 0.013
    point.multiplyScalar(radius * 1.12)
    const narrow = 1 - taper * smoothstep(-0.25, 1, point.y)
    // Уступы по слоям породы.
    const ledge = 1 + Math.sin(point.y * size[1] * 11 + point.x * 1.3 + seed) * 0.018
    position.setXYZ(i, point.x * narrow * ledge * size[0], point.y * size[1] * 1.16, point.z * narrow * ledge * size[2])
  }
  geometry.applyMatrix4(new Matrix4().makeRotationX(lean[0]).multiply(new Matrix4().makeRotationZ(lean[1])).multiply(new Matrix4().makeRotationY(lean[2])))
  geometry.translate(...at)
  geometry.computeVertexNormals()
  const tone = 0.9 + rand() * 0.2
  geometry.setAttribute('color', new Float32BufferAttribute(new Float32Array(position.count * 3).fill(tone), 3))
  geometry.setAttribute('moss', new Float32BufferAttribute(new Float32Array(position.count).fill(moss), 1))
  return geometry
}

export const heap = (parts: BufferGeometry[]) => mergeGeometries(parts) as BufferGeometry

/** Четыре вида скал. Радиус около 0.9, ноль на земле. */
export const rockShapes = once((): BufferGeometry[] => {
  const chip = (seed: number, x: number, z: number, size: number) => crag(seed, { size: [size, size * 0.7, size * 0.85], at: [x, size * 0.25, z], corners: 9, moss: 0.1 })
  const boulder = heap([
    crag(11, { size: [0.74, 0.66, 0.64], at: [-0.06, 0.34, 0], lean: [0.1, -0.12, 0.4], corners: 18, taper: 0.4 }),
    crag(12, { size: [0.42, 0.36, 0.4], at: [0.66, 0.16, 0.3], lean: [0, 0.25, 1] }),
    crag(13, { size: [0.34, 0.26, 0.3], at: [-0.5, 0.12, 0.6], lean: [0.2, 0, 2] }),
    chip(14, 0.24, 0.84, 0.13),
    chip(15, -0.92, 0.14, 0.12),
  ])
  // Плиты лежат стопкой со сдвигом.
  const slabs = heap([
    crag(21, { size: [0.98, 0.26, 0.76], at: [0, 0.12, 0], lean: [0.05, 0.12, 0.2], corners: 18, taper: 0.1, moss: 0.3 }),
    crag(22, { size: [0.78, 0.22, 0.6], at: [-0.12, 0.5, -0.06], lean: [-0.06, 0.17, 0.9], corners: 18, taper: 0.1, moss: 0.3 }),
    crag(23, { size: [0.52, 0.2, 0.44], at: [-0.2, 0.84, -0.1], lean: [0.05, 0.22, 1.7], taper: 0.15, moss: 0.8 }),
    crag(24, { size: [0.3, 0.24, 0.26], at: [0.82, 0.1, 0.52], lean: [0.3, 0.1, 0] }),
    chip(25, 0.36, 0.9, 0.12),
  ])
  // Острые зубья расходятся от середины.
  const teeth = heap([
    crag(31, { size: [0.42, 0.98, 0.38], at: [0, 0.72, 0], lean: [0.05, 0.08, 0.3], taper: 0.76, moss: 0.05 }),
    crag(32, { size: [0.32, 0.7, 0.3], at: [0.42, 0.46, 0.12], lean: [0.08, -0.24, 1.1], taper: 0.76, moss: 0.05 }),
    crag(33, { size: [0.3, 0.58, 0.32], at: [-0.42, 0.36, 0.16], lean: [0.12, 0.26, 2], taper: 0.7, moss: 0.1 }),
    crag(34, { size: [0.28, 0.44, 0.28], at: [0.06, 0.26, 0.46], lean: [0.36, 0, 0.6], taper: 0.66, moss: 0.2 }),
    crag(35, { size: [0.3, 0.5, 0.28], at: [-0.1, 0.3, -0.44], lean: [-0.32, 0.05, 2.6], taper: 0.7, moss: 0.2 }),
    chip(36, 0.72, 0.5, 0.14),
    chip(37, -0.6, 0.62, 0.12),
  ])
  // Уступы разной высоты, наверху трава.
  const ledge = heap([
    crag(41, { size: [0.6, 0.72, 0.56], at: [-0.28, 0.46, -0.12], lean: [0, 0.08, 0.2], corners: 18, taper: 0.18, moss: 0.95 }),
    crag(42, { size: [0.54, 0.44, 0.5], at: [0.4, 0.26, 0.02], lean: [0.04, -0.06, 1.3], corners: 18, taper: 0.14, moss: 0.9 }),
    crag(43, { size: [0.36, 0.24, 0.32], at: [0.12, 0.14, 0.62], lean: [0.12, 0, 0.5], taper: 0.2, moss: 0.7 }),
    crag(44, { size: [0.26, 0.2, 0.24], at: [-0.72, 0.1, 0.48], lean: [0.1, 0.2, 1] }),
    chip(45, 0.92, 0.46, 0.13),
  ])
  return [boulder, slabs, teeth, ledge]
})
