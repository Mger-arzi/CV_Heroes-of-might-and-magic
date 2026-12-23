import { once } from '../math.ts'
import { GREY_STONE, Mason, type CastlePlan } from '../castles/masonry.ts'

const TEAL = '#2f8a96'

/** «Опыт»: башня летописца. Лестница поднимается вокруг неё к золотому колоколу. */
export const experienceTower = once((): CastlePlan => {
  const mason = new Mason(
    {
      ...GREY_STONE,
      stones: ['#c2b49a', '#b8a98e', '#cbbea5', '#ad9f85'],
      roofs: ['#2f8090', '#297281', '#378d9d', '#23646f'],
    },
    113,
  )
  const radius = 1.3
  const height = 4.7
  mason.tower(0, 0, { radius, height, pennant: false, windows: [[0, 2.7], [0, 3.8], [120, 1.6], [180, 3.2], [270, 3.7]] })

  // Ступени идут по кругу: справа у входа вниз, наверху у площадки.
  const steps = 26
  for (let i = 0; i < steps; i += 1) {
    const turn = 0.75 + (i / steps) * Math.PI * 1.75
    const y = 0.16 + (i / steps) * 3.1
    mason.place(0, 0, turn, () => {
      mason.box([0.42, 0.14, 0.66], [0, y, radius + 0.36], '#d0c5af', '#a79d8a')
      if (i % 2 === 0) mason.strut([0, y, radius + 0.62], [0, y + 0.52, radius + 0.62], 0.06)
      if (i % 4 === 0 && y > 0.5) mason.strut([0, y - 0.05, radius + 0.55], [0, y - 0.6, radius + 0.02], 0.12)
    })
    const next = 0.75 + (Math.min(steps - 1, i + 2) / steps) * Math.PI * 1.75
    const rail = (angle: number, up: number): [number, number, number] => [Math.sin(angle) * (radius + 0.62), up, Math.cos(angle) * (radius + 0.62)]
    if (i % 2 === 0 && i < steps - 2) mason.strut(rail(turn, y + 0.52), rail(next, y + 0.52 + (3.1 / steps) * 2), 0.06)
  }

  // Звонница: четыре столба, балка, колокол и шатёр.
  const post = 0.78
  for (const x of [-1, 1]) for (const z of [-1, 1]) {
    mason.strut([x * post, height, z * post], [x * post, height + 1.65, z * post], 0.19)
    mason.strut([x * post, height + 1.15, z * post], [x * post * 0.35, height + 1.62, z * post], 0.1)
  }
  mason.box([1.8, 0.16, 0.2], [0, height + 1.52, 0], '#5b3d25')
  mason.box([1.8, 0.14, 1.8], [0, height + 1.68, 0], '#6b4829', '#4a3019')
  mason.bell(0, height + 0.62, 0, 0.92)
  mason.spire(0, height + 1.72, 0, 1.12 * Math.SQRT2, 2.1, 4)
  mason.mast(0, height + 3.72, 0, 0.8)

  // Вход и свиток над дверью.
  mason.box([0.75, 1.35, 0.2], [0, 0.72, radius + 0.05], '#7a4e2b', '#4f3018')
  mason.box([1.05, 0.18, 0.34], [0, 1.48, radius + 0.08], '#d0c5af', '#a79d8a')
  for (const x of [-0.48, 0.48]) mason.box([0.18, 1.4, 0.28], [x, 0.7, radius + 0.06], '#d0c5af', '#a79d8a')
  mason.lamp(-0.82, 1.35, radius + 0.2)
  mason.drape(0, 2.25, radius + 0.06, 0.62, TEAL)

  // Дом летописца с книгами.
  mason.place(-2.75, -0.35, 0.35, () => {
    mason.house({ width: 1.9, depth: 2.2, height: 1.25, rise: 1.35, walls: ['#ecdcb6', '#e6d3a8', '#f0e2c0'], columns: 5 })
    mason.box([0.5, 0.92, 0.08], [-0.35, 0.46, 1.12], '#6b4425', '#472c16')
    mason.window(0.45, 0.72, 1.14, 0, 0.8)
    mason.window(0, 1.72, 1.14, 0, 0.75)
    for (const z of [-0.5, 0.5]) mason.window(-0.98, 0.7, z, -Math.PI / 2, 0.8)
    mason.box([0.3, 1, 0.3], [0.5, 2.15, -0.5], '#a89f8d', '#857c6b')
    mason.box([0.38, 0.08, 0.38], [0.5, 2.67, -0.5], '#6d6557')
  })
  mason.place(1.75, 2.35, -0.4, () => lectern(mason))
  mason.barrel(-1.75, 1.5, 1)
  mason.crate(-2.2, 1.75, 0.4)
  mason.tree(2.7, -1.5, 1.2)
  return mason.finish()
})

/** Раскрытая летопись на подставке. */
function lectern(mason: Mason) {
  mason.box([0.5, 0.1, 0.4], [0, 0.05, 0], '#8a6440')
  mason.strut([0, 0, 0], [0, 0.75, 0], 0.14)
  mason.box([0.8, 0.06, 0.52], [0, 0.8, 0], '#6b4829')
  for (const x of [-1, 1]) mason.box([0.36, 0.08, 0.46], [x * 0.19, 0.87, 0], '#f7efdc', '#d9c9a4')
  mason.box([0.05, 0.09, 0.47], [0, 0.875, 0], '#a3282f')
}
