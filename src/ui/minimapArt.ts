import { FIELDS, HOUSES, LANDMARKS, PASTURE, PEAKS, PLACES } from '../config/worldConfig.ts'
import { mulberry32, once } from '../game/math.ts'
import { POLY_EDGES } from '../game/navigation/RoadGraph.ts'
import { roadLanterns } from '../game/world/lanterns.ts'
import { getNature } from '../game/world/scatter.ts'
import { MAP_RADIUS, reliefImage } from './minimapRelief.ts'

type Brush = CanvasRenderingContext2D
type Draw = (ctx: Brush, size: number) => void

interface Glyph {
  x: number
  z: number
  size: number
  draw: Draw
}

/** Рисунок стоит прямо при любом повороте карты, поэтому рельеф крутится, а значки ставятся заново. */
export function paintMap(land: HTMLCanvasElement, lights: HTMLCanvasElement, spin: number) {
  const ctx = land.getContext('2d')
  const glow = lights.getContext('2d')
  if (!ctx || !glow) return
  const unit = land.width / (MAP_RADIUS * 2)
  const sin = Math.sin(spin)
  const cos = Math.cos(spin)
  const at = (x: number, z: number): [number, number] => [x * cos - z * sin, x * sin + z * cos]

  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.clearRect(0, 0, land.width, land.height)
  ctx.setTransform(unit, 0, 0, unit, land.width / 2, land.height / 2)
  ctx.save()
  ctx.rotate(spin)
  ctx.drawImage(reliefImage(), -MAP_RADIUS, -MAP_RADIUS, MAP_RADIUS * 2, MAP_RADIUS * 2)
  drawFields(ctx)
  drawBridge(ctx)
  ctx.restore()

  // Дальние рисуются первыми, ближние их перекрывают.
  const placed = glyphs().map((glyph) => ({ glyph, spot: at(glyph.x, glyph.z) }))
  placed.sort((a, b) => a.spot[1] - b.spot[1])
  for (const { glyph, spot } of placed) {
    ctx.save()
    ctx.translate(spot[0], spot[1])
    glyph.draw(ctx, glyph.size)
    ctx.restore()
  }

  glow.setTransform(1, 0, 0, 1, 0, 0)
  glow.clearRect(0, 0, lights.width, lights.height)
  glow.setTransform(unit, 0, 0, unit, lights.width / 2, lights.height / 2)
  glow.globalCompositeOperation = 'lighter'
  for (const lamp of lamps()) {
    const [x, y] = at(lamp.x, lamp.z)
    const halo = glow.createRadialGradient(x, y, 0, x, y, lamp.size)
    halo.addColorStop(0, 'rgba(255, 214, 130, 0.95)')
    halo.addColorStop(0.25, 'rgba(255, 160, 60, 0.5)')
    halo.addColorStop(1, 'rgba(255, 120, 30, 0)')
    glow.fillStyle = halo
    glow.fillRect(x - lamp.size, y - lamp.size, lamp.size * 2, lamp.size * 2)
  }
}

const lamps = once(() => [
  ...roadLanterns().map((item) => ({ x: item.x, z: item.z, size: 1.9 })),
  ...HOUSES.map((item) => ({ x: item.x, z: item.z, size: 3 })),
  ...LANDMARKS.filter((item) => item.kind === 'camp').map((item) => ({ x: item.x, z: item.z, size: 4.5 })),
  ...PLACES.map((item) => ({ x: item.position.x, z: item.position.z, size: 7.5 })),
])

