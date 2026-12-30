import { BoxGeometry, CylinderGeometry, ExtrudeGeometry, Shape, type BufferGeometry } from 'three'
import type { Spot } from '../world/shapes.ts'
import { Skin, type SkinId } from '../world/skins.ts'
import { ball, bootParts, detailed, gathered, handParts, HEAD_Y, headParts, hood, hoop, lined, onCloth, panel, shell, swayed, tailored, tube, turned, worn, type Cloth, type Tones } from './figure.ts'
import { FIXED, limbPart, type Joint } from './folk.ts'

const HIP = 0.82
const KNEE = 0.44
const SHOULDER = 1.27
const SKIN: Tones = ['#eab98f', '#d49a72']
const STEEL: Tones = ['#c3cad0', '#7f8a94']
const GOLD: Tones = ['#e6bb4a', '#b08326']
const WOOD: Tones = ['#94683d', '#5b3d25']
const LEATHER: Tones = ['#7a4e2b', '#4a2f1b']

interface Arm {
  hand: Spot
  swing: number
  /** Направление древка в кулаке. Без него кисть просто опущена. */
  grip?: Spot
}

interface Look {
  skin?: Tones
  hair: Tones
  eyes?: string
  soft?: boolean
  mane?: number
  beard?: Tones
  tunic: Tones
  sleeves?: Tones
  legs?: Tones
  boots?: Tones
  belt?: Tones
  /** Длинное платье или мантия вместо короткой туники. */
  gown?: Tones
  mail?: boolean
  right?: Arm
  left?: Arm
  /** Стоит на месте и работает: ноги не шагают. */
  planted?: boolean
}

const HEAD: Joint = [1.36, 0, 0, -1]

const COAT = tailored({
  sizes: [[0.58, 0.262, 0.214], [0.72, 0.222, 0.178], [0.91, 0.17, 0.134], [1.02, 0.172, 0.137], [1.16, 0.194, 0.146], [1.26, 0.186, 0.124], [1.325, 0.128, 0.094], [1.375, 0.076, 0.07]],
  folds: { count: 11, depth: 0.055, from: 0.9 },
})
const GOWN = tailored({
  sizes: [[0.035, 0.355, 0.322], [0.3, 0.292, 0.254], [0.62, 0.226, 0.19], [0.86, 0.166, 0.136], [0.96, 0.152, 0.124], [1.06, 0.165, 0.142], [1.16, 0.178, 0.162], [1.26, 0.172, 0.122], [1.325, 0.118, 0.09], [1.375, 0.072, 0.066]],
  folds: { count: 13, depth: 0.075, from: 0.88 },
})

/** Человек ростом 1.7: лицо, волосы, складки одежды, пояс с пряжкой, сапоги. Лицом вперёд, ступни на нуле. */
function body(look: Look): { parts: BufferGeometry[]; cloth: Cloth } {
  const { skin = SKIN, tunic, sleeves = tunic, legs = ['#6b5a45', '#4d4032'], boots = LEATHER, belt = LEATHER, gown, planted, mail = false } = look
  const cloth = gown ? GOWN : COAT
  const parts = headParts({ ...look, skin }, HEAD)
  const add = (geometry: BufferGeometry, tones: Tones, kind: SkinId = Skin.cloth, joint = FIXED) => parts.push(limbPart(geometry, ...tones, joint, kind))
  for (const side of [-1, 1]) {
    const swing = planted ? 0 : side * (gown ? 0.3 : 0.55)
    const x = side * 0.105
    if (!gown) add(tube([[x * 0.92, HIP + 0.05, 0], [x, 0.63, 0.012], [x, KNEE - 0.04, 0.006]], [0.1, 0.09, 0.066], 14, 8, 0.02), legs, mail ? Skin.iron : Skin.cloth, [HIP, 0, swing, 0])
    parts.push(...bootParts(x, KNEE - 0.05, boots, [HIP, 0, swing, KNEE], mail))
  }
  const waist = 0.915
  const low = gown ? 0.035 : 0.58
  parts.push(swayed(limbPart(worn(cloth, low, waist, gown ? 12 : 8, 40), ...(gown ?? tunic), FIXED, Skin.cloth), HIP + 0.06, planted ? 0 : gown ? 0.2 : 0.26))
  parts.push(swayed(limbPart(lined(cloth, low, low + (gown ? 0.3 : 0.18), 40), (gown ?? tunic)[1], '#2b211a', FIXED, Skin.cloth), HIP + 0.06, planted ? 0 : gown ? 0.2 : 0.26))
  add(worn(cloth, waist, 1.375, 14, 32), tunic)
  // Пояс, пряжка и свободный конец ремня.
  add(shell(5, 32, (angle, t) => cloth(angle, 0.885 + t * 0.06, t === 0 || t === 1 ? 0.002 : 0.012)), belt, Skin.plain)
  const front = cloth(0, 0.915, 0.02)
  add(hoop(0.032, 0.0075, 6, 16).scale(1, 0.88, 1).translate(...front), GOLD, Skin.gilt)
  add(new BoxGeometry(0.008, 0.05, 0.008).translate(0.004, front[1], front[2] + 0.004), GOLD, Skin.gilt)
  if (!gown) add(tube([[0.045, 0.905, front[2] - 0.004], [0.062, 0.86, front[2] + 0.018], [0.058, 0.77, front[2] + 0.045]], [0.012, 0.012, 0.007], 6, 5), belt, Skin.plain)

  for (const side of [-1, 1]) {
    const { hand = [side * 0.28, 0.83, 0.1] as Spot, swing, grip } = (side > 0 ? look.right : look.left) ?? { swing: -side * 0.45 }
    const joint: Joint = [SHOULDER, 0, swing, 0]
    const start: Spot = [side * 0.2, SHOULDER, -0.004]
    const elbow: Spot = [side * 0.292, (SHOULDER + hand[1]) / 2 - 0.02, hand[2] * 0.22 - 0.045]
    const toward = (t: number): Spot => [elbow[0] + (hand[0] - elbow[0]) * t, elbow[1] + (hand[1] - elbow[1]) * t, elbow[2] + (hand[2] - elbow[2]) * t]
    const middle: Spot = [(start[0] + elbow[0]) / 2 + side * 0.012, (start[1] + elbow[1]) / 2, (start[2] + elbow[2]) / 2 - 0.008]
    const wrist = toward(grip ? 0.76 : 0.9)
    const loose = gown || mail ? 0 : 0.012
    add(tube([[side * 0.135, SHOULDER - 0.005, -0.004], start, middle, elbow, toward(0.45), wrist], [0.07, 0.081, 0.071, 0.06 + loose * 0.3, 0.059 + loose, 0.045], 14, 16, mail ? 0 : 0.03), sleeves, mail ? Skin.iron : Skin.cloth, joint)
    // Манжета, запястье и кисть.
    add(tube([toward(grip ? 0.66 : 0.8), wrist], [0.052, 0.05], 12, 3), mail ? LEATHER : [sleeves[1], sleeves[1]], mail ? Skin.plain : Skin.cloth, joint)
    add(tube([wrist, toward(grip ? 0.9 : 1)], [0.034, 0.031], 10, 2), mail ? LEATHER : skin, Skin.plain, joint)
    parts.push(...handParts(side, elbow, hand, mail ? LEATHER : skin, joint, grip))
  }
  return { parts, cloth }
}

