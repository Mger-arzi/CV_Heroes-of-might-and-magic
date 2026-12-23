import { BoxGeometry, CircleGeometry, ConeGeometry, CylinderGeometry, ExtrudeGeometry, IcosahedronGeometry, Shape, TorusGeometry, type BufferGeometry } from 'three'
import { mulberry32 } from '../math.ts'
import { joined, tinted } from './shapes.ts'

/** Где над полом кончается труба: отсюда идёт дым. Сдвиг вбок, высота, сдвиг вперёд. */
export const TAVERN_CHIMNEY: [number, number, number] = [1.12, 4.25, -0.5]

const STONE = ['#b9b09e', '#a69d8c', '#c4bba8', '#978e7e']
const TILES = ['#9c342e', '#8d2d29', '#a63f35', '#7c2725']
const OAK = '#5b3d25'
const OAK_DARK = '#40291a'
const PLANK = '#8a6440'
const PLASTER = '#e9d9b2'
const PLASTER_LOW = '#cdb888'
const GOLD = '#e3b548'

/** Пол чуть выше земли: участок с уклоном, фундамент его выравнивает. Двор стоит на самой земле. */
export const FLOOR = 0.17
const GROUND = { left: -0.27, front: -0.1, right: 0.06 }

/** Половины этажей: каменный низ и нависающий над ним деревянный верх. */
const BASE = { x: 1.5, z: 1.08, top: 1.22 }
const UPPER = { x: 1.68, z: 1.28, top: 2.36 }
const RIDGE = 3.62
const EAVE = 0.3

type Spot = [number, number, number]

const box = (size: Spot, at: Spot, top: string, bottom = top) => tinted(new BoxGeometry(...size).translate(...at), top, bottom)

/** Брус между двумя точками стены. `face` — куда смотрит стена: вперёд или вбок. */
function beam(from: [number, number], to: [number, number], out: number, face: 'z' | 'x', width = 0.11): BufferGeometry {
  const length = Math.hypot(to[0] - from[0], to[1] - from[1])
  const part = new BoxGeometry(width, length, 0.08)
    .rotateZ(-Math.atan2(to[0] - from[0], to[1] - from[1]))
    .translate((from[0] + to[0]) / 2, (from[1] + to[1]) / 2, out)
  if (face === 'x') part.rotateY(Math.PI / 2)
  return tinted(part, OAK, OAK_DARK)
}

export function houseShape(): BufferGeometry {
  const rand = mulberry32(77)
  const pick = (list: string[]) => list[Math.floor(rand() * list.length)]
  return joined([...walls(pick, rand), ...timber(), ...roof(pick), ...chimney(pick, rand), ...entrance(), ...windowFrames(), ...yard(rand)])
}

function walls(pick: (list: string[]) => string, rand: () => number): BufferGeometry[] {
  const parts = [
    box([BASE.x * 2 + 0.2, 0.76, BASE.z * 2 + 0.2], [0, -0.22, 0], '#8b8373', '#6f685b'),
    box([BASE.x * 2, BASE.top, BASE.z * 2], [0, BASE.top / 2, 0], '#aaa18f', '#857c6d'),
    box([UPPER.x * 2, UPPER.top - BASE.top, UPPER.z * 2], [0, (BASE.top + UPPER.top) / 2, 0], PLASTER, PLASTER_LOW),
  ]
  // Угловые камни вперевязку.
  for (const x of [-1, 1]) {
    for (const z of [-1, 1]) {
      for (let row = 0; row < 4; row += 1) {
        const long = row % 2 === 0
        parts.push(box([long ? 0.42 : 0.26, 0.25, long ? 0.26 : 0.42], [x * (BASE.x - (long ? 0.15 : 0.07)), 0.28 + row * 0.26, z * (BASE.z - (long ? 0.07 : 0.15))], pick(STONE)))
      }
    }
  }
  // Отдельные камни выступают из кладки. На фасаде они обходят дверь и окна.
  for (let i = 0; i < 34; i += 1) {
    const size: Spot = [0.2 + rand() * 0.16, 0.12 + rand() * 0.07, 0.07]
    const y = 0.26 + rand() * 0.8
    const side = i % 4
    const along = (rand() - 0.5) * 2
    if (side < 2) {
      const x = along * (BASE.x - 0.45)
      if (side === 0 && (Math.abs(x) < 0.55 || y > 0.4)) continue
      parts.push(box(size, [x, y, (side === 0 ? 1 : -1) * BASE.z], pick(STONE)))
    } else {
      parts.push(box([0.07, size[1], size[0]], [(side === 2 ? 1 : -1) * BASE.x, y, along * (BASE.z - 0.45)], pick(STONE)))
    }
  }
  return parts
}

