import { BoxGeometry, BufferGeometry, ConeGeometry, CylinderGeometry, Float32BufferAttribute, IcosahedronGeometry, TorusGeometry } from 'three'
import { HOUSES } from '../../config/worldConfig.ts'
import { GREY_STONE, Mason, PLANKS, type CastlePlan, type Palette, type Spot } from '../castles/masonry.ts'
import { tube } from '../characters/figure.ts'
import { mulberry32, once } from '../math.ts'
import { surfaceY } from './height.ts'
import type { InstanceItem } from './scatter.ts'
import { Skin } from './skins.ts'

const OAK = '#5b3d25'
const OAK_DARK = '#3f2919'
const IRON = '#3b3734'
const STONES = ['#a89f8e', '#978e7e', '#b5ac9a', '#8d8475']
const RED_TILES = ['#a5392f', '#94322b', '#b04536', '#822a26']
const BROWN_TILES = ['#8a5f3c', '#7b5334', '#976a45', '#6b472c']
const SLATE = ['#5d6f7c', '#526370', '#697c88', '#475763']
const THATCH = ['#cfab5e', '#bf994c', '#dab970', '#a98540']
const WHITE = ['#efe3c6', '#e8dabb', '#f3e9d0']
const OCHRE = ['#e3bd7c', '#dab272', '#e9c688']
const ROSE = ['#e6c3a4', '#deb898', '#ebccb0']

const mason = (roofs: string[], seed: number, extra: Partial<Palette> = {}) => new Mason({ ...GREY_STONE, stones: STONES, roofs, ...extra }, seed)

/** Точка, откуда идёт дым: сдвиг вбок, высота над основанием, сдвиг вперёд. */
type Chimney = [number, number, number]

interface HousePlan {
  plan: CastlePlan
  chimney: Chimney
}

/** Балки фахверка на одной стене: пояс, стойки и раскосы. Стена смотрит вперёд. */
function timber(work: Mason, half: number, low: number, high: number, posts: number[], braces = true) {
  work.box([half * 2, 0.09, 0.06], [0, low, 0.03], OAK, OAK_DARK)
  for (const x of posts) work.box([0.085, high - low, 0.06], [x, (high + low) / 2, 0.03], OAK, OAK_DARK)
  if (!braces) return
  for (const side of [-1, 1]) work.strut([side * (half - 0.06), low, 0.03], [side * (half - 0.34), high - 0.04, 0.03], 0.07)
}

/** Рисунок балок под коньком. */
function gable(work: Mason, width: number, rise: number) {
  work.box([0.085, rise * 0.86, 0.05], [0, rise * 0.43, 0.02], OAK, OAK_DARK)
  for (const side of [-1, 1]) work.strut([side * width * 0.3, 0.04, 0.02], [0, rise * 0.52, 0.02], 0.065)
}

/** Белая хата под соломой, с палисадником. */
const thatchedHome = once((): HousePlan => {
  const work = mason(THATCH, 11)
  const [width, depth, height, rise] = [2, 2.2, 1.2, 1.12]
  const front = depth / 2
  work.house({ width, depth, height, rise, walls: WHITE, rows: 5 })
  // Толстый соломенный конёк, перехваченный жердями.
  work.box([0.36, 0.16, depth + 0.36], [0, height + rise + 0.07, 0], '#b8934a', '#9a7838')
  for (let i = 0; i < 6; i += 1) for (const side of [-1, 1]) work.strut([0, height + rise + 0.2, -1 + i * 0.4], [side * 0.3, height + rise - 0.13, -0.9 + i * 0.4], 0.045)
  for (const turn of [0, Math.PI]) work.place(0, 0, turn, () => work.place(0, front, 0, () => gable(work, width, rise), height))
  for (const side of [-1, 1]) {
    work.casement(side * (width / 2), 0.64, 0.42, (side * Math.PI) / 2, { shutters: '#4b7f86' })
    work.casement(side * (width / 2), 0.64, -0.45, (side * Math.PI) / 2, { shutters: '#4b7f86' })
  }
  work.door(0.3, 0.26, front, 0, { color: '#4b7f86' })
  work.casement(-0.45, 0.7, front, 0, { shutters: '#4b7f86', flowers: true })
  work.casement(0, height + 0.36, front + 0.03, 0, { half: [0.12, 0.13] })
  for (const x of [-0.45, 0.45]) work.casement(x, 0.68, -front, Math.PI, { shutters: '#4b7f86' })
  work.chimney(-0.45, -0.62, 2.5, 0.8)
  return { plan: work.finish(), chimney: [-0.45, 2.55, -0.62] }
})