const glyphs = once((): Glyph[] => {
  const nature = getNature()
  const rand = mulberry32(71)
  const near = (item: { x: number; z: number }) => Math.hypot(item.x, item.z) < MAP_RADIUS - 1
  // Под значком места деревья не рисуются, иначе он сольётся с лесом.
  const open = (item: { x: number; z: number }) => near(item) && PLACES.every((place) => Math.hypot(place.position.x - item.x, place.position.z - item.z) > 5)
  const list: Glyph[] = []
  for (const tree of nature.pines.filter(open)) list.push({ x: tree.x, z: tree.z, size: 1.5 * tree.scale, draw: pine })
  for (const tree of nature.clumps.filter(open)) {
    for (const [dx, dz] of [[-0.9, 0], [0.8, -0.3], [0.1, 0.9]]) list.push({ x: tree.x + dx, z: tree.z + dz, size: 1.35 + rand() * 0.3, draw: pine })
  }
  for (const tree of nature.oaks.filter(open)) list.push({ x: tree.x, z: tree.z, size: 1.35 * tree.scale, draw: oak })
  for (const rock of nature.rocks.filter((item) => open(item) && item.scale > 0.9)) list.push({ x: rock.x, z: rock.z, size: 0.6 * rock.scale, draw: stone })
  for (const peak of PEAKS) {
    const out = Math.hypot(peak.x, peak.z)
    const x = peak.x * (1 + 9 / out)
    const z = peak.z * (1 + 9 / out)
    const size = peak.height * 0.62
    // Гряда из трёх вершин, повёрнутая к центру карты, чтобы край круга её не срезал.
    list.push({ x: x * 0.86, z: z * 0.86, size, draw: mountain })
    list.push({ x: x * 0.86 - z * 0.09, z: z * 0.86 + x * 0.09, size: size * 0.66, draw: mountain })
    list.push({ x: x * 0.84 + z * 0.1, z: z * 0.84 - x * 0.1, size: size * 0.55, draw: mountain })
  }
  for (const house of HOUSES) list.push({ x: house.x, z: house.z, size: house.kind === 'home' ? 1.5 : 1.8, draw: house.kind === 'tavern' ? tavern : cottage })
  const marks: Record<(typeof LANDMARKS)[number]['kind'], [number, Draw]> = {
    mill: [2.3, windmill],
    camp: [1.7, tent],
    statue: [1.9, obelisk],
    arch: [1.6, arch],
    ruins: [1.6, ruins],
    well: [1.3, well],
  }
  for (const [dx, dz] of [[-2.2, -1], [0.4, -2.3], [2.3, 0.2], [-0.4, 0.6], [1, 2.6], [-2, 2]]) list.push({ x: PASTURE.x + dx, z: PASTURE.z + dz, size: 0.62, draw: sheep })
  for (const item of LANDMARKS) list.push({ x: item.x, z: item.z, size: marks[item.kind][0], draw: marks[item.kind][1] })
  return list
})

const INK = '#2c2010'

/** Фигура по точкам: заливка и тонкий контур тушью. */
function shape(ctx: Brush, points: number[], fill: string, line = 0.16) {
  ctx.beginPath()
  for (let i = 0; i < points.length; i += 2) ctx.lineTo(points[i], points[i + 1])
  ctx.closePath()
  ctx.fillStyle = fill
  ctx.fill()
  if (!line) return
  ctx.lineWidth = line
  ctx.lineJoin = 'round'
  ctx.strokeStyle = INK
  ctx.stroke()
}

function blot(ctx: Brush, x: number, y: number, radius: number, fill: string) {
  ctx.beginPath()
  ctx.arc(x, y, radius, 0, Math.PI * 2)
  ctx.fillStyle = fill
  ctx.fill()
}

function shadow(ctx: Brush, width: number) {
  ctx.beginPath()
  ctx.ellipse(width * 0.35, 0.05, width, width * 0.36, 0, 0, Math.PI * 2)
  ctx.fillStyle = 'rgba(24, 30, 12, 0.34)'
  ctx.fill()
}

const pine: Draw = (ctx, s) => {
  shadow(ctx, s * 0.62)
  shape(ctx, [-0.62 * s, -0.12 * s, 0, -1.25 * s, 0.62 * s, -0.12 * s], '#2f6a42', 0.14)
  shape(ctx, [-0.46 * s, -0.72 * s, 0, -1.85 * s, 0.46 * s, -0.72 * s], '#3f8450', 0.14)
  shape(ctx, [-0.46 * s, -0.74 * s, 0, -1.8 * s, -0.04 * s, -0.74 * s], 'rgba(150, 190, 120, 0.45)', 0)
}

const oak: Draw = (ctx, s) => {
  shadow(ctx, s * 0.75)
  ctx.fillStyle = '#5a3f24'
  ctx.fillRect(-0.12 * s, -0.55 * s, 0.24 * s, 0.6 * s)
  blot(ctx, 0, -1 * s, 0.82 * s, INK)
  blot(ctx, 0, -1 * s, 0.71 * s, '#5c9440')
  blot(ctx, 0.2 * s, -0.78 * s, 0.42 * s, '#467a33')
  blot(ctx, -0.24 * s, -1.22 * s, 0.34 * s, '#9cc860')
}

