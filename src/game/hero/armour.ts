import { TorusGeometry, Vector3, type BufferGeometry } from 'three'
import { dress, type Finish } from './craft.ts'
import { HERALDRY } from './heraldicCloth.ts'
import { cord, dome, hem, limb, profile, sheet, spot, type Patch, type Vec } from './surface.ts'

/** Латы собраны из гладких пластин. Размеры и оси — как у фигуры рыцаря: +Y вверх, +Z вперёд. */
export const STEEL: Finish = { color: '#c9d0d9', metal: 1, rough: 0.23, grain: 1 }
export const BLUED: Finish = { color: '#59636f', metal: 1, rough: 0.36, grain: 1 }
export const GOLD: Finish = { color: '#efbb48', metal: 1, rough: 0.2, grain: 0.55 }
export const ENAMEL: Finish = { color: HERALDRY.cloth, metal: 0, rough: 0.16, grain: 0.12 }
export const IVORY: Finish = { color: HERALDRY.ivory, metal: 0, rough: 0.24, grain: 0.12 }
export const GEM: Finish = { color: '#d00f2e', metal: 0.25, rough: 0.05, grain: 0 }
export const VOID: Finish = { color: '#050608', metal: 0, rough: 0.95, grain: 0 }
export const HIDE: Finish = { color: HERALDRY.leather, metal: 0, rough: 0.5, grain: 1 }
export const DARK_HIDE: Finish = { color: '#2a1610', metal: 0, rough: 0.46, grain: 1 }
export const VELVET: Finish = { color: HERALDRY.cloth, metal: 0, rough: 0.86, grain: 0.35 }

type Layer = (out: number) => Patch
type Range = [number, number]

/** Головка заклёпки, камень или пробоина на поверхности. */
export function rivet(patch: Patch, u: number, v: number, core: Vec, radius: number, height: number, finish: Finish): BufferGeometry {
  const { point, face } = spot(patch, u, v, core)
  return dress(sheet(dome(point, face, [radius, radius, height], Math.PI / 2, [0.1, 1, 0.05]), 7, 2, { out: face }), finish)
}

/** Розетка: золотые лепестки и камень в середине. */
export function rosette(point: Vec, face: Vec, radius: number, gem: Finish = GEM): BufferGeometry[] {
  const petals = dome(point, face, [radius, radius, radius * 0.34], Math.PI / 2, [0.1, 1, 0.05])
  const flower: Patch = (u, v) => pull(petals(u, v), point, 1 - 0.16 * v * (0.5 - 0.5 * Math.cos(u * Math.PI * 16)))
  const top: Vec = [point[0] + face[0] * radius * 0.24, point[1] + face[1] * radius * 0.24, point[2] + face[2] * radius * 0.24]
  return [dress(sheet(flower, 32, 4, { out: face }), GOLD), dress(sheet(dome(top, face, [radius * 0.42, radius * 0.42, radius * 0.36], Math.PI / 2, [0.1, 1, 0.05]), 12, 4, { out: face }), gem)]
}

function pull(point: Vec, core: Vec, scale: number): Vec {
  return [core[0] + (point[0] - core[0]) * scale, core[1] + (point[1] - core[1]) * scale, core[2] + (point[2] - core[2]) * scale]
}

/** Темнее к верхнему краю: туда ложится тень соседней пластины. */
const tucked = (_: number, t: number) => 0.45 + 0.55 * Math.min(1, t * 3.2)

/** Пластина с загнутым золотым краем. */
function plate(layer: Layer, u: Range, v: Range, across: number, along: number, { edge = 1.7, both = false, finish = STEEL, sides = false, trim = GOLD }: { edge?: number; both?: boolean; finish?: Finish; sides?: boolean; trim?: Finish } = {}): BufferGeometry[] {
  const closed = u[1] - u[0] >= 0.999
  const parts = [dress(sheet(layer(0), across, along, { u, v, shade: tucked }), finish)]
  parts.push(dress(hem(layer(0.3), v[1], edge, { u, closed, steps: Math.round(across * 0.8) }), trim))
  if (both) parts.push(dress(hem(layer(0.3), v[0], edge, { u, closed, steps: Math.round(across * 0.8) }), trim))
  if (sides && !closed) for (const at of u) parts.push(dress(cord(Array.from({ length: 13 }, (_, i) => layer(0.3)(at, v[0] + ((v[1] - v[0]) * i) / 12)), edge * 0.8), trim))
  return parts
}

