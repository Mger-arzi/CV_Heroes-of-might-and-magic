import { BufferGeometry, Color, Float32BufferAttribute, Matrix4, Vector3 } from 'three'
import { ConvexGeometry } from 'three/addons/geometries/ConvexGeometry.js'
import { mulberry32, smoothstep } from '../math.ts'
import { joined } from './shapes.ts'

const DARK = new Color('#625e58')
const MID = new Color('#89857c')
const PALE = new Color('#bcb5a6')
const WARM = new Color('#978a78')
const MOSS = new Color('#6f8440')
const GRASS = new Color('#5d7a3a')
const SCREE = new Color('#8f8775')
const SNOW = new Color('#f1f5f8')
const SNOW_SHADE = new Color('#cfdde8')

interface CragOptions {
  /** Полуразмеры глыбы. */
  size: [number, number, number]
  at: [number, number, number]
  /** Наклон вперёд и вбок, поворот. */
  lean?: [number, number, number]
  /** Сколько углов у глыбы. Меньше — грубее скол. */
  corners?: number
  /** Насколько верх уже низа: 0 — плоская глыба, 1 — остриё. */
  taper?: number
  moss?: number
}

/** Глыба: выпуклая оболочка нескольких точек. Грани плоские, рёбра острые, как у сколотого камня. */
export function crag(seed: number, { size, at, lean = [0, 0, 0], corners = 15, taper = 0.35, moss = 0.5 }: CragOptions): BufferGeometry {
  const rand = mulberry32(seed)
  const points = Array.from({ length: corners }, (_, i) => {
    const y = (i % 3) - 1 + (rand() - 0.5) * 0.5
    const angle = i * 2.4 + rand() * 0.6
    const out = (y > 0.4 ? 1 - taper : y < -0.4 ? 0.95 : 1.05) * (0.84 + rand() * 0.24)
    return new Vector3(Math.cos(angle) * out * size[0], y * size[1], Math.sin(angle) * out * size[2])
  })
  const geometry: BufferGeometry = new ConvexGeometry(points)
  geometry.applyMatrix4(new Matrix4().makeRotationX(lean[0]).multiply(new Matrix4().makeRotationZ(lean[1])).multiply(new Matrix4().makeRotationY(lean[2])))
  geometry.translate(...at)
  geometry.computeVertexNormals()
  paintStone(geometry, rand, moss)
  return geometry
}

/** Цвет каждой грани: слои породы, светлый верх, мох на пологих местах и тень у земли. */
function paintStone(geometry: BufferGeometry, rand: () => number, moss: number) {
  const position = geometry.getAttribute('position')
  const colors = new Float32Array(position.count * 3)
  const [a, b, c, normal, color] = [new Vector3(), new Vector3(), new Vector3(), new Vector3(), new Color()]
  for (let i = 0; i < position.count; i += 3) {
    a.fromBufferAttribute(position, i)
    b.fromBufferAttribute(position, i + 1)
    c.fromBufferAttribute(position, i + 2)
    const y = (a.y + b.y + c.y) / 3
    normal.subVectors(b, a).cross(c.sub(a)).normalize()
    const layer = Math.sin(y * 13 + a.x * 1.4) * 0.5 + 0.5
    color.copy(MID).lerp(WARM, layer * 0.45).lerp(PALE, Math.max(0, normal.y) * 0.6)
    color.lerp(DARK, Math.max(0, -normal.y) * 0.8 + (1 - smoothstep(-0.1, 0.35, y)) * 0.4)
    if (normal.y > 0.62 && rand() < moss) color.lerp(MOSS, 0.75)
    color.multiplyScalar(0.94 + rand() * 0.12)
    for (let k = i; k < i + 3; k += 1) color.toArray(colors, k * 3)
  }
  geometry.setAttribute('color', new Float32BufferAttribute(colors, 3))
}

