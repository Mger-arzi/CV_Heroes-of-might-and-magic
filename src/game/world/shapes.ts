import {
  BufferGeometry,
  CapsuleGeometry,
  CircleGeometry,
  Color,
  ConeGeometry,
  CylinderGeometry,
  DoubleSide,
  Float32BufferAttribute,
  IcosahedronGeometry,
  Int16BufferAttribute,
  MeshLambertMaterial,
  Quaternion,
  Vector3,
} from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { mulberry32 } from '../math.ts'
import { blend } from '../materials.ts'
import { clad, skinFor } from './clad.ts'
import { Skin, type SkinId } from './skins.ts'
import { surfaceMaterial } from './surfaceMaterial.ts'

/** Постройки, утварь и жители: один материал, фактура выбирается по детали. */
export const facetMaterial = surfaceMaterial()
export const grassBladeMaterial = new MeshLambertMaterial({ vertexColors: true, side: DoubleSide })
blend(grassBladeMaterial, { wind: 0.16 })

/** Красит часть, подбирает ей фактуру и приводит к виду, в котором части можно склеить. Снизу цвет темнее. */
export function tinted(source: BufferGeometry, top: string, bottom = top, skin = skinFor(source, top), zoom = 1): BufferGeometry {
  const geometry = clad(source, skin, zoom)
  const position = geometry.getAttribute('position')
  geometry.computeBoundingBox()
  const min = geometry.boundingBox?.min.y ?? 0
  const span = (geometry.boundingBox?.max.y ?? 1) - min || 1
  const high = new Color(top)
  const low = new Color(bottom)
  const mix = new Color()
  const colors: number[] = []
  for (let i = 0; i < position.count; i += 1) {
    mix.lerpColors(low, high, (position.getY(i) - min) / span)
    colors.push(mix.r, mix.g, mix.b)
  }
  geometry.setAttribute('color', new Float32BufferAttribute(colors, 3))
  return geometry
}

/** Склеивает части. Чего у части нет (развёртки, фаски), то дополняется нулями: нулевая фактура — ровная краска. */
export function joined(parts: BufferGeometry[]): BufferGeometry {
  const sizes = new Map<string, number>()
  for (const part of parts) for (const [name, attribute] of Object.entries(part.attributes)) sizes.set(name, attribute.itemSize)
  for (const part of parts) {
    const count = part.getAttribute('position').count
    for (const [name, size] of sizes) if (!part.getAttribute(name)) part.setAttribute(name, name === 'rim' ? new Int16BufferAttribute(new Int16Array(count * size), size) : new Float32BufferAttribute(new Float32Array(count * size), size))
  }
  return mergeGeometries(parts) as BufferGeometry
}

export type Spot = [number, number, number]

export const BARK: [string, string] = ['#7a5433', '#4d331f']

/** Ветка или ствол между двумя точками. */
export function limb(from: Spot, to: Spot, low: number, high: number, colors = BARK, sides = 6, skin?: SkinId): BufferGeometry {
  const start = new Vector3(...from)
  const line = new Vector3(...to).sub(start)
  const part = new CylinderGeometry(high, low, line.length(), sides, 1, true)
  part.applyQuaternion(new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), line.clone().normalize()))
  start.addScaledVector(line, 0.5)
  return tinted(part.translate(start.x, start.y, start.z), ...colors, skin)
}

/** Неровный гранёный ком: крона, куст. */
export function lump(x: number, y: number, z: number, radius: number, squash: number, seed: number) {
  const geometry = new IcosahedronGeometry(radius, 1)
  const position = geometry.getAttribute('position')
  const jitter = new Map<string, number>()
  const rand = mulberry32(seed)
  for (let i = 0; i < position.count; i += 1) {
    const key = [position.getX(i), position.getY(i), position.getZ(i)].map((value) => value.toFixed(3)).join()
    const push = jitter.get(key) ?? 0.88 + rand() * 0.24
    jitter.set(key, push)
    position.setXYZ(i, position.getX(i) * push, position.getY(i) * push * squash, position.getZ(i) * push)
  }
  return geometry.translate(x, y, z)
}

/** Стебель или травинка из двух звеньев, изогнутая ветром. Освещается как земля вокруг, поэтому не темнеет с изнанки. */
function blade(x: number, z: number, height: number, lean: Spot, width: number, top: string, bottom: string): BufferGeometry {
  const side = Math.atan2(lean[2], lean[0]) + Math.PI / 2
  const [sx, sz] = [Math.cos(side) * width, Math.sin(side) * width]
  const [mx, my, mz] = [x + lean[0] * 0.34, height * 0.58, z + lean[2] * 0.34]
  const tip = [x + lean[0], height, z + lean[2]]
  const root = [[x + sx, 0, z + sz], [x - sx, 0, z - sz]]
  const middle = [[mx + sx * 0.72, my, mz + sz * 0.72], [mx - sx * 0.72, my, mz - sz * 0.72]]
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new Float32BufferAttribute([root[0], root[1], middle[0], root[1], middle[1], middle[0], middle[0], middle[1], tip].flat(), 3))
  geometry.setAttribute('normal', new Float32BufferAttribute(Array.from({ length: 9 }, () => [0, 1, 0]).flat(), 3))
  return tinted(geometry, top, bottom, Skin.plain)
}

