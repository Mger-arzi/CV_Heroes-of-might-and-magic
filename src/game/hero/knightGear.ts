import { CylinderGeometry, Group, Mesh, PlaneGeometry, type BufferAttribute, type BufferGeometry } from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { BLUED, DARK_HIDE, ENAMEL, GEM, GOLD, HIDE, IVORY, STEEL, rivet, rosette } from './armour.ts'
import { downy, dress, fuse, matte, metal, type Finish } from './craft.ts'
import { HERALDRY, capeFabric, pennantFabric, shieldFace, tabardFabric } from './heraldicCloth.ts'
import { flagFigure } from './skinned.ts'
import { feather } from './strands.ts'
import { cord, dome, hem, limb, profile, sheet, type Patch, type Vec } from './surface.ts'

/** Тело вращения по профилю: доля пути, высота, радиус. */
function turned(keys: number[][], flute = 0, ribs = 12): Patch {
  return (u, v) => {
    const [y, radius] = profile(keys, v)
    const angle = u * Math.PI * 2
    const r = radius * (1 + flute * Math.cos(angle * ribs))
    return [Math.sin(angle) * r, y, Math.cos(angle) * r]
  }
}

/** Копьё стоит вертикально: ноль в точке хвата. Размеры в единицах модели рыцаря. */
export function createLance() {
  const lance = new Group()
  // Две краски спиралью: каждая лента — свой кусок древка, поэтому край между ними ровный.
  const shaft: Patch = (u, v) => {
    const y = -160 + v * 620
    const radius = 7.6 - v * 2.2
    const angle = u * Math.PI * 2 + y / 24
    return [Math.sin(angle) * radius, y, Math.cos(angle) * radius]
  }
  const parts = [
    dress(sheet(shaft, 6, 100, { u: [0, 0.55] }), ENAMEL),
    dress(sheet(shaft, 5, 100, { u: [0.55, 1] }), IVORY),
  ]
  for (const u of [0, 0.55]) parts.push(dress(cord(Array.from({ length: 90 }, (_, i) => shaft(u, i / 89)), 0.75, { sides: 3, steps: 110 }), GOLD))
  // Рукоять в коже, чашка-гарда с ложками и золотой каймой.
  parts.push(dress(sheet(limb([0, -26, 0], [0, 22, 0], [0, 0, 1], (t) => 8.6 + Math.sin(t * Math.PI * 24) * 0.5), 12, 72), DARK_HIDE))
  const guard = turned([[0, 18, 9], [0.25, 22, 13], [0.6, 36, 24], [1, 62, 36]], 0.03, 14)
  parts.push(dress(sheet(guard, 84, 14, { shade: (_, t) => 0.6 + 0.4 * t }), STEEL))
  parts.push(dress(sheet(turned([[0, 24, 8], [0.6, 38, 21], [1, 62, 34.5]]), 42, 8, { out: [0, 1, 0] }), BLUED))
  parts.push(dress(hem(guard, 1, 2.8, { closed: true, steps: 56 }), GOLD), dress(hem(guard, 0.5, 1.3, { closed: true, steps: 56 }), GOLD))
  for (let i = 0; i < 14; i += 1) parts.push(rivet(guard, i / 14, 0.84, [0, 60, 0], 2.2, 1.7, GOLD))
  for (const [y, size] of [[-158, 1.25], [-30, 1], [300, 0.86], [452, 0.95]]) {
    const ring = turned([[0, -9, 8.5], [0.2, -6, 11.5], [0.5, 0, 9.4], [0.8, 6, 11.5], [1, 9, 8.5]])
    parts.push(dress(sheet(ring, 24, 14).scale(size, 1, size).translate(0, y, 0), GOLD))
  }
  // Наконечник: четыре грани с рёбрами и перекладина.
  const blade: Patch = (u, v) => {
    const [y, wide, thick] = profile([[0, 462, 6, 6], [0.12, 474, 7, 6], [0.3, 494, 17, 4.6], [1, 566, 0.3, 0.3]], v)
    const [a, b] = [((u * 4) % 1), Math.floor(u * 4) % 4]
    const corners = [[wide, 0], [0, thick], [-wide, 0], [0, -thick]]
    const [from, to] = [corners[b], corners[(b + 1) % 4]]
    return [from[0] + (to[0] - from[0]) * a, y, from[1] + (to[1] - from[1]) * a]
  }
  for (let i = 0; i < 4; i += 1) parts.push(dress(sheet(blade, 2, 20, { u: [i / 4 + 1e-6, (i + 1) / 4 - 1e-6], out: [i === 0 || i === 3 ? 0.4 : -0.4, 0, i < 2 ? 1 : -1] }), STEEL))
  parts.push(dress(sheet(limb([-17, 466, 0], [17, 466, 0], [0, 0, 1], (t) => 2 + 2.2 * Math.abs(t * 2 - 1) ** 2), 10, 14), GOLD))
  lance.add(fuse(parts, metal))

  const pennant = createPennant()
  pennant.mesh.position.set(0, 392, 0)
  // Кисти на шнурах у древка.
  const tassels = [44, -44].flatMap((y) => tassel(1.15).map((part) => part.translate(0, 392 + y - 10, 7)))
  lance.add(pennant.mesh, fuse(tassels, downy))
  return { lance, wavePennant: pennant.wave }
}