/** Эллиптический пояс вокруг тела: ключи — доля сверху вниз, высота, полуширина, вынос вперёд и назад. */
function shell(keys: number[][], z: number, keel = 0): Layer {
  return (out) => (u, v) => {
    const [y, side, front, back] = profile(keys, v)
    const angle = u * Math.PI * 2
    const [s, c] = [Math.sin(angle), Math.cos(angle)]
    const near = Math.abs(Math.atan2(s, c)) / 0.42
    // К макушке ребро сходит на нет, иначе купол не сомкнулся бы в точку.
    const bow = keel * Math.exp(-near * near) * Math.min(1, side / 30)
    return [s * (side + out), y, z + c * ((c > 0 ? front : back) + out) + bow]
  }
}

const helm = shell(
  [
    [0, 556, 0, 0, 0],
    [0.06, 554, 15, 16, 15],
    [0.16, 545, 31, 34, 32],
    [0.3, 526, 43, 48, 46],
    [0.45, 500, 48.5, 55, 51],
    [0.58, 477, 49.5, 57, 52],
    [0.75, 448, 47.5, 58, 50],
    [0.9, 421, 44, 56, 46],
    [1, 402, 45, 57, 48],
  ],
  0,
  4,
)
const HEAD: Vec = [0, 480, 0]
const SLIT: Range = [0.548, 0.598]

/** Шлем: купол с гребнем, забрало с прорезью и дыхательными отверстиями, золотой крест по лицу. */
export function helmetParts(): BufferGeometry[] {
  const face: Range = [-0.215, 0.215]
  const parts = [
    dress(sheet(helm(0), 72, 22, { v: [0, SLIT[0]], shade: (_, t) => 0.72 + 0.28 * Math.min(1, t * 2) }), STEEL),
    dress(sheet(helm(0), 56, 18, { u: [0.2, 0.8], v: [SLIT[0], 1] }), STEEL),
    dress(sheet(helm(2), 56, 24, { u: face, v: [SLIT[1], 1] }), STEEL),
    // За прорезью темнота, лица не видно.
    dress(sheet(helm(-5), 48, 3, { u: [-0.24, 0.24], v: [0.5, 0.66] }), VOID),
  ]
  // Крест: вертикаль по гребню лица, перекладина обрамляет прорезь.
  parts.push(dress(sheet(helm(4), 8, 44, { u: [-0.021, 0.021], v: [0.42, 0.985] }), GOLD))
  for (const u of [-0.021, 0.021]) parts.push(dress(cord(Array.from({ length: 24 }, (_, i) => helm(3.4)(u, 0.42 + (0.565 * i) / 23)), 1.3), GOLD))
  for (const [from, to, out] of [[0.5, SLIT[0], 2.6], [SLIT[1], 0.646, 4]]) {
    parts.push(dress(sheet(helm(out), 60, 3, { u: face, v: [from, to] }), GOLD))
    for (const v of [from, to]) parts.push(dress(hem(helm(out - 0.4), v, 1.35, { u: face, steps: 40 }), GOLD))
  }
  for (const u of face) parts.push(dress(cord(Array.from({ length: 16 }, (_, i) => helm(2)(u, 0.5 + (0.5 * i) / 15)), 1.8), GOLD))
  // Отверстия для дыхания рядами и крестиками, как на турнирных шлемах.
  for (const side of [-1, 1]) {
    for (let row = 0; row < 4; row += 1) {
      for (let k = 0; k < 5 - (row % 2); k += 1) {
        const [u, v] = [side * (0.048 + k * 0.026 + (row % 2) * 0.013), 0.7 + row * 0.058]
        parts.push(rivet(helm(1.9), u, v, HEAD, 2.5, 0.35, VOID))
        parts.push(dress(ringOn(helm(2.1), u, v, 2.7, 0.55), STEEL))
      }
    }
    const { point, face: out } = spot(helm(3), side * 0.232, 0.566, HEAD)
    parts.push(...rosette(point, out, 9.5))
  }
  for (let i = -7; i <= 7; i += 1) if (i) parts.push(rivet(helm(2), i * 0.0272, 0.945, HEAD, 1.8, 1.4, GOLD))
  for (let i = 0; i < 13; i += 1) parts.push(rivet(helm(0), 0.24 + i * 0.0433, 0.945, HEAD, 1.8, 1.4, GOLD))
  parts.push(dress(hem(helm(2), 1, 3, { closed: true, steps: 64 }), GOLD))
  // Гребень через макушку.
  const comb: Vec[] = []
  for (let i = 0; i <= 14; i += 1) comb.push(helm(1)(0, 0.42 * (1 - i / 14) + 0.001))
  for (let i = 1; i <= 18; i += 1) comb.push(helm(1)(0.5, (0.72 * i) / 18))
  parts.push(dress(cord(comb, 3.1, { steps: 70 }), GOLD))
  return parts
}

