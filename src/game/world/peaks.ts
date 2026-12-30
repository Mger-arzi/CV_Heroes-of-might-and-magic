import { BufferGeometry, DataArrayTexture, Float32BufferAttribute, LinearFilter, LinearMipmapLinearFilter, Uint32BufferAttribute } from 'three'
import { once } from '../math.ts'
import { massif, RELIEF, SPAN, type Massif } from './erosion.ts'

/** Зерно каждой горы и высота, с которой начинается снег. */
const KINDS = [
  { seed: 3, snow: 0.4 },
  { seed: 21, snow: 0.56 },
  { seed: 8, snow: 0.46 },
]

export interface Range {
  /** Подробная гора для карты и лёгкая для горизонта. */
  near: BufferGeometry[]
  far: BufferGeometry[]
  map: DataArrayTexture
}

/** Насколько подошва горы уходит вниз и наружу, в долях её размера. */
const FOOT_DEEP = 0.5
const FOOT_OUT = 0.3

/** Сетка по карте высот. Каждый квадрат делится по более пологой диагонали, чтобы гребни не дробились. */
function sheet({ height }: Massif, cells: number, layer: number): BufferGeometry {
  const across = cells + 1
  const positions = new Float32Array(across * across * 3)
  const kind = new Float32Array(across * across * 2)
  for (let j = 0, at = 0; j < across; j += 1) {
    for (let i = 0; i < across; i += 1, at += 1) {
      const [u, v] = [Math.min(RELIEF - 1, Math.round((i / cells) * (RELIEF - 1))), Math.min(RELIEF - 1, Math.round((j / cells) * (RELIEF - 1)))]
      positions.set([((u + 0.5) / RELIEF) * SPAN * 2 - SPAN, height[v * RELIEF + u], ((v + 0.5) / RELIEF) * SPAN * 2 - SPAN], at * 3)
      kind.set([layer, KINDS[layer].snow], at * 2)
    }
  }
  const index: number[] = []
  const y = (at: number) => positions[at * 3 + 1]
  for (let j = 0; j < cells; j += 1) {
    for (let i = 0; i < cells; i += 1) {
      const [a, b] = [j * across + i, j * across + i + 1]
      const [c, d] = [a + across, b + across]
      // Под землёй сетка не нужна.
      if (Math.max(y(a), y(b), y(c), y(d)) < -0.12) continue
      if (Math.abs(y(a) - y(d)) < Math.abs(y(b) - y(c))) index.push(a, c, d, a, d, b)
      else index.push(a, c, b, b, c, d)
    }
  }
  // Подошва: край горы продолжается вниз и наружу. На склоне он уходит в землю, а не висит над ней.
  const edges = new Map<number, [number, number]>()
  for (let i = 0; i < index.length; i += 3) {
    for (let k = 0; k < 3; k += 1) {
      const [from, to] = [index[i + k], index[i + ((k + 1) % 3)]]
      if (!edges.delete(to * across * across + from)) edges.set(from * across * across + to, [from, to])
    }
  }
  const foot: number[] = []
  const sole = new Map<number, number>()
  const below = (at: number) => {
    let id = sole.get(at)
    if (id === undefined) {
      id = across * across + sole.size
      sole.set(at, id)
      const [x, z] = [positions[at * 3], positions[at * 3 + 2]]
      const out = 1 + FOOT_OUT / Math.max(0.2, Math.hypot(x, z))
      foot.push(x * out, y(at) - FOOT_DEEP, z * out)
    }
    return id
  }
  for (const [from, to] of edges.values()) index.push(to, from, below(from), to, below(from), below(to))

  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new Float32BufferAttribute([...positions, ...foot], 3))
  geometry.setAttribute('kind', new Float32BufferAttribute([...kind, ...Array.from({ length: sole.size }, () => [layer, KINDS[layer].snow]).flat()], 2))
  geometry.setIndex(new Uint32BufferAttribute(index, 1))
  geometry.computeVertexNormals()
  return geometry
}

function built(massifs: Massif[]): Range {
  const layer = RELIEF * RELIEF * 4
  const data = new Uint8Array(layer * massifs.length)
  massifs.forEach(({ map }, i) => data.set(map, i * layer))
  const map = new DataArrayTexture(data, RELIEF, RELIEF, massifs.length)
  map.magFilter = LinearFilter
  map.minFilter = LinearMipmapLinearFilter
  map.generateMipmaps = true
  map.anisotropy = 4
  map.needsUpdate = true
  return { near: massifs.map((item, i) => sheet(item, 76, i)), far: massifs.map((item, i) => sheet(item, 36, i)), map }
}

/** Горы готовятся в фоновом потоке. Если он недоступен, считаются здесь же. */
export const range = once(
  () =>
    new Promise<Range>((resolve) => {
      const seeds = KINDS.map(({ seed }) => seed)
      const worker = new Worker(new URL('./peaks.worker.ts', import.meta.url), { type: 'module' })
      const finish = (massifs: Massif[]) => {
        worker.terminate()
        resolve(built(massifs))
      }
      worker.onmessage = ({ data }: MessageEvent<Massif[]>) => finish(data)
      worker.onerror = () => finish(seeds.map(massif))
      worker.postMessage(seeds)
    }),
)