/** Фахверковый дом под красной черепицей, с навесом над крыльцом. */
const tiledHome = once((): HousePlan => {
  const work = mason(RED_TILES, 12)
  const [width, depth, height, rise] = [2.1, 2.2, 1.25, 1.05]
  const front = depth / 2
  work.house({ width, depth, height, rise, walls: OCHRE, rows: 6 })
  for (const turn of [0, Math.PI]) {
    work.place(0, 0, turn, () => {
      work.place(0, front, 0, () => timber(work, width / 2, 0.33, height, turn ? [-0.35, 0.35] : [-0.08], !!turn))
      work.place(0, front, 0, () => gable(work, width, rise), height)
    })
  }
  for (const side of [-1, 1]) {
    work.place(side * (width / 2), 0, (side * Math.PI) / 2, () => timber(work, front, 0.33, height - 0.05, [-0.36, 0.36]))
    work.casement(side * (width / 2 + 0.01), 0.68, 0, (side * Math.PI) / 2, { flowers: side > 0 })
  }
  work.door(-0.52, 0.26, front, 0, { lamp: 0 })
  work.casement(0.48, 0.72, front, 0, { shutters: '#7d3b2e', flowers: true })
  // Навес на двух столбах.
  for (const x of [-0.92, -0.12]) work.strut([x, -0.5, front + 0.5], [x, 1.16, front + 0.5], 0.09)
  for (let row = 0; row < 3; row += 1) for (let i = 0; i < 4; i += 1) work.add(new BoxGeometry(0.255, 0.06, 0.27).rotateX(0.42).translate(-0.91 + i * 0.26, 1.35 - row * 0.095, front + 0.12 + row * 0.21), RED_TILES[(row * 3 + i) % 4])
  work.lampAt(-0.52, 1.04, front + 0.42)
  work.casement(0.0, height + 0.34, front + 0.04, 0, { half: [0.11, 0.12] })
  work.casement(0, 0.74, -front - 0.01, Math.PI, { half: [0.2, 0.2], flowers: true })
  work.casement(0, height + 0.34, -front - 0.04, Math.PI, { half: [0.11, 0.12] })
  work.chimney(0.62, -0.5, 2.55, 0.9)
  return { plan: work.finish(), chimney: [0.62, 2.6, -0.5] }
})

/** Бревенчатая изба охотника под сланцем. Труба сложена снаружи, сбоку. */
const logHome = once((): HousePlan => {
  const work = mason(SLATE, 13)
  const [width, depth, height, rise] = [2.05, 2.15, 1.2, 1.15]
  const front = depth / 2
  work.house({ width, depth, height, rise, walls: PLANKS, rows: 6, horns: true })
  // Торцы брёвен на углах.
  for (const x of [-1, 1]) for (const z of [-1, 1]) for (let row = 0; row < 4; row += 1) work.add(new CylinderGeometry(0.075, 0.075, 0.34, 6).rotateX(row % 2 ? Math.PI / 2 : 0).rotateZ(row % 2 ? 0 : Math.PI / 2).translate(x * (width / 2 + (row % 2 ? 0 : 0.08)), 0.4 + row * 0.23, z * (front + (row % 2 ? 0.08 : 0))), '#a87d4e', '#7a5530')
  work.door(0, 0.26, front, 0, { color: '#6a4426' })
  for (const x of [-0.66, 0.66]) work.casement(x, 0.72, front + 0.01, 0, { half: [0.13, 0.17] })
  work.casement(0, height + 0.42, front + 0.02, 0, { half: [0.14, 0.15], shutters: '#5d7a45' })
  work.casement(-width / 2 - 0.01, 0.66, 0.1, -Math.PI / 2, { shutters: '#5d7a45', flowers: true })
  work.casement(width / 2 + 0.01, 0.66, 0.5, Math.PI / 2, { shutters: '#5d7a45' })
  for (const x of [-0.45, 0.45]) work.casement(x, 0.7, -front - 0.01, Math.PI, { shutters: '#5d7a45' })
  work.chimney(width / 2 + 0.16, -0.35, 2.6, -0.9, 0.4)
  work.box([0.66, 1.5, 0.66], [width / 2 + 0.12, 0.05, -0.35], '#a89f8e', '#7d7466')
  // Поленница под свесом.
  for (let row = 0; row < 3; row += 1) for (let i = 0; i < 6 - row; i += 1) work.add(new CylinderGeometry(0.08, 0.08, 0.36, 6).rotateZ(Math.PI / 2).translate(-width / 2 - 0.24, 0.02 + row * 0.14, -0.85 + row * 0.08 + i * 0.16), (row + i) % 2 ? '#a87d4e' : '#8c653c', '#5e4227')
  return { plan: work.finish(), chimney: [width / 2 + 0.16, 2.65, -0.35] }
})

