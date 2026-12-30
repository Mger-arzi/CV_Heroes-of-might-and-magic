import { mulberry32, smoothstep } from '../math.ts'
import { draw, noise, packed, pebbles, type Field } from '../relief.ts'

export const SIZE = 512
/** Сколько метров занимает один рисунок. Порядок как в `Skin`. */
export const REACH = [1.28, 2.56, 1.28, 1.6, 1.28, 1.28, 2.56, 1.28, 4, 1, 0.9, 0.32]

interface Sketch {
  /** Высота в метрах. */
  height: Field
  tone: Field
  hollow?: Field
}

const wrap = (value: number, size = SIZE) => ((value % size) + size) % size
const fbm = (cells: [number, number][], seed: number) => cells.map(([across, along], i) => noise(SIZE, across, along, seed + i))

/** Ряд кусков разной длины: для каждого столбца — номер куска и расстояние до его края. */
function course(rand: () => number, low: number, high: number) {
  const edges = [0]
  while (edges[edges.length - 1] < SIZE - high) edges.push(Math.round(edges[edges.length - 1] + low + rand() * (high - low)))
  const shift = Math.floor(rand() * SIZE)
  const owner = new Uint8Array(SIZE)
  const gap = new Float32Array(SIZE)
  for (let x = 0; x < SIZE; x += 1) {
    let k = edges.length - 1
    while (edges[k] > x) k -= 1
    const right = edges[k + 1] ?? SIZE
    owner[wrap(x + shift)] = k
    gap[wrap(x + shift)] = Math.min(x - edges[k] + 0.5, right - x - 0.5)
  }
  return { owner, gap, tone: edges.map(() => rand()) }
}

/** Кладка: ряды тёсаных камней разной ширины, мягкие края, раствор в швах. */
function masonry(): Sketch {
  const rand = mulberry32(301)
  const rows = Array.from({ length: 8 }, () => course(rand, 52, 122))
  const [bendX, bendY, rough, fine] = fbm([[34, 34], [30, 30], [40, 40], [150, 150]], 310)
  const hollow = new Float32Array(SIZE * SIZE)
  const tone = new Float32Array(SIZE * SIZE)
  const height = draw(SIZE, (at, x, y) => {
    const yy = wrap(y + (bendY[at] - 0.5) * 6)
    const line = rows[Math.floor(yy / 64)]
    const column = Math.floor(wrap(x + (bendX[at] - 0.5) * 6))
    const inRow = Math.min(yy % 64, 64 - (yy % 64))
    const inBlock = line.gap[column]
    const gap = inRow < 9 && inBlock < 9 ? 9 - Math.hypot(9 - inRow, 9 - inBlock) : Math.min(inRow, inBlock)
    const own = line.tone[line.owner[column]]
    const face = smoothstep(1.5, 10, gap)
    hollow[at] = 1 - smoothstep(1, 4.5, gap)
    tone[at] = 0.16 + own * 0.5 + rough[at] * 0.2 + fine[at] * 0.14
    return face * (0.02 + own * 0.006) + (rough[at] * 0.007 + fine[at] * 0.0025) * (0.4 + face)
  })
  return { height, tone, hollow }
}

/** Тёсаный камень без швов: следы зубила и мелкие выбоины. */
function dressed(): Sketch {
  const [broad, rough, fine] = fbm([[9, 9], [36, 36], [170, 170]], 330)
  const { first, owner } = pebbles(SIZE, 24, 331)
  const pit = draw(SIZE, (at) => (owner[at] % 5 === 0 ? 1 - smoothstep(0.08, 0.24 + (owner[at] % 7) * 0.02, first[at]) : 0))
  const stroke = noise(SIZE, 16, 128, 334)
  return {
    height: draw(SIZE, (at, x, y) => rough[at] * 0.004 + fine[at] * 0.0014 + stroke[Math.floor(wrap(y + x)) * SIZE + x] * 0.0018 - pit[at] * 0.005),
    tone: draw(SIZE, (at) => 0.2 + broad[at] * 0.34 + rough[at] * 0.2 + fine[at] * 0.16),
    hollow: draw(SIZE, (at) => pit[at] * 0.8),
  }
}

