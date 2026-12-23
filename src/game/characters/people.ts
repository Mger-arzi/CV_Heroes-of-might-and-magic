import { BoxGeometry, ConeGeometry, CylinderGeometry, ExtrudeGeometry, IcosahedronGeometry, Shape, TorusGeometry, type BufferGeometry } from 'three'
import { once } from '../math.ts'
import { limb, type Spot } from '../world/shapes.ts'
import { assembled, FIXED, limbPart, pinned, type Joint } from './folk.ts'

type Tones = [string, string]

const HIP = 0.82
const KNEE = 0.44
const SHOULDER = 1.27
const STEEL: Tones = ['#c3cad0', '#7f8a94']
const GOLD: Tones = ['#e6bb4a', '#b08326']
const WOOD: Tones = ['#94683d', '#5b3d25']
const LEATHER: Tones = ['#7a4e2b', '#4a2f1b']

interface Look {
  skin?: Tones
  hair: Tones
  tunic: Tones
  sleeves?: Tones
  legs?: Tones
  boots?: Tones
  belt?: Tones
  /** Длинное платье или мантия вместо короткой туники. */
  gown?: Tones
  /** Где кисть руки и насколько рука качается на ходу. */
  right?: { hand?: Spot; swing: number }
  left?: { hand?: Spot; swing: number }
  beard?: Tones
  /** Стоит на месте и работает: ноги не шагают. */
  planted?: boolean
}

const HEAD: Joint = [1.36, 0, 0, -1]

/** Человек ростом 1.7: туника, пояс, сапоги, лицо. Лицом вперёд, ступни на нуле. */
function body(look: Look): BufferGeometry[] {
  const { skin = ['#eab98f', '#c98f68'], hair, tunic, sleeves = tunic, legs = ['#6b5a45', '#4d4032'], boots = LEATHER, belt = LEATHER, gown, beard, planted } = look
  const parts: BufferGeometry[] = []
  const add = (geometry: BufferGeometry, tones: Tones, joint = FIXED) => parts.push(limbPart(geometry, ...tones, joint))
  for (const side of [-1, 1]) {
    const swing = planted ? 0 : side * (gown ? 0.3 : 0.55)
    const x = side * 0.105
    parts.push(pinned(limb([x, KNEE - 0.02, 0], [x, HIP + 0.04, 0], 0.078, 0.1, legs, 7), [HIP, 0, swing, 0]))
    parts.push(pinned(limb([x, 0.08, 0], [x, KNEE + 0.03, 0], 0.062, 0.08, boots, 7), [HIP, 0, swing, KNEE]))
    add(new BoxGeometry(0.13, 0.1, 0.27).translate(x, 0.05, 0.05), boots, [HIP, 0, swing, KNEE])
  }
  add(new CylinderGeometry(0.19, 0.18, 0.46, 9).scale(1, 1, 0.72).translate(0, 1.1, 0), tunic)
  add(new CylinderGeometry(0.1, 0.2, 0.09, 9).scale(1, 1, 0.74).translate(0, 1.36, 0), tunic)
  if (gown) add(new CylinderGeometry(0.185, 0.34, 0.82, 10, 1, true).scale(1, 1, 0.85).translate(0, 0.51, 0), gown)
  else add(new CylinderGeometry(0.185, 0.255, 0.32, 10, 1, true).scale(1, 1, 0.8).translate(0, 0.76, 0), tunic)
  add(new CylinderGeometry(0.198, 0.2, 0.07, 9).scale(1, 1, 0.76).translate(0, 0.91, 0), belt)
  add(new BoxGeometry(0.08, 0.08, 0.03).translate(0, 0.91, 0.155), GOLD)

  // Голова крупнее настоящей: лицо должно читаться и с высоты.
  add(new CylinderGeometry(0.06, 0.07, 0.12, 7).translate(0, 1.4, 0), skin, HEAD)
  add(new IcosahedronGeometry(0.17, 1).scale(0.95, 1.08, 0.97).translate(0, 1.57, 0.01), skin, HEAD)
  add(new ConeGeometry(0.03, 0.08, 4).rotateX(1.9).translate(0, 1.555, 0.185), skin, HEAD)
  for (const side of [-1, 1]) {
    add(new IcosahedronGeometry(0.02, 0).translate(side * 0.062, 1.6, 0.158), ['#2b2119', '#2b2119'], HEAD)
    add(new BoxGeometry(0.06, 0.016, 0.02).translate(side * 0.062, 1.64, 0.155), hair, HEAD)
  }
  add(new IcosahedronGeometry(0.185, 1).scale(1, 0.98, 0.92).translate(0, 1.61, -0.035), hair, HEAD)
  if (beard) add(new ConeGeometry(0.115, 0.24, 7).rotateX(Math.PI).scale(1, 1, 0.7).translate(0, 1.44, 0.11), beard, HEAD)

  for (const side of [-1, 1]) {
    const { hand = [side * 0.27, 0.82, 0.12] as Spot, swing } = (side > 0 ? look.right : look.left) ?? { swing: -side * 0.45 }
    const joint: Joint = [SHOULDER, 0, swing, 0]
    const start: Spot = [side * 0.215, SHOULDER, 0]
    const elbow: Spot = [side * 0.3, (SHOULDER + hand[1]) / 2 - 0.03, hand[2] * 0.25 - 0.03]
    add(new IcosahedronGeometry(0.085, 0).translate(...start), sleeves, joint)
    parts.push(pinned(limb(start, elbow, 0.075, 0.062, sleeves, 6), joint), pinned(limb(elbow, hand, 0.062, 0.052, sleeves, 6), joint))
    add(new IcosahedronGeometry(0.058, 0).translate(...hand), skin, joint)
  }
  return parts
}

