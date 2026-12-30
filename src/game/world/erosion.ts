import { mulberry32, smoothstep } from '../math.ts'

/** Половина стороны участка, на котором стоит гора. Радиус самой горы около единицы. */
export const SPAN = 1.2

/** Точек по стороне карты высот. */
export const RELIEF = 256

export interface Massif {
  height: Float32Array<ArrayBuffer>
  /** Для шейдера: в красном и зелёном наклон склона, в синем русла стока, в прозрачности открытость небу. */
  map: Uint8Array<ArrayBuffer>
}

/** Гладкий шум без повторов: сумма решёток, каждая вдвое чаще и слабее. */
function ground(seed: number) {
  const rand = mulberry32(seed)
  const grid = 64
  const cells = Float32Array.from({ length: grid * grid }, () => rand())
  const at = (x: number, y: number) => {
    const [i, j] = [Math.floor(x), Math.floor(y)]
    const [s, t] = [smoothstep(0, 1, x - i), smoothstep(0, 1, y - j)]
    const cell = (a: number, b: number) => cells[(b & 63) * grid + (a & 63)]
    return (cell(i, j) * (1 - s) + cell(i + 1, j) * s) * (1 - t) + (cell(i, j + 1) * (1 - s) + cell(i + 1, j + 1) * s) * t
  }
  return (x: number, y: number, octaves: number) => {
    let [sum, power, scale] = [0, 0.5, 1]
    for (let k = 0; k < octaves; k += 1) {
      sum += (at(x * scale + k * 17.3, y * scale + k * 9.1) - 0.5) * power
      power *= 0.5
      scale *= 2.03
    }
    return sum
  }
}

/** Порядок точек от низких к высоким, без сравнений: раскладка по полкам. */
function ranked(height: Float32Array, order: Uint32Array, shelves: Uint32Array) {
  let [low, high] = [Infinity, -Infinity]
  for (const value of height) {
    if (value < low) low = value
    if (value > high) high = value
  }
  const step = (shelves.length - 2) / (high - low || 1)
  shelves.fill(0)
  for (const value of height) shelves[Math.floor((value - low) * step) + 1] += 1
  for (let i = 1; i < shelves.length; i += 1) shelves[i] += shelves[i - 1]
  for (let i = 0; i < height.length; i += 1) order[shelves[Math.floor((height[i] - low) * step)]++] = i
}

/** Подъём породы и размыв реками: вода стекает по самому крутому склону и врезает долины, между ними остаются гребни. */
function carve(height: Float32Array, uplift: Float32Array, size: number, rounds: number, bite: number): Float32Array<ArrayBuffer> {
  const cell = (SPAN * 2) / size
  const count = size * size
  const receiver = new Uint32Array(count)
  const reach = new Float32Array(count)
  const area = new Float32Array(count)
  const order = new Uint32Array(count)
  const shelves = new Uint32Array(1 << 15)
  const steps = [-1, 1, -size, size, -size - 1, -size + 1, size - 1, size + 1]
  for (let round = 0; round < rounds; round += 1) {
    for (let y = 1; y < size - 1; y += 1) {
      for (let x = 1; x < size - 1; x += 1) {
        const i = y * size + x
        let [best, to, far] = [0, i, cell]
        for (let k = 0; k < 8; k += 1) {
          const length = k < 4 ? cell : cell * Math.SQRT2
          const slope = (height[i] - height[i + steps[k]]) / length
          if (slope > best) [best, to, far] = [slope, i + steps[k], length]
        }
        receiver[i] = to
        reach[i] = far
      }
    }
    for (let k = 0; k < size; k += 1) for (const i of [k, count - 1 - k, k * size, k * size + size - 1]) receiver[i] = i
    ranked(height, order, shelves)
    area.fill(cell * cell)
    for (let k = count - 1; k >= 0; k -= 1) if (receiver[order[k]] !== order[k]) area[receiver[order[k]]] += area[order[k]]
    for (const i of order) {
      const to = receiver[i]
      const raised = height[i] + uplift[i]
      if (to === i) {
        height[i] = raised
        continue
      }
      const cut = (bite * Math.sqrt(area[i])) / reach[i]
      height[i] = (raised + cut * height[to]) / (1 + cut)
    }
    // Осыпание: острые, как иглы, гребни оседают к соседям.
    for (let y = 1; y < size - 1; y += 1) {
      for (let x = 1; x < size - 1; x += 1) {
        const i = y * size + x
        const around = (height[i - 1] + height[i + 1] + height[i - size] + height[i + size]) / 4
        height[i] += (around - height[i]) * 0.06
      }
    }
  }
  return area
}

const doubled = (from: Float32Array, size: number): Float32Array<ArrayBuffer> => {
  const next = size * 2
  const to = new Float32Array(next * next)
  for (let y = 0; y < next; y += 1) {
    const v = Math.min(size - 1.001, Math.max(0, (y + 0.5) / 2 - 0.5))
    const j = Math.floor(v)
    for (let x = 0; x < next; x += 1) {
      const u = Math.min(size - 1.001, Math.max(0, (x + 0.5) / 2 - 0.5))
      const i = Math.floor(u)
      const [s, t] = [u - i, v - j]
      const at = j * size + i
      to[y * next + x] = (from[at] * (1 - s) + from[at + 1] * s) * (1 - t) + (from[at + size] * (1 - s) + from[at + size + 1] * s) * t
    }
  }
  return to
}