/** Кисть: золотой узел и бахрома. Ноль в точке подвеса. */
export function tassel(size: number, thread: Finish = { ...GOLD, metal: 0.55, rough: 0.42 }): BufferGeometry[] {
  const skirt = turned([[0, -7, 2.6], [0.3, -10, 4.4], [1, -26, 6]], 0.12, 9)
  return [
    dress(sheet(dome([0, -4, 0], [0, 1, 0], [4.2, 4.2, 4.4], Math.PI, [0, 0, 1]), 14, 8), { ...GOLD, metal: 0.8, rough: 0.3 }),
    dress(sheet(skirt, 36, 6, { shade: (u, t) => (0.7 + 0.3 * Math.cos(u * Math.PI * 18)) * (0.8 + 0.3 * t) }), thread),
  ].map((part) => part.scale(size, size, size))
}

const PENNANT = { length: 205, columns: 30, rows: 8 }

function createPennant() {
  const { length, columns, rows } = PENNANT
  const geometry = new PlaneGeometry(length, 92, columns, rows)
  geometry.translate(length / 2, 0, 0)
  geometry.rotateY(Math.PI / 2)
  const position = geometry.attributes.position as BufferAttribute
  const rest = Float32Array.from(position.array)
  const mesh = flagFigure(new Mesh(geometry, pennantFabric()))
  const wave = (time: number, wind: number) => {
    for (let i = 0; i < position.count; i += 1) {
      const along = Math.abs(rest[i * 3 + 2]) / length
      const high = rest[i * 3 + 1] / 46
      const swell = Math.sin(time * (5 + wind * 3) - along * 6 + high * 0.5) * (15 + wind * 9) + Math.sin(time * (8 + wind * 5) - along * 13 - high) * (3 + wind * 4)
      position.setX(i, swell * along)
      // Без ветра конец вымпела провисает.
      position.setY(i, rest[i * 3 + 1] - along * along * 46 * (1 - wind) + Math.sin(along * 9 - time * 3) * along * 2)
    }
    position.needsUpdate = true
    geometry.computeVertexNormals()
  }
  return { mesh, wave }
}

