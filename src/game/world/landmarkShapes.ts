import { BoxGeometry, BufferGeometry, ConeGeometry, CylinderGeometry, ExtrudeGeometry, Float32BufferAttribute, IcosahedronGeometry, OctahedronGeometry, Shape, TorusGeometry } from 'three'
import { GREY_STONE, Mason, voussoirs, type CastlePlan } from '../castles/masonry.ts'
import { once } from '../math.ts'
import { lump } from './shapes.ts'
import { Skin } from './skins.ts'

const OAK_DARK = '#3f2919'
const IRON = '#3b3734'
const GOLD: [string, string] = ['#e3b548', '#a87c25']
const STONES = ['#b5ad9c', '#a9a190', '#c0b8a6', '#9d9585']

const mason = (seed: number) => new Mason({ ...GREY_STONE, stones: STONES, roofs: STONES }, seed)

/** Фонарь у дороги: каменное основание, точёный столб, кованый завиток и клетка со стеклом. */
export const roadLantern = once((): CastlePlan => {
  const work = mason(11)
  const post = (low: number, high: number, tall: number, y: number, top: string, bottom = top) => work.add(new CylinderGeometry(high, low, tall, 10).translate(0, y, 0), top, bottom)
  work.add(new CylinderGeometry(0.15, 0.19, 0.14, 8).translate(0, 0.05, 0), '#a39a8a', '#6d665a')
  work.add(new CylinderGeometry(0.1, 0.14, 0.09, 8).translate(0, 0.16, 0), '#b4ab9a', '#8d8577')
  post(0.062, 0.046, 1.42, 0.88, '#5f432c', '#3c2b1d')
  for (const y of [0.24, 0.62, 1.5]) post(0.07, 0.07, 0.045, y, IRON)
  work.add(new IcosahedronGeometry(0.062, 1).translate(0, 1.64, 0), IRON)
  // Кронштейн и поддерживающий его завиток.
  work.box([0.035, 0.035, 0.42], [0, 1.56, 0.2], IRON)
  work.add(new TorusGeometry(0.17, 0.014, 5, 12, Math.PI / 2).rotateY(-Math.PI / 2).translate(0, 1.38, 0.21).rotateX(0), IRON)
  work.add(new TorusGeometry(0.045, 0.012, 5, 12, Math.PI * 1.5).rotateY(-Math.PI / 2).translate(0, 1.6, 0.4), IRON)
  work.box([0.014, 0.07, 0.014], [0, 1.52, 0.33], IRON)
  work.cage(0, 1.33, 0.33, 0.15, 0.2)
  return work.finish()
})

/** Лагерь путников: палатки на растяжках, котелок над костром, спальники и бревно. */
export const campShape = once((): BufferGeometry => {
  const work = mason(23)
  tent(work, -1.3, -1, 0.5, ['#dccba2', '#a18a60'], '#c7b182')
  tent(work, 1.1, -1.3, -0.4, ['#b23c33', '#6e2320'], '#d9b85c')
  for (let i = 0; i < 11; i += 1) {
    const angle = (i / 11) * Math.PI * 2
    const size = 0.1 + (i % 3) * 0.018
    work.add(lump(Math.cos(angle) * 0.44, 0.06, 0.2 + Math.sin(angle) * 0.44, size, 0.7, i + 40), '#9a9283', '#5d574d', Skin.rock)
  }
  for (const turn of [0.5, 1.75, 3, 4.25, 5.5]) work.add(new CylinderGeometry(0.045, 0.06, 0.58, 9).rotateZ(Math.PI / 2 - 0.35).translate(0.16, 0.13, 0).rotateY(turn).translate(0, 0, 0.2), '#6b4a2f', '#35241a', Skin.bark)
  // Тренога с котелком.
  const top: [number, number, number] = [0, 1.32, 0.2]
  for (const turn of [0.4, 2.5, 4.6]) work.strut([Math.sin(turn) * 0.72, 0, 0.2 + Math.cos(turn) * 0.72], [-Math.sin(turn) * 0.06, 1.4, 0.2 - Math.cos(turn) * 0.06], 0.05, '#7a5a3a', OAK_DARK, 7)
  work.add(new TorusGeometry(0.05, 0.02, 5, 10).rotateX(Math.PI / 2).translate(...top), '#cdb88a')
  work.box([0.012, 0.34, 0.012], [0, 1.16, 0.2], IRON)
  work.add(new CylinderGeometry(0.17, 0.12, 0.2, 14).translate(0, 0.86, 0.2), '#4b4641', '#2b2622', Skin.iron)
  work.add(new TorusGeometry(0.17, 0.016, 5, 16).rotateX(Math.PI / 2).translate(0, 0.96, 0.2), '#5a544e', IRON, Skin.iron)
  work.add(new TorusGeometry(0.15, 0.01, 4, 14, Math.PI).translate(0, 0.96, 0.2), IRON)
  // Бревно вместо скамьи: кора и светлые спилы.
  work.add(new CylinderGeometry(0.15, 0.16, 1.2, 14, 1, true).rotateZ(Math.PI / 2).translate(0, 0.14, 1.25), '#7a5a40', '#46311f', Skin.bark)
  for (const side of [-1, 1]) work.add(new CylinderGeometry(0.15, 0.15, 0.02, 14).rotateZ(Math.PI / 2).translate(side * 0.6, 0.14, 1.25), '#c79f68', '#a47a48', Skin.wood)
  // Скатанные спальники и мешок.
  for (const [x, z, turn, color] of [[-0.95, 0.55, 0.6, '#5f7f8c'], [0.92, 0.62, -0.5, '#8a5a3c']] as const) {
    work.place(x, z, turn, () => {
      work.add(new CylinderGeometry(0.12, 0.12, 0.62, 14).rotateZ(Math.PI / 2).translate(0, 0.12, 0), color, '#3d3a36', Skin.plain)
      for (const dx of [-0.18, 0.18]) work.add(new CylinderGeometry(0.126, 0.126, 0.035, 14, 1, true).rotateZ(Math.PI / 2).translate(dx, 0.12, 0), '#4a321f')
    })
  }
  return work.finish().body
})

