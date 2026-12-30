import { DataTexture, LinearFilter, LinearMipmapLinearFilter, SRGBColorSpace } from 'three'
import { mulberry32, once } from '../math.ts'

export const TILE = 512
/** Места рисунков на листе: облиственная веточка дуба, мелкая листва, еловая лапа, пучок сосновой хвои. */
export const Leaf = { broad: [0, 0], small: [1, 0], fir: [0, 1], pine: [1, 1] } as const
export type LeafKind = keyof typeof Leaf

type Pen = CanvasRenderingContext2D

/**
 * Рисунок веток. Цвет почти серый: зелёным его делает краска дерева. Прозрачность хранится отдельно,
 * поэтому по краям листьев нет тёмной каймы.
 */
export const leafAtlas = once((): DataTexture => {
  const size = TILE * 2
  const sheet = () => {
    const canvas = document.createElement('canvas')
    canvas.width = size
    canvas.height = size
    return canvas.getContext('2d', { willReadFrequently: true }) as Pen
  }
  const [color, mask] = [sheet(), sheet()]
  color.fillStyle = '#9c9c94'
  color.fillRect(0, 0, size, size)
  const rand = mulberry32(904)

  /** Рисует одно и то же в цвет и в маску. */
  const both = (x: number, y: number, turn: number, scale: number, work: (pen: Pen, flat: boolean) => void) => {
    for (const pen of [color, mask]) {
      pen.save()
      pen.translate(x, y)
      pen.rotate(turn)
      pen.scale(scale, scale)
      work(pen, pen === mask)
      pen.restore()
    }
  }
  const shade = (value: number) => {
    const warm = (rand() - 0.5) * 26
    return `rgb(${Math.round(value + warm)}, ${Math.round(value + 4)}, ${Math.round(value - 14 - warm)})`
  }
  /** Листок длиной в единицу: край волной у дуба, ровный у берёзы. */
  const blade = (x: number, y: number, turn: number, length: number, lobes: number, value: number) => {
    const [light, dark, vein] = [shade(value), shade(value * 0.74), shade(Math.min(250, value * 1.22))]
    both(x, y, turn, length, (pen, flat) => {
      const wide = lobes ? 0.3 : 0.27
      const steps = 26
      const edge = (side: number, from: number, to: number) => {
        for (let k = 0; k <= steps; k += 1) {
          const t = from + ((to - from) * k) / steps
          const swell = Math.sin(Math.PI * t ** (lobes ? 1.25 : 0.85)) * wide * (lobes ? 0.78 + 0.32 * Math.cos(t * lobes * Math.PI * 2) : 1)
          pen.lineTo(t, side * swell)
        }
      }
      for (const side of [-1, 1]) {
        pen.beginPath()
        pen.moveTo(0, 0)
        edge(side, 0, 1)
        pen.closePath()
        pen.fillStyle = flat ? '#fff' : side > 0 ? light : dark
        pen.fill()
        // Без этой линии между половинками листа остаётся щель.
        pen.strokeStyle = pen.fillStyle
        pen.lineWidth = 0.02
        pen.stroke()
      }
      if (flat) return
      pen.strokeStyle = vein
      pen.lineWidth = 0.028
      pen.beginPath()
      pen.moveTo(0, 0)
      pen.lineTo(0.94, 0)
      for (const t of [0.22, 0.42, 0.62]) for (const side of [-1, 1]) {
        pen.moveTo(t, 0)
        pen.lineTo(t + 0.16, side * wide * 0.62)
      }
      pen.stroke()
    })
  }
  const middle = (kind: LeafKind) => [(Leaf[kind][0] + 0.5) * TILE, (Leaf[kind][1] + 0.5) * TILE]

  /** Розетка листьев: снизу тёмные наружные, сверху светлые у середины. */
  const rosette = (kind: LeafKind, rings: [number, number, number][], lobes: number) => {
    const [cx, cy] = middle(kind)
    rings.forEach(([count, out, length], ring) => {
      for (let i = 0; i < count; i += 1) {
        const angle = ((i + ring * 0.5 + (rand() - 0.5) * 0.7) / count) * Math.PI * 2
        const far = out * TILE * (0.86 + rand() * 0.28)
        const value = 104 + (ring / rings.length) * 78 + rand() * 42
        blade(cx + Math.cos(angle) * far, cy + Math.sin(angle) * far, angle + (rand() - 0.5) * 0.9, length * TILE * (0.84 + rand() * 0.3), lobes, value)
      }
    })
  }
  rosette('broad', [[15, 0.24, 0.24], [12, 0.15, 0.24], [9, 0.07, 0.23], [5, 0.01, 0.2]], 3.5)
  rosette('small', [[26, 0.33, 0.14], [22, 0.25, 0.14], [18, 0.17, 0.14], [12, 0.09, 0.14], [7, 0.02, 0.13]], 0)

  const needle = (x: number, y: number, turn: number, length: number, width: number, value: number) => {
    const tone = shade(value)
    both(x, y, turn, 1, (pen, flat) => {
      pen.strokeStyle = flat ? '#fff' : tone
      pen.lineCap = 'round'
      pen.lineWidth = width
      pen.beginPath()
      pen.moveTo(0, 0)
      pen.lineTo(length, 0)
      pen.stroke()
    })
  }
  /** Веточка с хвоей по обе стороны. */
  const twig = (x: number, y: number, turn: number, length: number, spike: number, value: number) => {
    const count = Math.round(length / 5.5)
    for (let pass = 0; pass < 2; pass += 1) {
      for (let i = 0; i <= count; i += 1) {
        const t = i / count
        const [px, py] = [x + Math.cos(turn) * length * t, y + Math.sin(turn) * length * t]
        for (const side of [-1, 1]) needle(px, py, turn + side * (0.95 - t * 0.55 - pass * 0.4) + (rand() - 0.5) * 0.2, spike * (1 - t * 0.35) * (0.85 + rand() * 0.3), 6.5, value * (0.72 + pass * 0.24 + t * 0.2) + rand() * 26)
      }
    }
    needle(x, y, turn, length * 1.03, 7, value * 0.62)
  }
  {
    // Еловая лапа: ось вдоль строки, от неё веточки, к концу всё короче.
    const [left, row] = [Leaf.fir[0] * TILE, (Leaf.fir[1] + 0.5) * TILE]
    const pairs = 9
    for (let i = 0; i < pairs; i += 1) {
      const t = i / pairs
      const reach = TILE * 0.47 * (1 - t) ** 0.72 * (0.6 + Math.min(1, t * 4) * 0.4)
      for (const side of [-1, 1]) twig(left + TILE * (0.03 + t * 0.78 + (rand() - 0.5) * 0.03), row, side * (0.98 - t * 0.35) + (rand() - 0.5) * 0.1, reach, 23, 142 + t * 36)
    }
    twig(left + 8, row, 0, TILE * 0.9, 24, 178)
  }
  {
    const [cx, cy] = middle('pine')
    for (const [count, spread, length, value] of [[11, 0.24, 78, 118], [8, 0.14, 76, 146], [4, 0.05, 70, 176]]) {
      for (let k = 0; k < count; k += 1) {
        const angle = (k / count) * Math.PI * 2 + rand() * 0.6
        const [px, py] = [cx + Math.cos(angle) * spread * TILE, cy + Math.sin(angle) * spread * TILE]
        for (let i = 0; i < 26; i += 1) needle(px, py, (i / 26) * Math.PI * 2 + rand() * 0.2, length * (0.7 + rand() * 0.4), 5.5, value * (0.8 + rand() * 0.45))
      }
    }
  }

  const paint = color.getImageData(0, 0, size, size).data
  const holes = mask.getImageData(0, 0, size, size).data
  const data = new Uint8Array(paint.length)
  for (let i = 0; i < data.length; i += 4) {
    data[i] = paint[i]
    data[i + 1] = paint[i + 1]
    data[i + 2] = paint[i + 2]
    data[i + 3] = holes[i + 3]
  }
  const texture = new DataTexture(data, size, size)
  texture.colorSpace = SRGBColorSpace
  texture.magFilter = LinearFilter
  texture.minFilter = LinearMipmapLinearFilter
  texture.generateMipmaps = true
  texture.anisotropy = 4
  texture.needsUpdate = true
  return texture
})