/** Четыре вида скал. Радиус около 0.9, ноль на земле. */
export function rockShapes(): BufferGeometry[] {
  const chip = (seed: number, x: number, z: number, size: number) => crag(seed, { size: [size, size * 0.7, size * 0.85], at: [x, size * 0.25, z], corners: 9, moss: 0.1 })
  const boulder = joined([
    crag(11, { size: [0.74, 0.66, 0.64], at: [-0.06, 0.34, 0], lean: [0.1, -0.12, 0.4], corners: 18, taper: 0.4 }),
    crag(12, { size: [0.42, 0.36, 0.4], at: [0.66, 0.16, 0.3], lean: [0, 0.25, 1] }),
    crag(13, { size: [0.34, 0.26, 0.3], at: [-0.5, 0.12, 0.6], lean: [0.2, 0, 2] }),
    chip(14, 0.24, 0.84, 0.13),
    chip(15, -0.92, 0.14, 0.12),
  ])
  // Плиты лежат стопкой со сдвигом.
  const slabs = joined([
    crag(21, { size: [0.98, 0.26, 0.76], at: [0, 0.12, 0], lean: [0.05, 0.12, 0.2], corners: 18, taper: 0.1, moss: 0.3 }),
    crag(22, { size: [0.78, 0.22, 0.6], at: [-0.12, 0.5, -0.06], lean: [-0.06, 0.17, 0.9], corners: 18, taper: 0.1, moss: 0.3 }),
    crag(23, { size: [0.52, 0.2, 0.44], at: [-0.2, 0.84, -0.1], lean: [0.05, 0.22, 1.7], taper: 0.15, moss: 0.8 }),
    crag(24, { size: [0.3, 0.24, 0.26], at: [0.82, 0.1, 0.52], lean: [0.3, 0.1, 0] }),
    chip(25, 0.36, 0.9, 0.12),
  ])
  // Острые зубья расходятся от середины.
  const teeth = joined([
    crag(31, { size: [0.42, 0.98, 0.38], at: [0, 0.72, 0], lean: [0.05, 0.08, 0.3], taper: 0.76, moss: 0.05 }),
    crag(32, { size: [0.32, 0.7, 0.3], at: [0.42, 0.46, 0.12], lean: [0.08, -0.24, 1.1], taper: 0.76, moss: 0.05 }),
    crag(33, { size: [0.3, 0.58, 0.32], at: [-0.42, 0.36, 0.16], lean: [0.12, 0.26, 2], taper: 0.7, moss: 0.1 }),
    crag(34, { size: [0.28, 0.44, 0.28], at: [0.06, 0.26, 0.46], lean: [0.36, 0, 0.6], taper: 0.66, moss: 0.2 }),
    crag(35, { size: [0.3, 0.5, 0.28], at: [-0.1, 0.3, -0.44], lean: [-0.32, 0.05, 2.6], taper: 0.7, moss: 0.2 }),
    chip(36, 0.72, 0.5, 0.14),
    chip(37, -0.6, 0.62, 0.12),
  ])
  // Уступы разной высоты, наверху трава.
  const ledge = joined([
    crag(41, { size: [0.6, 0.72, 0.56], at: [-0.28, 0.46, -0.12], lean: [0, 0.08, 0.2], corners: 18, taper: 0.18, moss: 0.95 }),
    crag(42, { size: [0.54, 0.44, 0.5], at: [0.4, 0.26, 0.02], lean: [0.04, -0.06, 1.3], corners: 18, taper: 0.14, moss: 0.9 }),
    crag(43, { size: [0.36, 0.24, 0.32], at: [0.12, 0.14, 0.62], lean: [0.12, 0, 0.5], taper: 0.2, moss: 0.7 }),
    crag(44, { size: [0.26, 0.2, 0.24], at: [-0.72, 0.1, 0.48], lean: [0.1, 0.2, 1] }),
    chip(45, 0.92, 0.46, 0.13),
  ])
  return [boulder, slabs, teeth, ledge]
}

const RINGS = 12
const SIDES = 26

