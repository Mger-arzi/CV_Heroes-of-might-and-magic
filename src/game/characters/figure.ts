import { BufferGeometry, CatmullRomCurve3, Float32BufferAttribute, Matrix4, SphereGeometry, TorusGeometry, Vector3 } from 'three'
import { smoothstep } from '../math.ts'
import { joined, type Spot } from '../world/shapes.ts'
import { Skin, type SkinId } from '../world/skins.ts'
import { limbPart, pinned, type Joint } from './folk.ts'

export type Tones = [string, string]

/** Подробность сеток: единица — для крупного плана, меньше — для вида с карты. */
let detail = 1
const fine = (count: number, least = 5) => (count <= least ? count : Math.max(least, Math.round(count * detail)))

/** Строит фигуру с заданной подробностью. */
export function detailed<T>(level: number, build: () => T): T {
  const before = detail
  detail = level
  try {
    return build()
  } finally {
    detail = before
  }
}

/** Склеивает фигуру. Для вида издалека мелочь меньше сантиметра пропускается. */
export function gathered(parts: BufferGeometry[]): BufferGeometry {
  if (detail > 0.6) return joined(parts)
  return joined(
    parts.filter((part) => {
      part.computeBoundingSphere()
      return (part.boundingSphere?.radius ?? 1) > 0.0128
    }),
  )
}

export const ball = (radius: number, across = 16, along = 10, ...arcs: number[]) => new SphereGeometry(radius, fine(across), fine(along, 4), ...arcs)
export const hoop = (radius: number, thick: number, around = 6, along = 16, arc = Math.PI * 2) => new TorusGeometry(radius, thick, fine(around, 4), fine(along, 6), arc)

/**
 * Замкнутая гладкая оболочка: `point` даёт место на ней по углу и доле высоты.
 * Угол 0 смотрит вперёд, дальше вправо. Доля растёт снизу вверх; наоборот — получится изнанка.
 */
export function shell(rings: number, segments: number, point: (angle: number, t: number) => Spot): BufferGeometry {
  const sides = fine(segments, 6)
  const position: number[] = []
  const index: number[] = []
  for (let ring = 0; ring <= rings; ring += 1) {
    for (let i = 0; i < sides; i += 1) {
      position.push(...point((i / sides) * Math.PI * 2, ring / rings))
      if (ring === rings) continue
      const [a, b] = [ring * sides + i, ring * sides + ((i + 1) % sides)]
      index.push(a, b, b + sides, a, b + sides, a + sides)
    }
  }
  return meshed(position, index)
}

/** Открытый кусок поверхности: накладка, фартук, кайма. */
export function panel(wide: number, tall: number, point: (u: number, v: number) => Spot): BufferGeometry {
  const [across, along] = [fine(wide, 3), fine(tall, 3)]
  const position: number[] = []
  const index: number[] = []
  for (let row = 0; row <= along; row += 1) {
    for (let i = 0; i <= across; i += 1) {
      position.push(...point(i / across, row / along))
      if (row === along || i === across) continue
      const a = row * (across + 1) + i
      index.push(a, a + 1, a + across + 2, a, a + across + 2, a + across + 1)
    }
  }
  return meshed(position, index)
}

function meshed(position: number[], index: number[]): BufferGeometry {
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new Float32BufferAttribute(position, 3))
  geometry.setIndex(index)
  geometry.computeVertexNormals()
  return geometry
}

const between = (values: number[], t: number) => {
  const at = Math.min(values.length - 1.0001, Math.max(0, t) * (values.length - 1))
  const i = Math.floor(at)
  const s = smoothstep(0, 1, at - i)
  return values[i] * (1 - s) + values[i + 1] * s
}