function ringOn(patch: Patch, u: number, v: number, radius: number, thick: number): BufferGeometry {
  const { point, face } = spot(patch, u, v, HEAD)
  const rim = dome(point, face, [radius, radius, 0], Math.PI / 2, [0.1, 1, 0.05])
  return cord(Array.from({ length: 8 }, (_, i) => rim(i / 8, 1)), thick, { closed: true, steps: 10, sides: 4 })
}

/** Золотой венец на шлеме: лилии и жемчуг. */
export function coronetParts(): BufferGeometry[] {
  const band: Range = [0.335, 0.415]
  const parts = [dress(sheet(helm(4.2), 72, 2, { v: band }), GOLD)]
  for (const v of band) parts.push(dress(hem(helm(4), v, 1.8, { closed: true, steps: 64 }), GOLD))
  const count = 10
  for (let i = 0; i < count; i += 1) {
    const u = (i + 0.5) / count
    const [x, y, z] = helm(4.6)(u, band[0])
    const angle = Math.atan2(x, z)
    const place = (geometry: BufferGeometry, tall = 0) => geometry.rotateX(0.1).rotateY(angle).translate(x, y + tall, z)
    // Лилия: средний лепесток, два загнутых по бокам и перехват.
    parts.push(dress(place(sheet(dome([0, 11, 0], [0, 0, 1], [4.6, 13, 2.6], Math.PI, [0, 1, 0]), 10, 6)), GOLD))
    for (const side of [-1, 1]) {
      parts.push(dress(place(cord([[side * 1.5, 1, 0], [side * 5.4, 7, 0.6], [side * 9.4, 12, 0.4], [side * 11.6, 9.4, 0.4], [side * 9.6, 6.6, 0.4]], 1.8, { steps: 12 })), GOLD))
    }
    parts.push(dress(place(sheet(dome([0, 2.6, 0.6], [0, 0, 1], [6.4, 2, 2.6], Math.PI), 8, 4)), GOLD))
    parts.push(rivet(helm(4.2), u, 0.375, HEAD, 4, 3.4, i % 2 ? { ...GEM, color: '#1d49b8' } : GEM))
    const { point, face } = spot(helm(4.6), i / count, 0.337, HEAD)
    parts.push(dress(sheet(dome([point[0], point[1] + 5.4, point[2]], face, [4, 4, 4], Math.PI), 9, 6), IVORY))
    parts.push(rivet(helm(4.2), i / count, 0.375, HEAD, 2.4, 1.8, IVORY))
  }
  return parts
}