/** Дом в два этажа: каменный низ, над ним нависает фахверк. */
const jettiedManor = once((): HousePlan => {
  const work = mason(RED_TILES, 14)
  const low = 1.2
  work.box([2.2, 1.3, 2.4], [0, -0.42, 0], '#8f8676', '#6d6557')
  work.block([2, low, 2.2], [0, 0, 0], 0, STONES, [0.33, 0.2])
  const [width, depth, height, rise] = [2.3, 2.55, 0.98, 1.2]
  const front = depth / 2
  work.place(0, 0, 0, () => work.house({ width, depth, height, rise, walls: WHITE, rows: 7, plinth: false }), low)
  for (const z of [-1, 1]) for (let i = 0; i < 6; i += 1) work.box([0.12, 0.12, 0.24], [-0.95 + i * 0.38, low - 0.06, z * (front - 0.08)], OAK, OAK_DARK)
  for (const turn of [0, Math.PI]) {
    work.place(0, 0, turn, () => {
      work.place(0, front, 0, () => timber(work, width / 2, 0.05, height, [-0.4, 0.4]), low)
      work.place(0, front, 0, () => gable(work, width, rise), low + height)
    })
  }
  for (const side of [-1, 1]) {
    const turn = (side * Math.PI) / 2
    work.place(side * (width / 2), 0, turn, () => timber(work, front, 0.05, height - 0.05, [-0.42, 0.42]), low)
    work.casement(side * (width / 2 + 0.01), low + 0.47, 0, turn, { shutters: '#3f6d8a' })
    work.casement(side * 1.01, 0.66, 0.45, turn, { half: [0.15, 0.16] })
  }
  for (const x of [-0.17, 0.17]) work.casement(x, low + 0.5, front + 0.01, 0, { half: [0.13, 0.2], flowers: true })
  for (const x of [-0.78, 0.78]) work.casement(x, low + 0.5, front + 0.01, 0, { half: [0.11, 0.2] })
  work.door(0, 0.24, 1.1, 0, { steps: 4, color: '#3f6d8a' })
  for (const x of [-0.68, 0.72]) work.casement(x, 0.66, 1.11, 0, { half: [0.15, 0.16] })
  work.casement(0, low + height + 0.45, front + 0.04, 0, { half: [0.14, 0.16] })
  for (const x of [-0.8, 0, 0.8]) work.casement(x, low + 0.5, -front - 0.01, Math.PI, { half: [0.13, 0.19], flowers: x === 0 })
  for (const x of [-0.5, 0.5]) work.casement(x, 0.72, -1.11, Math.PI, { half: [0.15, 0.15] })
  work.casement(0, low + height + 0.45, -front - 0.04, Math.PI, { half: [0.14, 0.16] })
  work.chimney(0.55, -0.7, 3.75, 1.9, 0.42)
  return { plan: work.finish(), chimney: [0.55, 3.8, -0.7] }
})

/** Усадьба буквой Г: длинный дом и крыло с крыльцом. */
const wingedManor = once((): HousePlan => {
  const work = mason(BROWN_TILES, 15)
  const height = 1.75
  const main = { width: 1.7, depth: 2.8, height, rise: 0.95 }
  const wing = { width: 1.25, depth: 1.5, height, rise: 0.8 }
  work.place(0, -0.35, Math.PI / 2, () => work.house({ ...main, walls: ROSE, rows: 5 }))
  work.place(-0.62, 0.62, 0, () => work.house({ ...wing, walls: ROSE, rows: 5 }))
  // Каменный низ и пояс между этажами.
  work.block([2.86, 0.86, 1.76], [0, 0, -0.35], 0, STONES, [0.33, 0.2])
  work.block([1.31, 0.86, 1.56], [-0.62, 0, 0.62], 0, STONES, [0.33, 0.2])
  const face = 0.5
  const wingFace = 1.37
  work.place(-0.62, wingFace, 0, () => {
    timber(work, 0.62, 0.92, height, [], true)
    work.place(0, 0, 0, () => gable(work, wing.width, wing.rise), height)
  })
  work.place(0.72, face, 0, () => timber(work, 0.68, 0.92, height - 0.1, [0], false))
  work.place(0, -1.2, Math.PI, () => timber(work, 1.4, 0.92, height - 0.1, [-0.5, 0.5]))
  for (const side of [-1, 1]) {
    const turn = (side * Math.PI) / 2
    work.place(side * 1.4, -0.35, turn, () => {
      timber(work, 0.85, 0.92, height, [0])
      work.place(0, 0, 0, () => gable(work, main.width, main.rise), height)
    })
    for (const z of [-0.42, 0.42]) work.casement(side * 1.41, 1.36, -0.35 + z, turn, { half: [0.13, 0.17] })
  }
  work.casement(-0.62, 1.36, wingFace + 0.01, 0, { shutters: '#5d7a45', flowers: true })
  work.casement(-0.62, 0.54, wingFace + 0.03, 0, { half: [0.2, 0.17] })
  for (const x of [0.36, 1.06]) work.casement(x, 1.36, face + 0.01, 0, { half: [0.14, 0.17], flowers: true })
  work.door(0.42, 0.22, face + 0.03, 0, { steps: 4, color: '#5d7a45' })
  work.casement(1.08, 0.54, face + 0.03, 0, { half: [0.14, 0.16] })
  for (const x of [-0.75, 0.05, 0.8]) work.casement(x, 1.36, -1.21, Math.PI, { half: [0.14, 0.17] })
  work.chimney(0.75, -0.65, 3.2, 1.7, 0.4)
  return { plan: work.finish(), chimney: [0.75, 3.25, -0.65] }
})

const VARIANTS = { home: [thatchedHome, tiledHome, logHome], manor: [jettiedManor, wingedManor] }

export interface VillageHouse extends HousePlan {
  item: InstanceItem
}