/** Рука, палец, коса: гладкая трубка по опорным точкам со своей толщиной в каждой. Концы скруглены. */
export function tube(points: Spot[], radii: number[], sides = 10, segments = 8, crease = 0): BufferGeometry {
  const rings = fine(segments, 3)
  const curve = new CatmullRomCurve3(points.map((spot) => new Vector3(...spot)))
  const normal = new Vector3()
  const frames = Array.from({ length: rings + 1 }, (_, i) => {
    const line = curve.getTangent(i / rings)
    if (i === 0) normal.set(Math.abs(line.x) > 0.8 ? 0 : 1, 0, Math.abs(line.x) > 0.8 ? 1 : 0)
    normal.addScaledVector(line, -normal.dot(line)).normalize()
    return { at: curve.getPoint(i / rings), line, normal: normal.clone(), side: normal.clone().cross(line) }
  })
  const caps = detail > 0.6 ? 2 : 1
  return shell(rings + caps * 2, sides, (angle, t) => {
    const step = Math.round(t * (rings + caps * 2)) - caps
    const i = Math.min(rings, Math.max(0, step))
    const over = (step < 0 ? step : step > rings ? step - rings : 0) / caps
    const { at, line, normal: n, side } = frames[i]
    const radius = between(radii, i / rings) * (1 + Math.sin((i / rings) * 21 + angle * 2) * crease)
    const round = radius * Math.sqrt(Math.max(0, 1 - over * over))
    const [s, c, push] = [Math.sin(angle) * round, Math.cos(angle) * round, over * radius * 0.7]
    return [at.x + n.x * s + side.x * c + line.x * push, at.y + n.y * s + side.y * c + line.y * push, at.z + n.z * s + side.z * c + line.z * push]
  })
}

/** Точёная деталь вокруг вертикали: шляпа, шлем, корзина. Точки — радиус и высота. */
export function turned(profile: [number, number][], sides = 24, wave: (angle: number, t: number) => number = () => 0): BufferGeometry {
  return shell(profile.length - 1, sides, (angle, t) => {
    const [radius, y] = profile[Math.round(t * (profile.length - 1))]
    return [Math.sin(angle) * radius, y + wave(angle, t), Math.cos(angle) * radius]
  })
}

/** Одежда по меркам: высота, ширина и глубина. Складки углубляются к подолу. */
export interface Cut {
  sizes: [number, number, number][]
  folds?: { count: number; depth: number; from: number }
}

export type Cloth = (angle: number, y: number, lift?: number) => Spot

export function tailored({ sizes, folds }: Cut): Cloth {
  return (angle, y, lift = 0) => {
    let k = 0
    while (k < sizes.length - 2 && sizes[k + 1][0] < y) k += 1
    const [low, high] = [sizes[k], sizes[k + 1]]
    const s = smoothstep(0, 1, (y - low[0]) / (high[0] - low[0]))
    const pleat = folds ? smoothstep(folds.from, sizes[0][0], y) * folds.depth * (Math.sin(angle * folds.count + Math.sin(y * 9) * 0.5) + Math.sin(angle * (folds.count - 4) + 2) * 0.5) : 0
    const wide = (low[1] + (high[1] - low[1]) * s) * (1 + pleat) + lift
    const deep = (low[2] + (high[2] - low[2]) * s) * (1 + pleat) + lift
    return [Math.sin(angle) * wide, y, Math.cos(angle) * deep]
  }
}

/** Ткань вокруг тела с подкладкой у подола. */
export function worn(cloth: Cloth, from: number, to: number, rings: number, sides = 28): BufferGeometry {
  return shell(fine(rings, 4), sides, (angle, t) => cloth(angle, from + (to - from) * t))
}

export function lined(cloth: Cloth, from: number, to: number, sides = 28): BufferGeometry {
  return shell(3, sides, (angle, t) => cloth(angle, t === 0 ? to : from + (to - from) * (1 - t) * 0.999, t === 1 ? -0.002 : -0.014))
}

/** Накладка по форме одежды: крест, лямка, фартук. Углы в радианах от середины груди. */
export function onCloth(cloth: Cloth, [left, right]: [number, number], [low, high]: [number, number], lift = 0.008, across = 4, along = 4): BufferGeometry {
  return panel(across, along, (u, v) => cloth(left + (right - left) * u, low + (high - low) * v, lift * (u === 0 || u === 1 || v === 0 || v === 1 ? 0.35 : 1)))
}