/** Палатка: полотно провисает между коньком и колышками, вход откинут, видна подкладка. */
function tent(work: Mason, x: number, z: number, turn: number, [top, bottom]: [string, string], trim: string) {
  const [half, tall, long] = [0.88, 1.28, 0.92]
  const [across, along] = [6, 6]
  work.place(x, z, turn, () => {
    for (const side of [-1, 1]) {
      const point = (i: number, k: number): [number, number, number] => {
        const t = i / across
        const depth = (k / along) * 2 - 1
        // Ткань тянется к кольям, посередине слегка проваливается.
        const sag = Math.sin(t * Math.PI) * 0.09 + (1 - depth * depth) * 0.05 * (1 - t)
        return [side * (half * t - sag * 0.4), tall * (1 - t) - sag + 0.02, depth * long * (1 + t * 0.06)]
      }
      for (const [grow, color, low] of [[0, top, bottom], [0.02, trim, '#7d6a48']] as const) {
        const values: number[] = []
        for (let i = 0; i < across; i += 1) {
          for (let k = 0; k < along; k += 1) {
            const corner = [point(i, k), point(i + 1, k), point(i + 1, k + 1), point(i, k + 1)].map(([px, py, pz]) => [px - side * grow, py - grow, pz * (1 - grow)])
            const order = (side > 0) === (grow === 0) ? [0, 2, 1, 0, 3, 2] : [0, 1, 2, 0, 2, 3]
            for (const n of order) values.push(...corner[n])
          }
        }
        const cloth = new BufferGeometry()
        cloth.setAttribute('position', new Float32BufferAttribute(values, 3))
        cloth.computeVertexNormals()
        work.add(cloth, color, low, Skin.plaster, 1.4)
      }
      // Кайма по краю входа и откинутая пола.
      work.strut([0, tall + 0.02, long + 0.01], [side * half, 0.03, long * 1.06 + 0.01], 0.045, trim, trim, 6)
      work.strut([0, tall + 0.02, -long - 0.01], [side * half, 0.03, -long * 1.06 - 0.01], 0.045, trim, trim, 6)
      for (const end of [-1, 1]) {
        work.strut([side * half * 0.92, 0.1, end * long], [side * (half + 0.36), 0, end * (long + 0.16)], 0.014, '#cdb88a', '#8d7a54', 4)
        work.strut([side * (half + 0.33), 0.13, end * (long + 0.15)], [side * (half + 0.4), -0.1, end * (long + 0.17)], 0.045, '#8a6440', OAK_DARK, 5)
      }
    }
    // Задняя стенка.
    const back = new Shape()
    back.moveTo(-half * 0.95, 0)
    back.lineTo(0, tall - 0.06)
    back.lineTo(half * 0.95, 0)
    work.add(new ExtrudeGeometry(back, { depth: 0.02, bevelEnabled: false }).translate(0, 0, -long + 0.04), bottom, '#4a3b2a', Skin.plain)
    for (const end of [-1, 1]) {
      work.strut([0, 0, end * long], [0, tall + 0.2, end * long], 0.055, '#7a5a3a', OAK_DARK, 8)
      work.add(new IcosahedronGeometry(0.045, 1).translate(0, tall + 0.23, end * long), ...GOLD)
      work.strut([0, tall + 0.1, end * long], [0, 0, end * (long + 0.75)], 0.014, '#cdb88a', '#8d7a54', 4)
      work.strut([0, 0.13, end * (long + 0.72)], [0, -0.1, end * (long + 0.8)], 0.045, '#8a6440', OAK_DARK, 5)
    }
    work.strut([0, tall + 0.02, -long - 0.06], [0, tall + 0.02, long + 0.06], 0.05, '#7a5a3a', OAK_DARK, 8)
  })
}