/** Горный массив: главная вершина и отроги, склоны размыты водой. */
export function massif(seed: number): Massif {
  const noise = ground(seed)
  const rand = mulberry32(seed)
  const spin = rand() * Math.PI * 2
  const spurs = [0, 1, 2, 3].map((i) => {
    const angle = spin + i * 1.75 + (rand() - 0.5) * 0.7
    const out = [0.42, 0.6, 0.5, 0.66][i]
    return { x: Math.cos(angle) * out, z: Math.sin(angle) * out, height: [0.7, 0.42, 0.55, 0.34][i], reach: [0.6, 0.42, 0.5, 0.36][i] }
  })
  const summits = [{ x: 0, z: 0, height: 1, reach: 0.84 }, ...spurs]
  const outline = (size: number) => {
    const shape = new Float32Array(size * size)
    for (let j = 0; j < size; j += 1) {
      for (let i = 0; i < size; i += 1) {
        const [x, z] = [((i + 0.5) / size) * 2 * SPAN - SPAN, ((j + 0.5) / size) * 2 * SPAN - SPAN]
        const [bx, bz] = [x + noise(x * 1.7 + 31, z * 1.7, 4) * 0.8, z + noise(x * 1.7, z * 1.7 + 57, 4) * 0.8]
        let best = 0
        for (const summit of summits) best = Math.max(best, summit.height * Math.max(0, 1 - Math.hypot(bx - summit.x, bz - summit.z) / summit.reach) ** 1.1)
        // Гребень от главной вершины к каждому отрогу.
        for (const { x: sx, z: sz, height } of spurs) {
          const t = Math.min(1, Math.max(0, (bx * sx + bz * sz) / (sx * sx + sz * sz)))
          best = Math.max(best, (1 - t * (1 - height)) * Math.max(0, 1 - Math.hypot(bx - sx * t, bz - sz * t) / 0.4) * 0.82)
        }
        shape[j * size + i] = best
      }
    }
    return shape
  }
  // От крупных долин к мелким промоинам: каждый проход вдвое подробнее.
  let size = 64
  let base = outline(size)
  let height = Float32Array.from(base, (value, i) => value * 0.3 + noise((i % 64) * 0.3, Math.floor(i / 64) * 0.3, 3) * 0.12)
  let area = carve(height, base.map((value) => value * 0.05), size, 36, 0.13)
  for (const [rounds, bite, rough] of [[9, 0.1, 0.05], [4, 0.07, 0.028]]) {
    height = doubled(height, size)
    base = doubled(base, size)
    size *= 2
    const across = size
    for (let i = 0; i < height.length; i += 1) height[i] += noise((i % across) * 0.31 + size, Math.floor(i / across) * 0.31, 3) * rough * Math.min(1, height[i] * 3)
    area = carve(height, base.map((value) => value * 0.04), size, rounds, bite)
  }
  let top = 0
  for (const value of height) top = Math.max(top, value)
  for (let j = 0; j < size; j += 1) {
    for (let i = 0; i < size; i += 1) {
      const at = j * size + i
      const far = Math.hypot(((i + 0.5) / size) * 2 - 1, ((j + 0.5) / size) * 2 - 1)
      // Подошва уходит под луг, края участка не видны.
      height[at] = Math.max(0, height[at] / top) ** 0.86 * 0.94 - 0.05 - smoothstep(0.72, 0.98, far) * 0.3
    }
  }
  return { height, map: charted(height, area) }
}

const byte = (value: number) => Math.round(Math.min(1, Math.max(0, value)) * 255)

function charted(height: Float32Array, area: Float32Array): Uint8Array<ArrayBuffer> {
  const cell = (SPAN * 2) / RELIEF
  const map = new Uint8Array(RELIEF * RELIEF * 4)
  const wide = blurred(blurred(height, 5), 5)
  const near = blurred(height, 2)
  for (let j = 0; j < RELIEF; j += 1) {
    for (let i = 0; i < RELIEF; i += 1) {
      const at = j * RELIEF + i
      const [left, right] = [Math.max(0, i - 1), Math.min(RELIEF - 1, i + 1)]
      const [above, below] = [Math.max(0, j - 1), Math.min(RELIEF - 1, j + 1)]
      const dx = (height[j * RELIEF + right] - height[j * RELIEF + left]) / ((right - left) * cell)
      const dz = (height[below * RELIEF + i] - height[above * RELIEF + i]) / ((below - above) * cell)
      const size = Math.hypot(dx, 1, dz)
      map[at * 4] = byte(0.5 - (dx / size) * 0.5)
      map[at * 4 + 1] = byte(0.5 - (dz / size) * 0.5)
      map[at * 4 + 2] = byte(smoothstep(4, 9.5, Math.log2(area[at] / cell ** 2 + 1)))
      map[at * 4 + 3] = byte(0.55 + (height[at] - wide[at]) * 5 + (height[at] - near[at]) * 9)
    }
  }
  return map
}

/** Размытие квадратом, отдельно по строкам и столбцам. */
function blurred(field: Float32Array, radius: number): Float32Array<ArrayBuffer> {
  const pass = (from: Float32Array, step: number, line: number) => {
    const to = new Float32Array(from.length)
    for (let row = 0; row < RELIEF; row += 1) {
      const at = (k: number) => from[row * line + Math.min(RELIEF - 1, Math.max(0, k)) * step]
      let sum = 0
      for (let k = -radius; k <= radius; k += 1) sum += at(k)
      for (let k = 0; k < RELIEF; k += 1) {
        to[row * line + k * step] = sum / (radius * 2 + 1)
        sum += at(k + radius + 1) - at(k - radius)
      }
    }
    return to
  }
  return pass(pass(field, 1, RELIEF), RELIEF, 1)
}