/** Подол качается вместе с ногами: чем ниже и дальше от середины, тем сильнее. */
export function swayed(part: BufferGeometry, hip: number, power: number): BufferGeometry {
  const position = part.getAttribute('position')
  const joint = new Float32Array(position.count * 4)
  for (let i = 0; i < position.count; i += 1) {
    const drop = Math.max(0, hip - position.getY(i)) / hip
    joint.set([hip, 0, (position.getX(i) / 0.25) * Math.min(1, drop * 1.6) * power, 0], i * 4)
  }
  part.setAttribute('joint', new Float32BufferAttribute(joint, 4))
  return part
}

/** Меняет краску по месту: румянец, губы, тень. */
export function shaded(part: BufferGeometry, tone: (x: number, y: number, z: number) => Spot): BufferGeometry {
  const [position, color] = [part.getAttribute('position'), part.getAttribute('color')]
  for (let i = 0; i < position.count; i += 1) {
    const [r, g, b] = tone(position.getX(i), position.getY(i), position.getZ(i))
    color.setXYZ(i, color.getX(i) * r, color.getY(i) * g, color.getZ(i) * b)
  }
  return part
}

const bump = (value: number, width: number) => Math.exp(-((value / width) ** 2))

/** Середина головы над землёй. */
export const HEAD_Y = 1.57
const SKULL: Spot = [0.148, 0.185, 0.165]
/** Линии сетки гуще у лица, реже на затылке. */
const faced = (angle: number) => {
  const a = angle > Math.PI ? angle - Math.PI * 2 : angle
  return Math.sign(a) * Math.PI * Math.abs(a / Math.PI) ** 1.4
}

function skull(angle: number, t: number): { dir: Spot; at: Spot } {
  const [a, up] = [faced(angle), (t - 0.5) * Math.PI]
  const dir: Spot = [Math.sin(a) * Math.cos(up), Math.sin(up), Math.cos(a) * Math.cos(up)]
  return { dir, at: [dir[0] * SKULL[0], dir[1] * SKULL[1], dir[2] * SKULL[2]] }
}

/** Голова с лицом: скулы, надбровья, глазницы, нос, губы и подбородок вылеплены в одной сетке. */
function headForm(soft: boolean): BufferGeometry {
  return shell(fine(28), 38, (angle, t) => {
    const { dir, at: [x0, y, z0] } = skull(angle, t)
    const jaw = smoothstep(0, 1, -dir[1])
    let x = x0 * (1 - jaw * (soft ? 0.24 : 0.12)) * (1 + 0.045 * bump(y + 0.015, 0.045))
    let z = z0
    if (dir[2] > 0) {
      const side = Math.abs(x)
      z *= 1 - 0.05 * bump(y, 0.1)
      z += 0.02 * bump(x, 0.05) * bump(y + 0.15, 0.04)
      z += (soft ? 0.003 : 0.009) * bump(y - 0.056, 0.016) * bump(x, 0.1)
      z -= 0.017 * bump(side - 0.056, 0.026) * bump(y - 0.024, 0.022)
      z += 0.008 * bump(side - 0.07, 0.03) * bump(y + 0.03, 0.03)
      z += (soft ? 0.024 : 0.03) * bump(x, 0.013) * smoothstep(-0.045, -0.02, y) * smoothstep(0.065, 0.02, y)
      z += (soft ? 0.014 : 0.02) * bump(x, 0.02) * bump(y + 0.024, 0.016)
      z += 0.009 * bump(side - 0.019, 0.01) * bump(y + 0.03, 0.012)
      z += 0.009 * bump(x, 0.032) * (bump(y + 0.066, 0.01) + bump(y + 0.088, 0.011))
      x += Math.sign(x) * 0.002 * bump(y + 0.09, 0.03)
    }
    return [x, y + HEAD_Y, z + 0.005]
  })
}