/** Памятник: круглые ступени, постамент с гербами, колонна и золотой орёл над ней. */
export const monumentShape = once((): CastlePlan => {
  const work = mason(31)
  const trim = GREY_STONE.trim
  const drum = (r: number, low: number, tall: number, y: number, top = trim[0], bottom = trim[1], sides = 32) => work.add(new CylinderGeometry(r, low, tall, sides).translate(0, y, 0), top, bottom, Skin.dressed)
  drum(1.42, 1.5, 0.7, -0.2, '#a39b8a', '#7d7566')
  drum(1.18, 1.22, 0.16, 0.22, '#b7af9d', '#968e7e')
  drum(0.94, 0.98, 0.16, 0.37)
  work.box([1.02, 0.14, 1.02], [0, 0.51, 0], ...trim)
  work.block([0.84, 0.66, 0.84], [0, 0.56, 0], 0, STONES, [0.5, 0.22])
  work.box([0.94, 0.07, 0.94], [0, 1.22, 0], trim[0])
  work.box([1.08, 0.1, 1.08], [0, 1.3, 0], ...trim)
  work.box([0.92, 0.08, 0.92], [0, 1.38, 0], trim[0])
  // Гербы на четырёх сторонах, шары по углам.
  for (let side = 0; side < 4; side += 1) {
    work.place(0, 0, (side * Math.PI) / 2, () => {
      const shield = new Shape()
      shield.moveTo(-0.19, 0.2)
      shield.lineTo(0.19, 0.2)
      shield.lineTo(0.19, -0.03)
      shield.quadraticCurveTo(0.17, -0.2, 0, -0.28)
      shield.quadraticCurveTo(-0.17, -0.2, -0.19, -0.03)
      work.add(new ExtrudeGeometry(shield, { depth: 0.03, bevelThickness: 0.015, bevelSize: 0.015, bevelSegments: 2 }).scale(1.12, 1.12, 1).translate(0, 0.9, 0.42), ...GOLD)
      work.add(new ExtrudeGeometry(shield, { depth: 0.03, bevelEnabled: false }).translate(0, 0.9, 0.44), side % 2 ? '#2c5fa3' : '#a3282f')
      work.box([0.05, 0.36, 0.02], [0, 0.88, 0.475], ...GOLD)
      work.box([0.27, 0.05, 0.02], [0, 0.95, 0.475], ...GOLD)
    })
    const angle = Math.PI / 4 + (side * Math.PI) / 2
    const [x, z] = [Math.sin(angle) * 0.62, Math.cos(angle) * 0.62]
    work.add(new CylinderGeometry(0.06, 0.09, 0.06, 12).translate(x, 1.37, z), ...trim, Skin.dressed)
    work.add(new IcosahedronGeometry(0.105, 2).translate(x, 1.48, z), trim[0], trim[1], Skin.dressed)
  }
  // Колонна с каннелюрами.
  drum(0.34, 0.38, 0.08, 1.46)
  drum(0.3, 0.33, 0.07, 1.53)
  const shaft = new CylinderGeometry(0.2, 0.255, 1.72, 48, 6)
  const position = shaft.getAttribute('position')
  for (let i = 0; i < position.count; i += 1) {
    const [x, z] = [position.getX(i), position.getZ(i)]
    const groove = 1 - (0.5 + 0.5 * Math.cos(Math.atan2(z, x) * 16)) ** 2 * 0.09
    position.setXYZ(i, x * groove, position.getY(i), z * groove)
  }
  shaft.computeVertexNormals()
  work.add(shaft.translate(0, 2.42, 0), '#d8d0be', '#aaa292', Skin.dressed)
  work.add(new TorusGeometry(0.21, 0.035, 8, 28).rotateX(Math.PI / 2).translate(0, 3.27, 0), ...GOLD)
  drum(0.33, 0.21, 0.16, 3.37)
  work.box([0.66, 0.08, 0.66], [0, 3.48, 0], ...trim)
  for (const x of [-1, 1]) for (const z of [-1, 1]) work.add(new TorusGeometry(0.055, 0.022, 6, 14).translate(x * 0.2, 3.39, z * 0.27), trim[0], trim[1], Skin.plain)
  // Орёл на шаре раскрыл крылья.
  work.gild(new IcosahedronGeometry(0.15, 3).translate(0, 3.66, 0))
  work.gild(new IcosahedronGeometry(0.13, 3).scale(0.8, 1.35, 0.85).rotateX(0.25).translate(0, 3.92, 0.01))
  work.gild(new IcosahedronGeometry(0.072, 2).translate(0, 4.13, 0.07))
  work.gild(new ConeGeometry(0.026, 0.1, 8).rotateX(Math.PI / 2 + 0.45).translate(0, 4.115, 0.16))
  work.gild(new BoxGeometry(0.15, 0.24, 0.025).rotateX(0.5).translate(0, 3.74, -0.13))
  for (const side of [-1, 1]) for (const feather of Mason.wing(side, 0.72, 8, 0.15, 1.75)) work.gild(feather.translate(side * 0.05, 3.94, -0.04))
  return work.finish()
})