const chest = shell(
  [
    [0, 382, 40, 36, 40],
    [0.12, 366, 60, 46, 50],
    [0.38, 322, 68, 57, 54],
    [0.62, 276, 63, 55, 50],
    [0.84, 232, 53, 45, 44],
    [1, 203, 54, 44, 45],
  ],
  -8,
  3,
)
const CHEST: Vec = [0, 300, -8]

/** Кираса, ожерелье, цепь с медальоном и пояс. */
export function cuirassParts(): BufferGeometry[] {
  const parts = [dress(sheet(chest(0), 72, 30, { shade: (_, t) => 0.55 + 0.45 * Math.min(1, t * 4) }), STEEL)]
  for (const u of [0.25, 0.75]) {
    parts.push(dress(cord(Array.from({ length: 20 }, (_, i) => chest(0.4)(u, 0.2 + (0.78 * i) / 19)), 1.6), GOLD))
    for (let i = 0; i < 4; i += 1) parts.push(rivet(chest(0), u + (u < 0.5 ? -0.022 : 0.022), 0.42 + i * 0.15, CHEST, 2.6, 1.8, GOLD))
  }
  // Тонкие лучи-каннелюры на боках кирасы.
  for (const side of [-1, 1]) for (let k = 0; k < 4; k += 1) parts.push(dress(cord(Array.from({ length: 10 }, (_, i) => chest(0.1)(side * (0.168 + k * 0.021 + (i / 9) * 0.006), 0.3 + (0.58 * i) / 9)), 0.9, { sides: 4 }), STEEL))

  const neck = shell([[0, 412, 37, 43, 39], [0.35, 396, 42, 48, 43], [0.7, 380, 57, 55, 53], [1, 366, 70, 57, 60]], -3, 2)
  parts.push(...plate(neck, [0, 1], [0.3, 1], 72, 12, { edge: 2.6 }))
  parts.push(...plate((out) => neck(out + 2.2), [0, 1], [0, 0.52], 72, 8, { edge: 2 }))
  for (let i = 0; i < 24; i += 1) parts.push(rivet(neck(0), i / 24, 0.87, [0, 380, -3], 2, 1.5, GOLD))
  return parts
}

/** Золотая цепь ордена поверх сюрко. */
export function chainParts(): BufferGeometry[] {
  const parts: BufferGeometry[] = []
  const path: Patch = (u) => {
    const angle = (u - 0.5) * 2.3
    const drop = Math.cos(angle * 1.36)
    const [x, , z] = chest(9)(angle / (Math.PI * 2), 0.14 + drop * 0.1)
    return [x, 366 - Math.max(0, drop) * 22, z + 3.5]
  }
  const links = 25
  for (let i = 0; i < links; i += 1) {
    const u = i / (links - 1)
    const [x, y, z] = path(u, 0)
    const [ax, ay] = path(Math.min(1, u + 0.02), 0)
    const [bx, by] = path(Math.max(0, u - 0.02), 0)
    const link = new TorusGeometry(4.4, 1.35, 5, 11).scale(1.25, 0.86, 1)
    link.rotateX(i % 2 ? 1.1 : 0.15).rotateZ(Math.atan2(ay - by, ax - bx)).rotateY(Math.atan2(x, z + 20)).translate(x, y, z)
    parts.push(dress(link, GOLD))
  }
  const [x, y, z] = path(0.5, 0)
  parts.push(...rosette([x, y - 15, z + 1.5], [0, 0.05, 1], 11))
  parts.push(dress(sheet(dome([x, y - 30, z + 1.5], [0, 0, 1], [3.2, 5, 3], Math.PI), 10, 7), IVORY))
  return parts
}