/** Дома деревень. Соседние дома разные. */
export const villageHouses = once((): VillageHouse[] => {
  const count = { home: 0, manor: 0 }
  return HOUSES.flatMap(({ kind, x, z, face }) => {
    if (kind !== 'home' && kind !== 'manor') return []
    const variants = VARIANTS[kind]
    const house = variants[count[kind] % variants.length]()
    count[kind] += 1
    return [{ ...house, item: { x, y: surfaceY(x, z) - 0.05, z, rot: Math.atan2(face.x - x, face.z - z), scale: 1 } }]
  })
})

/** Водяная мельница стоит на самом берегу. Ось колеса смотрит на реку. */
export const WATER_WHEEL: [number, number, number] = [0, 0.86, 4.12]

export const watermill = once((): CastlePlan => {
  const work = mason(BROWN_TILES, 16)
  const low = 1.1
  work.place(0, 2.1, 0, () => {
    work.box([2.5, 1.8, 2.4], [0, -0.72, 0], '#8f8676', '#6d6557')
    work.block([2.3, low, 2.2], [0, 0, 0], 0, STONES, [0.36, 0.22])
    work.place(0, 0, 0, () => work.house({ width: 2.45, depth: 2.35, height: 0.95, rise: 1.2, walls: PLANKS, rows: 7, plinth: false }), low)
    for (const turn of [0, Math.PI]) {
      work.place(0, 0, turn, () => {
        work.place(0, 1.175, 0, () => timber(work, 1.22, 0.05, 0.95, [-0.42, 0.42]), low)
        work.casement(0, low + 0.5, 1.19, 0, { flowers: turn > 0 })
        work.casement(0, low + 1.4, 1.2, 0, { half: [0.13, 0.15] })
      })
    }
    work.door(-1.15, 0.2, 0.1, -Math.PI / 2, { steps: 2 })
    for (const side of [-1, 1]) for (const z of [-0.5, 0.5]) work.casement(side * 1.23, low + 0.42, z, (side * Math.PI) / 2, { half: [0.14, 0.17] })
    work.casement(1.16, 0.62, 0, Math.PI / 2, { half: [0.16, 0.16] })
    // Балка с лебёдкой: ею поднимают мешки на чердак.
    work.strut([0, low + 1.95, -1.1], [0, low + 1.95, -1.75], 0.1)
    work.strut([0, low + 1.92, -1.66], [0, low + 0.7, -1.66], 0.025, '#cbb486', '#a08a5c')
    work.add(new IcosahedronGeometry(0.2, 0).scale(1, 1.2, 0.9).translate(0, low + 0.52, -1.66), '#d9c49a', '#a98f62')
  }, 0.3)
  // Опора оси стоит в реке.
  const [, axle, z] = WATER_WHEEL
  for (const side of [-1, 1]) work.strut([side * 0.42, -1.2, z + 0.5], [side * 0.06, axle + 0.08, z + 0.5], 0.13)
  work.box([0.6, 0.1, 0.12], [0, axle - 0.42, z + 0.5], OAK, OAK_DARK)
  return work.finish()
})

/** Водяное колесо: два обода, спицы и лопасти. Крутится вокруг оси z. */
export const waterWheel = once((): BufferGeometry => {
  const work = mason(BROWN_TILES, 17)
  const radius = 1.14
  const paddles = 14
  for (const z of [-0.24, 0.24]) {
    work.add(new TorusGeometry(radius - 0.12, 0.055, 4, paddles).translate(0, 0, z), '#8a6440', OAK)
    for (let i = 0; i < 4; i += 1) work.add(new BoxGeometry(radius * 2 - 0.26, 0.075, 0.06).rotateZ((i / 4) * Math.PI).translate(0, 0, z), '#7a5535', OAK)
  }
  for (let i = 0; i < paddles; i += 1) work.add(new BoxGeometry(0.3, 0.045, 0.56).translate(radius - 0.12, 0, 0).rotateZ((i / paddles) * Math.PI * 2), i % 2 ? '#a47a4c' : '#94683d')
  work.add(new CylinderGeometry(0.08, 0.08, 1.75, 7).rotateX(Math.PI / 2).translate(0, 0, -0.2), IRON)
  work.add(new CylinderGeometry(0.17, 0.17, 0.62, 8).rotateX(Math.PI / 2), OAK, OAK_DARK)
  return work.finish().body
})

/** Где у ветряной мельницы ось крыльев. */
export const SAIL_HUB: [number, number, number] = [0, 3.62, 1.5]

