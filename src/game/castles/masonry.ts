import { BoxGeometry, Color, ConeGeometry, CylinderGeometry, ExtrudeGeometry, Float32BufferAttribute, IcosahedronGeometry, LatheGeometry, Quaternion, RingGeometry, Shape, SplineCurve, TorusGeometry, Vector2, Vector3, type BufferGeometry } from 'three'
import { mulberry32 } from '../math.ts'
import type { InstanceItem } from '../world/scatter.ts'
import { clad, skinOf } from '../world/clad.ts'
import { joined, tinted } from '../world/shapes.ts'
import { Skin, type SkinId } from '../world/skins.ts'

/** Насколько стены уходят под землю: участки замков лежат на склонах. */
const DEEP = 2
const OAK = '#5b3d25'
const OAK_DARK = '#3f2919'
const IRON = '#3b3734'
const GOLD = '#e3b548'
/** Доски срубов и деревянных домов. */
export const PLANKS = ['#94683d', '#855b33', '#a07346', '#7a522d']

export interface Palette {
  stones: string[]
  roofs: string[]
  /** Карнизы и зубцы: сверху и снизу. */
  trim: [string, string]
  /** Консоли, парапеты, контрфорсы. */
  mid: [string, string]
  /** Цоколь у земли. */
  plinth: [string, string]
}

export type Spot = [number, number, number]

export const GREY_STONE: Pick<Palette, 'trim' | 'mid' | 'plinth'> = { trim: ['#d0c5af', '#a79d8a'], mid: ['#b5ab98', '#8f8574'], plinth: ['#8f8676', '#6d6557'] }

export interface Pennant {
  x: number
  y: number
  z: number
}

/** Готовый замок: одна склеенная фигура и списки того, что светится или колышется. */
export interface CastlePlan {
  body: BufferGeometry
  lamps: BufferGeometry | null
  glass: BufferGeometry | null
  /** Полированное золото: купола и их шпили. */
  gold: BufferGeometry | null
  /** Проёмы, залитые светом: сияют и днём. */
  radiance: BufferGeometry | null
  windows: InstanceItem[]
  pennants: Pennant[]
}

type Flat = [number, number]

export interface TowerOptions {
  radius: number
  height: number
  /** Высота шатра. Без неё у башни открытая площадка с зубцами. */
  roof?: number
  /** Окна: [направление в градусах, высота]. 0 смотрит вперёд, 90 — вправо. */
  windows?: Flat[]
  pennant?: boolean
  sides?: number
  /** Откуда начинается башня. Если не с земли, снизу у неё каменный конус. */
  from?: number
}

export interface WallOptions {
  height: number
  thick?: number
  /** Сторона, где враг: зубцы стоят по ней. */
  outward: Flat
}

/** Краски стен называют и материал: доски, побелка, солома. Остальное сложено из камня. */
function skinOfWall(colors: string[]): SkinId {
  const skin = skinOf(colors[0])
  if (colors === PLANKS) return Skin.planks
  return skin === Skin.plaster || skin === Skin.thatch ? (colors.length > 3 && skin === Skin.plaster ? Skin.masonry : skin) : Skin.masonry
}

/** Стена, крыша или мостовая: рисунок камней даёт фактура, краска плавно гуляет по поверхности. Внизу темнее. */
export function painted(source: BufferGeometry, colors: string[], shade = 0, skin = skinOfWall(colors), zoom = 1): BufferGeometry {
  const geometry = clad(source, skin, zoom)
  const position = geometry.getAttribute('position')
  const values: number[] = []
  const color = averaged(colors)
  for (let i = 0; i < position.count; i += 1) {
    const [x, y, z] = [position.getX(i), position.getY(i), position.getZ(i)]
    const drift = 1 + Math.sin(x * 1.9 + z * 0.7) * Math.cos(z * 1.7 - y * 1.1 + x * 0.4) * 0.07
    const depth = (shade ? 1 - shade * Math.max(0, 1 - Math.max(0, y) / 2.6) : 1) * drift
    values.push(color.r * depth, color.g * depth, color.b * depth)
  }
  geometry.setAttribute('color', new Float32BufferAttribute(values, 3))
  return geometry
}

/** Ряд кровли вдоль конька: черепица лежит ровными рядами, солома толстым слоем. Скат уходит вниз в сторону `turn`. */
export function roofCourse(span: number, step: number, slant: number, turn: number, at: Spot, colors: string[]): BufferGeometry {
  const skin = skinOfWall(colors) === Skin.thatch ? Skin.thatch : Skin.tiles
  const thick = skin === Skin.thatch ? 0.15 : 0.07
  const slab = new BoxGeometry(span, thick, step * (skin === Skin.thatch ? 1.25 : 1.08), Math.ceil(span / 1.2), 1, 1)
  // На каждую плиту приходится целое число рядов черепицы.
  const zoom = skin === Skin.tiles ? (0.2 * Math.max(1, Math.round(step / 0.17))) / step : 1
  return painted(slab.rotateX(slant).rotateY(turn).translate(...at), colors, 0, skin, zoom)
}

/** Клинья арки: каждый камень сужается к середине, замковый выше других. `squash` делает арку пологой. */
export function voussoirs(opening: number, thick: number, depth: number, count: number, squash = 1): BufferGeometry[] {
  return Array.from({ length: count }, (_, i) => {
    const key = i === (count - 1) / 2
    const out = thick * (key ? 1.4 : i % 2 ? 1 : 0.84)
    const point = (angle: number, more: number) => new Vector2(Math.cos(angle) * (opening + more), Math.sin(angle) * (opening * squash + more))
    const [from, to] = [((i + 0.04) / count) * Math.PI, ((i + 0.96) / count) * Math.PI]
    const deep = depth + (key ? 0.06 : 0)
    return new ExtrudeGeometry(new Shape([point(from, 0), point(from, out), point(to, out), point(to, 0)]), { depth: deep - 0.03, bevelThickness: 0.015, bevelSize: 0.015, bevelOffset: -0.015, bevelSegments: 1 }).translate(0, 0, 0.015 - deep / 2)
  })
}

const blended = new Color()
function averaged(colors: string[]): Color {
  const sum = new Color(0, 0, 0)
  for (const hex of colors) sum.add(blended.set(hex).multiplyScalar(1 / colors.length))
  return sum
}