export interface Face {
  skin: Tones
  hair: Tones
  eyes?: string
  /** Мягкие черты и длинные ресницы. */
  soft?: boolean
  beard?: Tones
  /** Насколько низко сзади спускаются волосы: 0 — короткая стрижка. */
  mane?: number
}

/** Оболочка вокруг головы с вырезом для лица: волосы, капюшон, платок. `brow` поднимает край надо лбом. */
export function hood(thick: number, brow: number, drop: number, wave: number, seed = 0): BufferGeometry {
  return shell(fine(18), 34, (angle, t) => {
    const { dir, at: [x, y, z] } = skull(angle, t)
    const open = smoothstep(0.12, 0.34, dir[2]) * smoothstep(brow + 0.1, brow - 0.06, dir[1])
    const under = smoothstep(-0.3 - drop, -0.62 - drop, dir[1]) * (drop > 0 ? 0 : 1)
    const strand = 1 + wave * Math.sin(faced(angle) * 17 + Math.sin(dir[1] * 5 + seed) * 1.6) * smoothstep(1, 0.7, dir[1])
    const size = (1 + thick * strand) * (1 - Math.max(open, under)) + 0.9 * Math.max(open, under)
    const fall = drop * smoothstep(0.1, -0.7, dir[1]) * (1 - open)
    return [x * size * (1 - fall * 0.2), y * size + HEAD_Y - fall * 0.2, z * size + 0.005 - fall * 0.02]
  })
}