/** Гора: главная вершина и две пониже, от них расходятся хребты. Радиус и высота около единицы. */
export function mountainShape(seed: number, snowLine: number): BufferGeometry {
  const rand = mulberry32(seed)
  const summits = [
    { x: 0, z: 0, height: 1.08, reach: 1 },
    { x: 0.42, z: 0.12, height: 0.66, reach: 0.62 },
    { x: -0.24, z: 0.42, height: 0.52, reach: 0.58 },
  ].map((summit, i) => {
    const spin = rand() * Math.PI * 2
    return {
      ...summit,
      x: i ? Math.cos(spin) * summit.reach * 0.62 : 0,
      z: i ? Math.sin(spin) * summit.reach * 0.62 : 0,
      waves: [3, 5, 8].map((count, k) => ({ count, phase: rand() * 6.3, power: [0.13, 0.12, 0.07][k] })),
    }
  })
  const heightOf = (x: number, z: number) => {
    let best = -0.14
    for (const { x: cx, z: cz, height, reach, waves } of summits) {
      const angle = Math.atan2(z - cz, x - cx)
      const spread = waves.reduce((sum, wave) => sum + wave.power * (1 - 2 * Math.abs(Math.sin((angle * wave.count) / 2 + wave.phase))), 1)
      const slope = 1 - Math.hypot(x - cx, z - cz) / (reach * spread)
      if (slope > 0) best = Math.max(best, height * slope ** 1.22 - 0.02)
    }
    return best
  }
  const vertex: Vector3[] = [new Vector3(0, heightOf(0, 0), 0)]
  for (let ring = 1; ring <= RINGS; ring += 1) {
    const radius = (ring / RINGS) ** 1.25 * 1.12
    for (let side = 0; side < SIDES; side += 1) {
      const angle = ((side + (ring % 2) * 0.5 + (rand() - 0.5) * 0.35) / SIDES) * Math.PI * 2
      const far = ring === RINGS ? radius : radius * (0.96 + rand() * 0.08)
      const x = Math.cos(angle) * far
      const z = Math.sin(angle) * far
      const y = heightOf(x, z)
      vertex.push(new Vector3(x, ring === RINGS ? -0.3 : y + (y > 0.02 ? (rand() - 0.5) * 0.045 : 0), z))
    }
  }
  const positions: number[] = []
  const colors: number[] = []
  const [edge, other, normal, color] = [new Vector3(), new Vector3(), new Vector3(), new Color()]
  const face = (i: number, j: number, k: number) => {
    const [a, b, c] = [vertex[i], vertex[j], vertex[k]]
    normal.crossVectors(edge.subVectors(b, a), other.subVectors(c, a)).normalize()
    const y = (a.y + b.y + c.y) / 3
    const layer = Math.sin(y * 34 + a.x * 3) * 0.5 + 0.5
    color.copy(MID).lerp(DARK, layer * 0.4).lerp(PALE, Math.max(0, normal.y - 0.3) * 0.7 + rand() * 0.16)
    if (normal.y > 0.66) color.lerp(SCREE, 0.4)
    color.lerp(GRASS, 0.85 * (1 - smoothstep(-0.04, 0.12, y + (rand() - 0.5) * 0.1)))
    // Снег держится на пологих гранях, по отвесным видна порода.
    const cover = y - snowLine + (normal.y - 0.55) * 0.42 + (rand() - 0.5) * 0.07
    if (cover > 0) color.copy(SNOW).lerp(SNOW_SHADE, rand() * 0.7)
    for (const point of [a, b, c]) {
      positions.push(point.x, point.y, point.z)
      colors.push(color.r, color.g, color.b)
    }
  }
  const at = (ring: number, side: number) => 1 + (ring - 1) * SIDES + (side % SIDES)
  for (let side = 0; side < SIDES; side += 1) face(0, at(1, side + 1), at(1, side))
  for (let ring = 1; ring < RINGS; ring += 1) {
    for (let side = 0; side < SIDES; side += 1) {
      const [a, b, c, d] = [at(ring, side), at(ring, side + 1), at(ring + 1, side), at(ring + 1, side + 1)]
      if (ring % 2) {
        face(a, b, c)
        face(b, d, c)
      } else {
        face(a, d, c)
        face(a, b, d)
      }
    }
  }
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3))
  geometry.setAttribute('color', new Float32BufferAttribute(colors, 3))
  geometry.computeVertexNormals()
  return geometry
}
