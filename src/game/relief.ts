import { mulberry32 } from './math.ts'

/** Картинка числами, строка за строкой. Все рисунки повторяются без шва. */
export type Field = Float32Array

export const draw = (size: number, value: (at: number, x: number, y: number) => number): Field => {
  const field = new Float32Array(size * size)
  for (let y = 0, at = 0; y < size; y += 1) for (let x = 0; x < size; x += 1, at += 1) field[at] = value(at, x, y)
  return field
}

/** Гладкий шум. Клетки могут быть вытянутыми. */
export function noise(size: number, across: number, along: number, seed: number): Field {
  const random = mulberry32(seed)
  const cells = Float32Array.from({ length: across * along }, () => random())
  const ease = (t: number) => t * t * (3 - 2 * t)
  const rail = (cellsCount: number) => Array.from({ length: size }, (_, i) => ((i + 0.5) / size) * cellsCount)
  const [columns, rows] = [rail(across), rail(along)]
  return draw(size, (_, x, y) => {
    const i = Math.floor(columns[x])
    const j = Math.floor(rows[y])
    const s = ease(columns[x] - i)
    const t = ease(rows[y] - j)
    const right = (i + 1) % across
    const low = j * across
    const high = ((j + 1) % along) * across
    return (cells[low + i] * (1 - s) + cells[low + right] * s) * (1 - t) + (cells[high + i] * (1 - s) + cells[high + right] * s) * t
  })
}

/** Расстояния до двух ближайших камешков россыпи: из них получаются зерно, трещины и сколы. */
export function pebbles(size: number, count: number, seed: number): { first: Field; second: Field; owner: Field } {
  const random = mulberry32(seed)
  const seeds = Float32Array.from({ length: count * count * 2 }, () => random())
  const [first, second, owner] = [new Float32Array(size * size), new Float32Array(size * size), new Float32Array(size * size)]
  for (let py = 0, spot = 0; py < size; py += 1) {
    const y = ((py + 0.5) / size) * count
    const row = Math.floor(y)
    for (let px = 0; px < size; px += 1, spot += 1) {
      const x = ((px + 0.5) / size) * count
      const column = Math.floor(x)
      let near = 9
      let next = 9
      for (let j = row - 1; j <= row + 1; j += 1) {
        for (let i = column - 1; i <= column + 1; i += 1) {
          const at = (((j + count) % count) * count + ((i + count) % count)) * 2
          const dx = i + seeds[at] - x
          const dy = j + seeds[at + 1] - y
          const gap = dx * dx + dy * dy
          if (gap < near) {
            next = near
            near = gap
            owner[spot] = at / 2
          } else if (gap < next) next = gap
        }
      }
      first[spot] = Math.sqrt(near)
      second[spot] = Math.sqrt(next)
    }
  }
  return { first, second, owner }
}

const byte = (value: number) => (value <= 0 ? 0 : value >= 1 ? 255 : Math.round(value * 255))

/** Рельеф для шейдера: в красном и зелёном наклон поверхности, в синем тон, в прозрачности — углубления (или ничего). */
export function packed(size: number, heights: Field, tones: Field, slope: number, hollows?: Field, data = new Uint8Array(size * size * 4), offset = 0): Uint8Array<ArrayBuffer> {
  for (let y = 0, at = 0; y < size; y += 1) {
    const [above, below] = [((y + size - 1) % size) * size, ((y + 1) % size) * size]
    const line = y * size
    for (let x = 0; x < size; x += 1, at += 1) {
      const to = offset + at * 4
      data[to] = byte(0.5 + (heights[line + ((x + 1) % size)] - heights[line + ((x + size - 1) % size)]) * slope)
      data[to + 1] = byte(0.5 + (heights[below + x] - heights[above + x]) * slope)
      data[to + 2] = byte(tones[at])
      data[to + 3] = hollows ? byte(hollows[at]) : 255
    }
  }
  return data as Uint8Array<ArrayBuffer>
}

/** Наклоняет нормаль по высоте, которая меняется на экране. Работает и на сетке со скелетом. */
export const RELIEF_GLSL = `
vec3 leaned(vec3 n, vec2 rise) {
  vec3 px = dFdx(-vViewPosition);
  vec3 py = dFdy(-vViewPosition);
  vec3 r1 = cross(py, n);
  vec3 r2 = cross(n, px);
  float area = dot(px, r1);
  if (abs(area) < 1e-12) return n;
  vec3 bent = n - (rise.x * r1 + rise.y * r2) / area;
  float size = length(bent);
  // Одна испорченная точка через свечение гасит весь кадр, поэтому сомнительный наклон отбрасывается.
  return size > 1e-4 && size < 1e4 ? bent / size : n;
}`
