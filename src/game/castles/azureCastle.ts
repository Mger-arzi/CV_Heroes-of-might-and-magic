import { once } from '../math.ts'
import { GREY_STONE, Mason, type CastlePlan } from './masonry.ts'

/** Королевский замок: донжон с высокими шатрами внутри крепостной стены. Ворота утоплены, к ним подходит дорога. */
export const azureCastle = once((): CastlePlan => {
  const blue = '#2c5fa3'
  const mason = new Mason(
    {
      ...GREY_STONE,
      stones: ['#aea593', '#b8af9c', '#a69d8b', '#bfb5a2', '#b1a896'],
      roofs: ['#2f5c96', '#295288', '#38679f', '#24497b'],
    },
    41,
  )
  const side = 6.2
  const back = -6
  const front = 5.5
  const inner = 2.95
  const door = 2.9
  const height = 2.7

  // Стены обходят двор по кругу. Между выступами у ворот остаётся место для всадника.
  mason.wall([-side, back], [side, back], { height, outward: [0, -1] })
  for (const x of [-1, 1]) {
    mason.wall([x * side, back], [x * side, front], { height, outward: [x, 0] })
    mason.wall([x * inner, front], [x * side, front], { height, outward: [0, 1] })
    mason.wall([x * inner, door - 0.6], [x * inner, front], { height, outward: [-x, 0] })
  }

  for (const x of [-1, 1]) {
    mason.tower(x * side, front, { radius: 1.18, height: 4.6, roof: 2.1, windows: [[0, 2.1], [0, 3.4], [x * 90, 2.7]] })
    mason.tower(x * side, back, { radius: 1.25, height: 5.1, roof: 2.3, windows: [[180, 3.4], [x * 90, 2.3], [x * 90, 3.7]] })
    mason.tower(x * inner, front, { radius: 0.78, height: 3.8, sides: 10, windows: [[0, 2.4]] })
    mason.tower(x * 1.82, door - 0.55, { radius: 0.86, height: 5, roof: 1.9, windows: [[0, 3.1], [0, 4.0]] })
    mason.tower(x * side, -0.6, { radius: 0.9, height: 3.9, sides: 10, windows: [[x * 90, 2.2]], pennant: false })
  }
  mason.gate(door, { width: 2.5, height: 4.05, depth: 1.5, opening: 0.78, arch: 2.3 }, blue)

  mason.court([-side, back], [side, door - 0.7])
  for (const x of [-1, 1]) mason.court([x > 0 ? inner : -side, door - 0.7], [x > 0 ? side : -inner, front])
  keep(mason, blue)

  // Хозяйственный двор.
  mason.hall(-4.35, 1.9, 1.7, 3.1, 1.25)
  mason.hall(4.4, 2.1, 1.6, 2.7, 1.05, true)
  mason.hay(3.6, 4.1, 1.1)
  mason.hay(4.2, 4.3, 0.9)
  mason.barrel(-3.2, 3.9, 1.3)
  mason.barrel(-3.65, 4.2, 1.15)
  mason.barrel(4.9, 4, 1.2)
  return mason.finish()
})

function keep(mason: Mason, blue: string) {
  const z = -2.3
  const width = 5.2
  const depth = 4.4
  const top = 5.9
  const face = z + depth / 2
  mason.block([width + 0.5, 0.9, depth + 0.5], [0, 0, z])
  mason.block([width, top, depth], [0, 0, z])
  for (const y of [2.2, 4.1]) mason.box([width + 0.14, 0.12, depth + 0.14], [0, y, z], '#d0c5af', '#a79d8a')
  mason.battlements(width, top, z, depth)
  // Крыша квадратная в плане, поэтому вытянута под размеры донжона.
  mason.spire(0, top + 0.1, z, (width - 0.9) / Math.SQRT2, 2.3, 4, 0.75, (depth - 0.9) / (width - 0.9))

  // Угловые башенки висят на стенах донжона.
  for (const x of [-1, 1]) {
    mason.tower(x * (width / 2), face, { radius: 0.56, height: 6.9, roof: 1.7, sides: 10, from: 3.2, windows: [[0, 5.3]] })
    mason.tower(x * (width / 2), z - depth / 2, { radius: 0.56, height: 6.9, roof: 1.7, sides: 10, from: 3.2, windows: [[180, 5.3]], pennant: false })
  }
  // Главная башня выше всего замка.
  mason.tower(1.3, z - depth / 2 + 0.2, { radius: 1.05, height: 8.5, roof: 2.4, windows: [[0, 7.5], [90, 7.5], [270, 7.5], [180, 7.5], [180, 5], [180, 3]] })

  // Парадный фасад: роза, стяги, окна и крыльцо.
  mason.rose(0, 4.95, face + 0.02, 0.56)
  for (const x of [-1.35, 1.35]) mason.drape(x, 5.5, face + 0.03, 2, blue)
  for (const x of [-1.6, -0.55, 0.55, 1.6]) mason.window(x, 3, face + 0.03, 0)
  for (const x of [-1.5, 0, 1.5]) for (const y of [3, 4.9]) mason.window(x, y, z - depth / 2 - 0.03, Math.PI)
  for (const s of [-1, 1]) for (const dz of [-1.2, 0, 1.2]) for (const y of [3, 4.9]) mason.window(s * (width / 2 + 0.03), y, z + dz, (s * Math.PI) / 2)
  mason.box([1.1, 1.5, 0.16], [0, 1.35, face + 0.06], '#7a4e2b', '#4f3018')
  mason.box([1.4, 0.16, 0.24], [0, 2.14, face + 0.08], '#d0c5af')
  for (let i = 0; i < 4; i += 1) mason.box([1.5, 0.62 - i * 0.15, 0.3], [0, (0.62 - i * 0.15) / 2, face + 0.38 + i * 0.26], '#c6bca8', '#958c7b')
}
