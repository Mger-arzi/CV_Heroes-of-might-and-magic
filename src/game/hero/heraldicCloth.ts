import { CanvasTexture, DoubleSide, MeshStandardMaterial, SRGBColorSpace } from 'three'

/** Геральдические цвета героя: одни и те же на ткани, доспехах и сбруе. */
export const HERALDRY = {
  cloth: '#a3182b',
  gold: '#e3b548',
  ivory: '#f4ead2',
  steel: '#b9c2cc',
  darkSteel: '#7d8894',
  leather: '#4a2c1a',
  wood: '#6d4526',
}

const GOLD_SHADE = '#b9862c'

type Draw = (ctx: CanvasRenderingContext2D, width: number, height: number) => void

/** Вышитая ткань: рисунок на холсте, прозрачные места вырезаны. */
function embroidered(width: number, height: number, draw: Draw): MeshStandardMaterial {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  if (ctx) draw(ctx, width, height)
  const map = new CanvasTexture(canvas)
  map.colorSpace = SRGBColorSpace
  map.anisotropy = 8
  return new MeshStandardMaterial({ map, alphaTest: 0.5, roughness: 0.85, side: DoubleSide })
}

function once(make: () => MeshStandardMaterial) {
  let saved: MeshStandardMaterial | undefined
  return () => (saved ??= make())
}

/** Тканый фон с ромбами чуть темнее поля. */
function brocade(ctx: CanvasRenderingContext2D, width: number, height: number, step: number, field = HERALDRY.cloth, thread = 'rgba(70, 4, 16, 0.42)') {
  ctx.fillStyle = field
  ctx.fillRect(0, 0, width, height)
  ctx.strokeStyle = thread
  ctx.lineWidth = step * 0.07
  ctx.beginPath()
  for (let x = -height; x < width + height; x += step) {
    ctx.moveTo(x, 0)
    ctx.lineTo(x + height, height)
    ctx.moveTo(x + height, 0)
    ctx.lineTo(x, height)
  }
  ctx.stroke()
}

/** Крест с расширенными концами. */
function cross(ctx: CanvasRenderingContext2D, x: number, y: number, size: number, color: string, tall = 1) {
  ctx.save()
  ctx.translate(x, y)
  ctx.fillStyle = color
  for (let i = 0; i < 4; i += 1) {
    const long = i === 2 ? size * tall : size
    ctx.save()
    ctx.rotate((i * Math.PI) / 2)
    ctx.beginPath()
    ctx.moveTo(-size * 0.14, 0)
    ctx.lineTo(-size * 0.36, -long)
    ctx.quadraticCurveTo(0, -long * 0.86, size * 0.36, -long)
    ctx.lineTo(size * 0.14, 0)
    ctx.fill()
    ctx.restore()
  }
  ctx.restore()
}

function badge(ctx: CanvasRenderingContext2D, x: number, y: number, size: number) {
  const outline = (scale: number) => {
    const s = size * scale
    ctx.beginPath()
    ctx.moveTo(x - s * 0.78, y - s)
    ctx.lineTo(x + s * 0.78, y - s)
    ctx.quadraticCurveTo(x + s * 0.86, y + s * 0.35, x, y + s * 1.12)
    ctx.quadraticCurveTo(x - s * 0.86, y + s * 0.35, x - s * 0.78, y - s)
    ctx.fill()
  }
  ctx.fillStyle = HERALDRY.gold
  outline(1)
  ctx.fillStyle = HERALDRY.ivory
  outline(0.84)
  cross(ctx, x, y - size * 0.06, size * 0.56, HERALDRY.cloth, 1.25)
}

/** Геральдическая лилия. */
function lily(ctx: CanvasRenderingContext2D, x: number, y: number, size: number) {
  ctx.fillStyle = HERALDRY.gold
  ctx.beginPath()
  ctx.moveTo(x, y - size)
  ctx.quadraticCurveTo(x + size * 0.42, y - size * 0.3, x, y + size * 0.3)
  ctx.quadraticCurveTo(x - size * 0.42, y - size * 0.3, x, y - size)
  ctx.fill()
  for (const side of [-1, 1]) {
    ctx.beginPath()
    ctx.moveTo(x + side * size * 0.1, y + size * 0.3)
    ctx.quadraticCurveTo(x + side * size * 0.3, y - size * 0.75, x + side * size * 0.78, y - size * 0.3)
    ctx.quadraticCurveTo(x + side * size * 0.8, y + size * 0.05, x + side * size * 0.5, y - size * 0.02)
    ctx.quadraticCurveTo(x + side * size * 0.4, y + size * 0.12, x + side * size * 0.1, y + size * 0.3)
    ctx.fill()
  }
  ctx.fillRect(x - size * 0.42, y + size * 0.26, size * 0.84, size * 0.16)
  ctx.beginPath()
  ctx.moveTo(x - size * 0.26, y + size * 0.42)
  ctx.lineTo(x + size * 0.26, y + size * 0.42)
  ctx.lineTo(x, y + size * 0.92)
  ctx.fill()
}

