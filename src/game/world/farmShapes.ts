import { CatmullRomCurve3, CylinderGeometry, IcosahedronGeometry, TorusGeometry, Vector3, type BufferGeometry } from 'three'
import { FIELDS, PASTURE, type FieldConfig } from '../../config/worldConfig.ts'
import { GREY_STONE, Mason, type Spot } from '../castles/masonry.ts'
import { ball, lined, panel, tailored, tube, turned, worn } from '../characters/figure.ts'
import { assembled, limbPart, type Joint } from '../characters/folk.ts'
import { mulberry32, once } from '../math.ts'
import { heightAt } from './height.ts'
import type { InstanceItem } from './scatter.ts'
import { joined, tinted } from './shapes.ts'
import { Skin } from './skins.ts'
import { surfaceMaterial } from './surfaceMaterial.ts'

const OAK = '#6b4a2f'
const OAK_DARK = '#46301e'
const ROW = 0.36

/** Точка поля в координатах карты: вдоль борозд и поперёк. */
function onField(field: FieldConfig, along: number, across: number): [number, number] {
  return [field.x + Math.cos(field.turn) * along + Math.sin(field.turn) * across, field.z - Math.sin(field.turn) * along + Math.cos(field.turn) * across]
}

/** Сжатый край поля: здесь стоят снопы и работает жнец. */
const reaped = (field: FieldConfig, along: number) => along > field.width * 0.2

export const wheatItems = once((): InstanceItem[] => {
  const rand = mulberry32(520)
  const items: InstanceItem[] = []
  for (const field of FIELDS) {
    for (let across = -field.depth / 2 + 0.2; across < field.depth / 2; across += ROW) {
      for (let along = -field.width / 2 + 0.15; along < field.width / 2; along += 0.3) {
        if (reaped(field, along + (rand() - 0.5) * 0.5)) continue
        const [x, z] = onField(field, along + (rand() - 0.5) * 0.1, across + (rand() - 0.5) * 0.08)
        items.push({ x, y: heightAt(x, z), z, rot: rand() * 6, scale: 0.9 + rand() * 0.35 })
      }
    }
  }
  return items
})

/** Земля лежит вплотную к лугу. Сдвиг глубины убирает мерцание. */
export const soilMaterial = surfaceMaterial()
soilMaterial.polygonOffset = true
soilMaterial.polygonOffsetFactor = -2
soilMaterial.polygonOffsetUnits = -2

/** Вспаханная земля: мягкие гребни и борозды с комьями, края неровные. Повторяет рельеф. */
export const soilShape = once((): BufferGeometry => {
  const rand = mulberry32(521)
  const wander = (x: number, z: number) => Math.sin(x * 7.3 + z * 4.1) * Math.cos(z * 8.7 - x * 3.2) + Math.sin(x * 17 - z * 13) * 0.5
  return joined(
    FIELDS.map((field) => {
      const rows = Math.round((field.depth / ROW) * 6)
      const columns = Math.round(field.width / 0.19)
      const soil = panel(columns, rows, (u, v) => {
        const rim = Math.min(u, 1 - u) * field.width < 0.1 || Math.min(v, 1 - v) * field.depth < 0.04
        const [along, across] = [(0.5 - u) * field.width, (v - 0.5) * field.depth]
        const [x, z] = onField(field, along + (rim ? (rand() - 0.5) * 0.26 : 0), across + (rim ? (rand() - 0.5) * 0.22 : 0))
        const crumb = wander(x, z)
        const ridge = 0.5 - 0.5 * Math.cos(((across + field.depth / 2 + crumb * 0.022) / ROW) * Math.PI * 2)
        return [x, heightAt(x, z) + (rim ? 0.008 : 0.035 + ridge * 0.1 + crumb * 0.014), z]
      })
      return tinted(soil, '#8a6844', '#5e432b', Skin.leaf, 1.7)
    }),
  )
})