const stone: Draw = (ctx, s) => {
  shape(ctx, [-s, 0, -0.6 * s, -0.9 * s, 0.3 * s, -1.1 * s, s, 0], '#a49b88', 0.14)
}

const mountain: Draw = (ctx, s) => {
  shape(ctx, [-0.95 * s, 0, -0.3 * s, -0.85 * s, 0, -1.35 * s, 0.32 * s, -0.8 * s, 0.98 * s, 0], '#b3a78f', 0.24)
  shape(ctx, [0, -1.35 * s, 0.32 * s, -0.8 * s, 0.98 * s, 0, 0.18 * s, 0, -0.06 * s, -0.55 * s, 0.1 * s, -0.85 * s], '#7f7360', 0)
  shape(ctx, [0, -1.35 * s, 0.24 * s, -0.94 * s, 0.1 * s, -0.86 * s, 0, -0.98 * s, -0.12 * s, -0.8 * s, -0.27 * s, -0.9 * s], '#fbfaf4', 0.1)
  ctx.strokeStyle = 'rgba(44, 32, 16, 0.5)'
  ctx.lineWidth = 0.14
  ctx.beginPath()
  ctx.moveTo(-0.45 * s, -0.1 * s)
  ctx.lineTo(-0.22 * s, -0.55 * s)
  ctx.moveTo(-0.7 * s, -0.08 * s)
  ctx.lineTo(-0.52 * s, -0.38 * s)
  ctx.stroke()
}

const cottage: Draw = (ctx, s) => {
  shadow(ctx, s * 0.8)
  shape(ctx, [-0.62 * s, 0, -0.62 * s, -0.7 * s, 0.62 * s, -0.7 * s, 0.62 * s, 0], '#f0dfb8')
  shape(ctx, [-0.86 * s, -0.62 * s, -0.4 * s, -1.38 * s, 0.4 * s, -1.38 * s, 0.86 * s, -0.62 * s], '#b8382f')
  ctx.fillStyle = '#5a3f24'
  ctx.fillRect(-0.16 * s, -0.42 * s, 0.32 * s, 0.42 * s)
}

/** Таверна выше соседних домов, с трубой и золотой вывеской. */
const tavern: Draw = (ctx, s) => {
  shadow(ctx, s)
  shape(ctx, [0.42 * s, -1.2 * s, 0.42 * s, -1.95 * s, 0.7 * s, -1.95 * s, 0.7 * s, -1.2 * s], '#a49b88')
  shape(ctx, [-0.8 * s, 0, -0.8 * s, -0.5 * s, 0.8 * s, -0.5 * s, 0.8 * s, 0], '#b9b09c')
  shape(ctx, [-0.9 * s, -0.5 * s, -0.9 * s, -1 * s, 0.9 * s, -1 * s, 0.9 * s, -0.5 * s], '#f0dfb8')
  shape(ctx, [-1.1 * s, -0.92 * s, -0.6 * s, -1.75 * s, 0.6 * s, -1.75 * s, 1.1 * s, -0.92 * s], '#b8382f')
  ctx.fillStyle = '#5a3f24'
  ctx.fillRect(-0.18 * s, -0.45 * s, 0.36 * s, 0.45 * s)
  blot(ctx, -1.2 * s, -0.45 * s, 0.34 * s, INK)
  blot(ctx, -1.2 * s, -0.45 * s, 0.24 * s, '#f0c860')
}

const windmill: Draw = (ctx, s) => {
  shadow(ctx, s * 0.6)
  shape(ctx, [-0.46 * s, 0, -0.3 * s, -1.15 * s, 0.3 * s, -1.15 * s, 0.46 * s, 0], '#f0e2c0')
  shape(ctx, [-0.42 * s, -1.1 * s, 0, -1.6 * s, 0.42 * s, -1.1 * s], '#b8382f')
  ctx.translate(0, -1.12 * s)
  for (let i = 0; i < 4; i += 1) {
    ctx.rotate(Math.PI / 2)
    shape(ctx, [-0.05 * s, -0.1 * s, -0.05 * s, -0.98 * s, 0.22 * s, -0.98 * s, 0.22 * s, -0.24 * s], '#fff6dd', 0.1)
  }
}

const tent: Draw = (ctx, s) => {
  shadow(ctx, s * 0.9)
  shape(ctx, [-0.95 * s, 0, 0, -1.3 * s, 0.95 * s, 0], '#d8c08a')
  shape(ctx, [-0.26 * s, 0, 0, -0.8 * s, 0.26 * s, 0], '#5a3f24', 0.1)
  shape(ctx, [0, -1.3 * s, 0, -1.8 * s, 0.5 * s, -1.6 * s, 0, -1.42 * s], '#b8382f', 0.1)
}

