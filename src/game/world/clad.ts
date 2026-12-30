import { BufferAttribute, Color, Float32BufferAttribute, Int16BufferAttribute, type BufferGeometry } from 'three'
import { Skin, type SkinId } from './skins.ts'

interface Shaped extends BufferGeometry {
  parameters?: Partial<Record<'width' | 'height' | 'depth' | 'widthSegments' | 'heightSegments' | 'depthSegments' | 'radiusTop' | 'radiusBottom' | 'radialSegments' | 'radius', number>>
}

const hsl = { h: 0, s: 0, l: 0 }
const probe = new Color()
const guesses = new Map<string, SkinId>()

/** Поверхность по цвету: краски дерева, камня, соломы и побелки в наборе не пересекаются. */
export function skinOf(color: string): SkinId {
  const known = guesses.get(color)
  if (known !== undefined) return known
  probe.set(color).getHSL(hsl, 'srgb')
  const [h, s, l] = [hsl.h * 360, hsl.s, hsl.l]
  let skin: SkinId = Skin.plain
  if (h >= 36 && h <= 50 && s >= 0.66 && s < 0.93 && l > 0.38 && l < 0.64) skin = Skin.gilt
  else if (s < 0.14 && l < 0.32) skin = Skin.iron
  else if (h >= 70 && h <= 165 && s > 0.15 && l < 0.5) skin = Skin.leaf
  else if (h >= 17 && h <= 44 && s >= 0.24 && l <= 0.5) skin = Skin.wood
  else if (h >= 36 && h <= 47 && s > 0.4 && s < 0.66 && l > 0.5 && l < 0.68) skin = Skin.thatch
  else if (h >= 30 && h <= 52 && s >= 0.3 && l >= 0.68) skin = Skin.plaster
  else if (h >= 22 && h <= 62 && s < 0.31 && l >= 0.38 && l < 0.92) skin = Skin.dressed
  guesses.set(color, skin)
  return skin
}

/** То же, но большой тёсаный блок складывается из камней: цельная глыба в рост человека похожа на бетон. */
export function skinFor(part: BufferGeometry, color: string): SkinId {
  const skin = skinOf(color)
  const { width = 0, height = 0, depth = 0 } = (part as Shaped).parameters ?? {}
  return skin === Skin.dressed && part.type === 'BoxGeometry' && height > 0.9 && Math.max(width, depth) > 0.36 ? Skin.masonry : skin
}

/** Рисунок ложится по местам в замке, а не по детали: ряды камня сходятся у соседних стен. */
const laid = (skin: SkinId) => skin === Skin.masonry || skin === Skin.plaster || skin === Skin.thatch || skin === Skin.planks

/**
 * Готовит деталь к общему материалу: развёртка в метрах, номер поверхности, расстояние до рёбер для фаски.
 * `zoom` больше единицы делает рисунок мельче.
 */
