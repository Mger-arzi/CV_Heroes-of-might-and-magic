import { once } from '../math.ts'
import { Mason, type CastlePlan } from './masonry.ts'

const TEAL = '#2f8a8c'
const GOLD_CLOTH = '#c08a2b'
const PAVING = ['#d9bf8d', '#cfb380', '#e2ca9b', '#c8ab76']

/** Песчаная цитадель: дворец под золотым куполом, минареты и сад с бассейнами. */
export const sandCastle = once((): CastlePlan => {
  const mason = new Mason(
    {
      stones: ['#d8ba84', '#cfae76', '#e0c592', '#c9a76e', '#d5b57e'],
      roofs: [TEAL, '#297a7d', '#37989a', '#246c70'],
      trim: ['#f0dcae', '#cfb07a'],
      mid: ['#ddc18d', '#b4935d'],
      plinth: ['#b99a66', '#8c7048'],
    },
    73,
  )
  const side = 6.2
  const back = -6
  const front = 3.4
  const height = 2.6

  mason.court([-side, back], [side, front - 0.3], PAVING)
  mason.wall([-side, back], [side, back], { height, outward: [0, -1] })
  for (const x of [-1, 1]) {
    mason.wall([x * side, back], [x * side, front], { height, outward: [x, 0] })
    mason.wall([x * 2.3, front], [x * side, front], { height, outward: [0, 1] })
    mason.bastion(x * side, front, { half: 1.05, height: 3.9, dome: 0.78, band: TEAL })
    mason.bastion(x * side, back, { half: 1.05, height: 3.9, dome: 0.78, band: TEAL })
    mason.bastion(x * side, -1.3, { half: 0.8, height: 3.2, band: TEAL, pennant: true })
    mason.bastion(x * 1.95, 2.9, { half: 0.78, height: 4.7, band: TEAL, pennant: true })
  }
  mason.gate(3.15, { width: 2.5, height: 3.7, depth: 1.1, opening: 0.78, arch: 2.3 }, TEAL)

  palace(mason)

  // Сад: бассейны и пальмы по сторонам дороги.
  for (const x of [-1, 1]) {
    mason.pool(x * 3.6, 1.5, 1.5, 1.5)
    mason.palm(x * 5, 0.4, 2.5)
    mason.palm(x * 4.9, 2.2, 2.1)
    mason.palm(x * 4.9, -4.6, 2.8)
  }
  return mason.finish()
})

function palace(mason: Mason) {
  const z = -2.9
  const width = 6
  const depth = 4.6
  const face = z + depth / 2
  // Дворец поднимается уступами.
  mason.block([width + 0.7, 0.6, depth + 0.7], [0, 0, z])
  mason.block([width, 3, depth], [0, 0, z])
  mason.box([width + 0.06, 0.28, depth + 0.06], [0, 2.6, z], TEAL)
  mason.battlements(width, 3, z, depth)
  mason.block([4, 1.9, 3.2], [0, 3, z])
  mason.box([4.06, 0.24, 3.26], [0, 4.5, z], TEAL)
  mason.battlements(4, 4.9, z, 3.2)

  // Барабан с окнами держит главный купол.
  const drum = 1.3
  mason.tower(0, z, { radius: drum, height: 6.1, from: 4.7, pennant: false, windows: [[0, 5.5], [60, 5.5], [120, 5.5], [180, 5.5], [240, 5.5], [300, 5.5]] })
  mason.dome(0, 6.2, z, 1.42)

  for (const x of [-1, 1]) {
    // Минареты: тонкие башни с площадкой и золотой луковкой.
    const mx = x * (width / 2 + 0.05)
    mason.tower(mx, z - depth / 2, { radius: 0.52, height: 7.4, sides: 10, pennant: false, windows: [[0, 6.5], [180, 5], [x * 90, 3.6]] })
    mason.tower(mx, z - depth / 2, { radius: 0.34, height: 8.3, sides: 8, from: 7.4, pennant: false })
    mason.dome(mx, 8.4, z - depth / 2, 0.44, 1.4)
    mason.dome(x * (width / 2 - 0.55), 3.2, face - 0.55, 0.5)

    for (const wx of [1.5, 2.4]) mason.window(x * wx, 1.5, face + 0.03, 0)
    mason.drape(x * 1.05, 2.4, face + 0.03, 1.5, GOLD_CLOTH)
    for (const wx of [0.7, 1.45]) mason.window(x * wx, 3.85, z + 1.63, 0)
    for (const dz of [-1.3, 0, 1.3]) mason.window(x * (width / 2 + 0.03), 1.6, z + dz, (x * Math.PI) / 2)
    for (const wx of [0.8, 2]) mason.window(x * wx, 1.6, z - depth / 2 - 0.03, Math.PI)
  }
  // Парадный вход.
  mason.box([1.2, 1.7, 0.14], [0, 1.4, face + 0.04], '#7a4e2b', '#4f3018')
  mason.box([1.6, 0.2, 0.3], [0, 2.32, face + 0.08], '#f0dcae', '#cfb07a')
  for (const x of [-0.7, 0.7]) mason.box([0.2, 1.75, 0.24], [x, 1.4, face + 0.08], '#f0dcae', '#cfb07a')
  for (let i = 0; i < 4; i += 1) mason.box([1.9, 0.58 - i * 0.14, 0.28], [0, (0.58 - i * 0.14) / 2, face + 0.46 + i * 0.25], '#ecd6a6', '#b99a66')
}