const obelisk: Draw = (ctx, s) => {
  shadow(ctx, s * 0.5)
  shape(ctx, [-0.52 * s, 0, -0.52 * s, -0.3 * s, 0.52 * s, -0.3 * s, 0.52 * s, 0], '#d5ccb6')
  shape(ctx, [-0.26 * s, -0.3 * s, -0.15 * s, -1.4 * s, 0, -1.75 * s, 0.15 * s, -1.4 * s, 0.26 * s, -0.3 * s], '#ece4cf')
  shape(ctx, [-0.15 * s, -1.4 * s, 0, -1.75 * s, 0.15 * s, -1.4 * s], '#e2b04a', 0.1)
}

const arch: Draw = (ctx, s) => {
  shape(ctx, [-0.9 * s, 0, -0.9 * s, -1.25 * s, 0.9 * s, -1.25 * s, 0.9 * s, 0, 0.42 * s, 0, 0.42 * s, -0.6 * s, 0, -0.88 * s, -0.42 * s, -0.6 * s, -0.42 * s, 0], '#d9d0ba')
}

const ruins: Draw = (ctx, s) => {
  shape(ctx, [-0.95 * s, 0, -0.95 * s, -0.95 * s, -0.6 * s, -0.7 * s, -0.4 * s, -1.2 * s, -0.4 * s, 0], '#b9b09c')
  shape(ctx, [0.1 * s, 0, 0.1 * s, -0.5 * s, 0.45 * s, -0.75 * s, 0.85 * s, -0.4 * s, 0.85 * s, 0], '#a49b88')
}

const well: Draw = (ctx, s) => {
  shape(ctx, [-0.6 * s, 0, -0.6 * s, -0.5 * s, 0.6 * s, -0.5 * s, 0.6 * s, 0], '#bdb4a0')
  shape(ctx, [-0.8 * s, -0.95 * s, 0, -1.5 * s, 0.8 * s, -0.95 * s], '#b8382f')
}

const sheep: Draw = (ctx, s) => {
  shadow(ctx, s)
  blot(ctx, 0.95 * s, -0.75 * s, 0.42 * s, INK)
  for (const [x, y, radius] of [[-0.5, -0.62, 0.72], [0.35, -0.62, 0.72], [-0.05, -0.95, 0.62]]) blot(ctx, x * s, y * s, radius * s, '#fdf8ea')
}

/** Полосы пшеницы лежат на земле и поворачиваются вместе с ней. */
function drawFields(ctx: Brush) {
  for (const field of FIELDS) {
    ctx.save()
    ctx.translate(field.x, field.z)
    ctx.rotate(-field.turn)
    const [w, d] = [field.width, field.depth]
    shape(ctx, [-w / 2, -d / 2, w / 2, -d / 2, w / 2, d / 2, -w / 2, d / 2], '#e0b64e', 0.2)
    ctx.fillStyle = '#b98a34'
    for (let y = -d / 2 + 0.5; y < d / 2 - 0.2; y += 0.95) ctx.fillRect(-w / 2 + 0.2, y, w - 0.4, 0.28)
    ctx.restore()
  }
}

/** Мост рисуется по земле и поворачивается вместе с ней. */
function drawBridge(ctx: Brush) {
  for (const edge of POLY_EDGES) {
    if (edge.kind !== 'bridge') continue
    const from = edge.points[0]
    const to = edge.points[edge.points.length - 1]
    const length = Math.hypot(to.x - from.x, to.z - from.z)
    ctx.save()
    ctx.translate((from.x + to.x) / 2, (from.z + to.z) / 2)
    ctx.rotate(Math.atan2(to.z - from.z, to.x - from.x))
    const half = Math.min(length / 2, 4.2)
    shape(ctx, [-half, -1.15, half, -1.15, half, 1.15, -half, 1.15], '#e8dcc0', 0.34)
    ctx.strokeStyle = 'rgba(70, 48, 24, 0.6)'
    ctx.lineWidth = 0.18
    ctx.beginPath()
    for (let x = -half + 0.8; x < half; x += 0.85) {
      ctx.moveTo(x, -1.05)
      ctx.lineTo(x, 1.05)
    }
    ctx.stroke()
    ctx.restore()
  }
}
