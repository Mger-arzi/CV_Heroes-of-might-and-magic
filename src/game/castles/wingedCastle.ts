import { BoxGeometry, ConeGeometry, CylinderGeometry, ExtrudeGeometry, IcosahedronGeometry, OctahedronGeometry, Shape, ShapeGeometry, SphereGeometry, TorusGeometry } from 'three'
import { once } from '../math.ts'
import { Mason, type CastlePlan } from './masonry.ts'

const STONE = ['#c9c3b8', '#bdb6aa', '#d4cec3', '#b1aa9e']
const PALE = ['#e2ddd2', '#d8d2c6', '#ebe6dc']
const GILT: [string, string] = ['#e0b24a', '#a87c28']
const FEATHER: [string, string] = ['#fdfcf7', '#c3d0de']

/** Середина построек: здесь стоит главная башня. */
const HEART = -2.7
/** Где фасад портала. */
const FACE = -0.35

/** Крылатый замок: башня с золотым ангелом, четыре каменных шпиля, сияющий портал и синие дома вокруг площади. */
export const wingedCastle = once((): CastlePlan => {
  const mason = new Mason(
    {
      stones: STONE,
      roofs: ['#1f3f88', '#1a3677', '#274b98', '#162f68'],
      trim: GILT,
      mid: ['#d5cfc3', '#a59e92'],
      plinth: ['#a7a094', '#7c766b'],
    },
    61,
  )
  mason.plaza(0, HEART, 4.9, 0.05)
  mason.plaza(0, 1.75, 3.75, 0.08)
  hall(mason)
  tower(mason)
  for (const x of [-1, 1]) {
    spire(mason, x * 1.95, FACE - 0.55, 8.4)
    spire(mason, x * 1.85, HEART - 1.95, 9)
  }
  portal(mason)
  village(mason)
  garden(mason)
  return mason.finish()
})

/** Зал крестом: неф к порталу и два боковых крыла под синей черепицей. */
function hall(mason: Mason) {
  mason.place(0, HEART + 0.1, 0, () => mason.house({ width: 2.7, depth: 4.2, height: 2.9, rise: 1.9, walls: PALE, rows: 8, columns: 11, stone: true }))
  mason.place(0, HEART, Math.PI / 2, () => mason.house({ width: 2.3, depth: 7, height: 2.3, rise: 1.5, walls: PALE, rows: 7, columns: 16, stone: true }))
  for (const x of [-1, 1]) {
    // Аркада окон вдоль крыльев и круглая роза на торцах.
    for (const step of [2.05, 2.75, 3.2]) {
      mason.window(x * step, 1.45, HEART + 1.18, 0, 0.9)
      mason.window(x * step, 1.45, HEART - 1.18, Math.PI, 0.9)
    }
    for (const z of [-0.55, 0.55]) mason.window(x * 3.53, 1.4, HEART + z, (x * Math.PI) / 2)
    mason.place(x * 3.52, HEART, (x * Math.PI) / 2, () => mason.rose(0, 2.75, 0, 0.36))
    for (const z of [-1, 1]) {
      mason.spire(x * 3.5, 2.35, HEART + z * 1.15, 0.24, 1.5, 6, 0, 1, STONE)
      star(mason, x * 3.5, 3.95, HEART + z * 1.15, 0.15)
      mason.drum(x * 3.5, 0, HEART + z * 1.15, { low: 0.24, high: 0.21, tall: 2.35, sides: 6 })
    }
  }
}

