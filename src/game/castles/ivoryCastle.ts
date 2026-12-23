import { once } from '../math.ts'
import { GREY_STONE, Mason, type CastlePlan } from './masonry.ts'

const RED = '#a3282f'

/** Вольный город: крепостная стена, а внутри площадь с фонтаном, ратуша, дома и рынок. */
export const ivoryCastle = once((): CastlePlan => {
  const mason = new Mason(
    {
      ...GREY_STONE,
      stones: ['#cbc2ae', '#d4ccb9', '#c1b7a2', '#dad2c0'],
      roofs: ['#a63d30', '#963429', '#b54838', '#852c23'],
      trim: ['#efe7d5', '#c2b8a3'],
      mid: ['#d0c7b4', '#a69c88'],
    },
    91,
  )
  const side = 4.9
  const back = -5
  const front = 2.8
  const height = 2.2

  mason.court([-side, back], [side, front - 0.3])
  mason.wall([-side, back], [side, back], { height, outward: [0, -1], thick: 0.7 })
  for (const x of [-1, 1]) {
    mason.wall([x * side, back], [x * side, front], { height, outward: [x, 0], thick: 0.7 })
    mason.wall([x * 1.9, front], [x * side, front], { height, outward: [0, 1], thick: 0.7 })
    mason.tower(x * side, front, { radius: 0.92, height: 3.7, roof: 1.8, windows: [[0, 1.8], [0, 2.8], [x * 90, 2.3]] })
    mason.tower(x * side, back, { radius: 0.92, height: 3.9, roof: 1.9, windows: [[180, 2.8], [x * 90, 2.3]] })
    mason.tower(x * 1.72, front - 0.15, { radius: 0.72, height: 4.3, roof: 1.6, sides: 10, windows: [[0, 2.7], [0, 3.5]] })
  }
  mason.gate(front + 0.1, { width: 2.3, height: 3.5, depth: 1.1, opening: 0.76, arch: 2.2 }, RED)

  townHall(mason)
  mason.fountain(0, -0.35, 0.72)

  const cream = ['#ecdcb6', '#e6d3a8', '#f0e2c0']
  const rose = ['#e3bfa0', '#dbb494', '#e8c9ad']
  const sage = ['#cfd3b0', '#c6caa5', '#d7dbbb']
  mason.place(-3.35, -3.1, Math.PI / 2, () => cottage(mason, 1.7, 1.8, 1.7, rose))
  mason.place(-3.4, -0.9, Math.PI / 2, () => cottage(mason, 1.6, 1.6, 1.35, cream))
  mason.place(3.35, -3.1, -Math.PI / 2, () => cottage(mason, 1.7, 1.8, 1.5, cream))
  mason.place(3.4, -0.9, -Math.PI / 2, () => cottage(mason, 1.6, 1.6, 1.8, sage))
  mason.stall(-3.1, 1.15, 0.5, RED)
  mason.stall(3.1, 1.15, -0.5, '#2f6f8f')
  mason.barrel(-1.9, 1.3, 1.1)
  mason.crate(1.9, 1.25, 0.42)
  mason.tree(-1.75, -1.75, 1)
  mason.tree(1.75, -1.75, 1.1)
  return mason.finish()
})

/** Ратуша с часовой башней. */
function townHall(mason: Mason) {
  const z = -3.45
  const depth = 2
  mason.place(0, z, 0, () => {
    mason.house({ width: 2.7, depth, height: 1.9, rise: 1.7, walls: ['#ecdcb6', '#e6d3a8', '#f0e2c0'], rows: 6 })
    const face = depth / 2
    for (const x of [-1, 1]) {
      for (const y of [0.75, 1.55]) mason.window(x * 0.92, y, face + 0.04, 0, 0.85)
      mason.window(x * 1.39, 1.1, 0, (x * Math.PI) / 2)
      mason.window(x * 0.8, 1.1, -face - 0.04, Math.PI)
    }
    mason.box([0.7, 1.15, 0.1], [0, 0.58, face + 0.03], '#7a4e2b', '#4f3018')
    mason.drape(0, 2.6, face + 0.05, 1.2, RED)
  })
  // Башня за коньком, часы смотрят на площадь.
  const top = 6.6
  const tz = z - 0.55
  mason.block([1.5, top, 1.5], [0, 0, tz])
  for (const y of [4.7, 6]) mason.box([1.64, 0.12, 1.64], [0, y, tz], '#efe7d5', '#c2b8a3')
  mason.rose(0, 5.4, tz + 0.78, 0.45)
  for (const side of [1, 2, 3]) mason.place(0, tz, 0, () => mason.placeWindow(side, 5.3, 0.78))
  mason.battlements(1.5, top, tz, 1.5)
  mason.spire(0, top + 0.08, tz, 0.72 * Math.SQRT2, 2.1, 4)
  mason.mast(0, top + 2.1, tz, 0.9)
}

/** Горожанский дом: штукатурка, балки, окна и труба. */
function cottage(mason: Mason, width: number, depth: number, height: number, walls: string[]) {
  mason.house({ width, depth, height, rise: width * 0.72, walls, columns: 4 })
  const face = depth / 2
  mason.box([0.42, 0.78, 0.08], [-width * 0.22, 0.39, face + 0.02], '#6b4425', '#472c16')
  mason.window(width * 0.24, 0.6, face + 0.04, 0, 0.75)
  mason.window(0, height + 0.28, face + 0.04, 0, 0.7)
  if (height > 1.4) mason.box([width + 0.05, 0.08, 0.06], [0, height * 0.62, face + 0.02], '#5b3d25')
  for (const x of [-1, 1]) mason.window(x * (width / 2 + 0.03), height * 0.55, 0, (x * Math.PI) / 2, 0.75)
  mason.box([0.28, 0.9, 0.28], [width * 0.28, height + width * 0.5, -depth * 0.22], '#a89f8d', '#857c6b')
  mason.box([0.36, 0.08, 0.36], [width * 0.28, height + width * 0.5 + 0.47, -depth * 0.22], '#6d6557')
}
