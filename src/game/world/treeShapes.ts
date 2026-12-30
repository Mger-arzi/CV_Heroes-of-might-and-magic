import { Color, ConeGeometry, CylinderGeometry, IcosahedronGeometry, OctahedronGeometry, type BufferGeometry } from 'three'
import { mulberry32 } from '../math.ts'
import { Branches, crown, paw, type Puff } from './foliage.ts'
import { joined, limb, tinted, type Spot } from './shapes.ts'
import { Skin } from './skins.ts'

type Tones = [string, string]

const BARK: Tones = ['#8a745c', '#55432f']

/** Ствол и сучья с корой. */
const wood = (from: Spot, to: Spot, low: number, high: number, tones: Tones = BARK, sides = 9) => limb(from, to, low, high, tones, sides, Skin.bark)

/** Стволы и сучья издалека: граней вдвое меньше. */
const plainWood: typeof wood = (from, to, low, high, tones, sides = 9) => wood(from, to, low, high, tones, sides > 7 ? 5 : 3)

interface Fir {
  seed: number
  height: number
  radius: number
  layers: number
  /** Лап в нижнем ярусе. */
  paws: number
  /** Высота голого ствола. */
  bare: number
  light: string
  dark: string
  /** Изгибов у каждой лапы: у дальних деревьев хватает одного. */
  bends: number
  /** Ель для дальнего плана: лап меньше, зато они шире. */
  far?: boolean
}

/** Ель: ярусы лап с хвоей. Нижние длинные и провисают, верхние короткие и смотрят вверх. */
function fir({ seed, height, radius, layers: rows, paws, bare, light, dark, bends, far = false }: Fir): BufferGeometry[] {
  const layers = far ? Math.round(rows * 0.8) : rows
  const rand = mulberry32(seed)
  const branches = new Branches()
  const [bright, deep] = [new Color(light), new Color(dark)]
  const rise = height - bare
  for (let layer = 0; layer < layers; layer += 1) {
    const t = layer / (layers - 1)
    const wide = radius * ((1 - t) ** 0.85 * 0.86 + 0.14)
    const count = Math.max(far ? 4 : 5, Math.round(paws * (far ? 0.64 : 1) * (1 - t * 0.4)))
    const spin = rand() * 6
    for (let i = 0; i < count; i += 1) {
      const length = wide * (0.88 + rand() * 0.24)
      const glow = 0.5 + t * 0.3 + rand() * 0.25
      paw(branches, {
        y: bare + rise * 0.93 * t ** 0.93 + (rand() - 0.5) * (rise / layers) * 0.5,
        angle: spin + ((i + (rand() - 0.5) * 0.5) / count) * Math.PI * 2,
        length,
        width: Math.min(length * 1.15, radius * 0.92) * (far ? 1.34 : 1),
        part: Math.min(1, 0.34 + (length / radius) * 0.7),
        droop: 0.42 - t * 0.8,
        low: deep.clone().multiplyScalar(0.85 + t * 0.4),
        high: deep.clone().lerp(bright, Math.min(1, glow)),
        bends: far ? 1 : bends,
      })
    }
  }
  const core = `#${deep.clone().multiplyScalar(0.8).getHexString()}`
  return [
    wood([0, -0.25, 0], [0, bare + rise * 0.98, 0], radius * 0.15, 0.012, BARK, far ? 5 : 9),
    tinted(new ConeGeometry(radius * 0.17, rise * 0.86, far ? 5 : 14, 1, true).translate(0, bare + rise * 0.5, 0), core, core, Skin.bark),
    branches.finish(),
  ]
}

