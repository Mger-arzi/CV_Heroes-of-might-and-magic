import { once } from '../math.ts'
import { GREY_STONE, Mason, type CastlePlan } from '../castles/masonry.ts'

const VIOLET = '#6a4aa3'

/** «Навыки»: храм знаний с круглым окном, контрфорсами и тремя шпилями. */
export const skillsTemple = once((): CastlePlan => {
  const mason = new Mason(
    {
      ...GREY_STONE,
      stones: ['#d6cfc2', '#cdc5b6', '#dfd9cd', '#c4bbab'],
      roofs: ['#6b4ca4', '#5e4194', '#7858b2', '#513782'],
      trim: ['#f3ecdd', '#c9bfac'],
      mid: ['#d9d1c2', '#aaa08d'],
    },
    131,
  )
  const width = 2.7
  const depth = 5
  const face = depth / 2
  mason.block([5, 0.3, 6.2], [0, 0, 0])
  mason.place(0, 0, 0, () => mason.house({ width, depth, height: 2.9, rise: 2, walls: ['#d6cfc2', '#cdc5b6', '#dfd9cd', '#c4bbab'], rows: 7, columns: 8, stone: true }), 0.25)

  // Боковые приделы ниже главного нефа.
  for (const x of [-1, 1]) {
    mason.block([0.9, 1.6, 3.6], [x * 1.7, 0.2, -0.3])
    for (let row = 0; row < 3; row += 1) mason.box([0.42, 0.09, 3.8], [x * (1.42 + row * 0.33), 2.32 - row * 0.2, -0.3], ['#6b4ca4', '#5e4194', '#7858b2'][row], '#513782')
    for (const z of [-1.9, -0.7, 0.5, 1.4]) mason.buttress(x * 2.2, z, 1.45, x)
    for (const z of [-1.3, -0.1, 0.95]) {
      mason.window(x * 2.18, 1.1, z, (x * Math.PI) / 2)
      mason.window(x * (width / 2 + 0.03), 2.68, z, (x * Math.PI) / 2, 0.85)
    }
    mason.tower(x * 1.72, face - 0.1, { radius: 0.68, height: 5.1, roof: 2.4, sides: 8, windows: [[0, 1.7], [0, 3], [0, 4.2], [x * 90, 3], [x * 90, 4.2]] })
    mason.lamp(x * 0.82, 1.6, face + 0.34)
  }

  // Средокрестие с главным шпилем.
  const cross = -0.9
  mason.block([1.5, 2.6, 1.5], [0, 3.4, cross])
  mason.box([1.64, 0.12, 1.64], [0, 5.05, cross], '#f3ecdd', '#c9bfac')
  for (const side of [0, 1, 2, 3]) mason.place(0, cross, 0, () => mason.placeWindow(side, 5.5, 0.78))
  for (const x of [-1, 1]) for (const z of [-1, 1]) mason.spire(x * 0.72, 6, cross + z * 0.72, 0.2, 0.75, 6)
  mason.spire(0, 6, cross, 0.95, 3, 8)
  mason.mast(0, 8.9, cross, 0.6)

  // Полукруглая апсида сзади.
  mason.tower(0, -face - 0.1, { radius: 1.1, height: 2.5, roof: 1.3, pennant: false, windows: [[180, 1.4], [120, 1.4], [240, 1.4]] })

  // Парадный фасад.
  mason.rose(0, 3.5, face + 0.03, 0.55)
  mason.box([0.95, 1.6, 0.14], [0, 1.1, face + 0.04], '#7a4e2b', '#4f3018')
  mason.box([0.05, 1.6, 0.05], [0, 1.1, face + 0.12], '#3f2919')
  mason.box([1.3, 0.2, 0.34], [0, 2.0, face + 0.1], '#f3ecdd', '#c9bfac')
  for (const x of [-0.6, 0.6]) mason.box([0.2, 1.7, 0.3], [x, 1.1, face + 0.08], '#f3ecdd', '#c9bfac')
  mason.drape(-0.72, 2.95, face + 0.04, 0.9, VIOLET)
  mason.drape(0.72, 2.95, face + 0.04, 0.9, VIOLET)
  for (let i = 0; i < 3; i += 1) mason.box([1.9 + i * 0.3, 0.3 - i * 0.1, 0.3], [0, (0.3 - i * 0.1) / 2, face + 0.76 + i * 0.28], '#e3dccd', '#aaa08d')

  mason.tree(-3.1, 2.1, 1.1)
  mason.tree(3.1, 2.1, 1.1)
  return mason.finish()
})