export const windmill = once((): CastlePlan => {
  const work = mason(RED_TILES, 18)
  const sides = 10
  const ring = (radius: number, tall: number, y: number, top: string, bottom = top) => work.add(new CylinderGeometry(radius, radius, tall, sides).translate(0, y, 0), top, bottom)
  work.add(new CylinderGeometry(1.5, 1.62, 1.3, sides).translate(0, -0.4, 0), '#8f8676', '#6d6557')
  work.drum(0, 0, 0, { low: 1.42, high: 1.28, tall: 1.25, sides })
  work.drum(0, 1.25, 0, { low: 1.24, high: 0.94, tall: 2.65, sides, colors: WHITE })
  ring(1.0, 0.12, 3.84, OAK, OAK_DARK)
  ring(1.13, 0.09, 2.5, OAK, OAK_DARK)
  // Стойки по граням: видно, что башня сужается.
  for (let i = 0; i < sides; i += 1) {
    const angle = (i / sides) * Math.PI * 2
    const [s, c] = [Math.sin(angle), Math.cos(angle)]
    work.strut([s * 1.25, 1.25, c * 1.25], [s * 0.95, 3.88, c * 0.95], 0.09)
  }
  // Галерея с перилами на подкосах.
  work.add(new CylinderGeometry(1.78, 1.74, 0.09, sides).translate(0, 1.24, 0), '#a47a4c', OAK)
  for (let i = 0; i < sides; i += 1) {
    const angle = (i / sides) * Math.PI * 2
    const next = ((i + 1) / sides) * Math.PI * 2
    const at = (turn: number, radius: number, y: number): [number, number, number] => [Math.sin(turn) * radius, y, Math.cos(turn) * radius]
    work.strut(at(angle, 1.7, 1.26), at(angle, 1.7, 1.62), 0.07)
    work.strut(at(angle, 1.7, 1.6), at(next, 1.7, 1.6), 0.06)
    work.strut(at(angle, 1.7, 1.43), at(next, 1.7, 1.43), 0.04)
    work.strut(at(angle, 1.34, 0.72), at(angle, 1.68, 1.2), 0.08)
  }
  const wall = Math.cos(Math.PI / sides)
  const face = (index: number) => ((index + 0.5) / sides) * Math.PI * 2
  const window = (index: number, y: number, radius: number, half: [number, number]) => work.casement(Math.sin(face(index)) * radius * wall, y, Math.cos(face(index)) * radius * wall, face(index), { half })
  work.door(Math.sin(face(0)) * 1.4 * wall, 0.2, Math.cos(face(0)) * 1.4 * wall, face(0), { steps: 3, color: '#7d3b2e' })
  for (const index of [2, 5, 7]) window(index, 0.7, 1.36, [0.14, 0.17])
  for (const index of [1, 3, 6, 8]) window(index, 2.02, 1.19, [0.14, 0.19])
  for (const index of [2, 5, 7]) window(index, 3.1, 1.06, [0.12, 0.16])
  // Шатёр, вал крыльев и хвост, которым мельницу поворачивают к ветру.
  work.spire(0, 3.92, 0, 1.24, 1.35, sides)
  work.add(new IcosahedronGeometry(0.1, 0).translate(0, 5.32, 0), '#e3b548')
  const [, hub] = SAIL_HUB
  work.box([0.5, 0.46, 0.5], [0, hub, 0.98], '#8a6440', OAK)
  work.strut([0, 3.95, -0.9], [0, 1.72, -2.05], 0.1)
  return work.finish()
})

/** Крылья: решётка, на ней парусина. Крутятся вокруг оси z. */
export const windmillSails = once((): BufferGeometry => {
  const work = mason(RED_TILES, 19)
  const reach = 1.95
  for (let i = 0; i < 4; i += 1) {
    const turn = (part: BufferGeometry) => part.rotateZ((i * Math.PI) / 2)
    work.add(turn(new BoxGeometry(0.09, reach, 0.08).translate(0, reach / 2, 0)), OAK, OAK_DARK)
    for (const x of [0.24, 0.46]) work.add(turn(new BoxGeometry(0.035, reach - 0.5, 0.03).translate(x, reach / 2 + 0.24, 0.02)), '#7a5535')
    for (let row = 0; row < 7; row += 1) work.add(turn(new BoxGeometry(0.5, 0.035, 0.035).translate(0.23, 0.5 + row * 0.238, 0.02)), '#7a5535')
    work.add(turn(new BoxGeometry(0.42, reach - 0.62, 0.015).translate(0.25, reach / 2 + 0.24, -0.015)), '#f4ead2', '#dccba6')
    work.add(turn(new BoxGeometry(0.42, 0.16, 0.018).translate(0.25, reach - 0.12, -0.014)), '#a5392f')
  }
  work.add(new CylinderGeometry(0.15, 0.15, 0.22, 8).rotateX(Math.PI / 2).translate(0, 0, 0.02), '#4b4641')
  work.add(new CylinderGeometry(0.07, 0.07, 0.5, 6).rotateX(Math.PI / 2).translate(0, 0, -0.26), IRON)
  work.add(new ConeGeometry(0.11, 0.16, 6).rotateX(Math.PI / 2).translate(0, 0, 0.2), '#e3b548')
  return work.finish().body
})