/** Предмет в руке качается вместе с ней. */
const held = (swing: number): Joint => [SHOULDER, 0, swing, 0]

function strawHat(): BufferGeometry[] {
  return [
    limbPart(new CylinderGeometry(0.33, 0.35, 0.03, 12).rotateX(0.06).translate(0, 1.69, 0), '#dcbb6c', '#b18f47', HEAD),
    limbPart(new CylinderGeometry(0.12, 0.185, 0.15, 9).translate(0, 1.77, -0.01), '#e6c87c', '#c6a355', HEAD),
    limbPart(new CylinderGeometry(0.188, 0.192, 0.04, 9).translate(0, 1.715, -0.01), '#a5392f', '#a5392f', HEAD),
  ]
}

function farmer(tunic: Tones, hair: Tones, tool: 'fork' | 'hoe' | 'crook'): BufferGeometry {
  const work = tool === 'hoe'
  const look: Look = { hair, tunic, sleeves: ['#eadfc4', '#c9b995'], beard: work ? undefined : hair, planted: work }
  if (work) {
    look.right = { hand: [0.12, 1.02, 0.36], swing: 0.5 }
    look.left = { hand: [-0.1, 0.92, 0.42], swing: 0.5 }
  } else look.right = { hand: [0.33, 1.02, 0.2], swing: 0.1 }
  const parts = [...body(look)]
  if (tool === 'crook') {
    // Капюшон с плечами и посох с загнутым концом.
    parts.push(limbPart(new IcosahedronGeometry(0.215, 1).scale(1, 1.02, 0.95).translate(0, 1.61, -0.05), '#6f7d4e', '#4c5836', HEAD))
    parts.push(limbPart(new CylinderGeometry(0.12, 0.27, 0.17, 9).scale(1, 1, 0.78).translate(0, 1.31, 0), '#6f7d4e', '#4c5836'))
    parts.push(pinned(limb([0.33, 0.03, 0.22], [0.33, 1.72, 0.22], 0.024, 0.022, WOOD, 5), held(0.1)))
    parts.push(limbPart(new TorusGeometry(0.1, 0.022, 4, 8, 4.2).rotateZ(-0.9).translate(0.23, 1.74, 0.22), ...WOOD, held(0.1)))
    return assembled(parts)
  }
  parts.push(...strawHat())
  // Лямки и заплата.
  for (const x of [-0.09, 0.09]) parts.push(limbPart(new BoxGeometry(0.045, 0.42, 0.02).translate(x, 1.12, 0.14), ...LEATHER))
  parts.push(limbPart(new BoxGeometry(0.09, 0.09, 0.02).rotateZ(0.2).translate(0.1, 0.72, 0.19), '#c98f3f'))
  if (work) {
    parts.push(pinned(limb([0.2, 1.24, 0.12], [-0.18, 0.5, 0.86], 0.022, 0.022, WOOD, 5), held(0.5)))
    parts.push(limbPart(new BoxGeometry(0.16, 0.03, 0.2).rotateX(0.9).translate(-0.18, 0.44, 0.82), ...STEEL, held(0.5)))
    return assembled(parts)
  }
  parts.push(pinned(limb([0.33, 0.04, 0.22], [0.33, 1.5, 0.22], 0.022, 0.02, WOOD, 5), held(0.1)))
  parts.push(limbPart(new BoxGeometry(0.2, 0.03, 0.03).translate(0.33, 1.5, 0.22), ...STEEL, held(0.1)))
  for (const x of [-0.09, 0, 0.09]) parts.push(limbPart(new ConeGeometry(0.016, 0.28, 4).translate(0.33 + x, 1.64, 0.22), ...STEEL, held(0.1)))
  return assembled(parts)
}

