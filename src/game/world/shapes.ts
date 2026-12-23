import {
  BufferGeometry,
  Color,
  ConeGeometry,
  CylinderGeometry,
  DoubleSide,
  Float32BufferAttribute,
  IcosahedronGeometry,
  MeshLambertMaterial,
  OctahedronGeometry,
  Quaternion,
  Vector3,
} from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { mulberry32 } from '../math.ts'
import { blend } from '../materials.ts'

/** Гранёные фигуры с цветом в вершинах: в одном стиле с деревьями из набора. */
export const facetMaterial = new MeshLambertMaterial({ vertexColors: true, flatShading: true })
export const foliageMaterial = facetMaterial.clone()
export const grassBladeMaterial = new MeshLambertMaterial({ vertexColors: true, side: DoubleSide })
blend(facetMaterial)
blend(foliageMaterial, { wind: 0.035, leafy: true })
blend(grassBladeMaterial, { wind: 0.16 })

/** Красит часть и приводит её к виду, в котором части можно склеить. Снизу цвет темнее. */
export function tinted(source: BufferGeometry, top: string, bottom = top): BufferGeometry {
  const geometry = source.index ? source.toNonIndexed() : source
  geometry.deleteAttribute('uv')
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

export function joined(parts: BufferGeometry[]): BufferGeometry {
  return mergeGeometries(parts) as BufferGeometry
}

export type Spot = [number, number, number]

export const BARK: [string, string] = ['#7a5433', '#4d331f']

/** Ветка или ствол между двумя точками. */
export function limb(from: Spot, to: Spot, low: number, high: number, colors = BARK, sides = 6): BufferGeometry {
  const start = new Vector3(...from)
  const line = new Vector3(...to).sub(start)
  const part = new CylinderGeometry(high, low, line.length(), sides, 1, true)
  part.applyQuaternion(new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), line.clone().normalize()))
  start.addScaledVector(line, 0.5)
  return tinted(part.translate(start.x, start.y, start.z), ...colors)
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

export function bushShape(): BufferGeometry {
  return joined([
    tinted(lump(0, 0.32, 0, 0.5, 0.8, 5), '#6c8b3f', '#34562a'),
    tinted(lump(0.42, 0.24, 0.14, 0.34, 0.8, 6), '#63813b', '#305027'),
    tinted(lump(-0.34, 0.24, 0.2, 0.32, 0.8, 7), '#759345', '#385a2c'),
  ])
}

export function tuftShape(): BufferGeometry {
  const rand = mulberry32(12)
  const positions: number[] = []
  const colors: number[] = []
  const normals: number[] = []
  const low = new Color('#3d6c2c')
  const high = new Color('#93b657')
  for (let i = 0; i < 7; i += 1) {
    const angle = (i / 7) * Math.PI * 2 + rand()
    const height = 0.3 + rand() * 0.28
    const reach = 0.12 + rand() * 0.14
    const x = Math.cos(angle) * 0.07
    const z = Math.sin(angle) * 0.07
    const sx = -Math.sin(angle) * 0.045
    const sz = Math.cos(angle) * 0.045
    positions.push(x + sx, 0, z + sz, x - sx, 0, z - sz, x + Math.cos(angle) * reach, height, z + Math.sin(angle) * reach)
    normals.push(0, 1, 0, 0, 1, 0, 0, 1, 0)
    colors.push(low.r, low.g, low.b, low.r, low.g, low.b, high.r, high.g, high.b)
  }
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3))
  geometry.setAttribute('normal', new Float32BufferAttribute(normals, 3))
  geometry.setAttribute('color', new Float32BufferAttribute(colors, 3))
  return geometry
}

/** Белый венчик: цвет каждому цветку даёт оттенок экземпляра. */
export function flowerShape(): BufferGeometry {
  return joined([
    tinted(new ConeGeometry(0.018, 0.3, 3).translate(0, 0.15, 0), '#4e7a34'),
    tinted(new ConeGeometry(0.095, 0.07, 6).rotateX(Math.PI).translate(0, 0.32, 0), '#ffffff', '#d9d2c4'),
  ])
}