/** Колодец: каменный сруб, ворот с верёвкой, ведро и крыша из дранки. */
export const well = once((): CastlePlan => {
  const work = mason(BROWN_TILES, 20)
  const disc = (radius: number, tall: number, y: number, top: string, bottom = top) => work.add(new CylinderGeometry(radius, radius * 1.05, tall, 12).translate(0, y, 0), top, bottom)
  disc(1.02, 0.95, -0.4, '#a39b8b', '#7d7566')
  work.drum(0, 0, 0, { low: 0.66, high: 0.62, tall: 0.6, sides: 12 })
  disc(0.56, 0.03, 0.47, '#3f86a0')
  for (let i = 0; i < 12; i += 1) {
    const angle = ((i + 0.5) / 12) * Math.PI * 2
    work.add(new BoxGeometry(0.33, 0.12, 0.22).rotateY(angle).translate(Math.sin(angle) * 0.6, 0.62, Math.cos(angle) * 0.6), i % 2 ? '#d0c5af' : '#bdb29c', '#a79d8a')
  }
  for (const x of [-0.62, 0.62]) {
    work.strut([x, 0, 0], [x, 1.5, 0], 0.13)
    for (const z of [-1, 1]) work.strut([x, 1.12, 0], [x, 1.4, z * 0.32], 0.06)
  }
  // Ворот, верёвка, ведро.
  work.add(new CylinderGeometry(0.075, 0.075, 1.3, 7).rotateZ(Math.PI / 2).translate(0, 1.16, 0), '#8a6440', OAK)
  work.add(new CylinderGeometry(0.1, 0.1, 0.34, 8).rotateZ(Math.PI / 2).translate(0, 1.16, 0), '#d6c08f', '#ab9363')
  work.strut([0.72, 1.16, 0], [0.72, 1.38, 0], 0.05, IRON, IRON)
  work.strut([0.7, 1.37, 0], [0.88, 1.37, 0], 0.06)
  work.strut([0.08, 1.08, 0.07], [0.08, 0.88, 0.07], 0.022, '#d6c08f', '#ab9363')
  work.add(new CylinderGeometry(0.12, 0.09, 0.2, 8).translate(0.08, 0.78, 0.07), '#a8743f', '#6d4522')
  work.add(new CylinderGeometry(0.124, 0.12, 0.03, 8).translate(0.08, 0.82, 0.07), IRON)
  // Двускатная крыша, конёк вдоль ворота.
  for (const side of [-1, 1]) {
    for (let row = 0; row < 3; row += 1) for (let i = 0; i < 6; i += 1) work.add(new BoxGeometry(0.265, 0.05, 0.27).rotateX(side * 0.68).translate(-0.68 + i * 0.272, 1.8 - row * 0.15, side * (0.1 + row * 0.185)), BROWN_TILES[(row * 2 + i + (side > 0 ? 1 : 0)) % 4])
    for (const x of [-0.62, 0.62]) work.strut([x, 1.36, side * 0.5], [x, 1.8, 0], 0.07)
  }
  work.strut([-0.86, 1.88, 0], [0.86, 1.88, 0], 0.09)
  work.lampAt(-0.5, 1.02, 0.2)
  // Второе ведро и цветы у подножия.
  work.add(new CylinderGeometry(0.13, 0.1, 0.22, 8).translate(0.74, 0.19, 0.5), '#a8743f', '#6d4522')
  work.add(new CylinderGeometry(0.105, 0.105, 0.02, 8).translate(0.74, 0.3, 0.5), '#5bb4cc')
  return work.finish()
})

/** Лист плюща: пять лопастей, середина приподнята. Кончик смотрит вниз. */
function ivyLeaf(size: number): BufferGeometry {
  const edge = [[0, 0.12], [-0.52, 0.1], [-0.3, -0.22], [-0.42, -0.5], [0, -1], [0.42, -0.5], [0.3, -0.22], [0.52, 0.1], [0, 0.12]].map(([x, y]) => [x * size, y * size, 0])
  const middle = [0, -0.3 * size, 0.16 * size]
  const leaf = new BufferGeometry()
  leaf.setAttribute('position', new Float32BufferAttribute(edge.slice(1).flatMap((point, i) => [...middle, ...edge[i], ...point]), 3))
  leaf.computeVertexNormals()
  return leaf
}