/** Триумфальная арка: пилоны из кладки, клинчатый свод, карниз, гербы и зубцы. */
export const archShape = once((): CastlePlan => {
  const work = mason(47)
  const [open, spring, top, deep] = [0.84, 1.36, 3.02, 0.66]
  const gate = new Shape()
  gate.moveTo(-1.4, -0.6)
  gate.lineTo(-1.4, top)
  gate.lineTo(1.4, top)
  gate.lineTo(1.4, -0.6)
  gate.lineTo(open, -0.6)
  gate.lineTo(open, spring)
  gate.absarc(0, spring, open, 0, Math.PI, false)
  gate.lineTo(-open, -0.6)
  work.add(new ExtrudeGeometry(gate, { depth: deep, bevelEnabled: false, curveSegments: 20 }).translate(0, 0, -deep / 2), '#b9b1a0', '#857d6e', Skin.masonry, 1.35)
  voussoirs(open - 0.015, 0.3, deep + 0.14, 13).forEach((stone, i) => work.add(stone.translate(0, spring, 0), i % 2 ? '#c9c1af' : '#b3ab9a', '#a0988a', Skin.dressed))
  for (const side of [-1, 1]) {
    const x = side * 1.13
    work.box([0.76, 0.92, deep + 0.2], [x, -0.16, 0], ...GREY_STONE.plinth)
    work.box([0.7, 0.08, deep + 0.15], [x, 0.33, 0], GREY_STONE.trim[0])
    work.box([0.68, 0.09, deep + 0.14], [x, spring - 0.06, 0], ...GREY_STONE.trim)
    work.box([0.63, 0.06, deep + 0.08], [x, spring - 0.13, 0], ...GREY_STONE.mid)
    // Полуколонны по обе стороны проезда.
    for (const front of [-1, 1]) {
      const z = front * (deep / 2 + 0.03)
      work.add(new CylinderGeometry(0.075, 0.09, 2.02, 16).translate(side * 1.29, 1.42, z), '#d3cbb9', '#a59d8c', Skin.dressed)
      work.add(new CylinderGeometry(0.115, 0.08, 0.13, 16).translate(side * 1.29, 2.5, z), ...GREY_STONE.trim)
      work.add(new CylinderGeometry(0.09, 0.12, 0.08, 16).translate(side * 1.29, 0.4, z), ...GREY_STONE.trim)
    }
    work.lamp(side * 1.05, 1.86, deep / 2 + 0.32)
  }
  work.box([2.98, 0.1, deep + 0.2], [0, top - 0.36, 0], ...GREY_STONE.trim)
  work.box([3, 0.09, deep + 0.18], [0, top, 0], ...GREY_STONE.mid)
  for (let i = 0; i < 12; i += 1) for (const front of [-1, 1]) work.box([0.12, 0.1, 0.1], [-1.32 + i * 0.24, top - 0.08, front * (deep / 2 + 0.07)], ...GREY_STONE.trim)
  work.battlements(2.96, top + 0.12, 0, deep + 0.2)
  // Золотые розетки по сторонам свода.
  for (const side of [-1, 1]) for (const front of [-1, 1]) work.add(new OctahedronGeometry(0.09, 1).scale(1, 1, 0.5).translate(side * 0.92, 2.3, front * (deep / 2 + 0.01)), ...GOLD)
  return work.finish()
})