/** Щит смотрит гербом в сторону +X: выпуклая доска, чеканный крест, заклёпки и камень. */
export function createShield(): Group {
  const half = (v: number) => profile([[0, 62], [0.3, 63], [0.55, 55], [0.76, 38], [0.9, 19], [1, 0.4]], v)[0]
  const onto = (x: number, y: number, out: number): Vec => [x, y, out + 24 * (1 - (x / 66) ** 2) - 6 * ((y - 10) / 90) ** 2]
  const board = (out: number): Patch => (u, v) => {
    const x = (u * 2 - 1) * half(v)
    return onto(x, 80 - v * 180 + 9 * (1 - (x / 62) ** 2) * (1 - v), out)
  }
  const face = sheet(board(0), 40, 44, { out: [0, 0, 1] })
  const { position, uv } = face.attributes
  for (let i = 0; i < position.count; i += 1) uv.setXY(i, (position.getX(i) + 66) / 132, (position.getY(i) + 102) / 192)

  const outline: Vec[] = []
  for (let i = 0; i < 14; i += 1) outline.push(board(0)(i / 14, 0))
  for (let i = 0; i < 26; i += 1) outline.push(board(0)(1, i / 26))
  for (let i = 26; i > 0; i -= 1) outline.push(board(0)(0, i / 26))
  const parts = [dress(cord(outline, 5.4, { closed: true, steps: 110, sides: 8 }), GOLD)]
  const inner = (scale: number, out: number) => outline.map(([x, y]) => onto(x * scale, (y + 4) * scale - 4, out))
  parts.push(dress(cord(inner(0.88, 0.6), 1.5, { closed: true, steps: 100 }), GOLD))

  // Крест с раструбами на концах, чуть выпуклый.
  const arm = (from: Vec, to: Vec): Patch => (u, v) => {
    const wide = 8 + 8.5 * v ** 2.6
    const [dx, dy] = [to[0] - from[0], to[1] - from[1]]
    const size = Math.hypot(dx, dy)
    const side = (u * 2 - 1) * wide
    return onto(from[0] + dx * v - (dy / size) * side, from[1] + dy * v + (dx / size) * side, 1.6 + 4.2 * Math.sqrt(Math.max(0, 1 - (u * 2 - 1) ** 2)))
  }
  const heart: Vec = [0, 24, 0]
  for (const [x, y] of [[0, 78], [0, -78], [51, 24], [-51, 24]]) {
    const patch = arm(heart, [x, y, 0])
    parts.push(dress(sheet(patch, 12, 20, { out: [0, 0, 1] }), GOLD))
    parts.push(dress(cord([...Array.from({ length: 12 }, (_, i) => patch(0, 0.12 + (0.88 * i) / 11)), ...Array.from({ length: 5 }, (_, i) => patch((i + 1) / 6, 1)), ...Array.from({ length: 12 }, (_, i) => patch(1, 1 - (0.88 * i) / 11))], 1.4, { steps: 60 }), { ...GOLD, color: '#c98f2c' }))
  }
  const center = onto(0, 24, 3)
  parts.push(dress(sheet(turned([[0, 9, 0.1], [0.25, 8, 8], [0.6, 4, 14], [1, 0, 18]], 0.04, 16), 64, 10).rotateX(Math.PI / 2).translate(...center), STEEL))
  parts.push(dress(cord(Array.from({ length: 20 }, (_, i): Vec => [center[0] + Math.sin((i / 20) * Math.PI * 2) * 18, center[1] + Math.cos((i / 20) * Math.PI * 2) * 18, center[2] + 0.5]), 1.8, { closed: true }), GOLD))
  parts.push(dress(sheet(dome([0, 24, center[2] + 7], [0, 0, 1], [7, 7, 6], Math.PI / 2), 20, 6), GEM))
  for (let i = 0; i < outline.length; i += 3) {
    const [x, y] = [outline[i][0] * 0.94, (outline[i][1] + 4) * 0.94 - 4]
    parts.push(dress(sheet(dome(onto(x, y, 0.6), [0, 0, 1], [2.9, 2.9, 2.4], Math.PI / 2), 10, 3), STEEL))
  }
  const shield = new Group()
  const front = flagFigure(new Mesh(face, shieldFace()))
  // Изнанка: доски под кожей и два ремня.
  const back = [dress(sheet(board(-5), 18, 24, { out: [0, 0, -1] }), HIDE)]
  for (const y of [40, 4]) back.push(dress(cord([onto(-38, y, -5), onto(-20, y, -18), onto(20, y, -18), onto(38, y, -5)], 3.4), DARK_HIDE))
  shield.add(front, fuse(parts, metal), fuse(back, matte))
  for (const child of shield.children) (child as Mesh).geometry.rotateY(Math.PI / 2)
  return shield
}