/** Главная башня в три яруса. Каждый уже нижнего, на уступах стоят малые шпили. */
function tower(mason: Mason) {
  const tiers = [
    { from: 0, to: 5.6, low: 1.42, high: 1.24 },
    { from: 5.6, to: 8, low: 1.06, high: 0.9 },
    { from: 8, to: 9.8, low: 0.74, high: 0.5 },
  ]
  tiers.forEach(({ from, to, low, high }, tier) => {
    mason.drum(0, from, HEART, { low, high, tall: to - from, sides: 8, colors: PALE })
    // Рёбра по углам ведут взгляд вверх.
    for (let i = 0; i < 8; i += 1) {
      const angle = (i / 8) * Math.PI * 2
      const at = (radius: number, y: number): [number, number, number] => [Math.sin(angle) * radius, y, HEART + Math.cos(angle) * radius]
      mason.strut(at(low * 1.03, from), at(high * 1.03, to), 0.17 - tier * 0.03, '#dcd6ca', '#a59e92')
      if (tier === 2) continue
      const step = at(high * 1.02, to + 0.06)
      mason.spire(step[0], step[1], step[2], 0.17, 1.15 - tier * 0.3, 5, 0, 1, STONE)
      mason.gild(new OctahedronGeometry(0.075, 0).scale(1, 1.6, 1).translate(step[0], step[1] + 1.22 - tier * 0.3, step[2]))
    }
    for (const [y, radius] of [[to - 0.05, high * 1.12], [to - 0.42, high * 1.06]]) mason.add(new CylinderGeometry(radius, radius, 0.1, 8).translate(0, y, HEART), ...GILT)
    mason.add(new CylinderGeometry(high * 1.1, high * 1.02, 0.2, 8).translate(0, to - 0.2, HEART), '#dcd6ca', '#a59e92')
    // Узкие окна под золотыми стрелками.
    for (let i = 0; i < 8; i += 1) {
      if (tier === 0 && i % 2) continue
      const angle = ((i + 0.5) / 8) * Math.PI * 2
      const levels = tier === 0 ? [4.55] : tier === 1 ? [6.65] : [8.75]
      for (const y of levels) {
        const t = (y - from) / (to - from)
        const out = (low + (high - low) * t) * Math.cos(Math.PI / 8) + 0.02
        mason.place(Math.sin(angle) * out, HEART + Math.cos(angle) * out, angle, () => {
          mason.window(0, 0, 0, 0, 1 - tier * 0.24)
          for (const side of [-1, 1]) mason.strut([side * 0.26 * (1 - tier * 0.24), 0.2, 0.05], [0, 0.72 - tier * 0.16, 0.05], 0.055, ...GILT)
        }, y)
      }
    }
  })
  angel(mason, 9.75)
}

/** Золотой ангел с поднятыми крыльями на резном постаменте. */
function angel(mason: Mason, y: number) {
  const place = (x: number, dy: number, dz = 0): [number, number, number] => [x, y + dy, HEART + dz]
  mason.gild(new CylinderGeometry(0.62, 0.46, 0.16, 8).translate(...place(0, 0.08)))
  mason.gild(new CylinderGeometry(0.3, 0.42, 0.42, 8).translate(...place(0, 0.36)))
  mason.gild(new CylinderGeometry(0.44, 0.34, 0.1, 8).translate(...place(0, 0.6)))
  // Одежды, торс, голова с венцом, руки держат меч остриём вниз.
  mason.gild(new CylinderGeometry(0.17, 0.36, 0.95, 8).translate(...place(0, 1.1)))
  mason.gild(new CylinderGeometry(0.25, 0.17, 0.46, 8).scale(1, 1, 0.7).translate(...place(0, 1.76)))
  mason.gild(new SphereGeometry(0.15, 9, 7).scale(0.9, 1.1, 1).translate(...place(0, 2.18, 0.02)))
  mason.gild(new TorusGeometry(0.21, 0.025, 5, 14).rotateX(Math.PI / 2 - 0.2).translate(...place(0, 2.42, -0.02)))
  for (const side of [-1, 1]) {
    mason.gild(new CylinderGeometry(0.055, 0.075, 0.5, 6).rotateZ(side * -0.45).rotateX(-0.5).translate(...place(side * 0.19, 1.68, 0.17)))
    for (const feather of Mason.wing(side, 2.5, 9, 0.24, 1.5)) mason.gild(feather.translate(...place(side * 0.08, 1.66, -0.2)))
  }
  mason.gild(new BoxGeometry(0.07, 0.95, 0.03).translate(...place(0, 1.02, 0.4)))
  mason.gild(new BoxGeometry(0.32, 0.06, 0.05).translate(...place(0, 1.48, 0.4)))
}

/** Восьмилучевая звезда на острие шпиля, лицом вперёд. */
function star(mason: Mason, x: number, y: number, z: number, size: number) {
  for (const turn of [0, Math.PI / 2]) mason.gild(new OctahedronGeometry(1, 0).scale(size * 0.24, size * 1.7, size * 0.24).rotateZ(turn).translate(x, y, z))
  for (const turn of [Math.PI / 4, -Math.PI / 4]) mason.gild(new OctahedronGeometry(1, 0).scale(size * 0.2, size, size * 0.2).rotateZ(turn).translate(x, y, z))
  mason.gild(new IcosahedronGeometry(size * 0.42, 1).translate(x, y, z))
}

