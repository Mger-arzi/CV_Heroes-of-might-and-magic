import { once } from '../math.ts'
import { GREY_STONE, Mason, type CastlePlan } from '../castles/masonry.ts'

const ORANGE = '#c96f22'

/** «Контакты»: башня гонцов. Наверху сигнальный огонь, у входа почта, под крышей голубятня. */
export const contactTower = once((): CastlePlan => {
  const mason = new Mason(
    {
      ...GREY_STONE,
      stones: ['#bcae95', '#c6b9a1', '#b1a38a', '#cfc3ac'],
      roofs: ['#cc7a30', '#bd6c27', '#d8893d', '#a95e20'],
    },
    151,
  )
  // Два яруса, верхний уже нижнего.
  mason.block([4.5, 0.6, 4.5], [0, 0, 0])
  mason.block([3.8, 5.4, 3.8], [0, 0, 0])
  for (const y of [2.3, 4.2]) mason.box([3.92, 0.12, 3.92], [0, y, 0], '#d0c5af', '#a79d8a')
  mason.battlements(3.8, 5.4, 0, 3.8)
  mason.block([2.5, 3, 2.5], [0, 5.4, 0])
  mason.battlements(2.5, 8.4, 0, 2.5)
  for (const x of [-1, 1]) for (const z of [-1, 1]) {
    // Угловые пилястры вперевязку, с базой и капителью.
    for (let row = 0; row < 13; row += 1) {
      const long = row % 2 === 0
      mason.box([long ? 0.66 : 0.48, 0.385, long ? 0.48 : 0.66], [x * (long ? 1.83 : 1.92), 0.2 + row * 0.39, z * (long ? 1.92 : 1.83)], long ? '#d0c5af' : '#c0b59f', '#a79d8a')
    }
    mason.box([0.78, 0.7, 0.78], [x * 1.9, -0.3, z * 1.9], '#a89d8a', '#8f8574')
  }
  // Лестничная башня сбоку.
  mason.tower(-1.95, -1.3, { radius: 0.85, height: 7.3, roof: 2, windows: [[0, 6.4], [270, 2.2], [270, 4.2], [270, 6.4], [180, 5]] })

  // Сигнальный огонь под навесом.
  for (const x of [-1, 1]) for (const z of [-1, 1]) mason.strut([x * 0.85, 8.4, z * 0.85], [x * 0.85, 10.35, z * 0.85], 0.18)
  mason.beacon(0, 8.5, 0, 0.95)
  mason.box([2, 0.14, 2], [0, 10.38, 0], '#6b4829', '#4a3019')
  mason.spire(0, 10.44, 0, 1.25 * Math.SQRT2, 1.6, 4)
  mason.mast(0, 11.95, 0, 0.9)

  // Окна и летки голубятни под верхними зубцами.
  for (const side of [0, 1, 2, 3]) {
    for (const along of [-0.85, 0.85]) {
      mason.placeWindow(side, 3.2, 1.93, along)
      mason.placeWindow(side, 4.75, 1.93, along)
    }
    mason.place(0, 0, (side * Math.PI) / 2, () => {
      mason.box([1.9, 0.08, 0.3], [0, 7.05, 1.36], '#6b4829')
      for (let i = -2; i <= 2; i += 1) mason.box([0.2, 0.3, 0.05], [i * 0.36, 7.3, 1.27], '#2b2622')
      for (const [x, tilt] of [[-0.55, 0.4], [0.3, -0.5]]) dove(mason, x, 7.15, 1.42, tilt + side)
      mason.window(0, 6.3, 1.28, 0)
    })
  }

  // Вход, письмо над дверью и длинные стяги.
  const face = 1.9
  mason.box([1.15, 1.75, 0.16], [0, 1.1, face + 0.04], '#7a4e2b', '#4f3018')
  for (const x of [-0.72, 0.72]) mason.box([0.24, 1.9, 0.34], [x, 0.95, face + 0.08], '#d0c5af', '#a79d8a')
  mason.box([1.75, 0.22, 0.4], [0, 1.98, face + 0.1], '#d0c5af', '#a79d8a')
  letter(mason, 3.1, face + 0.05)
  for (const x of [-1, 1]) {
    mason.drape(x * 1.42, 2.95, face + 0.04, 1.7, ORANGE)
    mason.lamp(x * 1.05, 1.75, face + 0.32)
  }
  for (let i = 0; i < 3; i += 1) mason.box([1.7, 0.54 - i * 0.18, 0.3], [0, (0.54 - i * 0.18) / 2, face + 0.5 + i * 0.27], '#c6bca8', '#958c7b')

  // Почтовый двор: домик, ящик для писем и тюки.
  mason.place(3.15, 0.2, 0, () => {
    mason.house({ width: 1.8, depth: 2.4, height: 1.2, rise: 1.2, walls: ['#ecdcb6', '#e6d3a8', '#f0e2c0'] })
    mason.box([0.5, 0.9, 0.08], [-0.35, 0.45, 1.22], '#6b4425', '#472c16')
    mason.window(0.42, 0.7, 1.24, 0, 0.8)
    mason.window(0, 1.6, 1.24, 0, 0.7)
    for (const z of [-0.5, 0.5]) mason.window(0.93, 0.65, z, Math.PI / 2, 0.8)
  })
  mason.strut([1.9, 0, 3.15], [1.9, 0.8, 3.15], 0.13)
  mason.box([0.42, 0.42, 0.5], [1.9, 1, 3.15], ORANGE, '#94501a')
  mason.box([0.5, 0.07, 0.58], [1.9, 1.24, 3.15], '#e3b548')
  mason.box([0.26, 0.05, 0.03], [1.9, 1.06, 3.41], '#2b2622')
  mason.crate(-1.7, 2.75, 0.48)
  mason.crate(-2.25, 2.6, 0.38, 0.9)
  mason.barrel(-2.7, 2.2, 1.1)
  mason.hay(-3, 0.8, 1.1)
  return mason.finish()
})

/** Конверт с красной сургучной печатью. */
function letter(mason: Mason, y: number, z: number) {
  mason.box([1.22, 0.84, 0.08], [0, y, z], '#e3b548', '#a87c25')
  mason.box([1.08, 0.7, 0.08], [0, y, z + 0.04], '#fbf4e2', '#e8dcc0')
  for (const x of [-1, 1]) {
    mason.strut([x * 0.52, y + 0.33, z + 0.09], [0, y - 0.04, z + 0.09], 0.05, '#b59f74', '#b59f74')
    mason.strut([x * 0.52, y - 0.33, z + 0.085], [x * 0.14, y - 0.02, z + 0.085], 0.035, '#cbb994', '#cbb994')
  }
  mason.box([0.19, 0.19, 0.06], [0, y - 0.04, z + 0.12], '#a3282f', '#a3282f')
}

function dove(mason: Mason, x: number, y: number, z: number, turn: number) {
  mason.place(x, z, turn, () => {
    mason.box([0.11, 0.12, 0.22], [0, 0, 0], '#f7f4ec', '#cfccc4')
    mason.box([0.08, 0.09, 0.08], [0, 0.1, 0.11], '#ffffff')
    mason.box([0.03, 0.03, 0.05], [0, 0.1, 0.17], '#d9812f')
    mason.box([0.08, 0.03, 0.12], [0, 0.02, -0.15], '#dedbd2')
  }, y)
}
