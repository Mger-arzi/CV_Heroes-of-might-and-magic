import { BufferGeometry, Color, CylinderGeometry, Float32BufferAttribute, OctahedronGeometry, Vector3 } from 'three'
import { mulberry32 } from '../math.ts'
import { BARK, joined, limb, lump, tinted } from './shapes.ts'

/** Чуть меняет оттенок каждой грани, чтобы крона не была одноцветной. */
function dappled(geometry: BufferGeometry, seed: number, power = 0.16): BufferGeometry {
  const rand = mulberry32(seed)
  const color = geometry.getAttribute('color')
  for (let i = 0; i < color.count; i += 3) {
    const shade = 1 - power / 2 + rand() * power
    const warm = 1 + (rand() - 0.4) * power * 0.7
    for (let k = i; k < i + 3; k += 1) color.setXYZ(k, color.getX(k) * shade * warm, color.getY(k) * shade, color.getZ(k) * shade)
  }
  return geometry
}

interface Fir {
  seed: number
  height: number
  radius: number
  layers: number
  /** Лап в каждом ярусе. */
  paws: number
  /** Высота голого ствола. */
  bare: number
  light: string
  dark: string
}

/** Ель: ярусы еловых лап, концы опущены и светлее середины. Снизу лапы тёмные. */
function fir({ seed, height, radius, layers, paws, bare, light, dark }: Fir): BufferGeometry {
  const rand = mulberry32(seed)
  const positions: number[] = []
  const colors: number[] = []
  const tip = new Color(light)
  const deep = new Color(dark)
  const under = new Color(dark).multiplyScalar(0.55)
  const mix = new Color()
  const face = (points: [Vector3, Color][]) => {
    for (const [point, color] of points) {
      positions.push(point.x, point.y, point.z)
      colors.push(color.r, color.g, color.b)
    }
  }
  const crown = height - bare
  for (let layer = 0; layer < layers; layer += 1) {
    const t = layer / layers
    const wide = radius * (1 - t) ** 0.82 * (0.94 + rand() * 0.12)
    const y = bare + crown * t ** 0.94
    const tall = (crown / layers) * (layer === layers - 1 ? 1.25 : 1.9)
    const top = new Vector3((rand() - 0.5) * 0.04, y + tall, (rand() - 0.5) * 0.04)
    const core = new Vector3(0, y + tall * 0.24, 0)
    const spin = rand() * 6
    const rim = Array.from({ length: paws * 2 }, (_, i) => {
      const angle = spin + ((i + (rand() - 0.5) * 0.3) / (paws * 2)) * Math.PI * 2
      const out = wide * (i % 2 ? 0.68 : 0.94 + rand() * 0.14)
      return new Vector3(Math.cos(angle) * out, y + (i % 2 ? tall * 0.2 : -tall * 0.05 - rand() * 0.05), Math.sin(angle) * out)
    })
    const heart = mix.copy(deep).lerp(tip, 0.12 + t * 0.25).clone()
    rim.forEach((point, i) => {
      const next = rim[(i + 1) % rim.length]
      const glow = deep.clone().lerp(tip, 0.65 + rand() * 0.35)
      const fold = deep.clone().lerp(tip, 0.2)
      face([[top, heart], [next, i % 2 ? glow : fold], [point, i % 2 ? fold : glow]])
      if (layer < layers - 1) face([[core, under], [point, under], [next, under]])
    })
  }
  const crownShape = new BufferGeometry()
  crownShape.setAttribute('position', new Float32BufferAttribute(positions, 3))
  crownShape.setAttribute('color', new Float32BufferAttribute(colors, 3))
  crownShape.computeVertexNormals()
  return joined([limb([0, -0.25, 0], [0, bare + crown * 0.3, 0], radius * 0.17, radius * 0.1), crownShape])
}

/** Стройная ель, раскидистая пихта и сосна с голым рыжим стволом. */
export function pineShapes(): BufferGeometry[] {
  const spruce = fir({ seed: 5, height: 3.35, radius: 0.88, layers: 7, paws: 7, bare: 0.36, light: '#5f8f4c', dark: '#234c30' })
  const wide = fir({ seed: 9, height: 2.95, radius: 1.1, layers: 6, paws: 8, bare: 0.3, light: '#6f9447', dark: '#2c5230' })
  const trunk: [string, string] = ['#b0713f', '#64432b']
  const pine = joined([
    limb([0, -0.25, 0], [0.08, 1.5, 0.03], 0.15, 0.11, trunk),
    limb([0.08, 1.5, 0.03], [-0.04, 2.75, 0], 0.11, 0.05, trunk),
    limb([0.06, 1.55, 0], [0.55, 1.95, 0.12], 0.05, 0.03, trunk, 4),
    limb([0.03, 1.8, 0], [-0.5, 2.2, -0.16], 0.05, 0.03, trunk, 4),
    dappled(tinted(lump(0.58, 2.05, 0.14, 0.46, 0.48, 61), '#6d9348', '#29502f'), 1),
    dappled(tinted(lump(-0.5, 2.32, -0.16, 0.5, 0.48, 62), '#678d46', '#274c2d'), 2),
    dappled(tinted(lump(0.08, 2.5, 0.34, 0.48, 0.46, 63), '#749a4b', '#2c5331'), 3),
    dappled(tinted(lump(-0.02, 2.88, -0.04, 0.6, 0.5, 64), '#7ba14f', '#2f5733'), 4),
  ])
  return [spruce, wide, pine]
}