/** Пояс с золотыми бляхами и пряжкой, под ним юбка из стальных полос. */
export function waistParts(): BufferGeometry[] {
  const skirt = shell([[0, 214, 56, 46, 50], [0.4, 196, 66, 51, 64], [1, 166, 79, 55, 76]], -7)
  const parts: BufferGeometry[] = []
  for (const [from, to, out] of [[0.55, 1, 0], [0.28, 0.66, 1.6], [0, 0.4, 3.2]]) parts.push(...plate((extra) => skirt(out + extra), [0, 1], [from, to], 64, 6, { edge: 1.6 }))
  const belt = shell([[0, 213, 59, 50, 51], [1, 199, 61, 52, 53]], -7)
  parts.push(dress(sheet(belt(2.4), 64, 3), DARK_HIDE))
  for (const v of [0, 1]) parts.push(dress(hem(belt(2.2), v, 1.3, { closed: true, steps: 48 }), GOLD))
  for (let i = 1; i < 16; i += 1) parts.push(rivet(belt(2.6), i / 16, 0.5, [0, 206, -7], 5, 2.6, i % 2 ? GOLD : IVORY))
  const [, y, z] = belt(4)(0, 0.5)
  parts.push(dress(cord([[-10, y - 10, z], [10, y - 10, z], [10, y + 10, z], [-10, y + 10, z]], 2.3, { closed: true, steps: 40 }), GOLD))
  parts.push(dress(cord([[-9, y, z + 1], [0, y + 0.6, z + 3], [10, y, z + 2]], 1.6), GOLD))
  return parts
}

/** Ребристая ракушка: наплечник, налокотник, наколенник. */
function scallop(center: Vec, face: Vec, radii: Vec, spread: number, ribs: number, depth = 0.05): Layer {
  return (out) => {
    const cup = dome(center, face, [radii[0] + out, radii[1] + out, radii[2] + out], spread)
    return (u, v) => pull(cup(u, v), center, 1 + depth * v * v * (0.5 + 0.5 * Math.cos(u * Math.PI * 2 * ribs)))
  }
}

/** Наплечник: ребристая чаша и три полосы, уходящие под неё. */
export function pauldronParts(side: number, shoulder: Vec, elbow: Vec): BufferGeometry[] {
  const face: Vec = [side, 0.35, 0]
  const parts: BufferGeometry[] = []
  const arm: Layer = (out) => limb(shoulder, elbow, face, (t) => 42 - t * 14 + out)
  for (const [from, to, out] of [[0.52, 0.8, 0], [0.32, 0.6, 2.2], [0.1, 0.4, 4.6]]) parts.push(...plate((extra) => arm(out + extra), [-0.32, 0.32], [from, to], 34, 5, { edge: 1.7, sides: true }))
  const center: Vec = [shoulder[0] + side * 7, shoulder[1] - 6, shoulder[2]]
  const cap = scallop(center, [side * 0.72, 0.69, 0], [54, 47, 45], 1.62, 11, 0.055)
  parts.push(...plate(cap, [0, 1], [0, 1], 88, 10, { edge: 2.6 }))
  parts.push(dress(hem(cap(0.2), 0.74, 0.9, { closed: true, steps: 66 }), GOLD))
  for (let i = 0; i < 22; i += 1) parts.push(rivet(cap(0), (i + 0.5) / 22, 0.87, center, 1.9, 1.5, GOLD))
  const { point, face: out } = spot(cap(0.5), 0, 0.02, center)
  parts.push(...rosette(point, out, 11))
  return parts
}

/** Налокотник с крылом, наруч и раструб рукавицы. */
export function forearmParts(side: number, elbow: Vec, palm: Vec): BufferGeometry[] {
  const parts: BufferGeometry[] = []
  const arm: Layer = (out) => limb(elbow, palm, [side, 0.25, 0], (t) => profile([[0, 25], [0.3, 25.5], [0.62, 21], [1, 19]], t)[0] + out)
  parts.push(...plate(arm, [0, 1], [0.12, 0.7], 40, 10, { edge: 1.6, both: true }))
  for (const u of [0.02, 0.5]) parts.push(dress(cord(Array.from({ length: 9 }, (_, i) => arm(0.3)(u, 0.14 + i * 0.066)), 1.1), GOLD))
  const cuff: Layer = (out) => limb(elbow, palm, [side, 0.25, 0], (t) => profile([[0.42, 34], [0.6, 28.5], [0.86, 24], [1, 25]], t)[0] + out)
  parts.push(...plate(cuff, [0, 1], [0.95, 0.42], 40, 10, { edge: 2.1 }))
  for (let i = 0; i < 12; i += 1) parts.push(rivet(cuff(0), i / 12, 0.5, elbow, 1.8, 1.5, GOLD))
  parts.push(...joint(side, elbow, [side * 0.62, -0.3, -0.72], 27, 9))
  return parts
}