/** Стройная ель, раскидистая пихта и сосна с голым рыжим стволом. */
export function pineShapes(far = false): BufferGeometry[] {
  const branch = far ? plainWood : wood
  const spruce = fir({ seed: 5, height: 3.5, radius: 0.94, layers: 12, paws: 10, bare: 0.3, light: '#6f9f55', dark: '#24502f', bends: 2, far })
  const wide = fir({ seed: 9, height: 3.05, radius: 1.16, layers: 9, paws: 11, bare: 0.26, light: '#7fa653', dark: '#2d5632', bends: 2, far })
  const trunk: Tones = ['#b98258', '#6e503b']
  const puffs: Puff[] = [[0.6, 2.05, 0.14, 0.46, 0.5], [-0.52, 2.32, -0.16, 0.5, 0.5], [0.08, 2.5, 0.36, 0.46, 0.5], [-0.02, 2.9, -0.04, 0.58, 0.55], [0.12, 2.45, -0.42, 0.4, 0.5]]
  const pine = [
    branch([0, -0.25, 0], [0.08, 1.5, 0.03], 0.155, 0.11, trunk),
    branch([0.08, 1.46, 0.03], [-0.04, 2.8, 0], 0.112, 0.04, trunk),
    branch([0.06, 1.5, 0], [0.58, 1.98, 0.12], 0.05, 0.025, trunk, 6),
    branch([0.03, 1.8, 0], [-0.52, 2.24, -0.16], 0.05, 0.025, trunk, 6),
    branch([0.02, 2, 0], [0.1, 2.42, 0.34], 0.04, 0.02, trunk, 6),
    branch([0.02, 1.95, 0], [0.12, 2.4, -0.4], 0.04, 0.02, trunk, 6),
    // Обломанный сучок.
    branch([0.05, 1.05, 0], [-0.2, 1.16, 0.1], 0.03, 0.012, trunk, 5),
    ...crown({ puffs, kind: 'pine', light: '#8bb05a', dark: '#35633a', twig: 0.52, cover: 2.7, seed: 61, heart: 0.34, far }),
  ]
  return [spruce, wide, pine].map(joined)
}

/** Группа елей для дальнего леса: четыре дерева одной фигурой. */
export function clumpShapes(): BufferGeometry[] {
  const small = (seed: number, x: number, z: number, height: number) =>
    joined(fir({ seed, height, radius: height * 0.3, layers: 6, paws: 7, bare: 0.24, light: seed % 2 ? '#759c50' : '#699850', dark: '#275030', bends: 1 })).translate(x, 0, z)
  return [
    joined([small(71, 0, 0, 3.6), small(72, 1.35, 0.7, 2.9), small(73, -1.15, 1.05, 2.6), small(74, 0.25, -1.4, 3)]),
    joined([small(75, 0.5, 0.2, 3.3), small(76, -1.2, -0.35, 3.1), small(77, 0.1, 1.5, 2.4), small(78, 1.6, -0.95, 2.5)]),
  ]
}