/** Черепица «рыбья чешуя»: нижний край каждой закруглён и лежит поверх нижнего ряда. */
function tiles(): Sketch {
  const rand = mulberry32(341)
  const tones = Float32Array.from({ length: 64 }, () => rand())
  const [warp, grime, fine] = fbm([[20, 20], [10, 24], [140, 60]], 342)
  const hollow = new Float32Array(SIZE * SIZE)
  const tone = new Float32Array(SIZE * SIZE)
  const height = draw(SIZE, (at, x, y) => {
    let row = Math.floor(y / 64)
    let t = (y % 64) / 64
    const place = (line: number) => {
      const along = wrap(x + (line % 2 ? 32 : 0) + (warp[at] - 0.5) * 3)
      return { column: Math.floor(along / 64), across: (along % 64) / 64 }
    }
    let { column, across } = place(row)
    const edge = 0.32 * (2 * across - 1) ** 2 + 0.02
    let shade = 0
    if (t < edge) {
      // Под краем виден нижний ряд, на нём тень.
      shade = 1 - smoothstep(0, 0.26, edge - t)
      row = wrap(row - 1, 8)
      t += 1
      ;({ column, across } = place(row))
    }
    const side = Math.min(across, 1 - across) * 64
    const gap = t < 1 ? 1 - smoothstep(0.6, 3, side) : 0
    hollow[at] = Math.max(shade * 0.9, gap * 0.8)
    tone[at] = 0.1 + tones[row * 8 + column] * 0.6 + grime[at] * 0.2 + fine[at] * 0.12
    return 0.03 * (1 - Math.min(t, 1.25) * 0.72) - gap * 0.006 + (1 - (2 * across - 1) ** 2) * 0.005 + fine[at] * 0.0014
  })
  return { height, tone, hollow }
}

/** Рисунок древесины: волокна вдоль строки, редкие сучки. */
function grain(seed: number) {
  const [bend, wide, thin, crack] = fbm([[5, 4], [3, 44], [5, 190], [4, 80]], seed)
  const { first, owner } = pebbles(SIZE, 4, seed + 9)
  const at = (x: number, y: number) => {
    const spot = y * SIZE + x
    const knot = owner[spot] % 3 === 0 ? Math.exp(-((first[spot] / 0.16) ** 2)) : 0
    const from = Math.floor(wrap(y + (bend[spot] - 0.5) * 40 + knot * 16)) * SIZE + x
    const vein = wide[from] * 0.55 + thin[from] * 0.45
    return { vein, knot, split: smoothstep(0.72, 0.9, crack[from]) }
  }
  return at
}

function wood(): Sketch {
  const fibre = grain(351)
  const hollow = new Float32Array(SIZE * SIZE)
  const tone = new Float32Array(SIZE * SIZE)
  const height = draw(SIZE, (at, x, y) => {
    const { vein, knot, split } = fibre(x, y)
    hollow[at] = Math.max(split * 0.8, knot * 0.7)
    tone[at] = 0.12 + vein * 0.72 - knot * 0.25
    return vein * 0.006 - split * 0.004
  })
  return { height, tone, hollow }
}

/** Доски вдоль строки: щели, стыки и шляпки гвоздей. */
function planks(): Sketch {
  const rand = mulberry32(361)
  const fibre = grain(362)
  const boards = Array.from({ length: 8 }, () => ({ ...course(rand, 200, 312), shift: Math.floor(rand() * SIZE) }))
  const hollow = new Float32Array(SIZE * SIZE)
  const tone = new Float32Array(SIZE * SIZE)
  const height = draw(SIZE, (at, x, y) => {
    const board = boards[Math.floor(y / 64)]
    const line = y % 64
    const { vein, knot, split } = fibre(wrap(x + board.shift), wrap(y + board.shift))
    const gap = Math.min(line + 0.5, 63.5 - line, board.gap[x])
    const nail = Math.hypot(board.gap[x] - 12, Math.min(Math.abs(line - 14), Math.abs(line - 50)))
    const pin = 1 - smoothstep(2.2, 3.6, nail)
    hollow[at] = Math.max(1 - smoothstep(0.8, 3.4, gap), split * 0.6, knot * 0.5, pin * 0.75)
    tone[at] = 0.06 + board.tone[board.owner[x]] * 0.4 + vein * 0.5
    return smoothstep(0.5, 7, gap) * 0.01 + vein * 0.004 - split * 0.003 + pin * 0.003
  })
  return { height, tone, hollow }
}