/** Изгороди, снопы, пугало, поилка и стог. Координаты сразу мировые. */
export const farmShape = once((): BufferGeometry => {
  const work = new Mason({ ...GREY_STONE, stones: ['#a89f8e'], roofs: ['#cfab5e', '#bf994c', '#dab970'] }, 53)
  const rand = mulberry32(522)
  /** Жерди между столбами, столбы стоят на рельефе. */
  const fence = (points: [number, number][]) => {
    points.forEach(([x, z], i) => {
      const y = heightAt(x, z)
      work.strut([x, y - 0.3, z], [x + (rand() - 0.5) * 0.05, y + 0.62 + rand() * 0.08, z], 0.11, OAK, OAK_DARK, 5)
      if (i === 0) return
      const [px, pz] = points[i - 1]
      const py = heightAt(px, pz)
      for (const lift of [0.26, 0.5]) work.strut([px, py + lift, pz], [x, y + lift + (rand() - 0.5) * 0.06, z], 0.06, '#8a6440', OAK)
    })
  }
  for (const field of FIELDS) {
    const [w, d] = [field.width / 2 + 0.45, field.depth / 2 + 0.45]
    const line = (from: [number, number], to: [number, number]) => {
      const count = Math.max(2, Math.round(Math.hypot(to[0] - from[0], to[1] - from[1]) / 1.15))
      return Array.from({ length: count + 1 }, (_, i) => onField(field, from[0] + ((to[0] - from[0]) * i) / count, from[1] + ((to[1] - from[1]) * i) / count))
    }
    fence([...line([w, -d], [-w, -d]), ...line([-w, -d], [-w, d]).slice(1), ...line([-w, d], [-w * 0.2, d]).slice(1)])
    // Снопы на стерне составлены по нескольку.
    for (let i = 0; i < 5; i += 1) {
      const [x, z] = onField(field, field.width * (0.27 + (i % 3) * 0.08), field.depth * (-0.38 + i * 0.13))
      const y = heightAt(x, z) + 0.06
      if (Math.hypot(x - field.x - field.reaper.x, z - field.z - field.reaper.z) < 0.9) continue
      const sheaf = (profile: [number, number][], top: string, bottom: string) => work.add(turned(profile, 22, (angle, t) => (t === 1 || t === 0 ? Math.sin(angle * 9) * 0.02 : 0)).translate(x, y, z), top, bottom, Skin.thatch, 2)
      sheaf([[0.235, 0], [0.18, 0.12], [0.115, 0.28], [0.092, 0.38]], '#d9b356', '#a98538')
      sheaf([[0.092, 0.38], [0.11, 0.46], [0.13, 0.54], [0.08, 0.58], [0.001, 0.59]], '#e3bd5c', '#c9973a')
      // Колосья расходятся веером над перевязью.
      for (let k = 0; k < 18; k += 1) {
        const [angle, out] = [k * 2.39996, Math.sqrt((k + 0.5) / 18)]
        const [ex, ez, tall] = [Math.cos(angle) * out, Math.sin(angle) * out, 0.74 - out * 0.1 + rand() * 0.06]
        const ear: Spot[] = [[ex * 0.1, 0.46, ez * 0.1], [ex * 0.17, 0.6, ez * 0.17], [ex * 0.235, tall, ez * 0.235]]
        work.add(tube(ear, [0.01, 0.028, 0.004], 4, 3).translate(x, y, z), '#f3d274', '#c08f36', Skin.thatch, 3)
      }
      work.add(new TorusGeometry(0.096, 0.02, 6, 16).rotateX(Math.PI / 2).translate(x, y + 0.38, z), '#a3763c', '#7a5428', Skin.cloth)
    }
    // Пугало в старой рубахе и шляпе.
    const [x, z] = onField(field, -field.width * 0.12, -field.depth * 0.08)
    const y = heightAt(x, z)
    work.strut([x, y, z], [x, y + 1.5, z], 0.07)
    work.strut([x - 0.5, y + 1.12, z], [x + 0.5, y + 1.18, z], 0.055)
    const shirt = tailored({ sizes: [[0.66, 0.25, 0.19], [0.86, 0.19, 0.145], [1.1, 0.185, 0.13], [1.25, 0.12, 0.1], [1.32, 0.06, 0.06]], folds: { count: 9, depth: 0.09, from: 1 } })
    work.add(worn(shirt, 0.66, 1.32, 9, 30).translate(x, y, z), '#ad5140', '#6f2c24', Skin.cloth)
    work.add(lined(shirt, 0.66, 0.84, 30).translate(x, y, z), '#5a241d', '#2f1612', Skin.cloth)
    for (const side of [-1, 1]) {
      work.add(tube([[side * 0.1, 1.2, 0], [side * 0.28, 1.17, 0], [side * 0.46, 1.13, 0]], [0.075, 0.08, 0.1], 14, 7, 0.05).translate(x, y, z), '#ad5140', '#7f352a', Skin.cloth)
      for (let i = 0; i < 7; i += 1) work.add(tube([[side * 0.44, 1.13, 0], [side * 0.6, 1.1 + Math.sin(i * 2.3) * 0.08, Math.cos(i * 2.3) * 0.08]], [0.012, 0.003], 5, 2).translate(x, y, z), '#ecd088', '#c39d48', Skin.thatch)
    }
    // Голова из мешковины: глаза-пуговицы и стежок вместо рта.
    work.add(ball(0.155, 20, 14).scale(1, 1.08, 0.95).translate(x, y + 1.44, z), '#e0c38a', '#a98a54', Skin.cloth)
    work.add(new TorusGeometry(0.075, 0.018, 6, 16).rotateX(Math.PI / 2).translate(x, y + 1.31, z), '#8a5a2c', '#6d4522', Skin.cloth)
    for (const side of [-1, 1]) {
      const [ex, ez] = [Math.cos(field.turn) * side * 0.055, -Math.sin(field.turn) * side * 0.055]
      const [fx, fz] = [Math.sin(field.turn) * 0.142, Math.cos(field.turn) * 0.142]
      work.add(ball(0.021, 10, 7).translate(x + ex + fx, y + 1.47, z + ez + fz), '#2b2119', '#2b2119', Skin.plain)
      work.add(ball(0.013, 8, 6).scale(1.6, 0.6, 1.6).translate(x + ex * 0.9 + fx, y + 1.385, z + ez * 0.9 + fz), '#7c2725', '#7c2725', Skin.plain)
    }
    const hat = (profile: [number, number][], top: string, bottom: string) => work.add(turned(profile, 30, (angle, t) => (t < 0.45 ? Math.sin(angle * 3) * 0.02 : 0)).rotateZ(0.12).translate(x, y + 1.53, z), top, bottom, Skin.cloth)
    hat([[0.14, 0], [0.24, 0.002], [0.29, 0.01], [0.24, 0.026], [0.15, 0.03]], '#7d6a48', '#584a31')
    hat([[0.152, 0.02], [0.145, 0.1], [0.12, 0.2], [0.07, 0.25], [0.001, 0.235]], '#8a744e', '#5b4a30')
    work.add(new TorusGeometry(0.15, 0.016, 6, 22).rotateX(Math.PI / 2).rotateZ(0.12).translate(x, y + 1.575, z), '#a5392f', '#7a241f', Skin.cloth)
  }

  // Луг: изгородь дугой, стог сена и поилка.
  const { x: px, z: pz, radius } = PASTURE
  const arc = (from: number, to: number) => Array.from({ length: 15 }, (_, i): [number, number] => {
    const angle = from + ((to - from) * i) / 14
    return [px + Math.cos(angle) * (radius + 1.1), pz + Math.sin(angle) * (radius + 1.1)]
  })
  fence(arc(2.2, 5.1))
  const stack: [number, number] = [PASTURE.stack.x, PASTURE.stack.z]
  const sy = heightAt(...stack)
  // Стог сметан слоями, книзу чуть подобран.
  const hay: [number, number][] = [[0.84, -0.1], [0.92, 0.16], [0.97, 0.42], [0.98, 0.66], [0.92, 0.88], [0.8, 1.08], [0.64, 1.27], [0.46, 1.44], [0.27, 1.58], [0.1, 1.68], [0.001, 1.7]]
  work.add(turned(hay.map(([r, h], i): [number, number] => [r * (i % 2 ? 1.02 : 0.98), h]), 40, (angle, t) => Math.sin(angle * 7 + t * 20) * 0.02 * (1 - t)).translate(stack[0], sy, stack[1]), '#e6c46c', '#a98539', Skin.thatch, 0.9)
  for (const turn of [0.4, 2, 3.6, 5.2]) work.strut([stack[0], sy + 1.74, stack[1]], [stack[0] + Math.cos(turn) * 0.9, sy + 0.86, stack[1] + Math.sin(turn) * 0.9], 0.035, '#8a6440', OAK, 6)
  work.strut([stack[0], sy, stack[1]], [stack[0], sy + 1.85, stack[1]], 0.07)
  const { x: tx, z: tz } = PASTURE.trough
  const ty = heightAt(tx, tz)
  work.box([1.3, 0.34, 0.5], [tx, ty + 0.22, tz], '#94683d', OAK_DARK)
  work.box([1.14, 0.03, 0.36], [tx, ty + 0.4, tz], '#4f9ab4')
  for (const dx of [-0.5, 0.5]) work.box([0.12, 0.4, 0.62], [tx + dx, ty + 0.12, tz], OAK, OAK_DARK)
  return work.finish().body
})

