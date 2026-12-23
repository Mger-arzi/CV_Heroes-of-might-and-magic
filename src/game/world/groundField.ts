import { ClampToEdgeWrapping, DataTexture, DataUtils, HalfFloatType, LinearFilter, RGBAFormat, RGFormat, UnsignedByteType } from 'three'
import { CASTLES, HOUSES, LANDMARKS, SITES } from '../../config/worldConfig.ts'
import { roadEdgeDistance } from '../navigation/RoadGraph.ts'
import { waterDistance } from '../navigation/waterMath.ts'
import { heightAt } from './height.ts'
import { roadLanterns } from './lanterns.ts'
import { getNature } from './scatter.ts'

/** Половина стороны участка, для которого запечено поле. Дальше только холмы и лес. */
export const FIELD_HALF = 90
const SIZE = 512
const ROAD_REACH = 44

/** Дворы замков и вытоптанные места у построек: круги [x, z, радиус]. */
const YARDS: [number, number, number][] = [
  ...CASTLES.map((item): [number, number, number] => [item.position.x, item.position.z, ((item.size ?? 11) / 11) * 6.9]),
  ...SITES.map((item): [number, number, number] => [item.position.x, item.position.z, item.size * 0.5]),
  ...LANDMARKS.map((item): [number, number, number] => [item.x, item.z, 1.7]),
  ...HOUSES.map((item): [number, number, number] => [item.x, item.z, item.kind === 'tavern' ? 2.6 : 1.75]),
]

function yardDistance(x: number, z: number): number {
  let best = 40
  for (const [cx, cz, radius] of YARDS) best = Math.min(best, Math.hypot(x - cx, z - cz) - radius)
  return best
}

let texture: DataTexture | null = null

/**
 * Расстояния до воды, дороги и дворов плюс высота земли, по каналам RGBA.
 * По этому полю шейдеры земли и воды рисуют берег, мостовую и пену без зубцов сетки.
 */
export function groundField(): DataTexture {
  if (texture) return texture
  const data = new Uint16Array(SIZE * SIZE * 4)
  const half = DataUtils.toHalfFloat
  for (let row = 0; row < SIZE; row += 1) {
    const z = ((row + 0.5) / SIZE - 0.5) * FIELD_HALF * 2
    for (let column = 0; column < SIZE; column += 1) {
      const x = ((column + 0.5) / SIZE - 0.5) * FIELD_HALF * 2
      const index = (row * SIZE + column) * 4
      const inside = Math.abs(x) < ROAD_REACH && Math.abs(z) < ROAD_REACH
      const water = waterDistance(x, z)
      data[index] = half(Math.min(water, 40))
      data[index + 1] = half(inside ? roadEdgeDistance(x, z) : 40)
      data[index + 2] = half(inside ? yardDistance(x, z) : 40)
      // Высота нужна только воде, а она рядом с берегом.
      data[index + 3] = half(water < 5 ? heightAt(x, z) : 5)
    }
  }
  texture = new DataTexture(data, SIZE, SIZE, RGBAFormat, HalfFloatType)
  texture.magFilter = LinearFilter
  texture.minFilter = LinearFilter
  texture.wrapS = ClampToEdgeWrapping
  texture.wrapT = ClampToEdgeWrapping
  texture.needsUpdate = true
  return texture
}

/** Читает готовое поле на процессоре: расстояния до воды, дороги и двора в любой точке. */
export function fieldReader(): (x: number, z: number) => [number, number, number] {
  const data = groundField().image.data as Uint16Array
  const read = DataUtils.fromHalfFloat
  const result: [number, number, number] = [0, 0, 0]
  return (x, z) => {
    const gx = Math.max(0, Math.min(SIZE - 1.001, (x / (FIELD_HALF * 2) + 0.5) * SIZE - 0.5))
    const gz = Math.max(0, Math.min(SIZE - 1.001, (z / (FIELD_HALF * 2) + 0.5) * SIZE - 0.5))
    const column = Math.floor(gx)
    const row = Math.floor(gz)
    const fx = gx - column
    const fz = gz - row
    const index = (row * SIZE + column) * 4
    for (let i = 0; i < 3; i += 1) {
      const near = read(data[index + i]) * (1 - fx) + read(data[index + 4 + i]) * fx
      const far = read(data[index + SIZE * 4 + i]) * (1 - fx) + read(data[index + SIZE * 4 + 4 + i]) * fx
      result[i] = near * (1 - fz) + far * fz
    }
    return result
  }
}