/** Восьмигранник остаётся гранёным, круглое — гладким. */
function faceted(source: CylinderGeometry, sides: number): BufferGeometry {
  if (sides > 8) return source
  source.computeVertexNormals()
  const flat = source.toNonIndexed()
  flat.computeVertexNormals()
  return Object.assign(source, { attributes: flat.attributes, index: null })
}

/** Рёбра сверху вниз, как у купола из медных листов. */
function ribbed(geometry: BufferGeometry, count: number, depth: number): BufferGeometry {
  const position = geometry.getAttribute('position')
  for (let i = 0; i < position.count; i += 1) {
    const [x, z] = [position.getX(i), position.getZ(i)]
    const swell = 1 - depth + Math.abs(Math.cos((Math.atan2(z, x) * count) / 2)) * depth
    position.setXYZ(i, x * swell, position.getY(i), z * swell)
  }
  geometry.computeVertexNormals()
  return geometry
}

/** Неровная стриженая листва. */
export function shaggy(geometry: BufferGeometry, power: number): BufferGeometry {
  const position = geometry.getAttribute('position')
  for (let i = 0; i < position.count; i += 1) {
    const [x, y, z] = [position.getX(i), position.getY(i), position.getZ(i)]
    const push = 1 + (Math.sin(x * 23 + y * 11) * Math.cos(z * 19 - y * 17) + Math.sin(x * 41 + z * 37 + y * 29) * 0.5) * power
    position.setXYZ(i, x * push, y * push, z * push)
  }
  return geometry
}

/** Набор каменщика. Детали складываются в общий список и в конце склеиваются. */
export class Mason {
  private readonly parts: BufferGeometry[] = []
  private readonly lampParts: BufferGeometry[] = []
  private readonly radiantParts: BufferGeometry[] = []
  private readonly glassParts: BufferGeometry[] = []
  private readonly goldParts: BufferGeometry[] = []
  private windows: InstanceItem[] = []
  private pennants: Pennant[] = []
  private readonly rand: () => number
  private readonly palette: Palette

  constructor(palette: Palette, seed: number) {
    this.palette = palette
    this.rand = mulberry32(seed)
  }

  finish(): CastlePlan {
    const some = (list: BufferGeometry[]) => (list.length ? joined(list) : null)
    return { body: joined(this.parts), lamps: some(this.lampParts), glass: some(this.glassParts), gold: some(this.goldParts), radiance: some(this.radiantParts), windows: this.windows, pennants: this.pennants }
  }

  /** Ставит всё, что построит `draw`, в точку с поворотом. Внутри `draw` координаты местные. */
  place(x: number, z: number, turn: number, draw: () => void, y = 0) {
    const lists = [this.parts, this.lampParts, this.glassParts, this.goldParts, this.radiantParts]
    const marks = lists.map((list) => list.length)
    const [windows, pennants] = [this.windows, this.pennants]
    this.windows = []
    this.pennants = []
    draw()
    lists.forEach((list, i) => list.slice(marks[i]).forEach((part) => part.rotateY(turn).translate(x, y, z)))
    const move = <T extends { x: number; y: number; z: number }>(item: T): T => ({ ...item, x: x + Math.cos(turn) * item.x + Math.sin(turn) * item.z, y: y + item.y, z: z - Math.sin(turn) * item.x + Math.cos(turn) * item.z })
    this.windows = [...windows, ...this.windows.map((item) => ({ ...move(item), rot: item.rot + turn }))]
    this.pennants = [...pennants, ...this.pennants.map(move)]
  }