/** Плюмаж: страусиные перья из золотой втулки, последние свисают на спину. */
export function createPlume(): Group {
  const plume = new Group()
  const cup = turned([[0, -4, 7], [0.4, 6, 6], [0.7, 12, 9], [1, 17, 12]], 0.05, 8)
  plume.add(fuse([dress(sheet(cup, 32, 12), GOLD), dress(hem(cup, 1, 1.6, { closed: true, steps: 24 }), GOLD)], metal))
  const crimson: Finish = { color: '#c81e38', metal: 0, rough: 0.72, grain: 0.7 }
  const wine: Finish = { ...crimson, color: '#a5152b' }
  const ivory: Finish = { ...crimson, color: '#f6eddb' }
  // Вбок, подъём, вынос назад, спад, ширина и цвет.
  const layout: [number, number, number, number, number, Finish][] = [
    [0, 74, 96, 40, 27, crimson],
    [-0.55, 66, 92, 6, 25, ivory],
    [0.55, 66, 92, 6, 25, ivory],
    [-0.28, 60, 106, -40, 26, wine],
    [0.28, 60, 106, -40, 26, crimson],
    [-0.95, 48, 84, -34, 23, crimson],
    [0.95, 48, 84, -34, 23, wine],
    [0, 44, 112, -86, 27, ivory],
    [-0.5, 36, 100, -108, 24, crimson],
    [0.5, 36, 100, -108, 24, wine],
    [0, 26, 96, -134, 23, crimson],
  ]
  const feathers = layout.map(([lean, rise, reach, fall, width, finish], index) => {
    const x = lean * 34
    const points: Vec[] = [[0, 10, 0], [x * 0.3, rise * 0.72, -4], [x * 0.7, rise, -reach * 0.36], [x, rise * 0.72 + fall * 0.2, -reach * 0.78], [x * 1.06, fall * 0.8 + rise * 0.1, -reach]]
    return dress(feather(points, width, [lean * 0.7, 1, -0.25], 40 + index, 76), finish)
  })
  plume.add(fuse(feathers, downy))
  return plume
}

/** Сюрко: вышитое полотнище поверх кирасы, ниже пояса расходится складками. */
export function createTabard(): Mesh {
  const keys = [[0, 372, 44, 5], [0.1, 358, 52, 5.5], [0.38, 316, 62.5, 5], [0.62, 270, 60, 4.6], [0.86, 226, 50.5, 5], [1, 203, 50, 6]]
  const cloth = (back: boolean): Patch => (u, v) => {
    const [y, out, lift] = profile(keys, v)
    const angle = (u - 0.5) * (back ? 1.9 : 1.55)
    const side = profile([[0, 48], [0.1, 58], [0.38, 72], [0.62, 67], [0.86, 57], [1, 58]], v)[0]
    const pleat = Math.cos(u * Math.PI * 8) * 1.1 * v * v
    const [x, z] = [Math.sin(angle) * (side + lift - 4), Math.cos(angle) * (out + lift - 5 + pleat)]
    return back ? [-x, y, -8 - z] : [x, y, -8 + z + 3.5 * Math.exp(-((angle / 0.42) ** 2))]
  }
  const parts = [sheet(cloth(false), 36, 34, { out: [0, 0, 1] }), sheet(cloth(true), 24, 20, { out: [0, 0, -1] })]
  return flagFigure(new Mesh(mergeGeometries(parts), tabardFabric()))
}