/** Кустик пшеницы: стебли с колосьями. */
export function wheatShape(): BufferGeometry {
  const rand = mulberry32(51)
  const parts: BufferGeometry[] = []
  for (let i = 0; i < 8; i += 1) {
    const angle = i * 2.4 + rand()
    const [x, z] = [Math.cos(angle) * 0.12, Math.sin(angle) * 0.12]
    const tall = 0.5 + rand() * 0.16
    parts.push(blade(x, z, tall, [x * 0.5, 0, z * 0.5], 0.022, '#d9b04a', '#8f8a3c'))
    const ear = new OctahedronGeometry(0.05, 0).scale(0.62, 2, 0.62).translate(x * 1.5, tall + 0.04, z * 1.5)
    parts.push(tinted(ear, '#f0cd6a', '#c9973a'))
  }
  return joined(parts)
}

/** Травинка или стебель: узкий треугольник, освещённый как земля вокруг. */
function blade(x: number, z: number, height: number, lean: Spot, width: number, top: string, bottom: string): BufferGeometry {
  const side = Math.atan2(lean[2], lean[0]) + Math.PI / 2
  const [sx, sz] = [Math.cos(side) * width, Math.sin(side) * width]
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new Float32BufferAttribute([x + sx, 0, z + sz, x - sx, 0, z - sz, x + lean[0], height, z + lean[2]], 3))
  geometry.setAttribute('normal', new Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0], 3))
  return tinted(geometry, top, bottom)
}

/** Камыш и рогоз: листья пучком, над ними бурые початки. */
export function reedShapes(): BufferGeometry[] {
  return [41, 42].map((seed, kind) => {
    const rand = mulberry32(seed)
    const parts: BufferGeometry[] = []
    for (let i = 0; i < 10; i += 1) {
      const angle = i * 2.4 + rand()
      const reach = 0.12 + rand() * 0.24
      parts.push(blade(Math.cos(angle) * 0.1, Math.sin(angle) * 0.1, 0.55 + rand() * 0.45, [Math.cos(angle) * reach, 0, Math.sin(angle) * reach], 0.03, '#93b257', '#3f6a30'))
    }
    for (let i = 0; i < 3 + kind; i += 1) {
      const angle = i * 2.1 + kind
      const [x, z] = [Math.cos(angle) * 0.11, Math.sin(angle) * 0.11]
      const tall = 0.86 + rand() * 0.34
      const tip: Spot = [x * 1.7, tall, z * 1.7]
      parts.push(limb([x, 0, z], tip, 0.012, 0.01, ['#8aa552', '#4a7034'], 3))
      parts.push(tinted(new CylinderGeometry(0.034, 0.037, 0.2, 6).translate(...tip), '#8a5a34', '#5e3a20'))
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

/** Кучевое облако: плоское снизу, с тенью под брюхом. */
export function cloudShape(): BufferGeometry {
  const puffs: [number, number, number, number, number][] = [
    [0, 0.12, 0, 0.92, 0.86], [0.88, -0.1, 0.12, 0.66, 0.8], [-0.86, -0.08, 0.06, 0.7, 0.8], [0.38, 0.32, -0.34, 0.62, 0.86], [-0.4, 0.36, -0.2, 0.58, 0.9],
    [1.42, -0.28, 0, 0.4, 0.76], [-1.42, -0.28, -0.08, 0.42, 0.76], [0.3, -0.12, 0.6, 0.56, 0.72], [-0.44, -0.16, 0.58, 0.5, 0.72],
  ]
  return joined(
    puffs.map(([x, y, z, radius, squash], i) => {
      const puff = tinted(new IcosahedronGeometry(radius, 3).scale(1, squash, 1).translate(x, y, z), '#ffffff', i < 5 ? '#eef3f9' : '#e2eaf3')
      const position = puff.getAttribute('position')
      const normal = puff.getAttribute('normal')
      const out = new Vector3()
      for (let k = 0; k < position.count; k += 1) {
        // Нормали тянутся вверх: у облака нет чёрного низа и граней.
        out.set(position.getX(k) - x, position.getY(k) - y, position.getZ(k) - z).normalize()
        out.set(out.x * 0.55, out.y * 0.45 + 0.85, out.z * 0.55).normalize()
        normal.setXYZ(k, out.x, out.y, out.z)
        position.setY(k, Math.max(position.getY(k), -0.42))
      }
      return puff
    }),
  )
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