/** Предмет в руке качается вместе с ней. */
const held = (swing: number): Joint => [SHOULDER, 0, swing, 0]
const POLE: Spot = [0, 1, 0]

/** Соломенная шляпа с волнистыми полями и лентой. */
function strawHat(ribbon: Tones): BufferGeometry[] {
  const droop = (angle: number, t: number) => (t > 0.05 && t < 0.72 ? Math.sin(angle * 3 + 0.6) * 0.014 - Math.cos(angle * 2) * 0.01 : 0)
  const straw = (profile: [number, number][]) => turned(profile, 34, droop).rotateX(0.05).translate(0, 0, -0.008)
  return [
    limbPart(straw([[0.155, 1.655], [0.27, 1.655], [0.345, 1.668], [0.352, 1.678], [0.27, 1.678], [0.182, 1.688]]), '#e2c274', '#a8863f', HEAD, Skin.thatch, 3.2),
    limbPart(straw([[0.18, 1.68], [0.176, 1.74], [0.158, 1.8], [0.115, 1.842], [0.05, 1.848], [0.001, 1.838]]), '#ecd088', '#c6a355', HEAD, Skin.thatch, 3.2),
    limbPart(straw([[0.183, 1.686], [0.187, 1.69], [0.183, 1.724], [0.177, 1.728]]), ...ribbon, HEAD, Skin.cloth),
    limbPart(tube([[0.17, 1.71, -0.06], [0.2, 1.69, -0.13], [0.19, 1.65, -0.2]], [0.012, 0.016, 0.006], 6, 5), ...ribbon, HEAD, Skin.cloth),
  ]
}