/** Группа елей для дальнего леса: три-четыре дерева одной фигурой. */
export function clumpShapes(): BufferGeometry[] {
  const small = (seed: number, x: number, z: number, height: number) =>
    fir({ seed, height, radius: height * 0.29, layers: 5, paws: 6, bare: 0.28, light: seed % 2 ? '#64904a' : '#5b8a4a', dark: '#264e30' }).translate(x, 0, z)
  return [
    joined([small(71, 0, 0, 3.5), small(72, 1.35, 0.7, 2.8), small(73, -1.15, 1.05, 2.5), small(74, 0.25, -1.4, 2.9)]),
    joined([small(75, 0.5, 0.2, 3.2), small(76, -1.2, -0.35, 3), small(77, 0.1, 1.5, 2.3), small(78, 1.6, -0.95, 2.4)]),
  ]
}

/** Дуб с развилкой, берёза и яблоня с плодами. */
export function broadleafShapes(): BufferGeometry[] {
  const crown = (spots: [number, number, number, number, number][], light: string, dark: string, seed: number) =>
    spots.map(([x, y, z, radius, squash], i) => dappled(tinted(lump(x, y, z, radius, squash, seed + i), light, dark), seed + i))

  const oak = joined([
    limb([0, -0.2, 0], [0.04, 1, 0], 0.3, 0.17, BARK, 7),
    limb([0.24, -0.12, 0.14], [0.03, 0.42, 0.02], 0.1, 0.07, BARK, 4),
    limb([-0.25, -0.12, 0.08], [0, 0.42, 0], 0.1, 0.07, BARK, 4),
    limb([0.03, 0.9, 0], [0.66, 1.7, 0.16], 0.13, 0.06),
    limb([0.03, 0.9, 0], [-0.56, 1.75, 0.3], 0.13, 0.06),
    limb([0.03, 0.95, 0], [-0.04, 1.8, -0.4], 0.12, 0.06),
    ...crown([[0, 2.42, 0, 0.94, 0.82], [0.86, 1.95, 0.24, 0.68, 0.8], [-0.76, 2.02, 0.42, 0.68, 0.8], [-0.12, 1.98, -0.76, 0.7, 0.8], [0.14, 1.84, 0.82, 0.54, 0.76]], '#7c9c44', '#30562a', 81),
  ])

  const white: [string, string] = ['#f1ece0', '#cfc7b6']
  const marks = [0.35, 0.7, 1.02, 1.3, 1.62].map((y, i) =>
    tinted(new CylinderGeometry(0.105 - y * 0.018, 0.108 - y * 0.018, 0.05, 6, 1, true, i * 2.1, 2.4).translate(0.03 * y, y, 0), '#37322d'),
  )
  const birch = joined([
    limb([0, -0.2, 0], [0.06, 2.3, 0], 0.105, 0.055, white),
    limb([0.04, 1.35, 0], [0.42, 1.95, 0.1], 0.045, 0.025, white, 4),
    limb([0.04, 1.5, 0], [-0.36, 2.1, -0.1], 0.045, 0.025, white, 4),
    ...marks,
    ...crown([[0.05, 2.85, 0, 0.6, 1.15], [0.42, 2.2, 0.14, 0.5, 0.98], [-0.38, 2.3, -0.12, 0.52, 1], [0.02, 1.98, -0.4, 0.4, 0.9]], '#9ab04c', '#4e712e', 91),
  ])

  const rand = mulberry32(17)
  const apples = Array.from({ length: 13 }, (_, i) => {
    const angle = i * 2.4
    const y = 1.45 + rand() * 0.85
    const out = 0.98 - Math.abs(y - 1.75) * 0.42
    return tinted(new OctahedronGeometry(0.085, 0).translate(Math.cos(angle) * out, y, Math.sin(angle) * out), '#d8402f', '#a32a22')
  })
  const apple = joined([
    limb([0, -0.2, 0], [-0.05, 0.85, 0.03], 0.19, 0.12, BARK, 6),
    limb([-0.05, 0.8, 0.03], [0.4, 1.4, 0.1], 0.09, 0.05, BARK, 4),
    limb([-0.05, 0.8, 0.03], [-0.45, 1.4, -0.08], 0.09, 0.05, BARK, 4),
    ...crown([[0, 1.95, 0, 0.8, 0.8], [0.52, 1.68, 0.2, 0.56, 0.8], [-0.5, 1.7, -0.14, 0.58, 0.8], [0, 1.62, 0.5, 0.5, 0.76]], '#85a549', '#38602d', 101),
    ...apples,
  ])
  return [oak, birch, apple]
}