/** Голова целиком: лицо, глаза с веками, брови, уши, волосы и борода. */
export function headParts({ skin, hair, eyes = '#4a3322', soft = false, beard, mane = 0 }: Face, joint: Joint): BufferGeometry[] {
  const parts: BufferGeometry[] = []
  const add = (geometry: BufferGeometry, tones: Tones, kind: SkinId = Skin.plain) => parts.push(limbPart(geometry, ...tones, joint, kind))
  const face = limbPart(headForm(soft), skin[0], skin[0], joint, Skin.plain)
  parts.push(
    shaded(face, (x, y, z) => {
      const [side, up] = [Math.abs(x), y - HEAD_Y]
      if (z < 0.02) return [0.94, 0.9, 0.88]
      const lips = bump(x, 0.036) * (bump(up + 0.066, 0.011) + bump(up + 0.088, 0.012))
      const flush = bump(side - 0.075, 0.032) * bump(up + 0.035, 0.03) * 0.7 + bump(x, 0.02) * bump(up + 0.024, 0.016) * 0.4
      const shade = bump(side - 0.056, 0.03) * bump(up - 0.03, 0.022) * 0.22 + bump(x, 0.034) * bump(up + 0.077, 0.004) * 0.5 + smoothstep(-0.13, -0.19, up) * 0.25
      const red = Math.min(1, lips * (soft ? 1 : 0.6) + flush * 0.45)
      return [(1 + red * 0.02) * (1 - shade), (1 - red * 0.42) * (1 - shade * 1.1), (1 - red * 0.44) * (1 - shade * 1.15)]
    }),
  )
  add(tube([[0, 1.33, -0.02], [0, 1.4, -0.012], [0, 1.47, -0.01]], [0.068, 0.06, 0.064], 14, 4), [skin[0], skin[1]])
  for (const side of [-1, 1]) {
    const eye: Spot = [side * 0.055, HEAD_Y + 0.024, 0.13]
    const globe = (radius: number, z: number, high = Math.PI) => ball(radius, 12, 8, 0, Math.PI * 2, 0, high).translate(eye[0], eye[1], eye[2] + z)
    add(globe(0.0245, 0), ['#f6f0e6', '#ddd3c6'])
    add(ball(0.0135, 10, 7).scale(1, 1, 0.55).translate(eye[0] - side * 0.002, eye[1] - 0.001, eye[2] + 0.0195), [eyes, eyes], Skin.gilt)
    add(ball(0.0068, 8, 6).scale(1, 1, 0.5).translate(eye[0] - side * 0.002, eye[1] - 0.001, eye[2] + 0.0255), ['#120c09', '#120c09'], Skin.gilt)
    add(ball(0.0268, 14, 6, 0, Math.PI * 2, 0, 1.28).rotateX(0.28).translate(...eye), [skin[1], skin[0]])
    if (soft) add(tube([[eye[0] - side * 0.024, eye[1] + 0.006, eye[2] + 0.016], [eye[0], eye[1] + 0.013, eye[2] + 0.0275], [eye[0] + side * 0.028, eye[1] + 0.008, eye[2] + 0.012]], [0.0016, 0.0032, 0.0024], 5, 5), ['#2b1a12', '#2b1a12'])
    const brow = soft ? 0.0052 : 0.0095
    add(tube([[side * 0.026, HEAD_Y + 0.056, 0.158], [side * 0.056, HEAD_Y + 0.069, 0.152], [side * 0.092, HEAD_Y + 0.056, 0.128]], [brow, brow * 1.05, brow * 0.5], 6, 6), hair, Skin.cloth)
    // Ухо: завиток и мочка.
    add(hoop(0.022, 0.0085, 6, 12).scale(1, 1.4, 1).rotateY(Math.PI / 2 - side * 0.35).translate(side * 0.146, HEAD_Y + 0.012, -0.004), [skin[0], skin[1]])
    add(ball(0.02, 8, 6).scale(0.5, 1.2, 1).translate(side * 0.141, HEAD_Y + 0.008, -0.004), [skin[1], skin[1]])
  }
  // Рот: тень между губами, у женщин губы полнее.
  const corner = soft ? 0.03 : 0.034
  add(tube([[-corner, HEAD_Y - 0.071, 0.158], [-0.012, HEAD_Y - 0.078, 0.172], [0.012, HEAD_Y - 0.078, 0.172], [corner, HEAD_Y - 0.071, 0.158]], [0.0022, 0.0046, 0.0046, 0.0022], 6, 8), soft ? ['#a3443f', '#8a3835'] : ['#8c4a3c', '#7a3d32'])
  add(hood(0.12, soft ? 0.44 : 0.52, mane, 0.16), hair, Skin.cloth)
  if (beard) {
    add(
      shell(fine(14), 30, (angle, t) => {
        const { dir, at: [x, y, z] } = skull(angle, t)
        const mouth = bump(x, 0.034) * bump(y + 0.076, 0.013)
        const grows = smoothstep(0, 0.32, dir[2]) * smoothstep(-0.02 - smoothstep(0.9, 0.4, dir[2]) * 0.1, -0.34, dir[1]) * (1 - mouth)
        const strand = 1 + 0.05 * Math.sin(faced(angle) * 19 + Math.sin(dir[1] * 7) * 1.5)
        const size = 0.86 + grows * 0.27 * strand
        return [x * size, y * size + HEAD_Y - grows * smoothstep(-0.4, -1, dir[1]) * 0.075, z * size + 0.005 + grows * smoothstep(-0.4, -1, dir[1]) * 0.05]
      }),
      beard,
      Skin.cloth,
    )
    for (const side of [-1, 1]) add(tube([[side * 0.004, HEAD_Y - 0.05, 0.18], [side * 0.03, HEAD_Y - 0.056, 0.174], [side * 0.062, HEAD_Y - 0.084, 0.148]], [0.01, 0.0125, 0.004], 7, 6, 0.06), beard, Skin.cloth)
  }
  return parts
}

/** Поворачивает деталь, собранную вдоль Y с лицом по Z, в нужные оси и ставит на место. */
function seated(part: BufferGeometry, at: Vector3, up: Vector3, front: Vector3): BufferGeometry {
  const z = front.clone().addScaledVector(up, -front.dot(up)).normalize()
  return part.applyMatrix4(new Matrix4().makeBasis(up.clone().cross(z), up, z).setPosition(at))
}