/** Чашка сустава с розеткой и боковым крылом. */
function joint(side: number, center: Vec, face: Vec, radius: number, ribs: number): BufferGeometry[] {
  const parts: BufferGeometry[] = []
  const cup = scallop(center, face, [radius, radius * 1.12, radius], 1.55, ribs, 0.045)
  parts.push(...plate(cup, [0, 1], [0, 1], 54, 8, { edge: 1.8 }))
  const wing = scallop([center[0] + side * radius * 0.72, center[1], center[2]], [side, 0.05, 0.1], [radius * 0.94, radius * 1.1, radius * 0.42], 1.5, 7, 0.09)
  parts.push(...plate(wing, [0, 1], [0, 1], 42, 5, { edge: 1.6 }))
  const { point, face: out } = spot(wing(0.4), 0, 0.03, center)
  parts.push(...rosette(point, out, radius * 0.34, IVORY))
  return parts
}

/** Латная рукавица, сжатая вокруг древка или поводьев: `axis` — направление того, что в руке, `back` — куда смотрит тыльная сторона. */
export function fistParts(wrist: Vec, grip: Vec, axis: Vec, back: Vec, hold: number): BufferGeometry[] {
  const along = new Vector3(...axis).normalize()
  const ahead = new Vector3(...grip).sub(new Vector3(...wrist))
  ahead.addScaledVector(along, -ahead.dot(along)).normalize()
  const outer = new Vector3().crossVectors(along, ahead)
  if (outer.dot(new Vector3(...back)) < 0) outer.negate()
  const at = (a: number, b: number, f: number): Vec => [
    grip[0] + along.x * a + outer.x * b + ahead.x * f,
    grip[1] + along.y * a + outer.y * b + ahead.y * f,
    grip[2] + along.z * a + outer.z * b + ahead.z * f,
  ]
  const parts: BufferGeometry[] = []
  for (let finger = 0; finger < 4; finger += 1) {
    const row = (1.5 - finger) * 10.4
    const thick = finger === 3 ? 5 : 5.6
    // Три фаланги чешуёй: каждая следующая уходит под предыдущую.
    for (const [from, to, out] of [[2.3, 3.7, -0.5], [1.05, 2.45, 0], [-0.4, 1.2, 0.5]]) {
      const bone: Patch = (u, v) => {
        const turn = from + (to - from) * v
        const angle = u * Math.PI * 2
        const size = thick + out + 0.5 * Math.sin(v * Math.PI)
        const reach = hold + 5 + Math.cos(angle) * size
        return at(row + Math.sin(angle) * size, Math.cos(turn) * reach, Math.sin(turn) * reach)
      }
      parts.push(dress(sheet(bone, 10, 5, { shade: (_, s) => 0.55 + 0.45 * Math.min(1, s * 3) }), STEEL))
      parts.push(dress(hem(bone, 0, 0.75, { closed: true, steps: 12 }), GOLD))
    }
    const reach = hold + 9
    const knuckle = at(row, Math.cos(-0.35) * reach, Math.sin(-0.35) * reach)
    parts.push(dress(sheet(dome(knuckle, outer.toArray(), [5, 5, 5.4], Math.PI / 2, ahead.toArray()), 14, 5, { out: outer.toArray() }), GOLD))
  }
  // Пясть: две пластины от запястья к костяшкам.
  const hand: Layer = (out) => limb(at(0, 1, -26), at(0, hold - 1, -3), outer.toArray(), (t, angle) => 1 / Math.hypot(Math.cos(angle) / (11.5 + out), Math.sin(angle) / (17 + t * 5 + out)))
  parts.push(...plate(hand, [0, 1], [0.3, 1.05], 36, 6, { edge: 1.2 }))
  parts.push(...plate((out) => hand(out + 1.8), [0, 1], [-0.25, 0.5], 36, 6, { edge: 1.2 }))
  const thumb: Vec[] = [at(8, -9, -18), at(14, -hold - 9, -8), at(17, -hold - 9, 4), at(15, -hold - 2, 14)]
  parts.push(dress(cord(thumb, 5.4, { sides: 12, steps: 18 }), STEEL))
  parts.push(dress(sheet(dome(thumb[3], ahead.toArray(), [5.5, 5.5, 6.5], Math.PI / 2 + 0.3), 14, 6), STEEL))
  return parts
}