  /** Брус или столб между двумя точками. */
  strut(from: Spot, to: Spot, thick: number, top = OAK, bottom = OAK_DARK, sides = 4) {
    const a = new Vector3(...from)
    const line = new Vector3(...to).sub(a)
    const part = new CylinderGeometry(thick * 0.6, thick * 0.66, line.length(), sides)
    part.applyQuaternion(new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), line.clone().normalize()))
    a.addScaledVector(line, 0.5)
    this.add(part.translate(a.x, a.y, a.z), top, bottom)
  }

  /** Деталь с краской. Фактура подбирается по краске, но её можно назвать самому. */
  add(part: BufferGeometry, top: string, bottom = top, skin?: SkinId, zoom = 1) {
    this.parts.push(tinted(part, top, bottom, skin, zoom))
  }

  /** Готовая, уже покрашенная деталь. */
  push(part: BufferGeometry) {
    this.parts.push(part)
  }

  box(size: Spot, at: Spot, top: string, bottom = top, turn = 0) {
    this.add(new BoxGeometry(...size).rotateY(turn).translate(...at), top, bottom)
  }

  private pick(list: string[]) {
    return list[Math.floor(this.rand() * list.length)]
  }

  private mottled(source: BufferGeometry, colors: string[], shade = 0, skin = skinOfWall(colors), zoom = 1) {
    this.parts.push(painted(source, colors, shade, skin, zoom))
  }

  /** Блок с кладкой. `at` — середина основания. С другими красками это доски или штукатурка. */
  block(size: Spot, at: Spot, turn = 0, colors = this.palette.stones, cell: Flat = [0.74, 0.42]) {
    const [w, h, d] = size
    const cells = (value: number) => Math.max(1, Math.round(value / 1.4))
    const skin = skinOfWall(colors)
    this.mottled(new BoxGeometry(w, h, d, cells(w), cells(h), cells(d)).rotateY(turn).translate(at[0], at[1] + h / 2, at[2]), colors, 0.24, skin, skin === Skin.masonry ? 0.42 / cell[1] : 1)
  }

  /** Мощёный двор вровень с порогом. Закрывает склон и воду внутри стен. */
  court(from: Flat, to: Flat, colors = ['#8f8778', '#9a9283', '#857d6f', '#a39b8b']) {
    const w = to[0] - from[0]
    const d = to[1] - from[1]
    this.mottled(
      new BoxGeometry(w, DEEP, d, Math.ceil(w / 1.6), 1, Math.ceil(d / 1.6)).translate((from[0] + to[0]) / 2, 0.05 - DEEP / 2, (from[1] + to[1]) / 2),
      colors,
      0,
      Skin.masonry,
    )
  }

  /** Крепостная стена с цоколем, карнизом, боевым ходом и зубцами. */
  wall(from: Flat, to: Flat, { height, thick = 0.9, outward }: WallOptions) {
    const length = Math.hypot(to[0] - from[0], to[1] - from[1])
    const x = (from[0] + to[0]) / 2
    const z = (from[1] + to[1]) / 2
    const turn = Math.atan2(outward[0], outward[1])
    const side = (along: number, out: number): Flat => [x + Math.cos(turn) * along + Math.sin(turn) * out, z - Math.sin(turn) * along + Math.cos(turn) * out]
    const put = (size: Spot, along: number, y: number, out: number, top: string, bottom = top) => {
      const [px, pz] = side(along, out)
      this.box(size, [px, y, pz], top, bottom, turn)
    }
    this.block([length, height, thick], [x, 0, z], turn)
    put([length, DEEP + 0.42, thick + 0.26], 0, (0.42 - DEEP) / 2, 0, ...this.palette.plinth)
    put([length, 0.13, thick + 0.2], 0, height - 0.04, 0, ...this.palette.trim)
    put([length, 0.05, thick - 0.3], 0, height + 0.05, 0, '#a98f69')
    put([length, 0.26, 0.2], 0, height + 0.15, thick / 2, ...this.palette.mid)
    put([length, 0.2, 0.12], 0, height + 0.12, -thick / 2, ...this.palette.mid)
    const count = Math.max(1, Math.round(length / 0.66))
    for (let i = 0; i < count; i += 1) {
      const along = -length / 2 + ((i + 0.5) * length) / count
      put([0.38, 0.4, 0.24], along, height + 0.46, thick / 2, ...this.palette.trim)
      const [mx, mz] = side(along, thick / 2)
      this.coping(mx, height + 0.66, mz, 0.45, 0.31, turn)
      // Бойница под каждым вторым зубцом.
      if (i % 2) put([0.09, 0.5, 0.05], along, height * 0.62, thick / 2 + 0.005, '#2b2622')
    }
    // Контрфорсы держат длинную стену.
    const props = length > 5 ? Math.floor(length / 3.2) : 0
    for (let i = 0; i < props; i += 1) {
      const along = -length / 2 + ((i + 1) * length) / (props + 1)
      put([0.5, DEEP + height * 0.62, 0.42], along, (height * 0.62 - DEEP) / 2, thick / 2 + 0.14, ...this.palette.mid)
      put([0.58, 0.1, 0.5], along, height * 0.62, thick / 2 + 0.14, this.palette.trim[0])
    }
  }

  /** Каменная шапка зубца: четырёхскатная, со свесом. */
  private coping(x: number, y: number, z: number, wide: number, deep: number, turn: number) {
    this.add(new CylinderGeometry(0.2, Math.SQRT1_2, 0.1, 4, 1, true).rotateY(Math.PI / 4).scale(wide, 1, deep).rotateY(turn).translate(x, y + 0.05, z), this.palette.trim[0], this.palette.trim[1], Skin.dressed)
    this.box([wide * 0.3, 0.02, deep * 0.3], [x, y + 0.092, z], this.palette.trim[0], this.palette.trim[0], turn)
  }

  /** Башня. С шатром или с открытой площадкой. Круглая, если сторон больше восьми. */
  tower(x: number, z: number, { radius, height, roof = 0, windows = [], pennant = true, sides = 12, from }: TowerOptions) {
    const base = from ?? 0
    const round = sides > 8
    const smooth = round ? 28 : sides
    const ring = (top: number, bottom: number, tall: number, y: number, open = false) => faceted(new CylinderGeometry(top, bottom, tall, smooth, 1, open), smooth).translate(x, y + tall / 2, z)
    const tall = height - base
    this.mottled(faceted(new CylinderGeometry(radius, radius * (from === undefined ? 1.06 : 1), tall, smooth, Math.max(1, Math.round(tall / 1.2)), true), smooth).translate(x, base + tall / 2, z), this.palette.stones, from === undefined ? 0.24 : 0)
    if (from === undefined) {
      this.add(ring(radius * 1.12, radius * 1.24, DEEP + 0.5, -DEEP), ...this.palette.plinth)
      this.add(ring(radius * 1.1, radius * 1.12, 0.1, 0.48), ...this.palette.trim)
    } else {
      this.add(ring(radius * 1.08, radius * 0.25, 0.7, from - 0.68), ...this.palette.mid)
    }
    this.add(ring(radius * 1.07, radius * 1.07, 0.1, height * 0.58), ...this.palette.trim)

    // Венец на каменных консолях.
    for (let i = 0; i < sides; i += 1) {
      const angle = ((i + 0.5) / sides) * Math.PI * 2
      this.add(new BoxGeometry(0.16, 0.24, 0.3).rotateY(angle).translate(x + Math.sin(angle) * radius * 1.02, height - 0.44, z + Math.cos(angle) * radius * 1.02), ...this.palette.trim)
    }
    this.add(ring(radius * 1.2, radius * 1.16, 0.34, height - 0.34), ...this.palette.mid)
    if (roof) this.spire(x, height, z, radius * 1.3, roof, sides)
    else {
      this.add(ring(radius * 1.08, radius * 1.08, 0.04, height), '#a98f69')
      const count = Math.max(6, Math.round((radius * 7.2) / 0.68))
      for (let i = 0; i < count; i += 1) {
        const angle = (i / count) * Math.PI * 2
        const [mx, mz] = [x + Math.sin(angle) * radius * 1.09, z + Math.cos(angle) * radius * 1.09]
        this.add(new BoxGeometry(0.36, 0.46, 0.22).rotateY(angle).translate(mx, height + 0.22, mz), ...this.palette.trim)
        this.coping(mx, height + 0.45, mz, 0.43, 0.29, angle)
      }
    }
    if (pennant) this.mast(x, roof ? height + roof - 0.1 : height, z, roof ? 0.95 : 1.7)

    const apothem = round ? 0.985 : Math.cos(Math.PI / sides)
    for (const [degrees, y] of windows) {
      // Окно садится на середину ближайшей грани.
      const face = Math.round((degrees / 360) * sides - 0.5) + 0.5
      const angle = (face / sides) * Math.PI * 2
      this.window(x + Math.sin(angle) * (radius * 1.03 * apothem + 0.03), y, z + Math.cos(angle) * (radius * 1.03 * apothem + 0.03), angle)
    }
  }

  /** Черепичный шатёр: кольца внахлёст, низ слегка отогнут. `depth` вытягивает его для прямоугольных крыш. */
  spire(x: number, y: number, z: number, radius: number, height: number, sides: number, top = 0, depth = 1, colors = this.palette.roofs) {
    // В каждом кольце ровно два ряда черепицы, поэтому ряды сходятся.
    const rows = Math.max(2, Math.round(height / 0.4))
    const smooth = sides > 8 ? 28 : sides
    const skin = colors === this.palette.roofs ? Skin.tiles : Skin.masonry
    const turn = sides === 4 ? Math.PI / 4 : 0
    const widthAt = (t: number) => top + (radius - top) * (1 - t) ** 1.12
    for (let row = 0; row < rows; row += 1) {
      const low = widthAt(row / rows)
      const high = widthAt((row + 1) / rows)
      const tall = height / rows
      this.mottled(
        faceted(new CylinderGeometry(high + 0.012, low + 0.04, tall * 1.04, smooth, 1, true), smooth).rotateY(turn).scale(1, 1, depth).translate(x, y + (row + 0.52) * tall, z),
        colors,
        0,
        skin,
        0.4 / tall,
      )
    }
    this.add(new CylinderGeometry(radius * 0.98, radius * 0.9, 0.1, smooth).rotateY(turn).scale(1, 1, depth).translate(x, y - 0.02, z), '#4c3524')
    if (top) this.add(new CylinderGeometry(top + 0.08, top + 0.08, 0.1, sides).rotateY(turn).scale(1, 1, depth).translate(x, y + height, z), GOLD, '#a87c25')
  }

  /** Древко с золотым шаром. Полотнище рисуется отдельно: оно развевается. */
  mast(x: number, y: number, z: number, tall: number) {
    this.add(new CylinderGeometry(0.025, 0.035, tall, 5).translate(x, y + tall / 2, z), OAK)
    this.add(new IcosahedronGeometry(0.07, 0).translate(x, y + tall + 0.03, z), GOLD)
    this.pennants.push({ x, y: y + tall - 0.22, z })
  }

  window(x: number, y: number, z: number, rot: number, scale = 1) {
    this.windows.push({ x, y, z, rot, scale })
  }

  lamp(x: number, y: number, z: number) {
    this.cage(x, y, z, 0.15, 0.22)
    this.box([0.05, 0.05, 0.3], [x, y + 0.27, z - 0.12], IRON)
  }

  /** Кованая клетка фонаря: крышка, дно, четыре прута и стекло внутри. */
  cage(x: number, y: number, z: number, wide: number, tall: number) {
    this.lampParts.push(new BoxGeometry(wide * 0.86, tall, wide * 0.86).translate(x, y, z))
    this.add(new CylinderGeometry(wide * 0.22, wide * 0.92, wide * 0.72, 4, 1).rotateY(Math.PI / 4).translate(x, y + tall / 2 + wide * 0.34, z), IRON)
    this.add(new IcosahedronGeometry(wide * 0.2, 1).translate(x, y + tall / 2 + wide * 0.8, z), IRON)
    this.box([wide * 1.26, wide * 0.2, wide * 1.26], [x, y - tall / 2 - wide * 0.08, z], IRON)
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) this.box([wide * 0.13, tall, wide * 0.13], [x + sx * wide * 0.47, y, z + sz * wide * 0.47], IRON)
  }

  /** Маленький подвесной фонарь: точка — середина стекла. */
  lampAt(x: number, y: number, z: number, size = 1) {
    this.cage(x, y, z, 0.1 * size, 0.15 * size)
    this.box([0.02, 0.14, 0.02], [x, y + 0.22, z], IRON)
  }

  /** Круглое окно с каменным переплётом, лицом вперёд. */
  rose(x: number, y: number, z: number, radius: number) {
    this.glassParts.push(new CylinderGeometry(radius, radius, 0.04, 16).rotateX(Math.PI / 2).translate(x, y, z))
    this.add(new TorusGeometry(radius, 0.09, 5, 16).translate(x, y, z + 0.03), ...this.palette.trim)
    this.add(new TorusGeometry(radius * 0.38, 0.035, 4, 10).translate(x, y, z + 0.04), this.palette.trim[0])
    for (let i = 0; i < 4; i += 1) this.add(new BoxGeometry(radius * 2, 0.05, 0.05).rotateZ((i * Math.PI) / 4).translate(x, y, z + 0.03), this.palette.trim[0])
  }

  /** Ворота: сквозной проём, решётка, распахнутые створки, фонари и щит над аркой. */
  gate(z: number, { width, height, depth, opening, arch }: { width: number; height: number; depth: number; opening: number; arch: number }, shield: string) {
    const shape = new Shape()
    shape.moveTo(-width / 2, -DEEP)
    shape.lineTo(-width / 2, height)
    shape.lineTo(width / 2, height)
    shape.lineTo(width / 2, -DEEP)
    shape.lineTo(opening, -DEEP)
    shape.lineTo(opening, arch - opening)
    shape.absarc(0, arch - opening, opening, 0, Math.PI, false)
    shape.lineTo(-opening, -DEEP)
    this.add(new ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments: 14 }).translate(0, 0, z - depth), ...this.palette.mid, Skin.masonry)
    const front = z + 0.02
    // Клинья арки.
    voussoirs(opening - 0.02, 0.34, 0.18, 11).forEach((stone, i) => this.add(stone.translate(0, arch - opening, front), this.palette[i % 2 ? 'trim' : 'mid'][0], this.palette.trim[1], Skin.dressed))
    for (const side of [-1, 1]) {
      for (let row = 0; row < Math.floor((arch - opening) / 0.3); row += 1) this.box([row % 2 ? 0.24 : 0.36, 0.28, 0.14], [side * (opening + (row % 2 ? 0.1 : 0.16)), 0.15 + row * 0.3, front], this.palette[row % 2 ? 'trim' : 'mid'][0])
      // Створки открыты внутрь двора.
      this.box([0.1, arch - opening + 0.25, opening * 0.95], [side * (opening - 0.06), (arch - opening + 0.25) / 2, z - depth - opening * 0.5], '#7a4e2b', '#4f3018')
      for (const y of [0.35, 1.05]) this.box([0.13, 0.07, opening * 0.9], [side * (opening - 0.06), y, z - depth - opening * 0.5], IRON)
      this.lamp(side * (opening + 0.42), arch * 0.78, z + 0.32)
    }
    // Решётка поднята наполовину, видны её зубья.
    const drop = arch * 0.62
    for (let i = -3; i <= 3; i += 1) {
      const x = (i / 3.5) * opening
      const top = arch - opening + Math.sqrt(opening ** 2 - x ** 2)
      this.box([0.06, top - drop, 0.06], [x, (top + drop) / 2, z - 0.35], IRON)
      this.add(new ConeGeometry(0.05, 0.16, 4).rotateX(Math.PI).translate(x, drop - 0.07, z - 0.35), '#6a655f')
    }
    for (const y of [drop + 0.16, drop + 0.5]) this.box([opening * 1.9, 0.06, 0.05], [0, y, z - 0.35], IRON)

    this.crest((arch + height) / 2 + 0.16, z, shield)
    this.battlements(width, height, z - depth / 2, depth)
  }

  /** Щит с золотым крестом. */
  crest(y: number, z: number, color: string) {
    const crest = new Shape()
    crest.moveTo(-0.36, 0.42)
    crest.lineTo(0.36, 0.42)
    crest.lineTo(0.36, -0.05)
    crest.quadraticCurveTo(0.32, -0.4, 0, -0.58)
    crest.quadraticCurveTo(-0.32, -0.4, -0.36, -0.05)
    this.add(new ExtrudeGeometry(crest, { depth: 0.08, bevelEnabled: false, curveSegments: 5 }).scale(1.2, 1.2, 1).translate(0, y, z), GOLD, '#a87c25')
    this.add(new ExtrudeGeometry(crest, { depth: 0.06, bevelEnabled: false, curveSegments: 5 }).translate(0, y, z + 0.06), color)
    this.box([0.09, 0.72, 0.03], [0, y - 0.05, z + 0.13], GOLD)
    this.box([0.5, 0.09, 0.03], [0, y + 0.08, z + 0.13], GOLD)
  }

  /** Зубцы по краям прямоугольной площадки с центром в x = 0. */
  battlements(width: number, y: number, z: number, depth: number) {
    this.box([width + 0.24, 0.16, depth + 0.24], [0, y, z], ...this.palette.trim)
    const row = (length: number, place: (along: number) => [number, number, number]) => {
      const count = Math.max(2, Math.round(length / 0.64))
      for (let i = 0; i < count; i += 1) {
        const [x, at, turn] = place(-length / 2 + ((i + 0.5) * length) / count)
        this.box([0.36, 0.44, 0.22], [x, y + 0.28, at], ...this.palette.trim, turn)
        this.coping(x, y + 0.5, at, 0.43, 0.29, turn)
      }
    }
    for (const side of [-1, 1]) {
      row(width, (along) => [along, z + side * (depth / 2), 0])
      row(depth, (along) => [side * (width / 2), z + along, Math.PI / 2])
    }
  }

  /** Дом во дворе: каменный низ, двускатная крыша, конёк вдоль z. */
  hall(x: number, z: number, width: number, depth: number, height: number, thatch = false) {
    this.block([width, height, depth], [x, 0, z])
    const rise = width * 0.62
    const gable = new Shape()
    gable.moveTo(-width / 2, 0)
    gable.lineTo(0, rise)
    gable.lineTo(width / 2, 0)
    this.add(new ExtrudeGeometry(gable, { depth: depth, bevelEnabled: false }).translate(x, height, z - depth / 2), '#e4d3ab', '#c9b483')
    const run = width / 2 + 0.2
    const slant = Math.atan2(rise, width / 2)
    const rows = 5
    const step = Math.hypot(run, rise + 0.2) / rows
    const colors = thatch ? ['#c9a558', '#bb9548', '#d3b168'] : this.palette.roofs
    for (const side of [-1, 1]) {
      for (let row = 0; row < rows; row += 1) {
        const t = (row + 0.5) / rows
        this.parts.push(roofCourse(depth + 0.3, step, slant + 0.05, (side * Math.PI) / 2, [x + side * run * t, height + 0.11 + rise * (1 - t) - 0.2 * t, z], colors))
      }
    }
    this.box([0.16, 0.1, depth + 0.34], [x, height + rise + 0.09, z], thatch ? '#a88440' : this.palette.roofs[0])
    // Дверь и балки торца смотрят к воротам.
    this.box([0.5, 0.9, 0.08], [x, 0.45, z + depth / 2 + 0.02], '#7a4e2b', OAK_DARK)
    this.box([width, 0.1, 0.08], [x, height, z + depth / 2 + 0.03], OAK)
    this.box([0.09, rise, 0.06], [x, height + rise / 2, z + depth / 2 + 0.02], OAK)
  }

  /** Дом с крутой черепичной крышей. Конёк вдоль z, лицом вперёд. */
  house({ width, depth, height, rise, walls, rows = 5, horns = false, stone = false, plinth = true }: { width: number; depth: number; height: number; rise: number; walls: string[]; rows?: number; horns?: boolean; stone?: boolean; plinth?: boolean }) {
    // У каменного дома кладка вместо досок и светлые рёбра вместо балок.
    const [beam, shade] = stone ? this.palette.trim : [OAK, OAK_DARK]
    if (plinth) this.box([width + 0.14, 1.4, depth + 0.14], [0, -0.42, 0], ...this.palette.plinth)
    this.block([width, height, depth], [0, 0, 0], 0, walls)
    const gable = new Shape()
    gable.moveTo(-width / 2, 0)
    gable.lineTo(0, rise)
    gable.lineTo(width / 2, 0)
    this.add(new ExtrudeGeometry(gable, { depth, bevelEnabled: false }).translate(0, height, -depth / 2), walls[0], walls[1], skinOfWall(walls))
    const over = 0.22
    const drop = (rise * over) / (width / 2)
    const run = width / 2 + over
    const slant = Math.atan2(rise, width / 2)
    const step = Math.hypot(run, rise + drop) / rows
    const span = depth + over * 2
    for (const side of [-1, 1]) {
      for (let row = 0; row < rows; row += 1) {
        const t = (row + 0.5) / rows
        this.parts.push(roofCourse(span, step, slant - 0.05, (side * Math.PI) / 2, [side * run * t, height + rise - (rise + drop) * t + 0.07, 0], this.palette.roofs))
      }
      for (const end of [-1, 1]) this.strut([side * run, height - drop, end * (span / 2)], [0, height + rise + 0.05, end * (span / 2)], 0.12, beam, shade)
      if (horns) for (const end of [-1, 1]) this.strut([0, height + rise - 0.05, end * (span / 2)], [side * 0.34, height + rise + 0.62, end * (span / 2 + 0.12)], 0.1, '#c79a62', OAK)
    }
    this.box([0.15, 0.11, span], [0, height + rise + 0.09, 0], this.palette.roofs[3] ?? this.palette.roofs[0])
    for (const x of [-1, 1]) for (const z of [-1, 1]) this.strut([x * (width / 2), 0, z * (depth / 2)], [x * (width / 2), height, z * (depth / 2)], 0.13, beam, shade)
    this.box([width + 0.06, 0.1, 0.09], [0, height, depth / 2 + 0.02], beam, shade)
    this.box([width + 0.06, 0.1, 0.09], [0, height, -depth / 2 - 0.02], beam, shade)
  }

  /** Полированное золото: статуи, звёзды, каймы. */
  gild(part: BufferGeometry) {
    this.goldParts.push(part.index ? part.toNonIndexed() : part)
  }

  /** Проём, залитый светом. */
  glow(part: BufferGeometry) {
    this.radiantParts.push(part)
  }

  /** Круглая мощёная площадь. */
  plaza(x: number, z: number, radius: number, y = 0.06, colors = ['#a59d8d', '#b2aa99', '#99917f', '#bdb5a4']) {
    this.mottled(new RingGeometry(0.02, radius, Math.round(radius * 9), Math.ceil(radius / 1.4)).rotateX(-Math.PI / 2).translate(x, y, z), colors, 0, Skin.masonry)
    this.add(new CylinderGeometry(radius, radius, DEEP, Math.round(radius * 9), 1, true).translate(x, y - DEEP / 2, z), ...this.palette.plinth)
  }

  /** Перья веером в одну сторону: `side` — левое или правое крыло. Нуль у плеча. */
  static wing(side: number, reach: number, feathers: number, from: number, to: number): BufferGeometry[] {
    const parts: BufferGeometry[] = []
    for (const layer of [0, 1]) {
      for (let i = 0; i < feathers - layer * 2; i += 1) {
        const t = i / (feathers - 1 - layer * 2)
        const long = reach * (1 - t * 0.5) * (layer ? 0.6 : 1)
        const feather = new IcosahedronGeometry(1, 1).scale(reach * 0.085, long / 2, reach * 0.035).translate(0, long / 2, 0)
        parts.push(feather.rotateZ(-side * (from + (to - from) * t)).translate(side * reach * 0.06, 0, layer * reach * 0.045))
      }
    }
    return parts
  }

  /** Круглая стена, сужающаяся кверху. С красками камня видна кладка. */
  drum(x: number, y: number, z: number, { low, high, tall, sides = 10, colors = this.palette.stones }: { low: number; high: number; tall: number; sides?: number; colors?: string[] }) {
    const smooth = sides > 8 ? Math.max(20, sides) : sides
    this.mottled(faceted(new CylinderGeometry(high, low, tall, smooth, Math.max(1, Math.round(tall / 1.2)), true), smooth).translate(x, y + tall / 2, z), colors, 0, skinOfWall(colors), low < 0.8 ? 1.6 : 1)
  }

  /** Окно с деревянной рамой и переплётом. По желанию со ставнями и ящиком цветов. */
  casement(x: number, y: number, z: number, turn: number, { half = [0.17, 0.19], shutters, flowers = false }: { half?: Flat; shutters?: string; flowers?: boolean } = {}) {
    const [w, h] = half
    this.place(x, z, turn, () => {
      this.glassParts.push(new BoxGeometry(w * 2, h * 2, 0.04).translate(0, 0, 0.02))
      for (const side of [-1, 1]) {
        this.box([0.055, h * 2 + 0.11, 0.09], [side * (w + 0.025), 0, 0.03], OAK, OAK_DARK)
        this.box([w * 2 + 0.1, 0.055, 0.1], [0, side * (h + 0.025), 0.03], OAK, OAK_DARK)
        if (shutters) {
          this.box([w * 0.95, h * 2 + 0.06, 0.04], [side * (w * 1.5 + 0.07), 0, 0.045], shutters)
          for (const dy of [-0.55, 0.55]) this.box([w * 0.95, 0.03, 0.02], [side * (w * 1.5 + 0.07), dy * h, 0.075], OAK_DARK)
        }
      }
      this.box([0.028, h * 2, 0.03], [0, 0, 0.04], OAK_DARK)
      this.box([w * 2, 0.028, 0.03], [0, 0, 0.04], OAK_DARK)
      if (!flowers) return
      this.box([w * 2 + 0.12, 0.1, 0.13], [0, -h - 0.11, 0.1], '#8a6440', OAK)
      for (let i = 0; i < 4; i += 1) this.add(new IcosahedronGeometry(0.062, 0).translate(-w + 0.03 + (i * (w * 2 - 0.06)) / 3, -h - 0.02, 0.12), this.pick(['#d9534a', '#f0c45c', '#f4ecdc', '#c56bb0']), '#4f7a35')
    }, y)
  }

  /** Дощатая дверь в каменной раме, к ней ступени. Ноль — порог, лицом вперёд. */
  door(x: number, y: number, z: number, turn: number, { steps = 3, color = '#7a4e2b', lamp = 0.36 }: { steps?: number; color?: string; lamp?: number } = {}) {
    this.place(x, z, turn, () => {
      for (const side of [-1, 1]) for (let row = 0; row < 3; row += 1) this.box([row % 2 ? 0.1 : 0.15, 0.25, 0.1], [side * 0.27, 0.125 + row * 0.25, 0.03], this.palette[row % 2 ? 'trim' : 'mid'][0])
      this.box([0.72, 0.12, 0.13], [0, 0.81, 0.04], ...this.palette.trim)
      this.box([0.42, 0.75, 0.05], [0, 0.375, 0.04], color, OAK_DARK)
      for (const dx of [-0.07, 0.07]) this.box([0.014, 0.73, 0.02], [dx, 0.375, 0.06], OAK_DARK)
      for (const dy of [0.17, 0.58]) this.box([0.34, 0.04, 0.02], [-0.03, dy, 0.07], IRON)
      this.add(new IcosahedronGeometry(0.03, 0).translate(0.14, 0.38, 0.08), GOLD)
      for (let i = 0; i < steps; i += 1) this.box([0.66 + i * 0.12, 0.7, 0.2], [0, -0.37 - i * 0.13, 0.14 + i * 0.18], ...this.palette[i % 2 ? 'mid' : 'trim'])
      if (!lamp) return
      this.lampAt(lamp + 0.08, 0.68, 0.16)
      this.box([0.03, 0.03, 0.18], [lamp + 0.08, 0.9, 0.09], IRON)
    }, y)
  }

  /** Каменная труба от фундамента до верха, с карнизом и глиняными горшками. */
  chimney(x: number, z: number, top: number, from = -0.9, wide = 0.36) {
    this.block([wide, top - from - 0.16, wide], [x, from, z], 0, this.palette.stones, [0.2, 0.17])
    this.box([wide + 0.13, 0.1, wide + 0.13], [x, top - 0.13, z], ...this.palette.trim)
    for (const dx of [-0.08, 0.08]) this.add(new CylinderGeometry(0.055, 0.07, 0.16, 6).translate(x + dx, top, z), '#a5533c', '#7c3a2a')
  }

  /** Купол с перехватом у основания. Полированный, с шаром на шпиле. */
  dome(x: number, y: number, z: number, radius: number, tall = 1.18) {
    const profile: Flat[] = [[0.9, 0], [1, 0.16], [1.03, 0.34], [0.97, 0.55], [0.8, 0.77], [0.54, 0.96], [0.26, 1.1], [0.08, 1.2], [0, 1.3]]
    // Купол слегка гофрирован, как настоящий, из медных листов.
    const shape = ribbed(new LatheGeometry(new SplineCurve(profile.map(([r, h]) => new Vector2(r * radius, h * radius * tall))).getPoints(18), 48), 12, 0.035)
    const push = (part: BufferGeometry) => this.goldParts.push((part.index ? part.toNonIndexed() : part).translate(x, y, z))
    push(shape)
    push(new CylinderGeometry(0.03, 0.05, 0.6, 8).translate(0, radius * tall * 1.3 + 0.2, 0))
    push(new IcosahedronGeometry(0.1, 1).translate(0, radius * tall * 1.3 + 0.24, 0))
    this.add(new CylinderGeometry(radius * 1.05, radius * 1.02, 0.14, 28).translate(x, y, z), ...this.palette.trim)
  }

  /** Квадратная башня со скошенными стенами и ступенчатыми зубцами. */
  bastion(x: number, z: number, { half, height, dome = 0, band, pennant = false }: { half: number; height: number; dome?: number; band: string; pennant?: boolean }) {
    this.place(x, z, 0, () => {
      const root = Math.SQRT2
      this.mottled(new CylinderGeometry(half * root, half * 1.22 * root, height, 4, Math.round(height / 1.2), true).rotateY(Math.PI / 4).translate(0, height / 2, 0), this.palette.stones, 0.24)
      this.add(new CylinderGeometry(half * 1.26 * root, half * 1.4 * root, DEEP + 0.35, 4).rotateY(Math.PI / 4).translate(0, (0.35 - DEEP) / 2, 0), ...this.palette.plinth)
      this.box([half * 2 + 0.1, 0.3, half * 2 + 0.1], [0, height - 0.42, 0], band)
      for (const y of [height - 0.62, height - 0.22]) this.box([half * 2 + 0.18, 0.09, half * 2 + 0.18], [0, y, 0], ...this.palette.trim)
      this.box([half * 2 + 0.24, 0.2, half * 2 + 0.24], [0, height, 0], ...this.palette.trim)
      const count = Math.max(3, Math.round((half * 2) / 0.6))
      for (let side = 0; side < 4; side += 1) {
        for (let i = 0; i < count; i += 1) {
          const along = -half + ((i + 0.5) * half * 2) / count
          for (const [w, h, y] of [[0.44, 0.22, 0.2], [0.24, 0.2, 0.4]]) this.add(new BoxGeometry(w, h, 0.2).translate(along, height + y, half).rotateY((side * Math.PI) / 2), ...this.palette.trim)
        }
        this.placeWindow(side, height * 0.58, half * 1.08 + 0.02)
      }
      if (dome) {
        this.mottled(new CylinderGeometry(dome * 1.02, dome * 1.08, 0.62, 24, 1, true).translate(0, height + 0.36, 0), this.palette.stones)
        this.dome(0, height + 0.68, 0, dome)
      }
      if (pennant) this.mast(0, height, 0, 1.7)
    })
  }

  /** Окно на одной из четырёх сторон: 0 спереди, дальше по кругу вправо. */
  placeWindow(side: number, y: number, out: number, along = 0) {
    const turn = (side * Math.PI) / 2
    this.window(Math.sin(turn) * out + Math.cos(turn) * along, y, Math.cos(turn) * out - Math.sin(turn) * along, turn)
  }

  /** Торговый прилавок под полосатым навесом. */
  stall(x: number, z: number, turn: number, color: string) {
    this.place(x, z, turn, () => {
      for (const sx of [-0.62, 0.62]) {
        this.strut([sx, 0, 0.36], [sx, 1.12, 0.36], 0.08)
        this.strut([sx, 0, -0.36], [sx, 1.42, -0.36], 0.08)
      }
      for (let i = 0; i < 6; i += 1) {
        this.add(new BoxGeometry(0.245, 0.05, 1.02).rotateX(0.36).translate(-0.6125 + i * 0.245, 1.3, 0), i % 2 ? '#f6ecd4' : color)
        this.box([0.245, 0.16, 0.03], [-0.6125 + i * 0.245, 1.05, 0.49], i % 2 ? '#f6ecd4' : color)
      }
      this.box([1.3, 0.5, 0.42], [0, 0.25, 0.1], '#8a6440', '#5e4227')
      const goods = ['#d9534a', '#e8b73f', '#7fae4a', '#d98a3a', '#8f5bb0']
      for (let i = 0; i < 8; i += 1) this.add(new IcosahedronGeometry(0.075, 0).translate(-0.52 + i * 0.15, 0.56, 0.06 + (i % 2) * 0.12), this.pick(goods))
    })
  }

  /** Пальма с изогнутым стволом. */
  palm(x: number, z: number, height: number) {
    const lean = this.rand() * Math.PI * 2
    let last: Spot = [x, -0.1, z]
    for (let i = 1; i <= 4; i += 1) {
      const t = i / 4
      const next: Spot = [x + Math.cos(lean) * 0.4 * t * t, height * t, z + Math.sin(lean) * 0.4 * t * t]
      this.strut(last, next, 0.22 - t * 0.06, '#a37b4c', '#7c5a35', 6)
      last = next
    }
    for (let i = 0; i < 9; i += 1) {
      const angle = (i / 9) * Math.PI * 2 + lean
      const near = new ConeGeometry(0.2, 0.75, 4).scale(1, 1, 0.22).rotateX(Math.PI / 2 + Math.PI).translate(0, 0.1, 0.35)
      const far = new ConeGeometry(0.19, 0.85, 4).scale(1, 1, 0.22).rotateX(Math.PI / 2 + 0.75).translate(0, -0.14, 0.98)
      for (const leaf of [near, far]) this.add(leaf.rotateY(angle).translate(...last), '#5f9440', '#376b30')
    }
    for (let i = 0; i < 3; i += 1) this.add(new IcosahedronGeometry(0.08, 0).translate(last[0] + Math.cos(i * 2.1) * 0.12, last[1] - 0.1, last[2] + Math.sin(i * 2.1) * 0.12), '#8a5a2f')
  }

  /** Контрфорс у стены: `out` показывает, в какую сторону он выступает по x. */
  buttress(x: number, z: number, height: number, out: number) {
    this.box([0.55, height + 0.8, 0.34], [x + out * 0.2, (height - 0.8) / 2, z], ...this.palette.mid)
    this.box([0.3, height * 0.35, 0.3], [x + out * 0.08, height * 1.12, z], ...this.palette.mid)
    this.box([0.63, 0.09, 0.42], [x + out * 0.2, height, z], ...this.palette.trim)
  }

  /** Бассейн с каменным бортом. */
  pool(x: number, z: number, width: number, depth: number) {
    this.box([width + 0.3, 0.26, depth + 0.3], [x, 0.1, z], ...this.palette.trim)
    this.box([width, 0.05, depth], [x, 0.24, z], '#4fb0c4', '#3a8fa6')
  }

  /** Круглый фонтан с двумя чашами. */
  fountain(x: number, z: number, radius: number) {
    const disc = (r: number, low: number, tall: number, y: number, top: string, bottom = top) => this.add(new CylinderGeometry(r, low, tall, 24).translate(x, y, z), top, bottom)
    disc(radius, radius * 1.06, 0.3, 0.15, ...this.palette.trim)
    disc(radius * 0.84, radius * 0.84, 0.03, 0.31, '#5bb4cc')
    disc(0.09, 0.14, 0.62, 0.55, ...this.palette.trim)
    disc(radius * 0.5, radius * 0.2, 0.14, 0.82, ...this.palette.trim)
    disc(radius * 0.42, radius * 0.42, 0.03, 0.9, '#7cc9dc')
    this.add(new ConeGeometry(0.06, 0.4, 5).translate(x, 1.08, z), '#d5f1f7')
  }

  /** Стриженое деревце в саду. */
  tree(x: number, z: number, scale = 1) {
    this.add(new CylinderGeometry(0.06 * scale, 0.09 * scale, 0.6 * scale, 8).translate(x, 0.3 * scale, z), OAK, OAK_DARK, Skin.bark)
    this.add(shaggy(new IcosahedronGeometry(0.42 * scale, 5), 0.05).translate(x, 0.88 * scale, z), '#86aa50', '#3f6f32', Skin.leaf)
  }

  crate(x: number, z: number, size = 0.4, turn = 0.3) {
    this.box([size, size, size], [x, size / 2, z], '#a87a4c', '#7a5432', turn)
    this.box([size + 0.04, 0.05, size + 0.04], [x, size, z], OAK, OAK, turn)
  }

  /** Колокол на балке, золотой. */
  bell(x: number, y: number, z: number, size: number) {
    const profile: Flat[] = [[0.62, 0], [0.56, 0.1], [0.42, 0.3], [0.34, 0.6], [0.28, 0.82], [0.12, 0.95], [0, 0.97]]
    const shape = new LatheGeometry(new SplineCurve(profile.map(([r, h]) => new Vector2(r * size, h * size))).getPoints(16), 28).toNonIndexed()
    this.goldParts.push(shape.translate(x, y, z))
    this.goldParts.push(new IcosahedronGeometry(size * 0.13, 1).translate(x, y - size * 0.02, z))
  }

  /** Большой огонь в железной чаше: светится, как фонари. */
  beacon(x: number, y: number, z: number, size: number) {
    this.add(new CylinderGeometry(size * 0.62, size * 0.34, size * 0.36, 10).translate(x, y + size * 0.18, z), IRON)
    for (const [dx, dz, tall, wide] of [[0, 0, 1.1, 0.32], [0.26, 0.12, 0.85, 0.27], [-0.24, 0.18, 0.95, 0.27], [0.04, -0.28, 0.85, 0.27], [-0.2, -0.16, 0.7, 0.24]]) {
      const flame = new ConeGeometry(wide * size, tall * size, 6).translate(x + dx * size, y + (0.34 + tall / 2) * size, z + dz * size)
      // Середина светится, языки по краям рыжие: днём огонь тоже похож на огонь.
      if (dx) this.add(flame, '#ffc24a', '#e8641e')
      else this.lampParts.push(flame)
    }
  }

  barrel(x: number, z: number, scale = 1) {
    this.add(new CylinderGeometry(0.17 * scale, 0.21 * scale, 0.24 * scale, 14).translate(x, 0.36 * scale, z), '#a8743f', '#8a5b2f', Skin.planks, 1.6)
    this.add(new CylinderGeometry(0.21 * scale, 0.17 * scale, 0.24 * scale, 14).translate(x, 0.12 * scale, z), '#8a5b2f', '#6d4522', Skin.planks, 1.6)
    for (const [y, r] of [[0.08, 0.196], [0.24, 0.216], [0.4, 0.196]]) this.add(new CylinderGeometry(r * scale, r * scale, 0.035 * scale, 14, 1, true).translate(x, y * scale, z), IRON)
  }

  hay(x: number, z: number, scale = 1) {
    this.add(new CylinderGeometry(0.3 * scale, 0.3 * scale, 0.5 * scale, 16).rotateZ(Math.PI / 2).translate(x, 0.29 * scale, z), '#d8b45c', '#ab8538')
  }

  /** Длинный стяг на стене, лицом вперёд. */
  drape(x: number, y: number, z: number, tall: number, color: string) {
    this.box([0.62, 0.06, 0.08], [x, y, z + 0.03], GOLD)
    const cloth = new Shape()
    cloth.moveTo(-0.26, 0)
    cloth.lineTo(0.26, 0)
    cloth.lineTo(0.26, -tall)
    cloth.lineTo(0, -tall + 0.24)
    cloth.lineTo(-0.26, -tall)
    this.add(new ExtrudeGeometry(cloth, { depth: 0.03, bevelEnabled: false }).translate(x, y, z), color)
    for (const side of [-1, 1]) this.box([0.05, tall - 0.05, 0.02], [x + side * 0.21, y - tall / 2, z + 0.035], GOLD)
    this.box([0.05, 0.5, 0.02], [x, y - tall * 0.42, z + 0.035], GOLD)
    this.box([0.26, 0.05, 0.02], [x, y - tall * 0.36, z + 0.035], GOLD)
  }
}