/** Кисть. С осью `grip` пальцы обхватывают древко, без неё рука свободно опущена. */
export function handParts(side: number, elbow: Spot, hand: Spot, tones: Tones, joint: Joint, grip?: Spot): BufferGeometry[] {
  const parts: BufferGeometry[] = []
  const at = new Vector3(...hand)
  const reach = at.clone().sub(new Vector3(...elbow)).normalize()
  if (grip) {
    const axis = new Vector3(...grip).normalize()
    const back = reach.clone().negate()
    const place = (part: BufferGeometry) => parts.push(limbPart(seated(part, at, axis, back), ...tones, joint, Skin.plain))
    place(ball(1, 12, 9).scale(0.03, 0.05, 0.03).translate(0, 0, 0.034))
    for (let i = 0; i < 4; i += 1) place(hoop(0.0335, 0.0135 - i * 0.0008, 6, 11, 5.1).rotateX(-Math.PI / 2).rotateY(-1.1).translate(0, 0.034 - i * 0.0235, 0))
    place(tube([[side * -0.03, 0.03, 0.03], [side * -0.036, 0.052, 0.002], [side * -0.014, 0.05, -0.034]], [0.015, 0.014, 0.011], 7, 5))
    return parts
  }
  const palm = new Vector3(-side, 0, 0.15).normalize()
  const place = (part: BufferGeometry) => parts.push(limbPart(seated(part, at, reach, palm), ...tones, joint, Skin.plain))
  place(ball(1, 12, 9).scale(0.036, 0.046, 0.021).translate(0, 0.022, 0))
  for (let i = 0; i < 4; i += 1) {
    const x = (i - 1.5) * 0.0185
    const long = [0.05, 0.06, 0.057, 0.044][i]
    place(tube([[x, 0.05, -0.002], [x * 1.05, 0.058 + long * 0.5, 0.004], [x, 0.054 + long, 0.022]], [0.0105, 0.0098, 0.0075], 6, 4))
  }
  place(tube([[side * 0.03, 0.01, 0.004], [side * 0.05, 0.036, 0.014], [side * 0.046, 0.066, 0.024]], [0.013, 0.0125, 0.009], 6, 4))
  return parts
}

/** Сапог: голенище с отворотом, ступня с подошвой и каблуком. */
export function bootParts(x: number, knee: number, tones: Tones, joint: Joint, plated = false): BufferGeometry[] {
  const add = (geometry: BufferGeometry, colors: Tones, kind: SkinId = plated ? Skin.iron : Skin.plain) => pinned(limbPart(geometry, ...colors, joint, kind), joint)
  const flat = (part: BufferGeometry, low: number, high: number) => {
    const position = part.getAttribute('position')
    for (let i = 0; i < position.count; i += 1) position.setY(i, Math.min(high, Math.max(low, position.getY(i))))
    part.computeVertexNormals()
    return part
  }
  const foot: Spot[] = [[x, 0.055, -0.052], [x, 0.062, 0.03], [x * 1.08, 0.048, 0.12], [x * 1.12, 0.04, 0.185]]
  return [
    add(tube([[x, knee + 0.03, 0.004], [x, knee * 0.62, -0.012], [x, 0.13, -0.008], [x, 0.07, 0.002]], [0.071, 0.077, 0.053, 0.054], 14, 9, plated ? 0 : 0.025), tones),
    add(tube(foot, [0.05, 0.056, 0.055, 0.03], 14, 10), tones),
    add(flat(tube(foot, [0.056, 0.061, 0.061, 0.035], 14, 8), 0, 0.02), ['#33251a', '#241a12'], Skin.plain),
    add(turned([[0.066, knee - 0.028], [0.081, knee - 0.02], [0.087, knee + 0.02], [0.078, knee + 0.034], [0.064, knee + 0.028]], 16).translate(x, 0, 0.002), plated ? tones : [tones[0], tones[0]]),
  ]
}