/** Руины часовни: обломанные стены со стрельчатым окном, колонны, плиты пола и плющ. */
export const ruins = once((): CastlePlan => {
  const work = mason(SLATE, 21)
  const rand = mulberry32(210)
  const MOSSY = ['#9a9384', '#8b8577', '#a8a192', '#7f7d68']
  const half = { x: 1.85, z: 1.6 }
  /** Стена из столбиков кладки: верх у каждого свой, поэтому край рваный. */
  const wall = (from: [number, number], to: [number, number], tops: number[]) => {
    const turn = -Math.atan2(to[1] - from[1], to[0] - from[0])
    const step = Math.hypot(to[0] - from[0], to[1] - from[1]) / tops.length
    tops.forEach((top, i) => {
      const t = (i + 0.5) / tops.length
      const at: [number, number, number] = [from[0] + (to[0] - from[0]) * t, -0.7, from[1] + (to[1] - from[1]) * t]
      if (top > 0) work.block([step + 0.005, top + 0.7 + (rand() - 0.5) * 0.12, 0.36], at, turn, MOSSY, [0.36, 0.22])
      if (top > 0.4 && rand() > 0.45) work.box([step * 0.7, 0.05, 0.3], [at[0], top + 0.02, at[2]], '#6f8440', '#5a6e36', turn)
    })
  }
  wall([-half.x, -half.z], [-0.62, -half.z], [2.9, 2.75, 2.5, 2.35])
  wall([0.62, -half.z], [half.x, -half.z], [2.3, 1.9, 1.5, 0.9])
  wall([-0.62, -half.z], [0.62, -half.z], [0.62, 0.62, 0.62])
  wall([-half.x, half.z], [-half.x, -half.z], [0.45, 0.85, 0.7, 1.25, 1.6, 2.3, 2.7, 3.05])
  wall([half.x, -half.z], [half.x, half.z], [0.7, 0.4, 0, 0, 0.35, 0.55, 0.3])
  wall([-half.x, half.z], [-0.75, half.z], [0.75, 0.5, 0.25])
  // Стрельчатое окно: два ряда клиньев сходятся вверху.
  for (const side of [-1, 1]) {
    for (let i = 0; i < 3; i += 1) work.box([0.2, 0.3, 0.44], [side * 0.6, 0.78 + i * 0.3, -half.z], i % 2 ? '#c9c0ad' : '#b3aa98', '#9a9180')
    for (let i = 0; i < 6; i += 1) {
      const angle = (i / 5) * 1.02
      work.add(new BoxGeometry(0.24, 0.26, 0.44).rotateZ(side * angle).translate(side * (Math.cos(angle) * 1.24 - 0.64), 1.72 + Math.sin(angle) * 1.24, -half.z), i % 2 ? '#c9c0ad' : '#b3aa98', '#9a9180')
    }
  }
  work.box([0.09, 1.95, 0.1], [0, 1.55, -half.z], '#b3aa98', '#8f8676')
  // Плиты пола лежат неровно, между ними трава.
  for (let x = 0; x < 5; x += 1) for (let z = 0; z < 4; z += 1) if (rand() > 0.22) work.add(new BoxGeometry(0.62, 0.5, 0.66).rotateZ((rand() - 0.5) * 0.08).rotateY((rand() - 0.5) * 0.12).translate(-1.35 + x * 0.68, -0.14 + rand() * 0.06, -1.05 + z * 0.72), MOSSY[Math.floor(rand() * 4)], '#6d6557')
  const column = (x: number, z: number, tall: number) => {
    work.box([0.5, 0.8, 0.5], [x, -0.22, z], '#b3aa98', '#7f7768')
    work.drum(x, 0.16, z, { low: 0.18, high: 0.165, tall, sides: 8, colors: ['#c4bba8', '#b8af9d'] })
    work.add(new CylinderGeometry(0.12, 0.165, 0.1, 8).rotateZ(0.2).translate(x, 0.18 + tall, z), '#cfc6b3')
  }
  column(-0.95, 0.5, 1.5)
  column(0.95, 0.5, 0.72)
  column(0.95, -0.62, 1.9)
  work.box([0.46, 0.14, 0.46], [0.95, 2.13, -0.62], '#cfc6b3', '#a79d8a')
  // Упавшая колонна и россыпь камней.
  for (let i = 0; i < 3; i += 1) work.add(new CylinderGeometry(0.17, 0.17, 0.46, 8).rotateZ(Math.PI / 2).rotateY(0.5 + i * 0.12).translate(-0.05 + i * 0.52, 0.27, 1.25 - i * 0.26), i % 2 ? '#b8af9d' : '#c4bba8', '#8f8676')
  for (let i = 0; i < 22; i += 1) {
    const size = 0.1 + rand() * 0.17
    const angle = rand() * 6.3
    const out = 1.5 + rand() * 0.95
    work.add(new BoxGeometry(size * 1.4, size, size).rotateX(rand()).rotateY(rand() * 6).translate(Math.cos(angle) * out, 0.05 + rand() * 0.06, Math.sin(angle) * out), MOSSY[i % 4], '#6d6557')
  }
  // Плющ ползёт по высокому углу: стебли ветвятся, листья свисают черепицей.
  for (let i = 0; i < 13; i += 1) {
    const onBack = i % 2 === 0
    let [along, y, lean] = [0.05 + rand() * 0.75, -0.05, (rand() - 0.5) * 0.4]
    const reach = 1.1 + rand() * 1.6
    const spot = (a: number, h: number, out: number): Spot => (onBack ? [-half.x + 0.18 + a, h, -half.z + 0.19 + out] : [-half.x - 0.19 - out, h, -half.z + 0.1 + a])
    const stem: Spot[] = [spot(along, y, 0)]
    while (y < reach) {
      y += 0.13
      lean = lean * 0.7 + (rand() - 0.5) * 0.34
      along = Math.min(1.5 * (1 - y / 3.4), Math.max(0, along + lean * 0.13))
      stem.push(spot(along, y, 0.008))
      for (let k = 0; k < 3; k += 1) {
        const size = 0.075 + rand() * 0.055
        const leaf = ivyLeaf(size).rotateX(-0.35 - rand() * 0.3).rotateZ((rand() - 0.5) * 1.5)
        if (!onBack) leaf.rotateY(-Math.PI / 2)
        const tone = rand()
        const [lx, ly, lz] = spot(along + (rand() - 0.5) * 0.22, y + (rand() - 0.5) * 0.1, 0.03 + rand() * 0.03)
        work.add(leaf.translate(lx, ly, lz), tone > 0.6 ? '#7fa24a' : tone > 0.25 ? '#5f8a3c' : '#4a7434', '#35582a', Skin.plain)
      }
    }
    work.add(tube(stem, stem.map((_, k) => 0.014 * (1 - k / stem.length) + 0.004), 5, stem.length), '#6b4f35', '#4a3524', Skin.bark)
  }
  return work.finish()
})