function woman(gown: Tones, bodice: Tones, scarf: Tones): BufferGeometry {
  const parts = body({ hair: ['#8a5a32', '#5e3a1e'], tunic: bodice, sleeves: ['#f1e8d4', '#cdbf9f'], gown, right: { hand: [0.3, 0.98, 0.2], swing: 0.08 } })
  parts.push(limbPart(new CylinderGeometry(0.12, 0.23, 0.66, 5, 1, true, -0.75, 1.5).scale(1, 1, 1).translate(0, 0.54, 0.075), '#f6efdf', '#d8ccb2'))
  // Платок, завязанный под подбородком.
  parts.push(limbPart(new IcosahedronGeometry(0.2, 1).scale(1, 0.98, 0.9).translate(0, 1.63, -0.045), ...scarf, HEAD))
  parts.push(limbPart(new ConeGeometry(0.12, 0.26, 4).rotateX(Math.PI - 0.2).scale(1, 1, 0.4).translate(0, 1.42, -0.17), ...scarf, HEAD))
  // Корзина с яблоками на локте.
  const arm = held(0.08)
  parts.push(limbPart(new CylinderGeometry(0.15, 0.11, 0.14, 9).translate(0.37, 0.83, 0.2), '#c39a5b', '#8f6a38', arm))
  parts.push(limbPart(new TorusGeometry(0.13, 0.014, 4, 9, Math.PI).translate(0.37, 0.89, 0.2), '#a87d45', '#8f6a38', arm))
  for (let i = 0; i < 6; i += 1) parts.push(limbPart(new IcosahedronGeometry(0.048, 0).translate(0.37 + Math.cos(i * 1.05) * 0.075, 0.92, 0.2 + Math.sin(i * 1.05) * 0.075), i % 3 ? '#d8402f' : '#d9b13c', '#9a2c22', arm))
  return assembled(parts)
}