function farmer(tunic: Tones, hair: Tones, tool: 'fork' | 'hoe' | 'crook'): BufferGeometry {
  const work = tool === 'hoe'
  const look: Look = { hair, tunic, sleeves: ['#eadfc4', '#c9b995'], beard: work ? undefined : hair, planted: work, mane: tool === 'crook' ? 0.2 : 0.1 }
  const shaft: Spot = [0.38, 0.74, -0.74]
  if (work) {
    look.right = { hand: [0.12, 1.02, 0.36], swing: 0.5, grip: shaft }
    look.left = { hand: [-0.03, 0.84, 0.54], swing: 0.5, grip: shaft }
  } else look.right = { hand: [0.33, 1.02, 0.2], swing: 0.1, grip: POLE }
  const { parts, cloth } = body(look)
  const arm = held(0.1)
  if (tool === 'crook') {
    // Капюшон с пелериной и посох с загнутым концом.
    const green: Tones = ['#76855a', '#4c5836']
    parts.push(limbPart(hood(0.26, 0.6, 0.25, 0.012), ...green, HEAD, Skin.cloth))
    parts.push(limbPart(hood(0.235, 0.56, 0.25, 0), green[1], '#39422a', HEAD, Skin.cloth))
    const cape = tailored({ sizes: [[1.1, 0.292, 0.205], [1.2, 0.272, 0.18], [1.29, 0.2, 0.14], [1.37, 0.108, 0.1], [1.42, 0.1, 0.098]], folds: { count: 12, depth: 0.035, from: 1.32 } })
    parts.push(limbPart(worn(cape, 1.1, 1.42, 8, 40), ...green, FIXED, Skin.cloth), limbPart(lined(cape, 1.1, 1.2, 40), '#39422a', '#2b3220', FIXED, Skin.cloth))
    parts.push(limbPart(tube([[0.332, 0.02, 0.2], [0.328, 0.9, 0.2], [0.332, 1.68, 0.2], [0.31, 1.82, 0.2], [0.24, 1.86, 0.2], [0.185, 1.8, 0.2], [0.21, 1.73, 0.2]], [0.021, 0.022, 0.02, 0.018, 0.017, 0.016, 0.014], 9, 26, 0.04), ...WOOD, arm, Skin.wood))
    // Сумка через плечо.
    parts.push(limbPart(shell(6, 18, (angle, t) => [Math.sign(Math.sin(angle)) * Math.abs(Math.sin(angle)) ** 0.6 * 0.095 * (1 - (t - 0.35) ** 2 * 0.4) - 0.255, 0.7 + t * 0.17, Math.sign(Math.cos(angle)) * Math.abs(Math.cos(angle)) ** 0.7 * 0.05 * Math.sqrt(1.05 - t * t) + 0.05]), ...LEATHER, FIXED, Skin.plain))
    parts.push(limbPart(tube([[-0.25, 0.86, 0.07], [-0.12, 1.06, 0.165], [0.06, 1.24, 0.16], [0.16, 1.33, 0.02]], [0.014, 0.014, 0.014, 0.014], 6, 12), ...LEATHER, FIXED, Skin.plain))
    return gathered(parts)
  }
  parts.push(...strawHat(work ? ['#3f6f78', '#2a4c53'] : ['#a5392f', '#7a241f']))
  // Лямки с пуговицами, ворот на шнурке и заплата.
  for (const side of [-1, 1]) {
    const line: Spot[] = [1.31, 1.2, 1.06, 0.94].map((y, i) => cloth(side * [0.95, 0.62, 0.5, 0.46][i], y, 0.007))
    parts.push(limbPart(tube(line, [0.017, 0.018, 0.018, 0.017], 6, 10), ...LEATHER, FIXED, Skin.plain))
    parts.push(limbPart(ball(0.014, 8, 6).translate(...cloth(side * 0.46, 0.965, 0.024)), ...GOLD, FIXED, Skin.gilt))
  }
  parts.push(limbPart(onCloth(cloth, [-0.24, 0.24], [1.21, 1.345], 0.004), '#eadfc4', '#c9b995', FIXED, Skin.cloth))
  for (const y of [1.235, 1.275, 1.315]) for (const side of [-1, 1]) parts.push(limbPart(tube([cloth(side * 0.2, y - 0.012, 0.01), cloth(-side * 0.2, y + 0.012, 0.012)], [0.004, 0.004], 5, 3), ...LEATHER, FIXED, Skin.plain))
  parts.push(swayed(limbPart(onCloth(cloth, [0.35, 0.78], [0.66, 0.76], 0.008), '#c98f3f', '#a87430', FIXED, Skin.cloth), HIP + 0.06, work ? 0 : 0.26))
  if (work) {
    const swing = held(0.5)
    const along = (t: number): Spot => [0.12 + shaft[0] * t, 1.02 + shaft[1] * t, 0.36 + shaft[2] * t]
    const [end, blade] = [along(0.34), along(-0.86)]
    parts.push(limbPart(tube([end, along(-0.25), blade], [0.017, 0.02, 0.019], 9, 8), ...WOOD, swing, Skin.wood))
    parts.push(limbPart(new CylinderGeometry(0.026, 0.028, 0.08, 10).rotateX(0.78).rotateZ(-0.35).translate(...along(-0.83)), ...STEEL, swing, Skin.iron))
    const iron = new Shape()
    iron.moveTo(-0.035, 0.02)
    iron.lineTo(0.035, 0.02)
    iron.quadraticCurveTo(0.05, -0.08, 0.1, -0.2)
    iron.quadraticCurveTo(0, -0.225, -0.1, -0.2)
    iron.quadraticCurveTo(-0.05, -0.08, -0.035, 0.02)
    parts.push(limbPart(new ExtrudeGeometry(iron, { depth: 0.008, bevelThickness: 0.004, bevelSize: 0.004, bevelSegments: 1, curveSegments: 6 }).rotateX(0.55).translate(...blade), ...STEEL, swing, Skin.iron))
    return gathered(parts)
  }
  // Вилы: изогнутые зубья на поперечине.
  parts.push(limbPart(tube([[0.33, 0.03, 0.2], [0.332, 0.8, 0.2], [0.33, 1.5, 0.2]], [0.019, 0.021, 0.018], 9, 12, 0.03), ...WOOD, arm, Skin.wood))
  parts.push(limbPart(new CylinderGeometry(0.022, 0.024, 0.09, 10).translate(0.33, 1.49, 0.2), ...STEEL, arm, Skin.iron))
  for (const x of [-1, 0, 1]) parts.push(limbPart(tube([[0.33, 1.52, 0.2], [0.33 + x * 0.075, 1.555, 0.205], [0.33 + x * 0.092, 1.66, 0.225], [0.33 + x * 0.088, 1.83, 0.21]], [0.012, 0.011, 0.0095, 0.003], 7, 11), ...STEEL, arm, Skin.iron))
  return gathered(parts)
}