function timber(): BufferGeometry[] {
  const parts: BufferGeometry[] = []
  const low = BASE.top + 0.07
  const high = UPPER.top - 0.06
  for (const side of [1, -1]) {
    const z = side * (UPPER.z + 0.01)
    parts.push(beam([-UPPER.x - 0.03, low], [UPPER.x + 0.03, low], z, 'z', 0.15), beam([-UPPER.x, high], [UPPER.x, high], z, 'z', 0.13))
    for (const x of [-1.63, -0.62, 0.62, 1.63]) parts.push(beam([x, low], [x, high], z, 'z'))
    parts.push(beam([-1.58, low], [-1.3, high], z, 'z', 0.08), beam([1.58, low], [1.3, high], z, 'z', 0.08))

    const x = side * (UPPER.x + 0.01)
    parts.push(beam([-UPPER.z - 0.03, low], [UPPER.z + 0.03, low], x, 'x', 0.15), beam([-UPPER.z, high], [UPPER.z, high], x, 'x', 0.13))
    for (const at of [-1.23, 0, 1.23]) parts.push(beam([at, low], [at, high], x, 'x'))
    parts.push(beam([-1.18, low], [-0.06, high], x, 'x', 0.08), beam([1.18, low], [0.06, high], x, 'x', 0.08))
    // Фронтон под крышей.
    parts.push(beam([0, high], [0, RIDGE - 0.2], x, 'x'), beam([-0.55, high], [0, high + 0.62], x, 'x', 0.08), beam([0.55, high], [0, high + 0.62], x, 'x', 0.08))
  }
  // Торцы балок держат нависающий этаж.
  for (let i = 0; i < 7; i += 1) {
    const x = -1.38 + i * 0.46
    parts.push(box([0.13, 0.13, 0.26], [x, BASE.top - 0.05, BASE.z + 0.12], OAK, OAK_DARK), box([0.13, 0.13, 0.26], [x, BASE.top - 0.05, -BASE.z - 0.12], OAK, OAK_DARK))
  }
  return parts
}

/** Скат из рядов черепицы внахлёст. Ряды сдвинуты, цвета перемешаны. */
function slope(pick: (list: string[]) => string, half: number, run: number, rise: number, rows: number, columns: number): BufferGeometry[] {
  const parts: BufferGeometry[] = []
  const angle = Math.atan2(rise, run)
  const step = Math.hypot(run, rise) / rows
  const width = (half * 2) / columns
  for (let row = 0; row < rows; row += 1) {
    const t = (row + 0.5) / rows
    for (let column = 0; column < columns; column += 1) {
      const tile = new BoxGeometry(width * 0.97, 0.09, step * 1.25)
        .rotateX(angle + 0.09)
        .translate(-half + (column + 0.5) * width, rise * (1 - t) + 0.05 + ((row + column) % 2) * 0.012, run * t)
      parts.push(tinted(tile, pick(TILES)))
    }
  }
  return parts
}