/** Стражник в цветах рыцаря: шлем, кольчуга, щит с крестом и копьё с вымпелом. */
function guard(): BufferGeometry {
  const red: Tones = ['#a8242f', '#74161f']
  const spear = held(0.06)
  const shield = held(0.08)
  const parts = body({ hair: ['#4a3626', '#33251a'], tunic: red, sleeves: ['#9aa3ab', '#69737c'], legs: ['#8b959e', '#5f6972'], boots: ['#6e7780', '#4b535b'], right: { hand: [0.34, 1.0, 0.2], swing: 0.06 }, left: { hand: [-0.33, 0.96, 0.2], swing: 0.08 } })
  // Крест на груди и наплечники.
  parts.push(limbPart(new BoxGeometry(0.045, 0.3, 0.02).translate(0, 1.13, 0.142), ...GOLD), limbPart(new BoxGeometry(0.2, 0.045, 0.02).translate(0, 1.18, 0.142), ...GOLD))
  for (const side of [-1, 1]) parts.push(limbPart(new IcosahedronGeometry(0.115, 1).scale(1, 0.7, 1).translate(side * 0.225, 1.31, 0), ...STEEL))
  // Железная шапка с полями и бармица.
  parts.push(limbPart(new CylinderGeometry(0.15, 0.2, 0.2, 9, 1, true).translate(0, 1.47, -0.035), '#8b959e', '#69737c', HEAD))
  parts.push(limbPart(new CylinderGeometry(0.195, 0.28, 0.06, 12).translate(0, 1.7, 0), ...STEEL, HEAD))
  parts.push(limbPart(new IcosahedronGeometry(0.19, 1).scale(1, 0.85, 1).translate(0, 1.75, 0), ...STEEL, HEAD))
  parts.push(limbPart(new BoxGeometry(0.03, 0.06, 0.34).translate(0, 1.9, 0), ...GOLD, HEAD))
  // Копьё.
  parts.push(pinned(limb([0.34, 0.02, 0.22], [0.34, 2.15, 0.22], 0.024, 0.02, WOOD, 6), spear))
  parts.push(limbPart(new ConeGeometry(0.05, 0.26, 4).scale(1, 1, 0.5).translate(0.34, 2.28, 0.22), ...STEEL, spear))
  parts.push(limbPart(new ConeGeometry(0.1, 0.34, 3).rotateZ(-Math.PI / 2).scale(1, 1, 0.12).translate(0.53, 1.98, 0.22), ...red, spear))
  // Щит.
  const outline = new Shape()
  outline.moveTo(-0.19, 0.24)
  outline.quadraticCurveTo(0, 0.3, 0.19, 0.24)
  outline.quadraticCurveTo(0.2, -0.1, 0, -0.32)
  outline.quadraticCurveTo(-0.2, -0.1, -0.19, 0.24)
  const plate = (scale: number, depth: number, z: number) => new ExtrudeGeometry(outline, { depth, bevelEnabled: false, curveSegments: 4 }).scale(scale, scale, 1).translate(0, 0, z)
  const place = (part: BufferGeometry) => part.rotateY(-0.35).translate(-0.36, 0.98, 0.25)
  parts.push(limbPart(place(plate(1, 0.03, 0)), ...GOLD, shield), limbPart(place(plate(0.86, 0.03, 0.012)), ...red, shield))
  parts.push(limbPart(place(new BoxGeometry(0.045, 0.42, 0.02).translate(0, -0.02, 0.05)), ...GOLD, shield), limbPart(place(new BoxGeometry(0.28, 0.045, 0.02).translate(0, 0.07, 0.05)), ...GOLD, shield))
  return assembled(parts)
}

