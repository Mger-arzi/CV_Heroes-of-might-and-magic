import { CanvasTexture, DataTexture, LinearFilter, LinearMipmapLinearFilter, RepeatWrapping, RGBAFormat, SRGBColorSpace } from 'three'
import { mulberry32, smoothstep } from '../math.ts'

/** Гладкий бесшовный шум на решётке: значения 0…1 для координат 0…1. */
export function lattice(cells: number, seed: number) {
  const rand = mulberry32(seed)
  const values = Array.from({ length: cells * cells }, () => rand())
  return (u: number, v: number) => {
    const x = u * cells
    const y = v * cells
    const x0 = Math.floor(x)
    const y0 = Math.floor(y)
    const fx = smoothstep(0, 1, x - x0)
    const fy = smoothstep(0, 1, y - y0)
    const at = (cx: number, cy: number) => values[(cy % cells) * cells + (cx % cells)]
    const top = at(x0, y0) * (1 - fx) + at(x0 + 1, y0) * fx
    const bottom = at(x0, y0 + 1) * (1 - fx) + at(x0 + 1, y0 + 1) * fx
    return top * (1 - fy) + bottom * fy
  }
}

/** Бесшовный шум: крупный, средний и мелкий рисунок в каналах R, G, B. */
export function createNoise(): DataTexture {
  const size = 256
  const data = new Uint8Array(size * size * 4)
  const layers = [
    [lattice(8, 1), lattice(16, 2), lattice(32, 3)],
    [lattice(24, 4), lattice(48, 5), lattice(96, 6)],
    [lattice(64, 7), lattice(128, 8), lattice(256, 9)],
  ]
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const index = (y * size + x) * 4
      layers.forEach(([a, b, c], channel) => {
        const u = x / size
        const v = y / size
        data[index + channel] = (a(u, v) * 0.55 + b(u, v) * 0.3 + c(u, v) * 0.15) * 255
      })
      data[index + 3] = 255
    }
  }
  const texture = new DataTexture(data, size, size, RGBAFormat)
  texture.wrapS = RepeatWrapping
  texture.wrapT = RepeatWrapping
  texture.magFilter = LinearFilter
  texture.minFilter = LinearMipmapLinearFilter
  texture.generateMipmaps = true
  texture.needsUpdate = true
  return texture
}

/** Булыжная мостовая: камни разной формы, светлые сверху и тёмные в швах. */
export function createCobbles(): CanvasTexture {
  const size = 512
  const cells = 9
  const rand = mulberry32(77)
  const stones = Array.from({ length: cells * cells }, () => ({ x: 0.2 + rand() * 0.6, y: 0.2 + rand() * 0.6, tone: rand(), warm: rand() }))
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext('2d') as CanvasRenderingContext2D
  const image = ctx.createImageData(size, size)
  for (let py = 0; py < size; py += 1) {
    for (let px = 0; px < size; px += 1) {
      const u = (px / size) * cells
      const v = (py / size) * cells
      const cx = Math.floor(u)
      const cy = Math.floor(v)
      let first = 9
      let second = 9
      let tone = 0
      let warm = 0
      let lightX = 0
      for (let oy = -1; oy <= 1; oy += 1) {
        for (let ox = -1; ox <= 1; ox += 1) {
          const stone = stones[((cy + oy + cells) % cells) * cells + ((cx + ox + cells) % cells)]
          const dx = cx + ox + stone.x - u
          const dy = cy + oy + stone.y - v
          const dist = Math.hypot(dx, dy)
          if (dist < first) {
            second = first
            first = dist
            tone = stone.tone
            warm = stone.warm
            lightX = dx + dy
          } else if (dist < second) second = dist
        }
      }
      const body = smoothstep(0.03, 0.2, second - first)
      const shade = (0.36 + body * (0.42 + tone * 0.2)) * (1 + lightX * 0.16 * body)
      const index = (py * size + px) * 4
      image.data[index] = 255 * shade * (0.99 + warm * 0.05)
      image.data[index + 1] = 255 * shade * 0.99
      image.data[index + 2] = 255 * shade * (1.02 - warm * 0.08)
      image.data[index + 3] = 255
    }
  }
  ctx.putImageData(image, 0, 0)
  const texture = new CanvasTexture(canvas)
  texture.wrapS = RepeatWrapping
  texture.wrapT = RepeatWrapping
  texture.colorSpace = SRGBColorSpace
  texture.anisotropy = 8
  return texture
}