const CAPE = { rows: 26, columns: 26 }

/** Плащ закреплён на плечах и ложится на круп. На скаку его поднимает ветер. */
export function createCape() {
  const { rows, columns } = CAPE
  const width = 132
  const length = 305
  const geometry = new PlaneGeometry(width, length, columns, rows)
  // Лицо плаща обращено назад, к зрителю за спиной рыцаря.
  const index = geometry.index!
  for (let i = 0; i < index.count; i += 3) {
    const keep = index.getX(i)
    index.setX(i, index.getX(i + 1))
    index.setX(i + 1, keep)
  }
  const { uv } = geometry.attributes
  for (let i = 0; i < uv.count; i += 1) uv.setX(i, 1 - uv.getX(i))
  const position = geometry.attributes.position as BufferAttribute
  const mesh = flagFigure(new Mesh(geometry, capeFabric()))
  const step = length / rows
  const wave = (time: number, wind: number) => {
    let y = 0
    let z = 0
    for (let row = 0; row <= rows; row += 1) {
      const d = row / rows
      if (row > 0) {
        // Угол от отвеса: вниз по спине, назад по крупу и снова вниз к хвосту.
        const fold = Math.min(1, Math.max(0, (d - 0.14) / 0.22))
        const over = Math.min(1, Math.max(0, (d - 0.55) / 0.4))
        const rest = 0.2 + fold * fold * (3 - 2 * fold) * 1.06 - over * over * (3 - 2 * over) * 0.72
        const angle = rest + (1.42 - rest) * wind * 0.75 + Math.sin(time * (2 + wind * 6) - d * 6) * (0.03 + wind * 0.2) * d
        y -= Math.cos(angle) * step
        z -= Math.sin(angle) * step
      }
      const flat = d * (1 - wind * 0.5)
      for (let i = 0; i <= columns; i += 1) {
        const side = (i / columns) * 2 - 1
        // Складки собраны у плеч и расходятся книзу.
        const pleat = Math.cos(side * Math.PI * 4.5 + Math.sin(d * 3) * 0.5) * (1.6 + 5.4 * d)
        const ripple = Math.sin(time * (2.2 + wind * 5) - d * 5 + side * 1.6) * d * (2 + wind * 11)
        // Края спадают по бокам крупа.
        position.setXYZ(row * (columns + 1) + i, side * (width / 2) * (1 + d * 0.75), y - side * side * flat * 62 + pleat * (0.35 + d) + ripple, z + side * side * (1 - d) * 26 - pleat * (1 - d) * 0.9)
      }
    }
    position.needsUpdate = true
    geometry.computeVertexNormals()
  }
  wave(0, 0)
  return { mesh, wave }
}