/** Штукатурка: следы мастерка и редкие трещины. */
function plaster(): Sketch {
  const [broad, trowel, rough, fine] = fbm([[5, 5], [14, 22], [56, 56], [180, 180]], 371)
  const { first, second } = pebbles(SIZE, 5, 372)
  const crack = draw(SIZE, (at) => (1 - smoothstep(0.004, 0.03, second[at] - first[at] + (rough[at] - 0.5) * 0.02)) * smoothstep(0.5, 0.72, broad[at]))
  return {
    height: draw(SIZE, (at) => trowel[at] * 0.012 + rough[at] * 0.005 + fine[at] * 0.0018 - crack[at] * 0.006),
    tone: draw(SIZE, (at) => 0.16 + broad[at] * 0.4 + trowel[at] * 0.2 + fine[at] * 0.14),
    hollow: draw(SIZE, (at) => crack[at] * 0.8),
  }
}

/** Солома: стебли вниз по скату, срезы рядами. */
function thatch(): Sketch {
  const [bend, stalk, thin, patch] = fbm([[8, 6], [150, 7], [256, 5], [9, 9]], 381)
  const hollow = new Float32Array(SIZE * SIZE)
  const tone = new Float32Array(SIZE * SIZE)
  const height = draw(SIZE, (at, x, y) => {
    const from = y * SIZE + Math.floor(wrap(x + (bend[at] - 0.5) * 26))
    const straw = stalk[from] * 0.6 + thin[from] * 0.4
    const layer = ((y + straw * 26 + patch[at] * 20) % 128) / 128
    hollow[at] = Math.max(1 - smoothstep(0, 0.12, 1 - layer), smoothstep(0.62, 0.85, 1 - straw)) * 0.85
    tone[at] = 0.12 + straw * 0.62 + patch[at] * 0.16
    return straw * 0.014 + (1 - layer) * 0.03
  })
  return { height, tone, hollow }
}

/** Сколы: поверхность собрана из наклонных площадок, стыки прямые и острые. */
function facets(count: number, seed: number, warp: Field, power: number): { height: Field; owner: Field } {
  const rand = mulberry32(seed)
  const cells = Float32Array.from({ length: count * count * 5 }, () => rand())
  const owner = new Float32Array(SIZE * SIZE)
  const height = draw(SIZE, (at, x, y) => {
    const u = ((x + (warp[at] - 0.5) * power) / SIZE) * count + count
    const v = ((y + (warp[(at + 7919) % warp.length] - 0.5) * power) / SIZE) * count + count
    const [i, j] = [Math.floor(u), Math.floor(v)]
    let best = -9
    for (let row = j - 1; row <= j + 1; row += 1) {
      for (let column = i - 1; column <= i + 1; column += 1) {
        const k = ((row % count) * count + (column % count)) * 5
        const dx = u - column - 0.15 - cells[k] * 0.7
        const dy = v - row - 0.15 - cells[k + 1] * 0.7
        const level = cells[k + 2] * 0.3 + dx * (cells[k + 3] - 0.5) * 0.9 + dy * (cells[k + 4] - 0.5) * 0.9 - (dx * dx + dy * dy) * 0.55
        if (level > best) {
          best = level
          owner[at] = cells[k + 2]
        }
      }
    }
    return -best / count
  })
  return { height, owner }
}

/** Скала: крупные сколы, на них мелкие, между ними редкие трещины. */
function rock(): Sketch {
  const [warp, broad, rough, fine] = fbm([[9, 9], [6, 6], [60, 60], [170, 170]], 391)
  const layers = [facets(5, 401, warp, 16), facets(12, 402, warp, 12), facets(29, 403, warp, 8)]
  const height = draw(SIZE, (at) => layers[0].height[at] * 1.5 + layers[1].height[at] * 1.3 + layers[2].height[at] * 1.1 + rough[at] * 0.012 + fine[at] * 0.005)
  const around = [2, 5].map((step) => draw(SIZE, (_, x, y) => {
    let sum = 0
    for (const [dx, dy] of [[step, 0], [-step, 0], [0, step], [0, -step]]) sum += height[wrap(y + dy) * SIZE + wrap(x + dx)]
    return sum / 4
  }))
  // Чем ниже точка своих соседей, тем темнее: видны стыки сколов.
  const pit = draw(SIZE, (at) => (around[0][at] - height[at]) * 130 + (around[1][at] - height[at]) * 46)
  return {
    height,
    hollow: draw(SIZE, (at) => smoothstep(0.12, 0.9, pit[at])),
    tone: draw(SIZE, (at) => 0.3 + layers[0].owner[at] * 0.16 + layers[1].owner[at] * 0.16 + broad[at] * 0.16 + fine[at] * 0.14 - Math.max(-0.2, Math.min(0.25, pit[at] * 0.4))),
  }
}