/** Торговец: мантия с золотой каймой, берет с пером и короб товаров за спиной. */
function merchant(): BufferGeometry {
  const robe: Tones = ['#3f6f78', '#264a52']
  const parts = body({ hair: ['#6d6257', '#4a4138'], beard: ['#8d8276', '#5f564c'], tunic: robe, sleeves: ['#4f8791', '#2f5c65'], gown: robe, belt: ['#c9922f', '#8f6420'], right: { hand: [0.34, 1.02, 0.22], swing: 0.12 } })
  parts.push(limbPart(new CylinderGeometry(0.335, 0.345, 0.05, 10, 1, true).scale(1, 1, 0.86).translate(0, 0.13, 0), ...GOLD))
  parts.push(limbPart(new BoxGeometry(0.05, 0.9, 0.02).rotateX(-0.13).translate(0, 0.56, 0.235), ...GOLD))
  parts.push(limbPart(new TorusGeometry(0.17, 0.045, 5, 10).rotateX(Math.PI / 2).scale(1, 1, 0.8).translate(0, 1.36, 0), '#efe6d4', '#c7b99c'))
  parts.push(limbPart(new CylinderGeometry(0.24, 0.19, 0.08, 10).rotateZ(-0.16).translate(0.02, 1.74, -0.01), '#8c2f3a', '#5e1d26', HEAD))
  parts.push(limbPart(new IcosahedronGeometry(0.2, 1).scale(1.1, 0.42, 1.05).rotateZ(-0.16).translate(0.03, 1.8, -0.02), '#a03a45', '#6d232d', HEAD))
  parts.push(limbPart(new ConeGeometry(0.045, 0.36, 4).scale(1, 1, 0.35).rotateX(-0.9).translate(0.16, 1.9, -0.14), '#fbf4e4', '#d9ccb0', HEAD))
  // Посох и короб.
  parts.push(pinned(limb([0.34, 0.03, 0.24], [0.34, 1.6, 0.24], 0.025, 0.022, WOOD, 5), held(0.12)))
  parts.push(limbPart(new IcosahedronGeometry(0.055, 0).translate(0.34, 1.63, 0.24), ...GOLD, held(0.12)))
  parts.push(limbPart(new BoxGeometry(0.42, 0.52, 0.24).translate(0, 1.14, -0.27), '#a87a4c', '#6d4a2b'))
  for (const y of [0.95, 1.3]) parts.push(limbPart(new BoxGeometry(0.44, 0.045, 0.26).translate(0, y, -0.27), ...LEATHER))
  parts.push(limbPart(new CylinderGeometry(0.09, 0.09, 0.56, 8).rotateZ(Math.PI / 2).translate(0, 1.49, -0.27), '#c9583c', '#8c3626'))
  parts.push(limbPart(new CylinderGeometry(0.065, 0.065, 0.5, 8).rotateZ(Math.PI / 2).translate(0, 1.61, -0.25), '#e0b94c', '#a8822c'))
  parts.push(limbPart(new IcosahedronGeometry(0.075, 0).scale(1, 1.2, 1).translate(-0.22, 0.82, 0.12), '#c9a25e', '#8f6a38'))
  return assembled(parts)
}

/** Лодочник толкается шестом. */
function boatman(): BufferGeometry {
  const parts = body({ hair: ['#5e4630', '#41301f'], planted: true, tunic: ['#c9583c', '#8a3626'], sleeves: ['#efe6d2', '#cbbd9c'], beard: ['#5e4630', '#41301f'], right: { hand: [0.3, 1.12, 0.26], swing: 0.4 }, left: { hand: [0.16, 0.84, 0.34], swing: 0.4 } })
  parts.push(...strawHat())
  parts.push(pinned(limb([0.36, 1.95, 0.02], [0.02, -0.55, 0.56], 0.022, 0.026, WOOD, 5), held(0.4)))
  return assembled(parts)
}

export const people = once(() => ({
  farmer: farmer(['#b98a3e', '#80592a'], ['#7a4f2b', '#523319'], 'fork'),
  reaper: farmer(['#5f7f8c', '#3d5661'], ['#a8783c', '#7a5325'], 'hoe'),
  shepherd: farmer(['#8f7750', '#5f4d31'], ['#b8ad9c', '#82786a'], 'crook'),
  woman: woman(['#a9474a', '#6f2a30'], ['#6d3a3f', '#4a262b'], ['#efe2c2', '#c8b68c']),
  girl: woman(['#5b7fa8', '#38547a'], ['#3e5a7c', '#2b4160'], ['#e0b64e', '#a98030']),
  guard: guard(),
  merchant: merchant(),
  boatman: boatman(),
}))

export type Role = keyof ReturnType<typeof people>