function roof(pick: (list: string[]) => string): BufferGeometry[] {
  const run = UPPER.z + EAVE
  const rise = RIDGE - UPPER.top + 0.16
  const foot = RIDGE - rise
  const half = UPPER.x + 0.24
  const gable = new Shape()
  gable.moveTo(-UPPER.z, UPPER.top - 0.02)
  gable.lineTo(0, RIDGE - 0.04)
  gable.lineTo(UPPER.z, UPPER.top - 0.02)
  const attic = new ExtrudeGeometry(gable, { depth: UPPER.x * 2, bevelEnabled: false }).translate(0, 0, -UPPER.x).rotateY(Math.PI / 2)
  const front = slope(pick, half, run, rise, 7, 11).map((part) => part.translate(0, foot, 0))
  const back = slope(pick, half, run, rise, 7, 11).map((part) => part.rotateY(Math.PI).translate(0, foot, 0))
  const parts = [tinted(attic, PLASTER, PLASTER_LOW), ...front, ...back]
  for (let i = 0; i < 9; i += 1) parts.push(box([(half * 2) / 9 - 0.02, 0.13, 0.24], [-half + ((i + 0.5) * half * 2) / 9, RIDGE + 0.1, 0], pick(TILES)))
  // Ветровые доски закрывают торец черепицы.
  for (const side of [-1, 1]) {
    parts.push(beam([-run, foot - 0.03], [0.03, RIDGE], side * (half + 0.02), 'x', 0.14), beam([run, foot - 0.03], [-0.03, RIDGE], side * (half + 0.02), 'x', 0.14))
  }

  // Слуховое окно над входом со своей двускатной крышей.
  const nose = new Shape()
  nose.moveTo(-0.42, 2.4)
  nose.lineTo(-0.42, 2.92)
  nose.lineTo(0, 3.3)
  nose.lineTo(0.42, 2.92)
  nose.lineTo(0.42, 2.4)
  parts.push(tinted(new ExtrudeGeometry(nose, { depth: 1.1, bevelEnabled: false }).translate(0, 0, 0.12), PLASTER, PLASTER_LOW))
  for (const side of [-1, 1]) {
    for (let row = 0; row < 5; row += 1) {
      const tile = new BoxGeometry(0.72, 0.08, 0.27).rotateZ(-side * 0.74).translate(side * 0.27, 3.17, 0.24 + row * 0.26)
      parts.push(tinted(tile, pick(TILES)))
    }
    parts.push(beam([side * 0.4, 2.4], [side * 0.4, 2.94], 1.24, 'z', 0.08))
  }
  parts.push(box([0.12, 0.1, 1.34], [0, 3.44, 0.76], TILES[3]))
  return parts
}

function chimney(pick: (list: string[]) => string, rand: () => number): BufferGeometry[] {
  const [x, top, z] = TAVERN_CHIMNEY
  const parts = [box([0.46, 1.7, 0.46], [x, top - 1.02, z], '#a39a88', '#7d7566'), box([0.62, 0.12, 0.62], [x, top - 0.18, z], '#c4bba8')]
  for (let i = 0; i < 7; i += 1) {
    const front = i % 2 === 0
    const slide = (rand() - 0.5) * 0.24
    const y = top - 1 + i * 0.11
    parts.push(box(front ? [0.2, 0.1, 0.05] : [0.05, 0.1, 0.2], front ? [x + slide, y, z + 0.23] : [x + 0.23, y, z + slide], pick(STONE)))
  }
  for (const dx of [-0.12, 0.12]) parts.push(tinted(new CylinderGeometry(0.08, 0.1, 0.22, 6).translate(x + dx, top - 0.03, z), '#a5533c', '#7c3a2a'))
  return parts
}

function arched(width: number, height: number): Shape {
  const shape = new Shape()
  shape.moveTo(-width, 0)
  shape.lineTo(width, 0)
  shape.lineTo(width, height - width)
  shape.absarc(0, height - width, width, 0, Math.PI, false)
  shape.lineTo(-width, 0)
  return shape
}

function entrance(): BufferGeometry[] {
  const z = BASE.z
  const extrude = (shape: Shape, depth: number) => new ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments: 6 })
  const parts = [
    tinted(extrude(arched(0.4, 1.06), 0.1).translate(0, 0.1, z), '#cfc6b3', '#a89f8d'),
    tinted(extrude(arched(0.3, 0.94), 0.06).translate(0, 0.12, z + 0.07), '#7a4e2b', '#573619'),
    box([1.05, 0.42, 0.42], [0, -0.09, z + 0.26], '#b9b09e', '#8d8576'),
    box([0.8, 0.09, 0.24], [0, 0.15, z + 0.17], '#c6bda9'),
    tinted(new IcosahedronGeometry(0.035, 0).translate(0.19, 0.5, z + 0.15), GOLD),
  ]
  for (const y of [0.36, 0.72]) parts.push(box([0.5, 0.045, 0.03], [-0.02, y, z + 0.14], '#3b3531'))
  for (const x of [-0.1, 0.1]) parts.push(box([0.015, 0.74, 0.02], [x, 0.5, z + 0.135], '#4a2d15'))
  // Кронштейн вывески и фонарь у двери.
  parts.push(box([0.07, 0.07, 0.72], [-1.02, 2.02, UPPER.z + 0.36], OAK, OAK_DARK))
  parts.push(tinted(new BoxGeometry(0.05, 0.42, 0.05).rotateX(-0.85).translate(-1.02, 1.86, UPPER.z + 0.16), OAK))
  parts.push(box([0.05, 0.05, 0.2], [0.58, 1.06, z + 0.1], '#3a3431'))
  parts.push(tinted(new ConeGeometry(0.11, 0.1, 4).rotateY(Math.PI / 4).translate(0.58, 1.02, z + 0.2), '#3a3431'))
  return parts
}