/** Овца лицом вперёд: кудрявое руно, тёмная морда, уши, четыре ноги с копытцами. */
export const sheepShape = once((): BufferGeometry => {
  const parts: BufferGeometry[] = []
  const FLEECE: [string, string] = ['#fdf9ef', '#cfc6b3']
  const DARK: [string, string] = ['#5a4d43', '#332b26']
  const curled = (part: BufferGeometry, power: number) => {
    const [position, normal] = [part.getAttribute('position'), part.getAttribute('normal')]
    for (let i = 0; i < position.count; i += 1) {
      const [x, y, z] = [position.getX(i), position.getY(i), position.getZ(i)]
      const push = (Math.sin(x * 47 + z * 19) * Math.sin(y * 51 + x * 13) + Math.sin(z * 43 - y * 23)) * power
      position.setXYZ(i, x + normal.getX(i) * push, y + normal.getY(i) * push, z + normal.getZ(i) * push)
    }
    part.computeVertexNormals()
    return part
  }
  parts.push(limbPart(curled(tube([[0, 0.5, -0.4], [0, 0.52, -0.24], [0, 0.5, 0], [0, 0.53, 0.2], [0, 0.63, 0.34]], [0.19, 0.265, 0.285, 0.245, 0.14], 26, 18), 0.011), ...FLEECE, undefined, Skin.fleece, 1.5))
  parts.push(limbPart(curled(tube([[0, 0.6, -0.5], [0, 0.56, -0.57], [0, 0.46, -0.59]], [0.055, 0.06, 0.035], 10, 5), 0.006), ...FLEECE, undefined, Skin.fleece, 1.5))
  const legs: [number, number, number][] = [[-0.12, 0.18, 1], [0.12, 0.18, -1], [-0.12, -0.22, -1], [0.12, -0.22, 1]]
  for (const [x, z, sign] of legs) {
    const joint: Joint = [0.36, z, sign * 0.5, 0]
    parts.push(limbPart(tube([[x, 0.36, z], [x, 0.2, z + 0.008], [x, 0.05, z]], [0.062, 0.034, 0.028], 9, 6), ...DARK, joint, Skin.plain))
    parts.push(limbPart(new CylinderGeometry(0.03, 0.038, 0.055, 10).translate(x, 0.026, z + 0.006), '#2a231f', '#1c1714', joint, Skin.plain))
  }
  const head: Joint = [0.6, 0.3, 0, -1]
  parts.push(limbPart(curled(tube([[0, 0.67, 0.3], [0, 0.75, 0.35], [0, 0.785, 0.41]], [0.11, 0.108, 0.06], 14, 6), 0.007), ...FLEECE, head, Skin.fleece, 1.5))
  parts.push(limbPart(tube([[0, 0.735, 0.37], [0, 0.705, 0.45], [0, 0.65, 0.56], [0, 0.625, 0.61]], [0.075, 0.08, 0.056, 0.046], 14, 9), ...DARK, head, Skin.plain))
  for (const side of [-1, 1]) {
    parts.push(limbPart(tube([[side * 0.06, 0.755, 0.39], [side * 0.13, 0.745, 0.385], [side * 0.19, 0.705, 0.385]], [0.018, 0.034, 0.01], 8, 6), ...DARK, head, Skin.plain))
    parts.push(limbPart(ball(0.0165, 10, 7).translate(side * 0.065, 0.722, 0.478), '#f3ead6', '#dccfae', head, Skin.plain))
    parts.push(limbPart(ball(0.0095, 8, 6).translate(side * 0.074, 0.722, 0.486), '#15100d', '#15100d', head, Skin.plain))
    parts.push(limbPart(ball(0.009, 6, 5).scale(1, 0.7, 0.6).translate(side * 0.02, 0.638, 0.652), '#17110e', '#17110e', head, Skin.plain))
  }
  return assembled(parts)
})