/** Каменный шпиль с золотыми поясами и крючьями по рёбрам. */
function spire(mason: Mason, x: number, z: number, height: number) {
  const base = height * 0.42
  mason.drum(x, 0, z, { low: 0.68, high: 0.56, tall: base, sides: 8, colors: PALE })
  mason.add(new CylinderGeometry(0.74, 0.8, 1.6, 8).translate(x, -0.4, z), '#a7a094', '#7c766b')
  for (const y of [base * 0.55, base - 0.06]) mason.add(new CylinderGeometry(0.67, 0.67, 0.1, 8).translate(x, y, z), ...GILT)
  // Щипцы по сторонам прикрывают основание шатра.
  for (let i = 0; i < 4; i += 1) {
    mason.place(x, z, (i * Math.PI) / 2 + Math.PI / 8, () => {
      mason.window(0, base - 0.75, 0.56, 0, 0.72)
      for (const side of [-1, 1]) mason.strut([side * 0.26, base - 0.02, 0.56], [0, base + 0.72, 0.44], 0.075, ...GILT)
      mason.add(new ConeGeometry(0.27, 0.66, 3).scale(1, 1, 0.3).translate(0, base + 0.3, 0.46), '#dcd6ca', '#b1aa9e')
    })
  }
  const tall = height - base - 0.4
  mason.spire(x, base, z, 0.6, tall, 8, 0, 1, STONE)
  for (const t of [0.34, 0.62]) mason.add(new CylinderGeometry(0.6 * (1 - t) * 0.98 + 0.06, 0.6 * (1 - t) + 0.08, 0.08, 8).translate(x, base + tall * t, z), ...GILT)
  for (let ring = 0; ring < 5; ring += 1) {
    const t = 0.16 + ring * 0.15
    for (let i = 0; i < 4; i += 1) {
      const angle = (i / 4) * Math.PI * 2
      const out = 0.6 * (1 - t) ** 1.12 + 0.07
      mason.add(new OctahedronGeometry(0.06, 0).translate(x + Math.sin(angle) * out, base + tall * t, z + Math.cos(angle) * out), ...GILT)
    }
  }
  star(mason, x, height - 0.05, z, 0.34)
}

/** Стрельчатая арка: нижние углы на `foot`, остриё на `peak`. */
function pointed(half: number, spring: number, peak: number, foot = 0): Shape {
  const arch = new Shape()
  arch.moveTo(-half, foot)
  arch.lineTo(half, foot)
  arch.lineTo(half, spring)
  arch.quadraticCurveTo(half * 0.86, (spring + peak) / 2 + 0.2, 0, peak)
  arch.quadraticCurveTo(-half * 0.86, (spring + peak) / 2 + 0.2, -half, spring)
  return arch
}

/** Портал залит светом. Над ним золотой орёл, по бокам белые крылья на постаментах. */
function portal(mason: Mason) {
  const wall = pointed(1.35, 2.1, 4.3, -1)
  wall.holes.push(pointed(0.72, 1.5, 2.85, -1))
  mason.add(new ExtrudeGeometry(wall, { depth: 0.7, bevelEnabled: false, curveSegments: 6 }).translate(0, 0, FACE - 0.5), '#dcd6ca', '#aaa397')
  // Ступенчатые золотые каймы уходят в глубину.
  ;[[1.35, 2.1, 4.3, 0.14, 0.22], [1.02, 1.8, 3.5, 0.09, 0.22], [0.74, 1.5, 2.87, 0.11, 0.24]].forEach(([half, spring, peak, wide, out]) => {
    const rim = pointed(half + wide / 2, spring, peak + wide, 0)
    rim.holes.push(pointed(half - wide / 2, spring, peak - wide * 0.6, 0))
    mason.gild(new ExtrudeGeometry(rim, { depth: 0.09, bevelEnabled: false, curveSegments: 6 }).translate(0, 0, FACE + out - 0.03))
  })
  mason.glow(new ShapeGeometry(pointed(0.72, 1.5, 2.85, 0.05), 6).translate(0, 0, FACE - 0.04))
  for (let i = 0; i < 3; i += 1) mason.box([1.9 + i * 0.35, 0.36 - i * 0.1, 0.3], [0, (0.36 - i * 0.1) / 2 - 0.02, FACE + 0.3 + i * 0.27], '#e6e1d6', '#aaa397')

  const eagle = FACE + 0.32
  mason.gild(new IcosahedronGeometry(0.17, 1).scale(0.9, 1.5, 0.9).translate(0, 3.42, eagle))
  mason.gild(new IcosahedronGeometry(0.1, 1).translate(0, 3.72, eagle + 0.05))
  mason.gild(new ConeGeometry(0.045, 0.14, 4).rotateX(Math.PI / 2 + 0.3).translate(0, 3.7, eagle + 0.17))
  for (const side of [-1, 1]) {
    for (const feather of Mason.wing(side, 0.95, 6, 0.75, 1.85)) mason.gild(feather.translate(side * 0.08, 3.5, eagle - 0.05))

    const x = side * 1.98
    const z = FACE + 0.62
    mason.add(new CylinderGeometry(0.42, 0.5, 1.5, 8).translate(x, 0, z), '#dcd6ca', '#9a9387')
    mason.add(new CylinderGeometry(0.5, 0.46, 0.12, 8).translate(x, 0.8, z), ...GILT)
    for (const feather of Mason.wing(side, 2.5, 8, -0.32, 1.02)) mason.add(feather.scale(1.25, 1, 1.5).translate(x - side * 0.2, 0.86, z), ...FEATHER)
    mason.gild(new IcosahedronGeometry(0.17, 1).translate(x - side * 0.16, 1, z + 0.12))
    mason.lamp(side * 1.18, 1.55, FACE + 0.5)
  }
}

