import { clamp, once, smoothstep } from '../game/math.ts'
import { fieldReader } from '../game/world/groundField.ts'
import { lattice } from '../game/world/groundTextures.ts'
import { heightAt } from '../game/world/height.ts'

/** Радиус круглой карты в мировых единицах: в него входят все замки и подножия гор. */
export const MAP_RADIUS = 53
const SIZE = 500
/** Шаг сетки высот. Рельеф плавный, считать его для каждой точки незачем. */
const STEP = 0.8

type Rgb = [number, number, number]

const GRASS_DARK: Rgb = [104, 142, 66]
const GRASS: Rgb = [142, 176, 80]
const GRASS_LIGHT: Rgb = [194, 204, 112]
const ROCK: Rgb = [150, 138, 116]
const SAND: Rgb = [226, 202, 144]
const SHALLOW: Rgb = [128, 200, 214]
const DEEP: Rgb = [48, 116, 176]
const FOAM: Rgb = [226, 240, 236]
const EARTH: Rgb = [170, 138, 92]
const ROAD: Rgb = [240, 225, 186]
const ROAD_EDGE: Rgb = [104, 76, 42]
const PAPER: Rgb = [232, 208, 152]

/**
 * Земля для мини-карты: луга, холмы с горизонталями, вода с отмелями и дороги.
 * Берега и дороги берутся из того же поля, по которому землю рисует игра.
 */
export const reliefImage = once((): HTMLCanvasElement => {
  const canvas = document.createElement('canvas')
  canvas.width = SIZE
  canvas.height = SIZE
  const ctx = canvas.getContext('2d')
  if (!ctx) return canvas
  const image = ctx.createImageData(SIZE, SIZE)
  const field = fieldReader()
  const broad = lattice(9, 21)
  const small = lattice(46, 22)
  const grain = lattice(190, 23)
  const height = heightGrid()
  const color: Rgb = [0, 0, 0]
  const blend = (target: Rgb, amount: number) => {
    if (amount <= 0) return
    for (let i = 0; i < 3; i += 1) color[i] += (target[i] - color[i]) * amount
  }
  for (let row = 0; row < SIZE; row += 1) {
    const v = row / SIZE
    const z = (v * 2 - 1) * MAP_RADIUS
    for (let column = 0; column < SIZE; column += 1) {
      const u = column / SIZE
      const x = (u * 2 - 1) * MAP_RADIUS
      const out = Math.hypot(x, z)
      if (out > MAP_RADIUS) continue
      const [water, road, yard] = field(x, z)
      const speck = grain(u, v)
      const patch = broad(u, v) * 0.6 + small(u, v) * 0.4
      const level = height(x, z)

      color[0] = GRASS_DARK[0]
      color[1] = GRASS_DARK[1]
      color[2] = GRASS_DARK[2]
      blend(GRASS, smoothstep(0.3, 0.52, patch))
      blend(GRASS_LIGHT, smoothstep(0.5, 0.74, patch))
      blend(ROCK, smoothstep(3.6, 6.5, level + (patch - 0.5) * 3))
      // Свет падает слева: на экране, при обычном повороте карты, это верхний левый угол.
      const slope = (height(x + STEP, z) - height(x - STEP, z)) / (STEP * 2)
      const light = clamp(1 + slope * 1.15, 0.62, 1.38) * (0.93 + speck * 0.14)
      for (let i = 0; i < 3; i += 1) color[i] *= light
      // Горизонтали, как на настоящей топографической карте.
      if (level > 0.9) {
        const line = Math.abs((((level / 1.3) % 1) + 1) % 1 - 0.5)
        blend([72, 66, 34], smoothstep(0.06, 0.01, line) * 0.2)
      }

      blend(EARTH, smoothstep(0.4, -0.5, yard + (patch - 0.5)) * 0.8)
      blend(SAND, smoothstep(1.7, 0.7, water))
      blend(ROAD_EDGE, smoothstep(0.42, 0.24, water) * 0.65)
      if (water < 0.26) {
        blend(SHALLOW, smoothstep(0.26, 0.12, water))
        blend(DEEP, smoothstep(-0.05, -1.3, water))
        blend(FOAM, smoothstep(0.12, 0, Math.abs(water + 0.12)) * 0.75)
        blend(FOAM, smoothstep(0.7, 0.86, small(u, v)) * 0.25)
      }
      // Дорога шире настоящей: иначе на маленькой карте её не видно.
      const lane = road - 0.16
      blend(ROAD_EDGE, smoothstep(0.44, 0.26, lane) * 0.85)
      blend(ROAD, smoothstep(0.2, 0.02, lane))
      if (lane < 0) blend(ROAD_EDGE, smoothstep(0.62, 0.8, speck) * 0.22)

      // К краю карта выцветает до пергамента.
      const worn = smoothstep(MAP_RADIUS - 9, MAP_RADIUS - 0.5, out + (patch - 0.5) * 7)
      blend(PAPER, worn * 0.72)
      const index = (row * SIZE + column) * 4
      image.data[index] = color[0]
      image.data[index + 1] = color[1]
      image.data[index + 2] = color[2]
      image.data[index + 3] = 255
    }
  }
  ctx.putImageData(image, 0, 0)
  return canvas
})

function heightGrid() {
  const reach = MAP_RADIUS + STEP * 2
  const side = Math.ceil((reach * 2) / STEP) + 1
  const values = new Float32Array(side * side)
  for (let row = 0; row < side; row += 1) for (let column = 0; column < side; column += 1) values[row * side + column] = heightAt(column * STEP - reach, row * STEP - reach)
  return (x: number, z: number) => {
    const gx = clamp((x + reach) / STEP, 0, side - 1.001)
    const gz = clamp((z + reach) / STEP, 0, side - 1.001)
    const column = Math.floor(gx)
    const row = Math.floor(gz)
    const fx = gx - column
    const fz = gz - row
    const index = row * side + column
    const near = values[index] * (1 - fx) + values[index + 1] * fx
    const far = values[index + side] * (1 - fx) + values[index + side + 1] * fx
    return near * (1 - fz) + far * fz
  }
}