/** Кочка травы: травинки разной высоты и оттенка, среди них сухие. */
export function tuftShape(far = false): BufferGeometry {
  const rand = mulberry32(12)
  const tones: [string, string][] = [['#9cbd5c', '#3f6d2c'], ['#86ab4e', '#376428'], ['#b7c26c', '#4d7434'], ['#7ba348', '#335e27']]
  return joined(
    Array.from({ length: far ? 11 : 22 }, (_, i) => {
      const angle = i * 2.4 + rand()
      const from = 0.03 + rand() * 0.15
      const reach = 0.1 + rand() * 0.2
      const [cos, sin] = [Math.cos(angle), Math.sin(angle)]
      return blade(cos * from, sin * from, 0.2 + rand() * 0.34, [cos * reach, 0, sin * reach], (0.016 + rand() * 0.014) * (far ? 1.7 : 1), ...tones[i % 4])
    }),
  )
}

/** Полевые цветы четырёх видов: ромашка, мак, лютик и василёк. На кусте три цветка и листья. */
export function flowerShapes(): BufferGeometry[] {
  const kinds = [
    { petals: 11, size: 0.062, wide: 0.42, tilt: 0.12, tones: ['#fbf8ef', '#e4ddcb'], heart: '#eebf3a', core: 0.024 },
    { petals: 5, size: 0.07, wide: 1.15, tilt: 0.55, tones: ['#e2402f', '#a81f1f'], heart: '#2a2326', core: 0.02 },
    { petals: 6, size: 0.05, wide: 0.95, tilt: 0.42, tones: ['#ffd23c', '#dba01f'], heart: '#e59a22', core: 0.018 },
    { petals: 9, size: 0.056, wide: 0.5, tilt: 0.5, tones: ['#7f86ee', '#4c50bd'], heart: '#4a3a94', core: 0.02 },
  ] as const
  return kinds.map(({ petals, size, wide, tilt, tones, heart, core }, kind) => {
    const rand = mulberry32(70 + kind)
    const parts: BufferGeometry[] = []
    for (let i = 0; i < 3; i += 1) {
      const angle = i * 2.1 + rand()
      const reach = 0.06 + i * 0.035
      const tall = 0.34 - i * 0.055 + rand() * 0.05
      const tip: Spot = [Math.cos(angle) * reach, tall, Math.sin(angle) * reach]
      parts.push(limb([tip[0] * 0.3, 0, tip[2] * 0.3], tip, 0.009, 0.007, ['#6f9a44', '#41702e'], 4, Skin.plain))
      const scale = 1.35 - i * 0.14
      for (let k = 0; k < petals; k += 1) {
        const petal = new CircleGeometry(size * scale, 5).scale(wide, 1, 1).translate(0, size * scale * 0.95, 0).rotateX(Math.PI / 2 - tilt - (k % 2) * 0.1).rotateY((k / petals) * Math.PI * 2 + rand() * 0.1)
        parts.push(tinted(petal.translate(...tip), tones[0], tones[1], Skin.plain))
      }
      parts.push(tinted(new IcosahedronGeometry(core * scale, 0).scale(1, 0.7, 1).translate(tip[0], tall + 0.012, tip[2]), heart, heart, Skin.plain))
    }
    for (let i = 0; i < 6; i += 1) {
      const angle = i * 1.05 + rand()
      parts.push(blade(Math.cos(angle) * 0.02, Math.sin(angle) * 0.02, 0.1 + rand() * 0.1, [Math.cos(angle) * 0.13, 0, Math.sin(angle) * 0.13], 0.02, '#8bb04e', '#3f6d2c'))
    }
    return joined(parts)
  })
}

/** Кустик пшеницы: стебли с листьями, колосья с усами. */
export function wheatShape(far = false): BufferGeometry {
  const rand = mulberry32(51)
  const parts: BufferGeometry[] = []
  if (far) {
    // Издалека колос — одна грань потолще на каждом стебле.
    for (let i = 0; i < 7; i += 1) {
      const angle = i * 2.4 + rand()
      const [x, z] = [Math.cos(angle) * 0.13, Math.sin(angle) * 0.13]
      const tall = 0.5 + rand() * 0.18
      parts.push(blade(x, z, tall, [x * 0.5, 0, z * 0.5], 0.018, '#dcb552', '#8f8a3c'))
      parts.push(tinted(new ConeGeometry(0.046, 0.3, 3, 1, true).translate(x * 1.5, tall + 0.09, z * 1.5), i % 3 ? '#f3d174' : '#e6bd58', '#c08f35', Skin.plain))
    }
    return joined(parts)
  }
  for (let i = 0; i < 9; i += 1) {
    const angle = i * 2.4 + rand()
    const [x, z] = [Math.cos(angle) * 0.12, Math.sin(angle) * 0.12]
    const tall = 0.5 + rand() * 0.18
    parts.push(blade(x, z, tall, [x * 0.5, 0, z * 0.5], 0.013, '#dcb552', '#8f8a3c'))
    if (i % 2) parts.push(blade(x, z, tall * 0.55, [x * 1.4, 0, z * 1.4], 0.016, '#c9b257', '#7f8a3a'))
    const tone = i % 3 ? '#f3d174' : '#e6bd58'
    // Зёрна сидят ёлочкой, сверху торчат усы.
    parts.push(tinted(new ConeGeometry(0.034, 0.17, 5).scale(1, 1, 0.7).translate(x * 1.5, tall + 0.05, z * 1.5), tone, '#c08f35', Skin.plain))
    parts.push(tinted(new ConeGeometry(0.04, 0.07, 5).rotateX(Math.PI).translate(x * 1.5, tall - 0.005, z * 1.5), '#d8a845', '#b98631', Skin.plain))
    parts.push(blade(x * 1.5, z * 1.5, 0.1, [x * 0.3, 0, z * 0.3], 0.018, '#f7e2a0', '#e6c264').translate(0, tall + 0.1, 0))
  }
  return joined(parts)
}