/** Кора: глубокие продольные борозды. */
function bark(): Sketch {
  const [bend, broad, ridge, fine] = fbm([[6, 5], [13, 3], [26, 6], [90, 40]], 411)
  const hollow = new Float32Array(SIZE * SIZE)
  const tone = new Float32Array(SIZE * SIZE)
  const height = draw(SIZE, (at, x, y) => {
    const from = y * SIZE + Math.floor(wrap(x + (bend[at] - 0.5) * 60))
    const plate = (1 - Math.abs(broad[from] * 2 - 1)) * 0.55 + (1 - Math.abs(ridge[from] * 2 - 1)) * 0.45
    hollow[at] = 1 - smoothstep(0.3, 0.62, plate)
    tone[at] = 0.1 + plate * 0.6 + fine[at] * 0.22
    return plate * 0.034 + fine[at] * 0.005
  })
  return { height, tone, hollow }
}

/** Стриженая зелень: мелкие листья внахлёст. */
function hedge(): Sketch {
  const warp = noise(SIZE, 12, 12, 431)
  const layers = [facets(15, 432, warp, 14), facets(24, 433, warp, 10)]
  const patch = noise(SIZE, 6, 6, 434)
  const height = draw(SIZE, (at) => -Math.min(layers[0].height[at], layers[1].height[at] - 0.004) * 1.1)
  const level = draw(SIZE, (at) => Math.min(1, Math.max(0, (height[at] - 0.004) / 0.022)))
  return {
    height,
    hollow: draw(SIZE, (at) => 1 - smoothstep(0.05, 0.5, level[at])),
    tone: draw(SIZE, (at) => 0.16 + level[at] * 0.44 + layers[0].owner[at] * 0.2 + patch[at] * 0.16),
  }
}

/** Домотканая материя: нити крест-накрест и мягкие помятости. */
function cloth(): Sketch {
  const [folds, uneven, fluff] = fbm([[6, 6], [48, 48], [170, 170]], 441)
  const hollow = new Float32Array(SIZE * SIZE)
  const tone = new Float32Array(SIZE * SIZE)
  const height = draw(SIZE, (at, x, y) => {
    const [u, v] = [x / 6.4, y / 6.4]
    const over = (Math.floor(u) + Math.floor(v)) % 2
    const thread = over ? Math.sin((u % 1) * Math.PI) * (0.6 + 0.4 * Math.sin((v % 1) * Math.PI)) : Math.sin((v % 1) * Math.PI) * (0.6 + 0.4 * Math.sin((u % 1) * Math.PI))
    hollow[at] = 1 - smoothstep(0.08, 0.5, thread)
    tone[at] = 0.12 + thread * 0.24 + uneven[at] * 0.26 + fluff[at] * 0.16
    return thread * 0.0011 + folds[at] * 0.012
  })
  return { height, tone, hollow }
}

/** Ровная поверхность с едва заметной неровностью: краска, ткань, кожа. */
function plain(): Sketch {
  const [broad, fine] = fbm([[7, 7], [110, 110]], 421)
  return { height: draw(SIZE, (at) => fine[at] * 0.0012), tone: draw(SIZE, (at) => 0.2 + broad[at] * 0.4 + fine[at] * 0.2) }
}

/** Рисует все поверхности слоями друг за другом. Порядок как в `Skin`. */
export function paintSkins(): Uint8Array<ArrayBuffer> {
  const layers = [plain, masonry, dressed, tiles, wood, planks, plaster, thatch, rock, bark, hedge, cloth]
  const data = new Uint8Array(SIZE * SIZE * 4 * layers.length)
  layers.forEach((sketch, i) => {
    const { height, tone, hollow } = sketch()
    packed(SIZE, height, tone, SIZE / (4 * REACH[i]), hollow ?? new Float32Array(SIZE * SIZE), data, i * SIZE * SIZE * 4)
  })
  return data
}