/** Набедренник с алой полой сюрко поверх. */
export function thighParts(side: number, hip: Vec, knee: Vec): BufferGeometry[] {
  const face: Vec = [side * 0.5, 1, 0.3]
  const parts: BufferGeometry[] = []
  const thigh: Layer = (out) => limb(hip, knee, face, (t) => 43 - t * 10 + out)
  parts.push(...plate(thigh, [0, 1], [0.3, 0.92], 44, 10, { edge: 1.7 }))
  const cloth: Layer = (out) => limb(hip, knee, face, (t, angle) => 48 + t * 5 + Math.cos(angle * 9) * 2.2 * t + out)
  parts.push(...plate(cloth, [-0.3, 0.3], [-0.05, 0.62], 60, 10, { edge: 2, finish: VELVET, sides: true }))
  for (const [from, to, out] of [[0.18, 0.44, 0], [0, 0.26, 2]]) parts.push(...plate((extra) => limb(hip, knee, face, (t) => 55 + t * 3 + out + extra), [-0.15, 0.15], [from, to], 24, 5, { edge: 1.6, sides: true }))
  return parts
}

/** Наколенник, поножь и сабатон. */
export function shinParts(side: number, knee: Vec, ankle: Vec): BufferGeometry[] {
  const parts = joint(side, knee, [side * 0.3, 0.3, 1], 32, 9)
  const shin: Layer = (out) => limb(knee, ankle, [side * 0.12, 0, 1], (t, angle) => {
    const calf = Math.max(0, -Math.cos(angle)) * 5 * Math.sin(Math.min(1, t * 1.2) * Math.PI)
    const ridge = 2.4 * Math.exp(-((Math.atan2(Math.sin(angle), Math.cos(angle)) / 0.3) ** 2))
    return profile([[0, 27], [0.35, 27], [0.75, 20.5], [1, 22]], t)[0] + calf + ridge + out
  })
  parts.push(...plate(shin, [0, 1], [0.14, 1.02], 48, 14, { edge: 1.9 }))
  parts.push(...plate((out) => shin(out + 2), [0, 1], [0.12, 0.3], 48, 4, { edge: 1.5 }))
  for (const u of [0.25, 0.75]) for (let i = 0; i < 4; i += 1) parts.push(rivet(shin(0), u, 0.4 + i * 0.16, [knee[0], 90, knee[2]], 1.8, 1.4, GOLD))
  return parts
}