/** Чем заслонено небо у земли: круги [x, z, радиус, сила]. */
function occluders(): [number, number, number, number][] {
  const nature = getNature()
  return [
    ...nature.pines.map((item): [number, number, number, number] => [item.x, item.z, 2 * item.scale, 0.8]),
    ...nature.clumps.map((item): [number, number, number, number] => [item.x, item.z, 3.4 * item.scale, 0.7]),
    ...nature.oaks.map((item): [number, number, number, number] => [item.x, item.z, 2.1 * item.scale, 0.75]),
    ...nature.bushes.map((item): [number, number, number, number] => [item.x, item.z, 1.1 * item.scale, 0.6]),
    ...nature.rocks.map((item): [number, number, number, number] => [item.x, item.z, 1.2 * item.scale, 0.5]),
    ...roadLanterns().map((item): [number, number, number, number] => [item.x, item.z, 0.7, 0.5]),
    ...HOUSES.map((item): [number, number, number, number] => [item.x, item.z, item.kind === 'tavern' ? 3.3 : 2.7, 0.9]),
    ...LANDMARKS.map((item): [number, number, number, number] => [item.x, item.z, 2.5, 0.75]),
    ...SITES.map((item): [number, number, number, number] => [item.position.x, item.position.z, item.size * 0.62, 0.9]),
    ...CASTLES.map((item): [number, number, number, number] => [item.position.x, item.position.z, (item.size ?? 11) * 0.78, 0.95]),
  ]
}

/**
 * R — тёплый свет фонарей, костра и окон на земле, включается вечером.
 * G — мягкое затенение под кронами и у стен: видеокарта получает его даром, вместо расчёта каждый кадр.
 */
export function lightField(): DataTexture {
  const spots: [number, number, number, number][] = roadLanterns().map((item) => [item.x + Math.sin(item.rot) * 0.4, item.z + Math.cos(item.rot) * 0.4, 4.2, 0.85])
  for (const item of LANDMARKS) if (item.kind === 'camp') spots.push([item.x, item.z, 6.5, 1])
  for (const house of HOUSES) {
    const length = Math.hypot(house.face.x - house.x, house.face.z - house.z) || 1
    spots.push([house.x + ((house.face.x - house.x) / length) * 1.6, house.z + ((house.face.z - house.z) / length) * 1.6, 3.6, 0.7])
  }
  for (const castle of CASTLES) spots.push([castle.approach.x, castle.approach.z, 7, 0.6])
  for (const site of SITES) spots.push([site.position.x, site.position.z, site.size * 0.85, 0.5])

  const data = new Uint8Array(SIZE * SIZE * 2)
  stamp(data, spots, 0, (light, reach, power) => Math.min(255, light + (1 - reach) ** 2 * power * 255))
  stamp(data, occluders(), 1, (dark, reach, power) => 255 - (255 - dark) * (1 - power * (1 - reach * reach) ** 2))
  const map = new DataTexture(data, SIZE, SIZE, RGFormat, UnsignedByteType)
  map.magFilter = LinearFilter
  map.minFilter = LinearFilter
  map.unpackAlignment = 1
  map.needsUpdate = true
  return map
}

/** Рисует круги в один канал карты. */
function stamp(data: Uint8Array, spots: [number, number, number, number][], channel: number, paint: (now: number, reach: number, power: number) => number) {
  const cell = (FIELD_HALF * 2) / SIZE
  for (const [x, z, radius, power] of spots) {
    const left = Math.floor((x - radius + FIELD_HALF) / cell)
    const top = Math.floor((z - radius + FIELD_HALF) / cell)
    const span = Math.ceil((radius * 2) / cell) + 1
    for (let row = top; row <= top + span; row += 1) {
      for (let column = left; column <= left + span; column += 1) {
        const reach = Math.hypot((column + 0.5) * cell - FIELD_HALF - x, (row + 0.5) * cell - FIELD_HALF - z) / radius
        if (reach >= 1) continue
        if (row < 0 || column < 0 || row >= SIZE || column >= SIZE) continue
        const index = (row * SIZE + column) * 2 + channel
        data[index] = paint(data[index], reach, power)
      }
    }
  }
}