function woman(gown: Tones, bodice: Tones, scarf: Tones | null): BufferGeometry {
  const hair: Tones = scarf ? ['#8a5a32', '#5e3a1e'] : ['#c9893f', '#8f5a26']
  const { parts, cloth } = body({
    hair, soft: true, eyes: scarf ? '#4a3322' : '#3d6a8a', mane: scarf ? 0 : 0.5, skin: ['#f0c5a0', '#dca37e'],
    tunic: bodice, sleeves: ['#f1e8d4', '#cdbf9f'], gown,
    right: { hand: [0.355, 1.03, 0.2], swing: 0.08, grip: [1, 0, 0] },
  })
  // Фартук с завязками, кайма подола, вырез рубашки и шнуровка корсажа.
  const sway = (part: BufferGeometry) => swayed(part, HIP + 0.06, 0.2)
  parts.push(sway(limbPart(onCloth(cloth, [-0.72, 0.72], [0.2, 0.9], 0.013, 14, 12), '#f6efdf', '#d8ccb2', FIXED, Skin.cloth)))
  parts.push(sway(limbPart(onCloth(cloth, [-0.72, 0.72], [0.235, 0.262], 0.019, 14, 2), ...scarf ?? gown, FIXED, Skin.cloth)))
  parts.push(sway(limbPart(shell(3, 40, (angle, t) => cloth(angle, 0.06 + t * 0.045, t === 0 || t === 1 ? 0 : 0.008)), bodice[0], bodice[1], FIXED, Skin.cloth)))
  parts.push(limbPart(onCloth(cloth, [-0.62, 0.62], [1.225, 1.372], 0.006, 10, 5), '#f6efdf', '#dcd0b6', FIXED, Skin.cloth))
  parts.push(limbPart(tube([-0.7, -0.35, 0, 0.35, 0.7].map((angle, i) => cloth(angle, [1.33, 1.24, 1.212, 1.24, 1.33][i], 0.008)), [0.009, 0.01, 0.01, 0.01, 0.009], 6, 12), ...bodice, FIXED, Skin.cloth))
  for (let i = 0; i < 4; i += 1) for (const side of [-1, 1]) parts.push(limbPart(tube([cloth(side * 0.17, 0.985 + i * 0.05, 0.006), cloth(-side * 0.17, 1.02 + i * 0.05, 0.008)], [0.004, 0.004], 5, 3), '#f1e8d4', '#cdbf9f', FIXED, Skin.plain))
  for (const side of [-1, 1]) parts.push(limbPart(tube([[side * 0.02, 0.9, -0.13], [side * 0.07, 0.86, -0.17], [side * 0.06, 0.66, -0.235]], [0.014, 0.02, 0.012], 6, 7), '#f6efdf', '#d8ccb2', FIXED, Skin.cloth))
  if (scarf) {
    // Платок, завязанный под подбородком.
    parts.push(limbPart(hood(0.2, 0.66, 0.12, 0.018), ...scarf, HEAD, Skin.cloth))
    parts.push(limbPart(tube([[-0.13, 1.5, 0.04], [-0.07, 1.41, 0.1], [0, 1.385, 0.125], [0.07, 1.41, 0.1], [0.13, 1.5, 0.04]], [0.012, 0.02, 0.022, 0.02, 0.012], 8, 14, 0.05), ...scarf, HEAD, Skin.cloth))
    for (const side of [-1, 1]) parts.push(limbPart(tube([[0, 1.385, 0.135], [side * 0.03, 1.35, 0.155], [side * 0.045, 1.29, 0.165]], [0.015, 0.018, 0.006], 7, 6), ...scarf, HEAD, Skin.cloth))
    parts.push(limbPart(tube([[0, 1.52, -0.17], [0, 1.42, -0.19], [0, 1.27, -0.175]], [0.1, 0.075, 0.012], 14, 8, 0.04), ...scarf, HEAD, Skin.cloth))
  } else {
    // Две косы с лентами и венок из полевых цветов.
    for (const side of [-1, 1]) {
      const braid: Spot[] = [[side * 0.11, 1.5, -0.06], [side * 0.155, 1.38, 0.01], [side * 0.15, 1.24, 0.115], [side * 0.13, 1.06, 0.155]]
      const line = tube(braid, [0.034, 0.034, 0.03, 0.02], 10, 30)
      const position = line.getAttribute('position')
      for (let i = 0; i < position.count; i += 1) position.setX(i, position.getX(i) + Math.sin(position.getY(i) * 95) * 0.007)
      line.computeVertexNormals()
      parts.push(limbPart(line, ...hair, HEAD, Skin.cloth), limbPart(hoop(0.019, 0.009, 6, 12).rotateX(Math.PI / 2).translate(side * 0.131, 1.075, 0.154), ...gown, HEAD, Skin.cloth))
      parts.push(limbPart(tube([[side * 0.13, 1.06, 0.155], [side * 0.128, 0.99, 0.158]], [0.018, 0.008], 8, 3), ...hair, HEAD, Skin.cloth))
    }
    for (let i = 0; i < 15; i += 1) {
      const angle = (i / 15) * Math.PI * 2
      const at: Spot = [Math.sin(angle) * 0.158, HEAD_Y + 0.098 + Math.cos(angle) * 0.026, Math.cos(angle) * 0.172 - 0.002]
      const petal = i % 3 === 0 ? '#e2574a' : i % 3 === 1 ? '#f4ecdc' : '#6f86d8'
      parts.push(limbPart(ball(0.0235, 8, 6).translate(...at), petal, petal, HEAD, Skin.leaf, 4), limbPart(ball(0.011, 6, 5).translate(at[0] * 1.13, at[1], at[2] * 1.12), '#f0c45c', '#d9a53c', HEAD, Skin.plain))
      parts.push(limbPart(ball(0.02, 6, 4).scale(1.5, 0.45, 0.8).rotateY(angle).translate(Math.sin(angle + 0.2) * 0.158, at[1] - 0.012, Math.cos(angle + 0.2) * 0.17), '#6f9440', '#3f6630', HEAD, Skin.plain))
    }
  }
  // Корзина с яблоками: плетёная, с витой ручкой и салфеткой.
  const arm = held(0.08)
  const [bx, by, bz] = [0.37, 0.76, 0.2]
  const weave = (geometry: BufferGeometry) => geometry.translate(bx, by, bz)
  parts.push(limbPart(weave(turned([[0.001, 0.004], [0.1, 0], [0.116, 0.03], [0.134, 0.075], [0.15, 0.125], [0.142, 0.125], [0.12, 0.06]], 26)), '#c39a5b', '#8f6a38', arm, Skin.planks, 5))
  for (const [y, r] of [[0.008, 0.106], [0.128, 0.15]]) parts.push(limbPart(weave(hoop(r, 0.0105, 6, 26).rotateX(Math.PI / 2).translate(0, y, 0)), '#b98d4e', '#8f6a38', arm, Skin.wood))
  parts.push(limbPart(weave(tube([[-0.146, 0.125, 0], [-0.12, 0.23, 0], [-0.05, 0.27, 0], [0.05, 0.27, 0], [0.12, 0.23, 0], [0.146, 0.125, 0]], [0.009, 0.01, 0.011, 0.011, 0.01, 0.009], 8, 20, 0.12)), '#b98d4e', '#8f6a38', arm, Skin.wood))
  for (let i = 0; i < 8; i += 1) {
    const [angle, out] = i ? [i * 0.9, 0.083] : [0, 0]
    parts.push(limbPart(weave(ball(0.043, 12, 9).translate(Math.cos(angle) * out, i ? 0.128 : 0.158, Math.sin(angle) * out)), i % 3 === 1 ? '#d9c04a' : '#d63a2c', i % 3 === 1 ? '#a88a26' : '#8f1f1a', arm, Skin.plain))
    parts.push(limbPart(weave(new CylinderGeometry(0.0025, 0.0035, 0.024, 5).translate(Math.cos(angle) * out, i ? 0.178 : 0.208, Math.sin(angle) * out)), '#4a321f', '#4a321f', arm, Skin.plain))
  }
  return gathered(parts)
}