/** Дома синей дугой обнимают площадь и смотрят на башню. */
function village(mason: Mason) {
  const ring: [number, number, number][] = [[52, 5.9, 0.9], [76, 6.35, 1], [99, 6.5, 1.08], [122, 6.5, 1], [146, 6.4, 1.08], [170, 6.5, 0.94]]
  for (const side of [-1, 1]) {
    ring.forEach(([degrees, out, size], i) => {
      const angle = (side * degrees * Math.PI) / 180
      const [width, depth, height, rise] = [1.75 * size, 2 * size, 1.15 * size, 1.25 * size]
      mason.place(Math.sin(angle) * out, Math.cos(angle) * out - 0.9, angle + Math.PI, () => {
        mason.house({ width, depth, height, rise, walls: PALE, rows: 6, columns: 7, stone: true })
        const front = depth / 2
        mason.door(0, 0.18, front, 0, { steps: 2, color: '#2a4a94', lamp: i % 2 ? 0 : 0.36 })
        mason.window(0, height + rise * 0.36, front + 0.03, 0, 0.72)
        for (const x of [-1, 1]) mason.window(x * (width / 2 + 0.02), height * 0.62, 0, (x * Math.PI) / 2, 0.8)
        mason.window(0, height * 0.7, -front - 0.02, Math.PI, 0.85)
        mason.gild(new OctahedronGeometry(0.1, 0).scale(0.8, 1.9, 0.8).translate(0, height + rise + 0.28, front + 0.16))
      })
    })
  }
}

/** Площадь: чаша с хрустальным шаром, кипарисы кругом и стриженые кусты у входа. */
function garden(mason: Mason) {
  const middle = 2.1
  const disc = (low: number, high: number, tall: number, y: number, top: string, bottom = top) => mason.add(new CylinderGeometry(high, low, tall, 18).translate(0, y, middle), top, bottom)
  disc(1.02, 0.98, 0.14, 0.12, '#d8d2c6', '#a59e92')
  disc(0.8, 0.78, 0.26, 0.24, '#ebe6dc', '#b1aa9e')
  disc(0.66, 0.66, 0.03, 0.375, '#7fc2dc')
  mason.gild(new TorusGeometry(0.76, 0.045, 5, 22).rotateX(Math.PI / 2).translate(0, 0.38, middle))
  mason.add(new SphereGeometry(0.44, 14, 9).translate(0, 0.52, middle), '#f4fbff', '#86b8d2')
  const cypress = (x: number, z: number, size: number) => {
    mason.add(new CylinderGeometry(0.05 * size, 0.07 * size, 0.3 * size, 5).translate(x, 0.2 * size, z), '#5b3d25')
    for (const [y, radius, tall] of [[0.62, 0.33, 0.8], [1.05, 0.27, 0.8], [1.46, 0.18, 0.7]]) mason.add(new ConeGeometry(radius * size, tall * size, 8).translate(x, y * size, z), '#4f7a3c', '#264a2a')
  }
  for (const side of [-1, 1]) {
    for (const [degrees, size] of [[38, 0.92], [78, 1.05], [118, 1.1]]) {
      const angle = (degrees * Math.PI) / 180
      cypress(side * Math.sin(angle) * 2.55, middle - 0.2 + Math.cos(angle) * 2.1, size)
    }
    for (let i = 0; i < 4; i += 1) {
      const angle = 0.62 + i * 0.24
      mason.add(new IcosahedronGeometry(0.24, 1).scale(1, 0.95, 1).translate(side * Math.sin(angle) * 3.95, 0.28, 1.75 + Math.cos(angle) * 3.95), '#5f8a42', '#2f5730')
    }
  }
}
