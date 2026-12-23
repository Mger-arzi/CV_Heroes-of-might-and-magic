import { BufferGeometry, Color, ConeGeometry, CylinderGeometry, Float32BufferAttribute, IcosahedronGeometry, MeshLambertMaterial, SphereGeometry } from 'three'
import { FIELDS, PASTURE, type FieldConfig } from '../../config/worldConfig.ts'
import { GREY_STONE, Mason } from '../castles/masonry.ts'
import { assembled, limbPart, type Joint } from '../characters/folk.ts'
import { mulberry32, once } from '../math.ts'
import { blend } from '../materials.ts'
import { heightAt } from './height.ts'
import type { InstanceItem } from './scatter.ts'
import { joined, lump, tinted } from './shapes.ts'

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
export const soilMaterial = new MeshLambertMaterial({ vertexColors: true, flatShading: true, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })
blend(soilMaterial)

/** Вспаханная земля с бороздами, повторяет рельеф. */
export const soilShape = once((): BufferGeometry => {
  const rand = mulberry32(521)
  const positions: number[] = []
  const colors: number[] = []
  const tones = ['#7a5a38', '#6d4f30', '#86653f'].map((hex) => new Color(hex))
  for (const field of FIELDS) {
    const rows = Math.round((field.depth / ROW) * 2)
    const columns = Math.round(field.width / 0.5)
    const grid = Array.from({ length: rows + 1 }, (_, row) =>
      Array.from({ length: columns + 1 }, (_, column) => {
        const rim = row === 0 || row === rows || column === 0 || column === columns
        const [x, z] = onField(field, (column / columns - 0.5) * field.width + (rim ? (rand() - 0.5) * 0.3 : 0), (row / rows - 0.5) * field.depth + (rim ? (rand() - 0.5) * 0.2 : 0))
        return [x, heightAt(x, z) + (rim ? 0.01 : row % 2 ? 0.13 : 0.05), z]
      }),
    )
    for (let row = 0; row < rows; row += 1) {
      for (let column = 0; column < columns; column += 1) {
        const [a, b, c, d] = [grid[row][column], grid[row][column + 1], grid[row + 1][column], grid[row + 1][column + 1]]
        const tone = tones[Math.floor(rand() * 3)]
        for (const point of [a, c, b, b, c, d]) {
          positions.push(...point)
          colors.push(tone.r, tone.g, tone.b)
        }
      }
    }
  }
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3))
  geometry.setAttribute('color', new Float32BufferAttribute(colors, 3))
  geometry.computeVertexNormals()
  return geometry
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
      work.add(new ConeGeometry(0.24, 0.5, 8, 1, true).translate(x, y + 0.24, z), '#d9b356', '#a98538')
      work.add(new ConeGeometry(0.2, 0.34, 8, 1, true).rotateX(Math.PI).translate(x, y + 0.5, z), '#f0cd6a', '#c9973a')
      work.add(new CylinderGeometry(0.105, 0.105, 0.05, 8).translate(x, y + 0.38, z), '#8a5a2c')
    }
    // Пугало в старой рубахе и шляпе.
    const [x, z] = onField(field, -field.width * 0.12, -field.depth * 0.08)
    const y = heightAt(x, z)
    work.strut([x, y, z], [x, y + 1.5, z], 0.07)
    work.strut([x - 0.5, y + 1.12, z], [x + 0.5, y + 1.18, z], 0.055)
    work.add(new CylinderGeometry(0.13, 0.2, 0.5, 7).translate(x, y + 0.98, z), '#a5493a', '#6f2c24')
    for (const side of [-1, 1]) work.add(new CylinderGeometry(0.07, 0.1, 0.34, 6).rotateZ(Math.PI / 2 - side * 0.1).translate(x + side * 0.28, y + 1.14, z), '#a5493a', '#7f352a')
    work.add(new IcosahedronGeometry(0.15, 1).translate(x, y + 1.4, z), '#e0c38a', '#b5965c')
    work.add(new CylinderGeometry(0.27, 0.3, 0.03, 9).rotateZ(0.12).translate(x, y + 1.5, z), '#6d5a3c')
    work.add(new CylinderGeometry(0.09, 0.15, 0.2, 7).rotateZ(0.12).translate(x, y + 1.6, z), '#7d6846', '#5b4a30')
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
  work.add(new CylinderGeometry(0.85, 0.95, 0.7, 11).translate(stack[0], sy + 0.3, stack[1]), '#d3ae55', '#a98539')
  work.add(new SphereGeometry(0.87, 11, 5, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 1.05, 1).translate(stack[0], sy + 0.64, stack[1]), '#e6c46c', '#c39d48')
  work.strut([stack[0], sy, stack[1]], [stack[0], sy + 1.85, stack[1]], 0.07)
  const { x: tx, z: tz } = PASTURE.trough
  const ty = heightAt(tx, tz)
  work.box([1.3, 0.34, 0.5], [tx, ty + 0.22, tz], '#94683d', OAK_DARK)
  work.box([1.14, 0.03, 0.36], [tx, ty + 0.4, tz], '#4f9ab4')
  for (const dx of [-0.5, 0.5]) work.box([0.12, 0.4, 0.62], [tx + dx, ty + 0.12, tz], OAK, OAK_DARK)
  return work.finish().body
})