/** Стражник в цветах рыцаря: железная шапка, кольчуга, накидка с крестом, щит и копьё с вымпелом. */
function guard(): BufferGeometry {
  const red: Tones = ['#b02832', '#74161f']
  const mail: Tones = ['#9aa3ab', '#69737c']
  const spear = held(0.06)
  const guardArm = held(0.08)
  const { parts, cloth } = body({ hair: ['#4a3626', '#33251a'], tunic: red, sleeves: mail, legs: ['#8b959e', '#5f6972'], boots: ['#8b949c', '#4b535b'], mail: true, right: { hand: [0.34, 1.0, 0.2], swing: 0.06, grip: POLE }, left: { hand: [-0.33, 0.96, 0.2], swing: 0.08, grip: POLE } })
  const gold = (part: BufferGeometry) => parts.push(limbPart(part, ...GOLD, FIXED, Skin.gilt))
  gold(onCloth(cloth, [-0.13, 0.13], [0.97, 1.3], 0.007, 3, 8))
  gold(onCloth(cloth, [-0.52, 0.52], [1.13, 1.185], 0.0075, 10, 2))
  parts.push(swayed(limbPart(shell(3, 40, (angle, t) => cloth(angle, 0.585 + t * 0.03, t === 0 || t === 1 ? 0 : 0.008)), ...GOLD, FIXED, Skin.gilt), HIP + 0.06, 0.26))
  for (const side of [-1, 1]) {
    // Наплечник из трёх пластин, налокотник и наголенник.
    for (let i = 0; i < 3; i += 1) {
      const plate = ball(0.105 - i * 0.006, 18, 8, 0, Math.PI * 2, 0, 1.32).scale(1, 0.86, 1.08)
      parts.push(limbPart(plate.rotateZ(-side * (0.5 + i * 0.22)).translate(side * (0.205 + i * 0.03), 1.285 - i * 0.042, -0.004), ...STEEL, [SHOULDER, 0, side > 0 ? 0.06 : 0.08, 0], Skin.iron))
    }
    const boot: Joint = [HIP, 0, side * 0.55, KNEE]
    parts.push(limbPart(ball(0.076, 14, 10).scale(1, 1.05, 0.72).translate(side * 0.105, KNEE - 0.012, 0.042), ...STEEL, boot, Skin.iron))
  }
  // Кольчужный капюшон и железная шапка с гребнем.
  parts.push(limbPart(hood(0.17, 0.5, 0.3, 0.01), ...mail, HEAD, Skin.iron))
  parts.push(limbPart(worn(tailored({ sizes: [[1.2, 0.232, 0.176], [1.3, 0.205, 0.15], [1.4, 0.11, 0.108], [1.46, 0.1, 0.1]] }), 1.2, 1.46, 7, 32), ...mail, FIXED, Skin.iron))
  const helmet = (profile: [number, number][]) => turned(profile, 34)
  parts.push(limbPart(helmet([[0.17, 1.662], [0.235, 1.64], [0.293, 1.612], [0.3, 1.618], [0.24, 1.655], [0.192, 1.69]]), ...STEEL, HEAD, Skin.iron))
  parts.push(limbPart(helmet([[0.193, 1.684], [0.194, 1.74], [0.178, 1.8], [0.14, 1.858], [0.08, 1.895], [0.001, 1.905]]), ...STEEL, HEAD, Skin.iron))
  parts.push(limbPart(helmet([[0.194, 1.692], [0.203, 1.697], [0.203, 1.722], [0.195, 1.727]]), ...GOLD, HEAD, Skin.gilt))
  for (let i = 0; i < 12; i += 1) parts.push(limbPart(ball(0.0085, 6, 5).translate(Math.sin((i / 12) * Math.PI * 2) * 0.204, 1.709, Math.cos((i / 12) * Math.PI * 2) * 0.204), ...STEEL, HEAD, Skin.iron))
  parts.push(limbPart(tube([[0, 1.72, 0.195], [0, 1.84, 0.165], [0, 1.918, 0], [0, 1.84, -0.165], [0, 1.72, -0.195]], [0.008, 0.013, 0.016, 0.013, 0.008], 6, 18), ...GOLD, HEAD, Skin.gilt))
  // Копьё с гранёным наконечником и раздвоенным вымпелом.
  parts.push(limbPart(tube([[0.34, 0.02, 0.2], [0.34, 1.1, 0.2], [0.34, 2.16, 0.2]], [0.02, 0.021, 0.017], 10, 8), ...WOOD, spear, Skin.wood))
  parts.push(limbPart(turned([[0.02, 2.1], [0.026, 2.12], [0.024, 2.2], [0.03, 2.22], [0.018, 2.24]], 14).translate(0.34, 0, 0.2), ...GOLD, spear, Skin.gilt))
  parts.push(limbPart(shell(4, 4, (angle, t) => [0.34 + Math.sin(angle) * [0.016, 0.055, 0.042, 0.02, 0.001][Math.round(t * 4)], 2.23 + [0, 0.07, 0.16, 0.25, 0.32][Math.round(t * 4)], 0.2 + Math.cos(angle) * [0.012, 0.016, 0.013, 0.008, 0.001][Math.round(t * 4)]]), ...STEEL, spear, Skin.iron))
  const wave = (u: number, v: number, z: number): Spot => {
    const long = 0.4 * u * (1 - Math.max(0, 0.32 - Math.abs(v - 0.5) * 0.64) * u ** 3)
    return [0.355 + long, 1.88 + v * 0.2 * (1 - u * 0.16) + u * 0.016, 0.2 + z + Math.sin(u * 7) * 0.022 * u]
  }
  parts.push(limbPart(panel(12, 6, (u, v) => wave(u, v, 0.002)), ...red, spear, Skin.cloth), limbPart(panel(12, 6, (u, v) => wave(1 - u, v, -0.002)), ...red, spear, Skin.cloth))
  // Щит: выпуклая доска, золотой обод, крест и умбон.
  const outline = (grow: number) => {
    const shape = new Shape()
    const g = grow
    shape.moveTo(-0.19 * g, 0.24 * g)
    shape.quadraticCurveTo(0, 0.3 * g, 0.19 * g, 0.24 * g)
    shape.quadraticCurveTo(0.205 * g, -0.1 * g, 0, -0.33 * g)
    shape.quadraticCurveTo(-0.205 * g, -0.1 * g, -0.19 * g, 0.24 * g)
    return shape
  }
  const plate = (shape: Shape, depth: number, z: number, bevel = 0.01) => new ExtrudeGeometry(shape, { depth, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 2, curveSegments: 14 }).translate(0, 0, z)
  const place = (part: BufferGeometry) => {
    const position = part.getAttribute('position')
    for (let i = 0; i < position.count; i += 1) position.setZ(i, position.getZ(i) - position.getX(i) ** 2 * 1.6)
    part.computeVertexNormals()
    return part.rotateY(-0.35).translate(-0.36, 0.98, 0.265)
  }
  const cross = new Shape()
  for (const [i, [x, y]] of [[-0.024, 0.2], [0.024, 0.2], [0.024, 0.09], [0.14, 0.09], [0.14, 0.042], [0.024, 0.042], [0.024, -0.23], [-0.024, -0.23], [-0.024, 0.042], [-0.14, 0.042], [-0.14, 0.09], [-0.024, 0.09]].entries()) {
    if (i) cross.lineTo(x, y)
    else cross.moveTo(x, y)
  }
  parts.push(limbPart(place(plate(outline(1), 0.016, 0)), ...GOLD, guardArm, Skin.gilt))
  parts.push(limbPart(place(plate(outline(0.88), 0.016, 0.014, 0.005)), ...red, guardArm, Skin.plain))
  parts.push(limbPart(place(plate(cross, 0.008, 0.034, 0.003)), ...GOLD, guardArm, Skin.gilt))
  parts.push(limbPart(place(ball(0.034, 14, 8).scale(1, 1, 0.6).translate(0, 0.066, 0.045)), ...STEEL, guardArm, Skin.iron))
  // Меч в ножнах у левого бедра.
  parts.push(limbPart(tube([[-0.2, 0.9, -0.02], [-0.235, 0.62, -0.13], [-0.25, 0.36, -0.22]], [0.02, 0.019, 0.013], 8, 8), ...LEATHER, FIXED, Skin.plain))
  parts.push(limbPart(tube([[-0.198, 0.92, -0.012], [-0.188, 1.02, 0.026]], [0.012, 0.0125], 8, 4, 0.1), ...LEATHER, FIXED, Skin.plain), limbPart(new BoxGeometry(0.02, 0.018, 0.14).rotateX(-0.36).translate(-0.198, 0.915, -0.014), ...GOLD, FIXED, Skin.gilt), limbPart(ball(0.02, 10, 8).translate(-0.187, 1.035, 0.03), ...GOLD, FIXED, Skin.gilt))
  return gathered(parts)
}

