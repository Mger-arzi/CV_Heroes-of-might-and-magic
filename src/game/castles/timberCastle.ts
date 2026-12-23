import { once } from '../math.ts'
import { GREY_STONE, Mason, PLANKS, type CastlePlan } from './masonry.ts'

const GREEN = '#3c7a3f'

/** Лесная крепость: частокол, сторожевые башни и большой чертог с резным коньком. */
export const timberCastle = once((): CastlePlan => {
  const mason = new Mason(
    {
      ...GREY_STONE,
      stones: ['#9a9284', '#a59d8e', '#8f8779', '#aca495'],
      roofs: ['#4a7d42', '#417139', '#548a4b', '#386332'],
    },
    57,
  )
  const side = 6.3
  const back = -6.1
  const front = 4.5
  const tall = 2.7

  // Частокол расходится от ворот к передним башням, как раскрытые руки.
  mason.palisade([-side, back], [side, back], tall, [0, -1])
  for (const x of [-1, 1]) {
    mason.palisade([x * side, back], [x * side, front], tall, [x, 0])
    mason.palisade([x * 2.75, 2.9], [x * side, front], tall, [-x * 1.6, 3.55])
    mason.logTower(x * side, front, 0, { half: 0.95, height: 4.7, roof: 1.7 })
    mason.logTower(x * side, back, Math.PI, { half: 0.95, height: 4.7, roof: 1.7 })
  }
  gatehouse(mason)
  chertog(mason)

  // Дозорная башня видна со всей долины.
  mason.logTower(-4.3, -4, 0, { half: 1.05, height: 7.6, roof: 2.3 })
  mason.place(4.4, -3.2, 0, () => cabin(mason, 2.1, 3.4))
  mason.place(-4.5, 0.9, Math.PI / 2, () => cabin(mason, 2, 2.3))

  // Поленница, сено и припасы.
  for (let row = 0; row < 3; row += 1) {
    for (let i = 0; i < 5 - row; i += 1) mason.strut([3.6, 0.13 + row * 0.22, 0.4 + (i + row / 2) * 0.27], [5.2, 0.13 + row * 0.22, 0.4 + (i + row / 2) * 0.27], 0.22, '#a5794a', '#7a5532', 6)
  }
  mason.hay(4.5, 2.6, 1.15)
  mason.hay(3.7, 2.9, 0.95)
  mason.barrel(-3.1, 2.1, 1.3)
  mason.barrel(-3.5, 2.55, 1.1)
  mason.crate(-4.3, 2.8, 0.55)
  mason.crate(-4.9, 2.6, 0.42, 0.8)
  return mason.finish()
})

function gatehouse(mason: Mason) {
  for (const x of [-1, 1]) {
    mason.logTower(x * 2.05, 2.8, 0, { half: 0.82, height: 5, roof: 1.6 })
    // Створки распахнуты внутрь.
    mason.box([0.12, 2.15, 1.05], [x * 1.12, 1.12, 1.75], '#8a5d34', '#573a20')
    for (const y of [0.5, 1.7]) mason.box([0.15, 0.09, 1], [x * 1.12, y, 1.75], '#3b3734')
    mason.lamp(x * 1.55, 2.05, 3.98)
  }
  mason.box([2.6, 0.26, 0.9], [0, 2.4, 2.85], '#6b4829', '#4a3019')
  mason.block([2.6, 0.75, 0.8], [0, 2.52, 2.85], 0, PLANKS, [0.3, 9])
  mason.box([2.7, 0.1, 0.94], [0, 3.3, 2.85], '#6b4829')
  for (const x of [-1, 1]) mason.strut([x * 1.18, 1.75, 3.2], [x * 0.55, 2.3, 3.2], 0.15)
  mason.crest(2.95, 3.27, GREEN)
}

/** Большой чертог на каменном помосте. */
function chertog(mason: Mason) {
  const depth = 5
  mason.block([5, 0.7, depth + 0.9], [0, 0, -2.9])
  mason.box([5.12, 0.1, depth + 1.02], [0, 0.7, -2.9], '#d0c5af', '#a79d8a')
  mason.place(
    0,
    -2.9,
    0,
    () => {
      mason.house({ width: 4.1, depth, height: 2.1, rise: 2.9, walls: PLANKS, rows: 9, columns: 8, horns: true })
      const face = depth / 2
      mason.rose(0, 3.35, face + 0.03, 0.46)
      mason.box([1.05, 1.6, 0.12], [0, 0.85, face + 0.03], '#7a4e2b', '#4f3018')
      for (const x of [-1, 1]) {
        mason.window(x * 1.45, 1.2, face + 0.05, 0)
        mason.drape(x * 0.92, 2.75, face + 0.06, 1.45, GREEN)
        // Навес крыльца на резных столбах.
        mason.strut([x * 0.8, 0, face + 0.42], [x * 0.8, 1.85, face + 0.42], 0.16)
        mason.box([1.1, 0.09, 0.66], [x * 0.46, 2.02, face + 0.3], x > 0 ? '#4a7d42' : '#417139')
        for (const z of [-1.6, -0.2, 1.2]) mason.window(x * (2.05 + 0.04), 1.2, z, (x * Math.PI) / 2)
      }
      mason.window(0, 2.9, -face - 0.04, Math.PI)
      for (const x of [-1.2, 1.2]) mason.window(x, 1.2, -face - 0.04, Math.PI)
    },
    0.72,
  )
  for (let i = 0; i < 4; i += 1) mason.box([1.5, 0.64 - i * 0.16, 0.28], [0, (0.64 - i * 0.16) / 2, 0.18 + i * 0.26], '#bdb3a0', '#8f8574')
}

function cabin(mason: Mason, width: number, depth: number) {
  mason.house({ width, depth, height: 1.15, rise: 1.45, walls: PLANKS, columns: 5 })
  const face = depth / 2
  mason.box([0.55, 0.95, 0.1], [0, 0.48, face + 0.02], '#6b4425', '#472c16')
  mason.window(0, 1.75, face + 0.04, 0, 0.8)
  for (const x of [-1, 1]) mason.window(x * (width / 2 + 0.03), 0.68, 0, (x * Math.PI) / 2, 0.8)
}