/** Седло в мировых единицах, ноль на спине коня, +Z к голове: кожа, сталь на луках и золото. */
export function createSaddle(): Group {
  const saddle = new Group()
  const seat = (out: number): Patch => (u, v) => {
    const z = -0.36 + v * 0.74
    const side = u * 2 - 1
    const wide = 0.15 + 0.15 * Math.sin(v * Math.PI) ** 0.7
    const dip = 0.11 + 0.1 * Math.abs((z + 0.02) / 0.36) ** 2.6
    return [side * wide, dip + out - 0.34 * Math.abs(side) ** 2.2, z]
  }
  const leather = [dress(sheet(seat(0), 28, 28, { out: [0, 1, 0] }), HIDE)]
  for (const u of [0.3, 0.7]) leather.push(dress(cord(Array.from({ length: 14 }, (_, i) => seat(0.002)(u, 0.05 + (i / 13) * 0.9)), 0.005, { sides: 4 }), { ...GOLD, metal: 0.3, rough: 0.5 }))
  for (const side of [-1, 1]) {
    // Крыло седла и путлище к стремени.
    const flap: Patch = (u, v) => [side * (0.3 + 0.05 * v - 0.01 * Math.cos(u * Math.PI)), 0.02 - v * 0.27, -0.14 + u * (0.32 - v * 0.05) + 0.05 * v]
    leather.push(dress(sheet(flap, 12, 12, { out: [side, 0, 0] }), HIDE))
    leather.push(dress(cord([flap(0, 0), flap(0, 0.5), flap(0.05, 0.96), flap(0.5, 1.04), flap(0.95, 0.96), flap(1, 0.5), flap(1, 0)], 0.009), DARK_HIDE))
    leather.push(dress(sheet(limb([side * 0.33, 0, 0.05], [side * 0.35, -0.21, 0.15], [side, 0, 0], (_, angle) => 1 / Math.hypot(Math.cos(angle) / 0.008, Math.sin(angle) / 0.03)), 12, 10), DARK_HIDE))
  }
  /** Лука: изогнутый щиток, спереди и сзади седла. */
  const bow = (z: number, tall: number, wide: number, turn: number, lean: number) => (out: number): Patch => (u, v) => {
    const angle = (u - 0.5) * 2.1
    const height = v * tall * (0.2 + 0.8 * Math.cos(angle * 1.15))
    const radius = wide + out
    return [Math.sin(angle) * radius * (1 + v * 0.12), height - Math.abs(Math.sin(angle)) ** 3 * 0.09, z + turn * (wide - Math.cos(angle) * radius) * 0.62 + lean * v]
  }
  const plates: BufferGeometry[] = []
  for (const [layer, turn] of [[bow(-0.36, 0.34, 0.26, 1, -0.08), -1], [bow(0.4, 0.26, 0.2, -1, 0.05), 1]] as const) {
    plates.push(dress(sheet(layer(0.012), 40, 14, { out: [0, 0, turn], shade: (_, t) => 0.6 + 0.4 * t }), STEEL))
    leather.push(dress(sheet(layer(-0.012), 32, 10, { out: [0, 0, -turn] }), HIDE))
    plates.push(dress(hem(layer(0), 1, 0.014, { steps: 32 }), GOLD), dress(hem(layer(0.014), 0.72, 0.005, { steps: 32 }), GOLD))
    for (let i = 1; i < 10; i += 1) plates.push(rivet(layer(0.012), i / 10, 0.86, [0, 0.1, -turn], 0.011, 0.008, GOLD))
    const [x, y, z] = layer(0.014)(0.5, 0.42)
    plates.push(...rosette([x, y, z], [0, 0, turn], 0.052))
  }
  const [, y, z] = bow(0.4, 0.26, 0.2, -1, 0.05)(0)(0.5, 1)
  plates.push(dress(sheet(dome([0, y + 0.03, z], [0, 1, 0], [0.036, 0.036, 0.036], Math.PI, [0, 0, 1]), 18, 12), GOLD))
  saddle.add(fuse(leather, matte), fuse(plates, metal))
  return saddle
}

/** Стремя под ступнёй. */
export function stirrupParts(): BufferGeometry[] {
  const arch: Vec[] = Array.from({ length: 13 }, (_, i) => [Math.cos((i / 12) * Math.PI) * 0.078, 0.02 + Math.sin((i / 12) * Math.PI) * 0.12, 0])
  const tread = new CylinderGeometry(0.02, 0.02, 0.17, 14).rotateZ(Math.PI / 2).scale(1, 0.45, 1.9).translate(0, 0.02, 0)
  return [dress(cord(arch, 0.012, { sides: 8 }), GOLD), dress(tread, STEEL), ...rosette([0, 0.145, 0.004], [0, 0, 1], 0.028)]
}

export const CREST_FEATHERS: Finish[] = [
  { color: HERALDRY.cloth, metal: 0, rough: 0.72, grain: 0.7 },
  { color: HERALDRY.ivory, metal: 0, rough: 0.72, grain: 0.7 },
]