/** Торговец: мантия с меховым воротом и золотой каймой, берет с пером и короб товаров за спиной. */
function merchant(): BufferGeometry {
  const robe: Tones = ['#3f7782', '#264a52']
  const fur: Tones = ['#efe6d4', '#b9a98c']
  const { parts, cloth } = body({ hair: ['#6d6257', '#4a4138'], beard: ['#9a8f82', '#5f564c'], mane: 0.25, tunic: robe, sleeves: ['#4f8c97', '#2f5c65'], gown: robe, belt: ['#c9922f', '#8f6420'], right: { hand: [0.34, 1.02, 0.22], swing: 0.12, grip: POLE } })
  const sway = (part: BufferGeometry) => swayed(part, HIP + 0.06, 0.2)
  parts.push(sway(limbPart(shell(3, 40, (angle, t) => cloth(angle, 0.045 + t * 0.06, t === 0 || t === 1 ? 0 : 0.01)), ...GOLD, FIXED, Skin.gilt)))
  for (const side of [-1, 1]) parts.push(sway(limbPart(onCloth(cloth, side > 0 ? [0.07, 0.16] : [-0.16, -0.07], [0.1, 0.89], 0.01, 2, 14), ...GOLD, FIXED, Skin.gilt)))
  for (let i = 0; i < 4; i += 1) parts.push(limbPart(ball(0.0125, 10, 7).translate(...cloth(0, 0.985 + i * 0.075, 0.008)), ...GOLD, FIXED, Skin.gilt))
  // Меховой ворот: пушистый валик с двумя концами на груди.
  const collar = tube([[-0.07, 1.06, 0.165], [-0.1, 1.22, 0.15], [-0.15, 1.34, 0.04], [-0.09, 1.395, -0.09], [0.09, 1.395, -0.09], [0.15, 1.34, 0.04], [0.1, 1.22, 0.15], [0.07, 1.06, 0.165]], [0.03, 0.04, 0.046, 0.046, 0.046, 0.046, 0.04, 0.03], 12, 36)
  parts.push(limbPart(ruffled(collar, 0.006), ...fur, FIXED, Skin.cloth))
  // Цепь с медальоном.
  for (let i = 0; i <= 14; i += 1) {
    const u = i / 7 - 1
    parts.push(limbPart(hoop(0.0115, 0.0036, 5, 9).rotateY(i % 2 ? 1.2 : 0.2).rotateZ(u).translate(...cloth(u * 0.52, 1.1 + u * u * 0.16, 0.016)), ...GOLD, FIXED, Skin.gilt))
  }
  parts.push(limbPart(new CylinderGeometry(0.028, 0.028, 0.01, 16).rotateX(Math.PI / 2 - 0.1).translate(...cloth(0, 1.066, 0.02)), ...GOLD, FIXED, Skin.gilt), limbPart(ball(0.013, 10, 8).scale(1, 1, 0.6).translate(...cloth(0, 1.066, 0.028)), '#c5283a', '#8f1826', FIXED, Skin.gilt))
  // Мягкий берет набок, с пряжкой и страусовым пером.
  const beret = shell(12, 34, (angle, t) => {
    const [radius, y] = [[0.168, 0], [0.172, 0.03], [0.21, 0.045], [0.25, 0.062], [0.262, 0.082], [0.25, 0.102], [0.22, 0.118], [0.18, 0.13], [0.13, 0.138], [0.08, 0.142], [0.04, 0.143], [0.015, 0.142], [0.001, 0.142]][Math.round(t * 12)]
    const pucker = 1 + Math.sin(angle * 13) * 0.02 * Math.sin(t * Math.PI)
    return [Math.sin(angle) * radius * pucker + 0.035 * t, y, Math.cos(angle) * radius * pucker - 0.012]
  })
  parts.push(limbPart(beret.rotateZ(-0.16).translate(0, 1.672, -0.008), '#a03a45', '#6d232d', HEAD, Skin.cloth))
  parts.push(limbPart(turned([[0.166, 0], [0.18, 0.006], [0.18, 0.034], [0.17, 0.04]], 30).rotateZ(-0.16).translate(0, 1.664, -0.012), '#7c2731', '#4f161d', HEAD, Skin.cloth))
  const vane: Spot[] = [[0.15, 1.7, 0.09], [0.21, 1.86, 0.02], [0.21, 1.98, -0.1], [0.15, 1.96, -0.25]]
  parts.push(limbPart(tube(vane, [0.004, 0.0045, 0.004, 0.002], 5, 12), '#e6dcc6', '#c9bda2', HEAD, Skin.plain))
  for (const lift of [-1, 1]) parts.push(limbPart(ruffled(tube(vane.map(([x, y, z], i): Spot => [x, y + lift * [0.004, 0.014, 0.016, 0.004][i], z + lift * [0.004, 0.018, 0.02, 0.006][i]]), [0.006, 0.026, 0.03, 0.006], 9, 22), 0.004), '#fbf4e4', '#d9ccb0', HEAD, Skin.cloth))
  parts.push(limbPart(ball(0.018, 12, 8).translate(0.155, 1.685, 0.085), ...GOLD, HEAD, Skin.gilt))
  // Посох с набалдашником.
  const arm = held(0.12)
  parts.push(limbPart(tube([[0.34, 0.02, 0.22], [0.342, 0.9, 0.22], [0.34, 1.6, 0.22]], [0.02, 0.0215, 0.019], 10, 14, 0.04), ...WOOD, arm, Skin.wood))
  parts.push(limbPart(turned([[0.021, 1.56], [0.03, 1.575], [0.024, 1.6], [0.046, 1.635], [0.05, 1.665], [0.036, 1.7], [0.001, 1.712]], 18).translate(0.34, 0, 0.22), ...GOLD, arm, Skin.gilt))
  // Плетёный короб на лямках, сверху скатки тканей.
  const back = -0.285
  parts.push(limbPart(new BoxGeometry(0.42, 0.52, 0.24).translate(0, 1.14, back), '#b5834f', '#6d4a2b', FIXED, Skin.planks, 3))
  for (const y of [0.9, 1.14, 1.38]) parts.push(limbPart(new BoxGeometry(0.44, 0.032, 0.26).translate(0, y, back), ...LEATHER, FIXED, Skin.plain))
  for (const x of [-0.13, 0.13]) parts.push(limbPart(new BoxGeometry(0.03, 0.535, 0.262).translate(x, 1.14, back), ...LEATHER, FIXED, Skin.plain), limbPart(hoop(0.018, 0.005, 5, 12).translate(x, 1.3, back - 0.135), ...GOLD, FIXED, Skin.gilt))
  for (const side of [-1, 1]) parts.push(limbPart(tube([[side * 0.13, 1.36, -0.17], [side * 0.15, 1.36, -0.04], [side * 0.145, 1.22, 0.135], [side * 0.17, 1.02, 0.08], [side * 0.15, 0.98, -0.16]], [0.017, 0.018, 0.018, 0.017, 0.016], 7, 18), ...LEATHER, FIXED, Skin.plain))
  for (const [x, y, z, r, long, colors] of [[0, 1.485, back, 0.085, 0.56, ['#c9583c', '#8c3626']], [0.01, 1.61, back + 0.02, 0.062, 0.5, ['#e0b94c', '#a8822c']], [0, 1.5, back - 0.13, 0.05, 0.46, ['#4b6fa8', '#2f4a78']]] as [number, number, number, number, number, Tones][]) {
    parts.push(limbPart(turned([[0.001, 0], [r * 0.9, 0], [r, 0.012], [r * 0.97, long * 0.3], [r, long * 0.5], [r * 0.97, long * 0.7], [r, long - 0.012], [r * 0.9, long], [0.001, long]], 20).rotateZ(Math.PI / 2).translate(x + long / 2, y, z), ...colors, FIXED, Skin.cloth))
    for (const side of [-1, 1]) for (const ring of [0.35, 0.65]) parts.push(limbPart(hoop(r * ring, 0.004, 4, 14).rotateY(Math.PI / 2).translate(x + (side * long) / 2, y, z), colors[1], colors[1], FIXED, Skin.plain))
  }
  // Кошель на поясе.
  parts.push(limbPart(turned([[0.001, 0], [0.05, 0.012], [0.064, 0.05], [0.05, 0.095], [0.022, 0.115], [0.034, 0.135], [0.001, 0.13]], 18).translate(-0.17, 0.76, 0.13), '#c9a25e', '#8f6a38', FIXED, Skin.cloth), limbPart(hoop(0.024, 0.006, 6, 14).rotateX(Math.PI / 2).translate(-0.17, 0.874, 0.13), ...GOLD, FIXED, Skin.gilt))
  return gathered(parts)
}

