import {
  BufferGeometry,
  Color,
  ConeGeometry,
  CylinderGeometry,
  DoubleSide,
  Float32BufferAttribute,
  IcosahedronGeometry,
  MeshLambertMaterial,
} from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { mulberry32, smoothstep } from '../math.ts'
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

function lump(x: number, y: number, z: number, radius: number, squash: number, seed: number) {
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

export function oakShape(): BufferGeometry {
  return joined([
    tinted(new CylinderGeometry(0.13, 0.25, 1.5, 6).translate(0, 0.7, 0), '#7a5433', '#573a22'),
    tinted(lump(0, 2.15, 0, 0.98, 0.86, 1), '#6d8f3e', '#33572a'),
    tinted(lump(0.68, 1.85, 0.2, 0.66, 0.85, 2), '#62823a', '#2e5027'),
    tinted(lump(-0.55, 1.9, 0.42, 0.62, 0.85, 3), '#688a3b', '#305328'),
    tinted(lump(-0.1, 1.8, -0.62, 0.62, 0.85, 4), '#5c7c37', '#2b4c25'),
  ])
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

/** Скалистая вершина: трава у подножия, камень выше, снег на высоких. */
export function peakShape(seed: number, snow: boolean): BufferGeometry {
  const rand = mulberry32(seed)
  const rings = 7
  const sides = 13
  const vertex: [number, number, number][] = []
  const twist = Array.from({ length: sides }, () => 0.78 + rand() * 0.44)
  for (let ring = 0; ring <= rings; ring += 1) {
    const t = ring / rings
    for (let side = 0; side < sides; side += 1) {
      const angle = ((side + (ring % 2) * 0.5) / sides) * Math.PI * 2
      const ridge = twist[side] * (0.86 + rand() * 0.28)
      const radius = (1 - t) ** 1.15 * ridge
      const lift = ring === rings ? 0 : (rand() - 0.5) * 0.09
      vertex.push([Math.cos(angle) * radius, t * (1.04 + twist[side] * 0.05) + (ring ? lift : -0.12), Math.sin(angle) * radius])
    }
  }
  const positions: number[] = []
  const colors: number[] = []
  const grass = new Color('#4b6433')
  const rock = new Color('#7e776c')
  const pale = new Color('#a49c8d')
  const white = new Color('#eef3f6')
  const color = new Color()
  const face = (a: number, b: number, c: number) => {
    const height = (vertex[a][1] + vertex[b][1] + vertex[c][1]) / 3
    color.copy(rock).lerp(pale, rand())
    color.lerp(grass, 1 - smoothstep(0.08, 0.26, height + (rand() - 0.5) * 0.12))
    if (snow && height > 0.66 + (rand() - 0.5) * 0.14) color.copy(white)
    for (const index of [a, b, c]) {
      positions.push(...vertex[index])
      colors.push(color.r, color.g, color.b)
    }
  }
  for (let ring = 0; ring < rings; ring += 1) {
    for (let side = 0; side < sides; side += 1) {
      const next = (side + 1) % sides
      const a = ring * sides + side
      const b = ring * sides + next
      const c = a + sides
      const d = b + sides
      if (ring % 2) {
        face(a, c, d)
        face(a, d, b)
      } else {
        face(a, c, b)
        face(b, c, d)
      }
    }
  }
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3))
  geometry.setAttribute('color', new Float32BufferAttribute(colors, 3))
  geometry.computeVertexNormals()
  return geometry
}