/** Лодка носом вперёд, нуль на ватерлинии. Борта выгнуты и обшиты досками. */
export const boatShape = once((): BufferGeometry => {
  const work = new Mason({ ...GREY_STONE, stones: ['#a89f8e'], roofs: ['#8a5f3c'] }, 54)
  const lines = new CatmullRomCurve3([[0.3, 0.4, -1.15], [0.38, 0.33, -0.85], [0.43, 0.28, -0.4], [0.43, 0.27, 0.1], [0.36, 0.31, 0.6], [0.22, 0.4, 1], [0.02, 0.56, 1.36]].map((spot) => new Vector3(...spot)))
  /** Точка борта: вдоль от кормы к носу и вверх от днища. */
  const hull = (side: number, t: number, up: number, inset: number): [number, number, number] => {
    const { x, y, z } = lines.getPoint(t)
    const swell = 0.5 + 0.5 * Math.sin((up * Math.PI) / 2)
    const keel = -0.15 + Math.max(0, t - 0.72) * 0.6
    return [side * Math.max(0.004, x * swell - inset), keel + (y - keel) * up, z - (1 - up) * Math.max(0, t - 0.75) * 0.5]
  }
  for (const side of [-1, 1]) {
    // Снаружи и изнутри: у бортов видны обе стороны.
    work.add(panel(22, 5, (u, v) => hull(side, side > 0 ? 1 - u : u, v, 0)), '#a87444', '#5e3d24', Skin.planks, 2.4)
    work.add(panel(22, 4, (u, v) => hull(side, side > 0 ? u : 1 - u, v, 0.035)), '#8f623a', '#4c321e', Skin.planks, 2.4)
    work.add(tube([0, 0.2, 0.4, 0.6, 0.8, 1].map((t) => hull(side, t, 1.02, 0.015)), [0.032, 0.032, 0.032, 0.032, 0.03, 0.026], 8, 24), '#bf8f58', '#8a6038', Skin.wood)
    for (const t of [0.18, 0.36, 0.54, 0.72]) work.add(tube([0.06, 0.4, 0.75, 1].map((up) => hull(side, t, up, 0.045)), [0.018, 0.018, 0.018, 0.018], 6, 6), '#7a5232', '#4c321e', Skin.wood)
  }
  // Форштевень с завитком и канат, свёрнутый на носу.
  work.add(tube([[0, -0.02, 1.14], [0, 0.22, 1.3], [0, 0.56, 1.39], [0, 0.74, 1.37], [0, 0.78, 1.28]], [0.03, 0.036, 0.036, 0.032, 0.026], 9, 14), '#8a6038', '#553720', Skin.wood)
  for (let i = 0; i < 3; i += 1) work.add(new TorusGeometry(0.1 - i * 0.012, 0.018, 6, 18).rotateX(Math.PI / 2).translate(0, 0.2 + i * 0.03, 0.98), '#cdb27a', '#9c8250', Skin.cloth)
  work.box([0.56, 0.32, 0.05], [0, 0.2, -1.15], '#94683d', OAK_DARK)
  // Настил сужается к корме и носу вместе с бортами.
  for (const [wide, long, z] of [[0.4, 0.4, -0.9], [0.56, 1, -0.2], [0.4, 0.5, 0.55]]) work.box([wide, 0.04, long], [0, 0.04, z], '#a47a4c', OAK)
  for (const [wide, z] of [[0.7, -0.35], [0.56, 0.62]]) work.box([wide, 0.05, 0.2], [0, 0.22, z], '#b08a58', '#8a6440')
  // Груз: бочка, мешок и ящик. На носу фонарь.
  work.place(0, 0.15, 0, () => work.barrel(-0.16, 0, 0.85), 0.06)
  work.place(0.17, 0.2, 0.4, () => work.crate(0, 0, 0.26), 0.06)
  work.add(new IcosahedronGeometry(0.15, 1).scale(1, 0.8, 1).translate(0.13, 0.16, -0.05), '#dcc79c', '#a88f62')
  work.strut([0, 0.5, 1.32], [0, 0.98, 1.42], 0.05)
  work.box([0.03, 0.03, 0.2], [0, 0.98, 1.5], '#3b3734')
  // Стекло фонаря светится отдельным материалом, здесь только оправа.
  work.lampAt(0, 0.82, 1.58)
  return work.finish().body
})