const TABS = 9

/** Полотнище попоны: щиты и лилии, внизу фестоны с золотой каймой. */
export const housingFabric = once(() =>
  embroidered(1536, 448, (ctx, width, height) => {
    const tab = width / TABS
    const deep = height * 0.2
    const hem = (inset: number) => {
      ctx.beginPath()
      ctx.moveTo(inset, 0)
      ctx.lineTo(inset, height - deep)
      for (let i = 0; i < TABS; i += 1) {
        const left = Math.max(inset, i * tab + inset * 0.4)
        const right = Math.min(width - inset, (i + 1) * tab - inset * 0.4)
        ctx.lineTo(left, height - deep - inset * 0.3)
        ctx.bezierCurveTo(left, height - inset * 1.1 + deep * 0.1, right, height - inset * 1.1 + deep * 0.1, right, height - deep - inset * 0.3)
      }
      ctx.lineTo(width - inset, 0)
      ctx.closePath()
    }
    hem(2)
    ctx.fillStyle = HERALDRY.gold
    ctx.fill()
    hem(9)
    ctx.fillStyle = GOLD_SHADE
    ctx.fill()
    hem(14)
    ctx.fillStyle = HERALDRY.gold
    ctx.fill()
    ctx.save()
    hem(26)
    ctx.clip()
    brocade(ctx, width, height, 46)
    ctx.restore()
    ctx.fillStyle = HERALDRY.gold
    ctx.fillRect(0, 0, width, 20)
    ctx.fillStyle = GOLD_SHADE
    ctx.fillRect(0, 20, width, 5)
    for (let i = 0; i < TABS; i += 1) {
      const x = (i + 0.5) * tab
      if (i % 2) badge(ctx, x, height * 0.42, 66)
      else lily(ctx, x, height * 0.44, 62)
      ctx.fillStyle = HERALDRY.gold
      ctx.beginPath()
      ctx.arc(x, height - deep * 0.62, 12, 0, Math.PI * 2)
      ctx.fill()
    }
  }),
)

/** Светлый плащ с большим алым крестом: на красной попоне он хорошо виден издалека. */
export const capeFabric = once(() =>
  embroidered(512, 768, (ctx, width, height) => {
    ctx.fillStyle = HERALDRY.gold
    ctx.fillRect(0, 0, width, height)
    ctx.fillStyle = GOLD_SHADE
    ctx.fillRect(14, 0, width - 28, height - 16)
    ctx.fillStyle = HERALDRY.gold
    ctx.fillRect(20, 0, width - 40, height - 24)
    ctx.save()
    ctx.beginPath()
    ctx.rect(36, 0, width - 72, height - 42)
    ctx.clip()
    brocade(ctx, width, height, 54, HERALDRY.ivory, 'rgba(190, 150, 80, 0.28)')
    ctx.restore()
    cross(ctx, width / 2, height * 0.48, 158, HERALDRY.gold, 1.4)
    cross(ctx, width / 2, height * 0.48, 140, HERALDRY.cloth, 1.42)
    for (const x of [92, width - 92]) for (const y of [0.32, 0.88]) lily(ctx, x, height * y, 36)
    // Алый воротник с золотым краем.
    ctx.fillStyle = HERALDRY.cloth
    ctx.fillRect(0, 0, width, 92)
    ctx.fillStyle = HERALDRY.gold
    ctx.fillRect(0, 92, width, 14)
  }),
)

/** Вымпел «ласточкин хвост» на копье. */
export const pennantFabric = once(() =>
  embroidered(512, 224, (ctx, width, height) => {
    const tail = (inset: number) => {
      ctx.beginPath()
      ctx.moveTo(0, inset)
      ctx.lineTo(width - inset * 3.2, height * 0.16 + inset * 0.7)
      ctx.lineTo(width * 0.7 - inset, height / 2)
      ctx.lineTo(width - inset * 3.2, height * 0.84 - inset * 0.7)
      ctx.lineTo(0, height - inset)
      ctx.closePath()
    }
    tail(0)
    ctx.fillStyle = HERALDRY.gold
    ctx.fill()
    ctx.save()
    tail(15)
    ctx.clip()
    brocade(ctx, width, height, 40)
    ctx.restore()
    cross(ctx, width * 0.24, height / 2, 66, HERALDRY.gold)
  }),
)