export function clad(source: BufferGeometry, skin: SkinId, zoom = 1): BufferGeometry {
  const { type, parameters = {} } = source as Shaped
  const geometry = source.index ? source.toNonIndexed() : source
  const position = geometry.getAttribute('position') as BufferAttribute
  const count = position.count
  const tube = type === 'CylinderGeometry' || type === 'ConeGeometry'
  if (!geometry.getAttribute('normal') || (tube && (parameters.radialSegments ?? 0) < 7)) geometry.computeVertexNormals()
  const native = geometry.getAttribute('uv') as BufferAttribute | undefined
  const uv = new Float32Array(count * 2)
  const rim = new Int16Array(count * 4)
  // Одинаковые детали не должны показывать один и тот же сучок.
  const jump = (Math.abs(position.getX(0) * 7.31 + position.getY(0) * 3.77 + position.getZ(0) * 5.13) % 1) * 9

  const project = (from: number, to: number) => {
    const { array } = position
    for (let i = from; i < to; i += 3) {
      const [ax, ay, az] = [array[i * 3], array[i * 3 + 1], array[i * 3 + 2]]
      const [ux, uy, uz] = [array[i * 3 + 3] - ax, array[i * 3 + 4] - ay, array[i * 3 + 5] - az]
      const [vx, vy, vz] = [array[i * 3 + 6] - ax, array[i * 3 + 7] - ay, array[i * 3 + 8] - az]
      const [nx, ny, nz] = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx]
      const flat = Math.hypot(nx, nz)
      const size = Math.hypot(flat, ny) || 1
      for (let k = i; k < i + 3; k += 1) {
        const [x, y, z] = [array[k * 3], array[k * 3 + 1], array[k * 3 + 2]]
        if (flat < size * 0.5) {
          uv[k * 2] = x
          uv[k * 2 + 1] = z
          continue
        }
        const [tx, tz] = [nz / flat, -nx / flat]
        uv[k * 2] = x * tx + z * tz
        // Вдоль ската: на отвесной стене это просто высота.
        uv[k * 2 + 1] = (y * flat) / size - ((x * nx + z * nz) / flat) * (ny / size)
      }
    }
  }

  if (type === 'BoxGeometry' && native) {
    const { width: w = 1, height: h = 1, depth: d = 1, widthSegments: ws = 1, heightSegments: hs = 1, depthSegments: ds = 1 } = parameters
    const faces: [number, number, number][] = [[d, h, ds * hs], [d, h, ds * hs], [w, d, ws * ds], [w, d, ws * ds], [w, h, ws * hs], [w, h, ws * hs]]
    const longest = Math.max(w, h, d)
    if (laid(skin)) project(0, count)
    let i = 0
    for (const [wide, tall, cells] of faces) {
      for (const end = i + cells * 6; i < end; i += 1) {
        const [u, v] = [(native.getX(i) - 0.5) * wide, (native.getY(i) - 0.5) * tall]
        rim[i * 4] = u * 1000
        rim[i * 4 + 1] = v * 1000
        rim[i * 4 + 2] = Math.min(32000, wide * 500)
        rim[i * 4 + 3] = Math.min(32000, tall * 500)
        if (laid(skin)) continue
        if (skin === Skin.tiles) {
          // Ряд черепицы начинается ровно от нижнего края плиты.
          uv[i * 2] = u + Math.round(jump * 5) * 0.2
          uv[i * 2 + 1] = native.getY(i) * tall + Math.round(jump * 3) * 0.4
          continue
        }
        const turn = skin === Skin.wood && tall === longest && wide !== longest
        uv[i * 2] = (turn ? v : u) + jump
        uv[i * 2 + 1] = (turn ? u : v) + jump * 0.7
      }
    }
  } else if (tube && native) {
    const { radialSegments: rs = 8, heightSegments: hs = 1, height = 1 } = parameters
    const [top, bottom] = type === 'ConeGeometry' ? [0, parameters.radius ?? 1] : [parameters.radiusTop ?? 1, parameters.radiusBottom ?? 1]
    const side = Math.min(count, (rs * hs * 2 - (top > 0 ? 0 : rs) - (bottom > 0 ? 0 : rs)) * 3)
    const round = Math.PI * 2 * Math.max(top, bottom)
    const along = skin === Skin.wood || skin === Skin.planks || skin === Skin.dressed
    for (let i = 0; i < side; i += 1) {
      const [u, v] = [native.getX(i) * round, laid(skin) ? position.getY(i) : native.getY(i) * height]
      uv[i * 2] = along ? v + jump : u
      uv[i * 2 + 1] = along ? u + jump * 0.7 : v
    }
    project(side, count)
  } else project(0, count)

  if (zoom !== 1) for (let i = 0; i < uv.length; i += 1) uv[i] *= zoom
  geometry.setAttribute('uv', new BufferAttribute(uv, 2))
  geometry.setAttribute('skin', new Float32BufferAttribute(new Float32Array(count).fill(skin), 1))
  geometry.setAttribute('rim', new Int16BufferAttribute(rim, 4))
  return geometry
}