/** Окна: сторона стены, центр и половины размеров. По этому списку ставятся и рамы, и стёкла. */
const WINDOWS: { face: 'front' | 'back' | 'left' | 'right'; at: number; y: number; half: [number, number]; shutters?: boolean }[] = [
  { face: 'front', at: -1, y: 0.68, half: [0.24, 0.24] },
  { face: 'front', at: 1.02, y: 0.68, half: [0.24, 0.24] },
  { face: 'front', at: -0.28, y: 1.84, half: [0.17, 0.25] },
  { face: 'front', at: 0.28, y: 1.84, half: [0.17, 0.25] },
  { face: 'front', at: 1.02, y: 1.84, half: [0.17, 0.25], shutters: true },
  { face: 'back', at: -0.9, y: 0.7, half: [0.22, 0.22] },
  { face: 'back', at: 0, y: 1.84, half: [0.2, 0.25], shutters: true },
  { face: 'left', at: -0.35, y: 0.7, half: [0.22, 0.22] },
  { face: 'right', at: 0.35, y: 0.7, half: [0.22, 0.22] },
]

/** Ставит деталь, собранную лицом вперёд, на нужную стену. */
function hang(part: BufferGeometry, face: (typeof WINDOWS)[number]['face'], at: number, y: number): BufferGeometry {
  const wall = y > BASE.top ? UPPER : BASE
  const deep = face === 'front' || face === 'back' ? wall.z : wall.x
  const turn = { front: 0, right: Math.PI / 2, back: Math.PI, left: -Math.PI / 2 }[face]
  return part.translate(at, y, deep).rotateY(turn)
}

function windowFrames(): BufferGeometry[] {
  const parts: BufferGeometry[] = []
  for (const { face, at, y, half, shutters } of WINDOWS) {
    const [w, h] = half
    const add = (size: Spot, spot: Spot, color: string) => parts.push(tinted(hang(new BoxGeometry(...size).translate(...spot), face, at, y), color))
    for (const side of [-1, 1]) {
      add([0.06, h * 2 + 0.12, 0.09], [side * (w + 0.03), 0, 0.03], OAK)
      add([w * 2, 0.06, 0.09], [0, side * (h + 0.03), 0.03], OAK)
      if (shutters) add([w * 0.9, h * 2 + 0.06, 0.05], [side * (w * 1.5 + 0.07), 0, 0.07], '#3f7a6c')
    }
    add([0.03, h * 2, 0.04], [0, 0, 0.04], OAK_DARK)
    add([w * 2, 0.03, 0.04], [0, 0, 0.04], OAK_DARK)
    if (face !== 'front') continue
    // Ящик с цветами под окном.
    add([w * 2 + 0.12, 0.1, 0.14], [0, -h - 0.12, 0.1], PLANK)
    for (let i = 0; i < 4; i += 1) {
      const x = -w + 0.04 + (i * (w * 2 - 0.08)) / 3
      const bloom = new IcosahedronGeometry(0.065, 0).translate(x, -h - 0.03, 0.12)
      parts.push(tinted(hang(bloom, face, at, y), i % 2 ? '#d9534a' : '#f0c45c', '#4f7a35'))
    }
  }
  // Круглое окошко на чердаке со стороны входа.
  parts.push(tinted(new TorusGeometry(0.17, 0.035, 5, 10).translate(0, 2.84, 1.24), OAK))
  return parts
}

export function glassShape(): BufferGeometry {
  const panes = WINDOWS.map(({ face, at, y, half }) => hang(new BoxGeometry(half[0] * 2, half[1] * 2, 0.04), face, at, y))
  const round = new CircleGeometry(0.16, 10).translate(0, 2.84, 1.235)
  return joined([...panes, round])
}

export function lampShape(): BufferGeometry {
  return new BoxGeometry(0.11, 0.16, 0.11).translate(0.58, 0.89, BASE.z + 0.2)
}