/** Овца лицом вперёд: кудрявая шерсть, тёмная морда, четыре ноги. */
export const sheepShape = once((): BufferGeometry => {
  const parts: BufferGeometry[] = []
  const wool = (x: number, y: number, z: number, radius: number, seed: number) => parts.push(limbPart(lump(x, y, z, radius, 0.92, seed), '#fbf6ea', '#cdc4b0'))
  wool(0, 0.5, 0, 0.27, 601)
  wool(0, 0.52, -0.22, 0.24, 602)
  wool(0, 0.53, 0.2, 0.23, 603)
  for (const side of [-1, 1]) wool(side * 0.13, 0.47, 0.02, 0.21, 605 + side)
  wool(0, 0.6, -0.44, 0.075, 607)
  const legs: [number, number, number][] = [[-0.12, 0.18, 1], [0.12, 0.18, -1], [-0.12, -0.22, -1], [0.12, -0.22, 1]]
  for (const [x, z, sign] of legs) parts.push(limbPart(new CylinderGeometry(0.036, 0.03, 0.34, 5).translate(x, 0.17, z), '#4a4038', '#2c2622', [0.36, z, sign * 0.5, 0]))
  const head: Joint = [0.6, 0.3, 0, -1]
  parts.push(limbPart(lump(0, 0.74, 0.36, 0.125, 0.9, 608), '#fbf6ea', '#d8cfbc', head))
  parts.push(limbPart(new IcosahedronGeometry(0.1, 1).scale(0.85, 0.95, 1.45).translate(0, 0.67, 0.47), '#544840', '#332b26', head))
  for (const side of [-1, 1]) {
    parts.push(limbPart(new ConeGeometry(0.035, 0.14, 4).rotateZ(side * -1.9).translate(side * 0.14, 0.72, 0.38), '#544840', '#332b26', head))
    parts.push(limbPart(new IcosahedronGeometry(0.018, 0).translate(side * 0.065, 0.71, 0.55), '#f3ead6', '#f3ead6', head))
  }
  return assembled(parts)
})

/** Лодка носом вперёд, нуль на ватерлинии. */
export const boatShape = once((): BufferGeometry => {
  const work = new Mason({ ...GREY_STONE, stones: ['#a89f8e'], roofs: ['#8a5f3c'] }, 54)
  const ribs = [-1.15, -0.85, -0.4, 0.1, 0.6, 1, 1.35]
  const wide = [0.3, 0.37, 0.42, 0.42, 0.36, 0.22, 0.03]
  const rail = [0.4, 0.33, 0.28, 0.27, 0.31, 0.4, 0.55]
  const positions: number[] = []
  const quad = (a: number[], b: number[], c: number[], d: number[]) => positions.push(...a, ...b, ...c, ...b, ...d, ...c)
  for (let i = 0; i < ribs.length - 1; i += 1) {
    const at = (k: number, side: number, scale: number, y: number) => [side * wide[k] * scale, y, ribs[k]]
    for (const side of [-1, 1]) {
      const [a, b, c, d] = [at(i, side, 1, rail[i]), at(i + 1, side, 1, rail[i + 1]), at(i, side, 0.62, -0.14), at(i + 1, side, 0.62, -0.14)]
      if (side > 0) quad(a, c, b, d)
      else quad(a, b, c, d)
      // Борт изнутри.
      const inner = [a, b, c, d].map(([x, y, z]) => [x * 0.9, y, z])
      if (side > 0) quad(inner[0], inner[1], inner[2], inner[3])
      else quad(inner[0], inner[2], inner[1], inner[3])
      work.strut(a as [number, number, number], b as [number, number, number], 0.07, '#b98a55', '#8a6038')
    }
  }
  const hull = new BufferGeometry()
  hull.setAttribute('position', new Float32BufferAttribute(positions, 3))
  hull.computeVertexNormals()
  work.box([0.56, 0.32, 0.05], [0, 0.2, -1.15], '#94683d', OAK_DARK)
  work.box([0.6, 0.04, 1.9], [0, 0.04, -0.15], '#a47a4c', OAK)
  for (const z of [-0.35, 0.62]) work.box([0.7, 0.05, 0.2], [0, 0.22, z], '#b08a58', '#8a6440')
  // Груз: бочка, мешок и ящик. На носу фонарь.
  work.place(0, 0.15, 0, () => work.barrel(-0.16, 0, 0.85), 0.06)
  work.place(0.17, 0.2, 0.4, () => work.crate(0, 0, 0.26), 0.06)
  work.add(new IcosahedronGeometry(0.15, 1).scale(1, 0.8, 1).translate(0.13, 0.16, -0.05), '#dcc79c', '#a88f62')
  work.strut([0, 0.5, 1.32], [0, 0.98, 1.42], 0.05)
  work.box([0.03, 0.03, 0.2], [0, 0.98, 1.5], '#3b3734')
  return joined([tinted(hull, '#9c6b3f', '#5e3d24'), work.finish().body])
})