/** Пушистая поверхность: мех, опахало пера. */
function ruffled(part: BufferGeometry, power: number): BufferGeometry {
  const [position, normal] = [part.getAttribute('position'), part.getAttribute('normal')]
  for (let i = 0; i < position.count; i += 1) {
    const push = Math.sin(i * 12.9898) * power
    position.setXYZ(i, position.getX(i) + normal.getX(i) * push, position.getY(i) + normal.getY(i) * push, position.getZ(i) + normal.getZ(i) * push)
  }
  part.computeVertexNormals()
  return part
}

/** Лодочник толкается шестом. */
function boatman(): BufferGeometry {
  const [from, to]: [Spot, Spot] = [[0.43, 1.95, -0.06], [-0.013, -0.55, 0.69]]
  const at = (y: number): Spot => {
    const t = (y - from[1]) / (to[1] - from[1])
    return [from[0] + (to[0] - from[0]) * t, y, from[2] + (to[2] - from[2]) * t]
  }
  const pole: Spot = [from[0] - to[0], from[1] - to[1], from[2] - to[2]]
  const { parts, cloth } = body({ hair: ['#5e4630', '#41301f'], planted: true, tunic: ['#c9583c', '#8a3626'], sleeves: ['#efe6d2', '#cbbd9c'], beard: ['#5e4630', '#41301f'], mane: 0.1, right: { hand: at(1.13), swing: 0.4, grip: pole }, left: { hand: at(0.86), swing: 0.4, grip: pole } })
  parts.push(...strawHat(['#2f5c65', '#1f3d44']))
  // Шейный платок и вырез рубахи.
  parts.push(limbPart(tube([[-0.09, 1.4, -0.03], [-0.09, 1.36, 0.06], [0, 1.32, 0.12], [0.09, 1.36, 0.06], [0.09, 1.4, -0.03], [0, 1.42, -0.09], [-0.09, 1.4, -0.03]], [0.02, 0.022, 0.026, 0.022, 0.02, 0.018, 0.02], 9, 20, 0.05), '#e0b64e', '#a98030', FIXED, Skin.cloth))
  parts.push(limbPart(onCloth(cloth, [-0.2, 0.2], [1.17, 1.32], 0.004), '#efe6d2', '#cbbd9c', FIXED, Skin.cloth))
  parts.push(limbPart(tube([from, at(0.7), to], [0.019, 0.022, 0.024], 10, 12), ...WOOD, held(0.4), Skin.wood))
  return gathered(parts)
}

const BUILD = {
  farmer: () => farmer(['#b98a3e', '#80592a'], ['#7a4f2b', '#523319'], 'fork'),
  reaper: () => farmer(['#5f7f8c', '#3d5661'], ['#a8783c', '#7a5325'], 'hoe'),
  shepherd: () => farmer(['#8f7750', '#5f4d31'], ['#cfc6b6', '#8d8374'], 'crook'),
  woman: () => woman(['#a9474a', '#6f2a30'], ['#6d3a3f', '#4a262b'], ['#efe2c2', '#c8b68c']),
  girl: () => woman(['#5b7fa8', '#38547a'], ['#3e5a7c', '#2b4160'], null),
  guard,
  merchant,
  boatman,
}

export type Role = keyof typeof BUILD

const ready = new Map<string, BufferGeometry>()

/** Фигура жителя. Подробная нужна только вблизи, поэтому собирается отдельно. */
export function person(role: Role, near = false): BufferGeometry {
  const key = `${role}-${near}`
  const shape = ready.get(key) ?? detailed(near ? 0.85 : 0.42, BUILD[role])
  ready.set(key, shape)
  return shape
}