/** Вывеска: доска на цепях, на ней золотая кружка с пеной. Точка подвеса — в нуле. */
export function signShape(): BufferGeometry {
  const parts = [
    box([0.05, 0.46, 0.56], [0, -0.38, 0], '#9a6b3c', '#7a5230'),
    box([0.07, 0.05, 0.62], [0, -0.14, 0], OAK),
    box([0.07, 0.05, 0.62], [0, -0.62, 0], OAK),
  ]
  for (const z of [-0.2, 0.2]) parts.push(box([0.02, 0.14, 0.02], [0, -0.06, z], '#3a3431'))
  for (const side of [-1, 1]) {
    parts.push(box([0.03, 0.22, 0.18], [side * 0.035, -0.42, 0.03], GOLD, '#b98826'))
    parts.push(box([0.04, 0.07, 0.22], [side * 0.036, -0.29, 0.03], '#fff6dd'))
    parts.push(tinted(new TorusGeometry(0.065, 0.02, 4, 8).rotateY(Math.PI / 2).translate(side * 0.035, -0.42, -0.1), GOLD))
  }
  return joined(parts)
}

/** Двор: стол со скамьями и кружками, бочки и поленница. */
function yard(rand: () => number): BufferGeometry[] {
  const parts: BufferGeometry[] = []
  const tx = 1.35
  const tz = 2.05
  const floor = GROUND.front
  parts.push(box([1.05, 0.07, 0.46], [tx, floor + 0.52, tz], '#a87a4c', PLANK))
  for (const dx of [-0.4, 0.4]) parts.push(box([0.08, 0.5, 0.34], [tx + dx, floor + 0.25, tz], OAK, OAK_DARK))
  for (const side of [-1, 1]) {
    parts.push(box([1, 0.06, 0.18], [tx, floor + 0.3, tz + side * 0.44], PLANK))
    for (const dx of [-0.38, 0.38]) parts.push(box([0.07, 0.3, 0.14], [tx + dx, floor + 0.15, tz + side * 0.44], OAK_DARK))
  }
  for (const [dx, dz] of [[-0.3, 0.08], [0.05, -0.1], [0.34, 0.1]]) {
    parts.push(tinted(new CylinderGeometry(0.05, 0.05, 0.12, 6).translate(tx + dx, floor + 0.61, tz + dz), '#b98a55', '#8a6038'))
    parts.push(tinted(new CylinderGeometry(0.052, 0.045, 0.04, 6).translate(tx + dx, floor + 0.685, tz + dz), '#fff6e0'))
  }

  const barrel = (x: number, y: number, z: number, lying = false) => {
    const pieces = [
      tinted(new CylinderGeometry(0.17, 0.21, 0.22, 9).translate(0, 0.33, 0), '#a8743f', '#8a5b2f'),
      tinted(new CylinderGeometry(0.21, 0.17, 0.22, 9).translate(0, 0.11, 0), '#8a5b2f', '#6d4522'),
      tinted(new CylinderGeometry(0.215, 0.215, 0.04, 9).translate(0, 0.22, 0), '#4b4641'),
      tinted(new CylinderGeometry(0.182, 0.182, 0.035, 9).translate(0, 0.39, 0), '#4b4641'),
    ]
    for (const piece of pieces) {
      if (lying) piece.translate(0, -0.22, 0).rotateX(Math.PI / 2).translate(0, 0.21, 0)
      parts.push(piece.translate(x, GROUND.left + y, z))
    }
  }
  barrel(-1.95, 0, 0.95)
  barrel(-1.98, 0, 0.48)
  barrel(-1.66, 0, 1.36)
  barrel(-1.96, 0.44, 0.72, true)

  // Поленница у правой стены под навесом второго этажа.
  for (let row = 0; row < 4; row += 1) {
    for (let i = 0; i < 6 - (row % 2); i += 1) {
      const log = new CylinderGeometry(0.085, 0.085, 0.4, 6).rotateZ(Math.PI / 2).translate(1.76 + rand() * 0.05, GROUND.right + 0.1 + row * 0.15, -0.95 + (row % 2) * 0.085 + i * 0.17)
      parts.push(tinted(log, rand() > 0.5 ? '#9c7146' : '#84603b', '#5e4227'))
    }
  }
  return parts
}