/** Камыш и рогоз: листья пучком, над ними бурые початки. */
export function reedShapes(): BufferGeometry[] {
  return [41, 42].map((seed, kind) => {
    const rand = mulberry32(seed)
    const parts: BufferGeometry[] = []
    for (let i = 0; i < 18; i += 1) {
      const angle = i * 2.4 + rand()
      const reach = 0.12 + rand() * 0.3
      parts.push(blade(Math.cos(angle) * 0.1, Math.sin(angle) * 0.1, 0.45 + rand() * 0.6, [Math.cos(angle) * reach, 0, Math.sin(angle) * reach], 0.014 + rand() * 0.012, i % 4 ? '#9aba5c' : '#c2b56a', '#3f6a30'))
    }
    for (let i = 0; i < 3 + kind; i += 1) {
      const angle = i * 2.1 + kind
      const [x, z] = [Math.cos(angle) * 0.11, Math.sin(angle) * 0.11]
      const tall = 0.86 + rand() * 0.34
      const tip: Spot = [x * 1.7, tall, z * 1.7]
      parts.push(limb([x, 0, z], tip, 0.012, 0.01, ['#8aa552', '#4a7034'], 3))
      parts.push(tinted(new CapsuleGeometry(0.034, 0.17, 3, 8).translate(...tip), '#8a5a34', '#5e3a20'))
      parts.push(tinted(new ConeGeometry(0.011, 0.12, 3).translate(tip[0], tall + 0.15, tip[2]), '#c9b07a'))
    }
    return joined(parts)
  })
}

/** Кувшинки: листья с вырезом, на втором виде ещё и цветок. */
export function lilyShapes(): BufferGeometry[] {
  const pad = (x: number, z: number, radius: number, turn: number) => tinted(new CylinderGeometry(radius, radius * 0.94, 0.018, 11, 1, false, turn, 5.7).translate(x, 0.012, z), '#6f9c48', '#3f6e35')
  const bloom = (x: number, z: number, color: string) => {
    const petals = Array.from({ length: 11 }, (_, i) => {
      const inner = i > 6
      const petal = new ConeGeometry(0.036, inner ? 0.12 : 0.16, 4).scale(1, 1, 0.45).translate(0, 0.07, 0).rotateX(inner ? 0.45 : 1.05)
      return tinted(petal.rotateY((i / (inner ? 4 : 7)) * Math.PI * 2 + (inner ? 0.3 : 0)).translate(x, 0.035, z), inner ? '#fff4ee' : color, color)
    })
    return [...petals, tinted(new IcosahedronGeometry(0.034, 0).translate(x, 0.075, z), '#f2c23e')]
  }
  return [
    joined([pad(0, 0, 0.3, 0.4), pad(0.44, 0.16, 0.2, 2.6), pad(-0.14, 0.42, 0.17, 4.4)]),
    joined([pad(0, 0, 0.32, 1.4), pad(-0.42, 0.2, 0.22, 3.2), pad(0.2, -0.44, 0.18, 5), ...bloom(0.08, 0.06, '#f3a6bd'), ...bloom(-0.4, 0.22, '#fbe9ee')]),
  ]
}

/** Флаг на цели: древко в груде камней. Полотнище рисуется отдельно, оно развевается. */
export function goalPoleShape(): BufferGeometry {
  const stones = [0, 1, 2, 3, 4, 5].map((i) => tinted(new IcosahedronGeometry(0.13 + (i % 2) * 0.04, 0).translate(Math.cos(i * 1.05) * 0.17, 0.06, Math.sin(i * 1.05) * 0.17), i % 2 ? '#b5ac9a' : '#978e7e', '#6d665a'))
  return joined([
    ...stones,
    limb([0, 0, 0], [0, 1.95, 0], 0.042, 0.03),
    tinted(new IcosahedronGeometry(0.075, 0).translate(0, 2, 0), '#e6bb4a', '#b98a28'),
    tinted(new CylinderGeometry(0.05, 0.05, 0.05, 6).translate(0, 1.42, 0), '#e6bb4a'),
  ])
}