/** Дуб с развилкой, берёза и яблоня с плодами. */
export function broadleafShapes(far = false): BufferGeometry[] {
  const branch = far ? plainWood : wood
  const oak = [
    branch([0, -0.2, 0], [0.04, 1.05, 0], 0.3, 0.17),
    ...[0.4, 1.9, 3.3, 5].map((angle) => branch([Math.cos(angle) * 0.42, -0.14, Math.sin(angle) * 0.42], [Math.cos(angle) * 0.06, 0.5, Math.sin(angle) * 0.06], 0.11, 0.1, BARK, 6)),
    branch([0.03, 0.9, 0], [0.7, 1.75, 0.18], 0.13, 0.05, BARK, 7),
    branch([0.03, 0.9, 0], [-0.6, 1.8, 0.32], 0.13, 0.05, BARK, 7),
    branch([0.03, 0.95, 0], [-0.04, 1.85, -0.5], 0.12, 0.05, BARK, 7),
    branch([0.03, 0.95, 0], [0.06, 1.75, 0.6], 0.1, 0.05, BARK, 6),
    ...crown({
      puffs: [[0, 2.45, 0, 0.92, 0.82], [0.88, 1.96, 0.26, 0.66, 0.8], [-0.78, 2.04, 0.42, 0.66, 0.8], [-0.12, 2, -0.8, 0.68, 0.8], [0.16, 1.86, 0.86, 0.54, 0.76], [0.6, 2.05, -0.6, 0.46, 0.8]],
      kind: 'broad', light: '#8fb04c', dark: '#335a2b', twig: 0.66, cover: 1.65, seed: 81, far,
    }),
  ]

  const white: Tones = ['#f4efe4', '#d6cebd']
  const birch = [
    branch([0, -0.2, 0], [0.06, 2.6, 0], 0.105, 0.035, white),
    branch([0.04, 1.35, 0], [0.44, 2, 0.12], 0.042, 0.018, white, 6),
    branch([0.04, 1.5, 0], [-0.38, 2.15, -0.1], 0.042, 0.018, white, 6),
    // Чёрные чёрточки на бересте.
    ...[0.12, 0.35, 0.52, 0.7, 0.86, 1.02, 1.18, 1.3, 1.62].map((y, i) => tinted(new CylinderGeometry(0.104 - y * 0.026, 0.106 - y * 0.026, 0.018 + (i % 3) * 0.014, 9, 1, true, i * 2.1, 1.1 + (i % 2) * 1.1).translate(0.023 * y, y, 0), '#37322d', '#37322d', Skin.bark)),
    ...crown({
      puffs: [[0.05, 2.9, 0, 0.56, 1.2], [0.44, 2.24, 0.16, 0.46, 1.02], [-0.4, 2.34, -0.12, 0.48, 1.04], [0.02, 2, -0.42, 0.38, 0.95], [-0.04, 2.1, 0.42, 0.36, 0.95]],
      kind: 'small', light: '#b3c558', dark: '#56792f', twig: 0.56, cover: 1.6, seed: 91, far,
    }),
  ]

  const rand = mulberry32(17)
  const apples = Array.from({ length: 18 }, (_, i) => {
    const angle = i * 2.4
    const y = 1.42 + rand() * 0.9
    const out = 1.04 - Math.abs(y - 1.75) * 0.42
    return tinted((far ? new OctahedronGeometry(0.072) : new IcosahedronGeometry(0.068, 1)).translate(Math.cos(angle) * out, y, Math.sin(angle) * out), '#e0452f', '#a3201c', Skin.dressed)
  })
  const apple = [
    branch([0, -0.2, 0], [-0.05, 0.88, 0.03], 0.19, 0.12),
    branch([-0.05, 0.78, 0.03], [0.44, 1.45, 0.12], 0.09, 0.04, BARK, 6),
    branch([-0.05, 0.78, 0.03], [-0.48, 1.45, -0.1], 0.09, 0.04, BARK, 6),
    branch([-0.05, 0.8, 0.03], [0, 1.45, 0.42], 0.08, 0.035, BARK, 6),
    ...crown({
      puffs: [[0, 1.97, 0, 0.78, 0.8], [0.54, 1.7, 0.22, 0.54, 0.8], [-0.52, 1.72, -0.14, 0.56, 0.8], [0, 1.64, 0.54, 0.48, 0.76], [0.1, 1.68, -0.52, 0.46, 0.78]],
      kind: 'small', light: '#93b352', dark: '#3a652f', twig: 0.62, cover: 1.6, seed: 101, far,
    }),
    ...apples,
  ]
  return [oak, birch, apple].map(joined)
}

/** Куст: несколько комов листвы у самой земли, местами ягоды. Издалека ягод не видно. */
export function bushShape(far = false): BufferGeometry {
  const rand = mulberry32(23)
  const berries = Array.from({ length: far ? 0 : 12 }, (_, i) => {
    const angle = i * 2.4
    const y = 0.28 + rand() * 0.4
    const out = 0.52 - y * 0.18
    return tinted(new OctahedronGeometry(0.029, 1).translate(Math.cos(angle) * out, y, Math.sin(angle) * out), '#c8372f', '#8e1f22', Skin.dressed)
  })
  return joined([
    ...crown({ puffs: [[0, 0.34, 0, 0.46, 0.84], [0.42, 0.25, 0.14, 0.33, 0.84], [-0.36, 0.25, 0.22, 0.32, 0.84], [0.04, 0.22, -0.36, 0.3, 0.84]], kind: 'small', light: '#86a64a', dark: '#345a2c', twig: 0.4, cover: 1.7, seed: 25, far }),
    ...berries,
  ])
}