/** Мелочи у домов. Размеры мировые. */
export const yardShapes = once(() => {
  const shape = (seed: number, draw: (work: Mason) => void) => {
    const work = mason(BROWN_TILES, seed)
    draw(work)
    return work.finish().body
  }
  return {
    barrel: shape(31, (work) => {
      work.barrel(0, 0, 1.3)
      for (const y of [0.06, 0.55]) work.add(new CylinderGeometry(0.242, 0.242, 0.04, 8).translate(0, y, 0), IRON)
      work.add(new CylinderGeometry(0.2, 0.2, 0.02, 8).translate(0, 0.625, 0), '#c0905a')
    }),
    crate: shape(32, (work) => {
      work.box([0.54, 0.5, 0.54], [0, 0.26, 0], '#a87a4c', '#7a5432')
      for (const x of [-1, 1]) for (const z of [-1, 1]) work.box([0.08, 0.56, 0.08], [x * 0.26, 0.28, z * 0.26], OAK, OAK_DARK)
      for (const turn of [0, 1, 2, 3]) {
        for (const y of [0.05, 0.52]) work.add(new BoxGeometry(0.54, 0.07, 0.05).translate(0, y, 0.275).rotateY((turn * Math.PI) / 2), OAK, OAK_DARK)
        work.add(new BoxGeometry(0.07, 0.62, 0.03).rotateZ(0.8).translate(0, 0.28, 0.275).rotateY((turn * Math.PI) / 2), '#7a5535')
      }
    }),
    sack: shape(33, (work) => {
      for (const [x, y, z, turn] of [[-0.2, 0.16, 0, 0.2], [0.2, 0.16, 0.08, -0.3], [0.02, 0.4, 0.02, 1.2]]) {
        work.add(new IcosahedronGeometry(0.24, 1).scale(1.05, 0.72, 0.8).rotateY(turn).translate(x, y, z), '#dcc79c', '#a88f62')
        work.add(new ConeGeometry(0.07, 0.12, 6).rotateZ(-1.2).translate(x + 0.26 * Math.cos(turn), y + 0.06, z - 0.26 * Math.sin(turn)), '#c9b183', '#a88f62')
      }
    }),
    wheelbarrow: shape(34, (work) => {
      work.add(new CylinderGeometry(0.2, 0.2, 0.07, 10).rotateZ(Math.PI / 2).translate(0, 0.2, 0.62), OAK, OAK_DARK)
      work.add(new CylinderGeometry(0.05, 0.05, 0.3, 6).rotateZ(Math.PI / 2).translate(0, 0.2, 0.62), IRON)
      for (const x of [-1, 1]) {
        work.strut([x * 0.13, 0.2, 0.68], [x * 0.28, 0.46, -0.85], 0.07, '#8a6440', OAK)
        work.strut([x * 0.24, 0, -0.28], [x * 0.24, 0.4, -0.22], 0.07)
        work.box([0.04, 0.24, 0.8], [x * 0.27, 0.48, 0.05], '#a87a4c', '#7a5432')
      }
      work.box([0.54, 0.05, 0.8], [0, 0.36, 0.05], '#8a6440')
      for (const z of [-0.35, 0.45]) work.box([0.54, 0.24, 0.04], [0, 0.48, z], '#a87a4c', '#7a5432')
      // Урожай в тачке.
      for (let i = 0; i < 9; i += 1) work.add(new IcosahedronGeometry(0.1, 0).translate(-0.16 + (i % 3) * 0.16, 0.56 + (i % 2) * 0.05, -0.2 + Math.floor(i / 3) * 0.24), i % 3 ? '#d98a3a' : '#8fae4a', '#a3602a')
    }),
    rack: shape(35, (work) => {
      for (const x of [-0.46, 0.46]) {
        work.strut([x, 0, 0.24], [x, 1, 0], 0.08)
        work.strut([x, 0, -0.24], [x, 1, 0], 0.08)
      }
      for (const y of [0.35, 0.92]) work.box([1.08, 0.07, 0.08], [0, y, y > 0.5 ? 0.03 : 0.17], '#8a6440', OAK)
      for (const x of [-0.32, -0.08, 0.16]) {
        work.strut([x, 0.02, 0.32], [x, 1.35, 0.02], 0.045, '#a47a4c', '#7a5535')
        work.add(new ConeGeometry(0.05, 0.2, 4).rotateX(-0.22).translate(x, 1.44, 0), '#d5dade', '#9aa3aa')
      }
      work.add(new CylinderGeometry(0.2, 0.2, 0.05, 10).rotateX(Math.PI / 2 - 0.2).translate(0.36, 0.62, 0.16), '#a83a32', '#7c2725')
      work.add(new IcosahedronGeometry(0.06, 0).translate(0.36, 0.63, 0.2), '#e3b548')
    }),
  }
})

export type YardProp = keyof ReturnType<typeof yardShapes>