/** Сабатон: чешуйчатый башмак с острым носом и золотой шпорой. */
export function footParts(heel: Vec, toe: Vec): BufferGeometry[] {
  const parts: BufferGeometry[] = []
  const foot: Layer = (out) => limb(heel, toe, [0, 1, 0], (t, angle) => {
    const [side, top] = profile([[-0.08, 12, 20], [0.2, 17, 26], [0.5, 19, 21], [0.8, 15, 14], [1, 5, 6]], t)
    const [s, c] = [Math.sin(angle), Math.cos(angle)]
    return 1 / Math.hypot(s / (side + out), c / ((c > 0 ? top : 11) + out))
  })
  const lames = 6
  for (let i = lames - 1; i >= 0; i -= 1) {
    const from = -0.08 + (i / lames) * 1.08
    parts.push(...plate((extra) => foot((lames - i) * 0.5 + extra), [-0.34, 0.34], [from, from + 0.235], 28, 4, { edge: 1.1 }))
  }
  parts.push(dress(sheet(foot(-0.5), 28, 14, { v: [-0.08, 1] }), BLUED))
  parts.push(dress(sheet(dome(toe, [0, 0, 1], [6, 7, 11], Math.PI / 2), 14, 5, { out: [0, 0, 1] }), STEEL))
  const [x, y, z] = heel
  parts.push(dress(cord([[x - 17, y + 8, z + 12], [x - 13, y + 8, z - 8], [x, y + 8, z - 15], [x + 13, y + 8, z - 8], [x + 17, y + 8, z + 12]], 1.8), GOLD))
  parts.push(dress(cord([[x, y + 8, z - 14], [x, y + 6, z - 32]], 1.7), GOLD))
  for (let i = 0; i < 6; i += 1) {
    const angle = (i / 6) * Math.PI * 2
    parts.push(dress(cord([[x, y + 6, z - 33], [x, y + 6 + Math.sin(angle) * 9, z - 33 + Math.cos(angle) * 9]], 1.3, { steps: 2 }), GOLD))
  }
  return parts
}

/** Меч в ножнах: ноль у устья, клинок уходит вниз, лицевая сторона — +Z. */
export function swordParts(): BufferGeometry[] {
  const parts: BufferGeometry[] = []
  const sheath: Layer = (out) => (u, v) => {
    const width = profile([[0, 13], [0.7, 11], [0.93, 8.5], [1, 1]], v)[0] + out
    const angle = u * Math.PI * 2
    return [Math.sin(angle) * width, -v * 268, Math.cos(angle) * (4.6 + out)]
  }
  parts.push(dress(sheet(sheath(0), 28, 24), { ...DARK_HIDE, color: '#5e0f1c' }))
  for (const [from, to] of [[0, 0.09], [0.3, 0.34], [0.86, 1]]) {
    parts.push(dress(sheet(sheath(1.2), 28, 6, { v: [from, to] }), GOLD))
    for (const v of [from, to]) if (v < 1) parts.push(dress(hem(sheath(1.1), v, 1.2, { closed: true, steps: 24 }), GOLD))
  }
  // Крестовина с расширенными концами, оплётка рукояти и навершие с камнем.
  parts.push(dress(sheet(limb([-36, 7, 0], [36, 7, 0], [0, 0, 1], (t) => 3 + 2.6 * Math.abs(t * 2 - 1) ** 2.4), 12, 24), GOLD))
  for (const x of [-37, 37]) parts.push(dress(sheet(dome([x, 7, 0], [0, 0, 1], [6, 6, 6], Math.PI), 14, 9), GOLD))
  parts.push(dress(sheet(limb([0, 10, 0], [0, 58, 0], [0, 0, 1], (t) => 4.8 + Math.sin(t * Math.PI) * 1.4 + Math.sin(t * Math.PI * 22) * 0.45), 14, 88), DARK_HIDE))
  for (const y of [11, 34, 57]) parts.push(dress(new TorusGeometry(5.6, 1.2, 6, 18).rotateX(Math.PI / 2).translate(0, y, 0), GOLD))
  parts.push(dress(sheet(dome([0, 68, 0], [0, 0, 1], [12, 12, 7], Math.PI), 24, 12), GOLD))
  for (const z of [-1, 1]) parts.push(...rosette([0, 68, z * 6], [0, 0, z], 7.5))
  return parts
}

/** Застёжки плаща на плечах. */
export function claspParts(): BufferGeometry[] {
  return [-1, 1].flatMap((side) => rosette([side * 47, 378, 24], [side * 0.45, 0.5, 0.75], 12))
}
