import { AnimationMixer, Box3, BufferAttribute, Color, Group, LoopRepeat, MeshStandardMaterial, Object3D, Quaternion, SkinnedMesh, Vector3, type AnimationClip, type BufferGeometry, type Skeleton } from 'three'
import { clone } from 'three/addons/utils/SkeletonUtils.js'
import { polish } from '../materials.ts'
import { clamp, lerp, smoothstep } from '../math.ts'
import { chainParts, claspParts, coronetParts, cuirassParts, fistParts, footParts, forearmParts, helmetParts, pauldronParts, rosette, shinParts, swordParts, thighParts, waistParts } from './armour.ts'
import { craft, metal, relief, stocked } from './craft.ts'
import { HERALDRY } from './heraldicCloth.ts'
import { addBridle, addHair, createCrest, createHousing, createReins, gust, skinAt, skinSpot } from './horseGear.ts'
import { createCape, createLance, createPlume, createSaddle, createShield, createTabard, stirrupParts } from './knightGear.ts'
import { aimBone, clothOver, crop, fuseSkin } from './skinned.ts'
import { smoothSkin } from './smoothSkin.ts'
import type { Vec } from './surface.ts'

const HORSE_HEIGHT = 2.35
const KNIGHT_SCALE = 0.00305
/** Спина коня над костью Torso2. */
const BACK = 0.235
/** Таз рыцаря над спиной. */
const SEAT = 0.2

export interface RideFrame {
  walk: number
  gallop: number
  /** Доля пройденного шага, от 0 до 1. Одна на шаг и галоп, поэтому ноги не сбиваются. */
  phase: number
  delta: number
  time: number
  /** Встречный ветер от 0 до 1. */
  wind: number
  /** Наклон корпуса всадника вперёд и вбок, в радианах. */
  lean: number
  bank: number
  /** Рука с копьём поднята в приветствии, от 0 до 1. */
  salute: number
  /** Конь поднялся на задние ноги, от 0 до 1. */
  rear: number
  /** Куда конь и всадник смотрят относительно корпуса, в радианах. Плюс — вправо. */
  look: number
}

interface Model {
  scene: Object3D
  animations: AnimationClip[]
}

/** Рыцарь верхом. +Z — куда смотрит конь, ноль на земле. */
export function createMountedKnight(horseModel: Model, knightModel: Model) {
  const group = new Group()
  const horse = createHorse(horseModel)
  const rider = createKnight(knightModel)
  const saddle = createSaddle()
  group.add(horse.scene, rider.root, saddle)

  const still = { walk: 0, gallop: 0, phase: 0, delta: 0, time: 0, wind: 0, lean: 0, bank: 0, salute: 0, rear: 0, look: 0 }
  horse.animate(still)
  // Именно этот вызов обновляет привязку скелета, без него точки на коже коня считаются неверно.
  group.updateMatrixWorld(true)
  addHair(horse.body)
  // Султан и розетка на лбу держатся за кожу: уши чуть двигают её, и жёсткая деталь иначе отрывалась бы.
  const perch = (part: Object3D, spots: Vec[], lift: Vec) => {
    group.add(part)
    group.updateWorldMatrix(true, true)
    horse.head.attach(part)
    const held = spots.map((spot) => skinSpot(horse.body, ...spot))
    const raised = new Vector3(...lift).applyQuaternion(horse.head.getWorldQuaternion(new Quaternion()).invert())
    const [sum, one] = [new Vector3(), new Vector3()]
    return () => {
      sum.set(0, 0, 0)
      for (const spot of held) sum.addScaledVector(skinAt(horse.body, spot, one), 1 / held.length)
      part.position.copy(horse.head.worldToLocal(sum)).addScaledVector(raised, 1 / horse.reach)
    }
  }
  const holdCrest = perch(createCrest(), [[1.1, -27.2, 44.5], [-1.1, -27.2, 44.5]], [0, 0.01, 0])
  // Золотая розетка на лбу, поверх налобника.
  const holdBrow = perch(stocked('brow', () => rosette([0, 0, 0], [0, 0.62, 0.78], 0.062), metal), [[0, -29.6, 43.6]], [0, 0.012, 0.014])
  const reins = createReins(group, horse.head, horse.body, rider.reinHand)
  const housing = createHousing(horse.back.getWorldPosition(new Vector3()))
  group.add(reins.mesh, housing.group)

  // Попона наклоняется вслед за спиной коня.
  const spineRest = horse.back.getWorldQuaternion(new Quaternion()).invert()
  const spine = new Quaternion()
  const upright = new Quaternion()

  const skeletons = new Set<Skeleton>()
  group.traverse((part) => {
    if (part instanceof SkinnedMesh) skeletons.add(part.skeleton)
  })
  const seat = new Vector3()
  const update = (frame: RideFrame) => {
    horse.animate(frame)
    group.updateWorldMatrix(true, true)
    // Кожа помнит, где конь стоял в прошлом кадре: без обновления султан на скаку улетал бы вперёд головы.
    horse.body.updateMatrixWorld()
    holdCrest()
    holdBrow()
    horse.back.getWorldPosition(seat)
    group.worldToLocal(seat)
    horse.back.getWorldQuaternion(spine).premultiply(group.getWorldQuaternion(upright).invert()).multiply(spineRest)
    housing.group.position.copy(seat)
    housing.group.quaternion.identity().slerp(spine, 0.8)
    gust.value = frame.wind
    housing.wave(frame.time, frame.phase, frame.walk * 0.55 + frame.gallop, frame.wind)
    saddle.position.set(0, seat.y + BACK, seat.z - 0.04)
    // Всадник пружинит в седле: на галопе приподнимается вместе с тактом.
    const post = Math.sin(frame.phase * Math.PI * 2) * (0.012 * frame.walk + 0.035 * frame.gallop)
    rider.root.position.set(0, seat.y + BACK + SEAT + Math.max(0, post), seat.z - 0.04)
    rider.move(frame)
    rider.root.updateWorldMatrix(true, true)
    reins.update()
    // three.js обновляет скелет не в каждом кадре, если тени рисуются реже: шкура отставала бы от лат на шаг.
    for (const skeleton of skeletons) skeleton.update()
  }
  update(still)
  return { group, update }
}

const smoothed = new WeakMap<Object3D, BufferGeometry>()

/** Скругление считается один раз на модель: фигура нужна и на карте, и в портрете. */
function smoothBody(model: Model, body: SkinnedMesh, finish?: (geometry: BufferGeometry) => void) {
  let geometry = smoothed.get(model.scene)
  if (!geometry) {
    geometry = smoothSkin(body.geometry, 2)
    finish?.(geometry)
    smoothed.set(model.scene, geometry)
  }
  body.geometry = geometry
}

const STOCKING = new Color('#241611')

/** Гнедая масть: ноги к копытам темнеют. Влажные глаза блестят, шерсть матовая. */
function coatFinish(geometry: BufferGeometry) {
  const { color, position } = geometry.attributes
  for (let i = 0; i < color.count; i += 1) {
    const high = position.getZ(i) * 1000
    const dark = smoothstep(1.9, 3, high) * (1 - smoothstep(6, 15, high)) * 0.88
    color.setXYZ(i, lerp(color.getX(i), STOCKING.r, dark), lerp(color.getY(i), STOCKING.g, dark), lerp(color.getZ(i), STOCKING.b, dark))
  }
  const finish = new Float32Array(color.count * 3)
  for (let i = 0; i < color.count; i += 1) {
    const [red, blue] = [color.getX(i), color.getZ(i)]
    const eye = red < 0.013 && red - blue < 0.003
    if (eye) color.setXYZ(i, 0.09, 0.062, 0.045)
    finish.set(eye ? [0.65, 0.06, 0] : [0, 0.5, 1], i * 3)
  }
  geometry.setAttribute('finish', new BufferAttribute(finish, 3))
}

function createHorse(model: Model) {
  const scene = clone(model.scene) as Group
  const coat = craft(new MeshStandardMaterial({ vertexColors: true }), { map: relief.hair(), size: 0.42, depth: 0.16, rough: 0.3, stain: 0.34, coat: true })
  coat.defines = { ...coat.defines, FINISH: '' }
  polish(coat, 0.45)
  const body = fuseSkin(scene, coat, (name, color) => {
    if (name === 'Main') color.set('#8a5530')
    if (name === 'Main_Dark') color.set('#55321d')
    if (name === 'Main_Light') color.set('#a06d48')
    if (name === 'Eye_White') color.set('#4a3226')
    if (name === 'Hair') color.set('#2b1c16')
    if (name === 'Hooves') color.set('#5b4c3e')
  })
  smoothBody(model, body, coatFinish)

  // В позе привязки конь смотрит в -Y, вверх идёт Z, длина тела около 0.053.
  clothOver(body, {
    lift: 0.00042,
    color: HERALDRY.cloth,
    trim: HERALDRY.gold,
    band: 0.0006,
    gilded: true,
    keep: (_, y, z) => z > 0.021 && y > -0.024 && y < 0.02,
    finish: (material) => polish(craft(material, { map: relief.weave(), size: 0.13, depth: 1, rough: 0.2, stain: 0.6 }), 0.55),
    shape: `
      float along = -p.y;
      // Ниже начинаются свободные полотнища попоны.
      float low = p.z - 0.0222;
      float front = 0.0172 - along + max(0.0, 0.031 - p.z) * 0.35;
      float back = along + 0.0178;
      return low < 0.0 ? -1.0 : min(front, back);`,
    pattern: `
      vec2 cell = 0.5 - abs(fract(vec2(p.y + p.z, p.y - p.z) * 330.0) - 0.5);
      return step(length(cell), 0.13);`,
    // Стёганые ромбы с золотой пуговицей в каждом углу.
    quilt: `
      vec2 cell = 0.5 - abs(fract(vec2(p.y + p.z, p.y - p.z) * 330.0) - 0.5);
      return sqrt(min(cell.x, cell.y)) * 0.016;`,
  })
  clothOver(body, {
    lift: 0.0003,
    color: HERALDRY.steel,
    trim: HERALDRY.gold,
    roughness: 0.24,
    metalness: 1,
    band: 0.00024,
    gilded: true,
    keep: (_, y, z) => y < -0.025 && z > 0.034,
    finish: (material) => polish(craft(material, { map: relief.steel(), size: 0.62, depth: 0.12, rough: 0.3, stain: 0.16 }), 1),
    // Налобник сужается к носу и обходит глаза. s идёт от затылка к носу, v — поперёк головы.
    shape: `
      vec3 q = vec3(abs(p.x), -p.y, p.z) * 1000.0;
      float s = 0.8 * q.y - 0.6 * q.z;
      if (0.6 * q.y + 0.8 * q.z < 48.6) return -1.0;
      float wide = mix(1.2, 2.0, smoothstep(-4.8, -3.3, s)) - 0.42 * exp(-pow((s + 1.4) / 0.8, 2.0));
      wide = mix(wide, 1.15, smoothstep(0.0, 2.6, s)) * sqrt(clamp((4.5 - s) / 1.4, 0.0, 1.0));
      return min(wide - q.x, s + 4.7) * 0.001;`,
    pattern: `
      float s = (-0.8 * p.y - 0.6 * p.z) * 1000.0;
      float ridge = step(abs(p.x), 0.0002);
      float line = step(abs(abs(p.x) - 0.00075 + s * 0.00005), 0.00006);
      return max(ridge, line);`,
  })
  addBridle(body)

  scene.updateMatrixWorld(true)
  const box = new Box3().setFromObject(body)
  const size = box.getSize(new Vector3())
  const center = box.getCenter(new Vector3())
  const scale = HORSE_HEIGHT / size.y
  scene.scale.setScalar(scale)
  scene.position.set(-center.x * scale, -box.min.y * scale, -center.z * scale)

  const mixer = new AnimationMixer(scene)
  const play = (name: string) => {
    const clip = model.animations.find((item) => item.name === name)
    if (!clip) throw new Error(`У коня нет клипа ${name}`)
    const action = mixer.clipAction(clip).setLoop(LoopRepeat, Infinity).play()
    action.setEffectiveWeight(0)
    return { action, duration: clip.duration }
  }
  const idle = play('Idle')
  const walk = play('Walk')
  const gallop = play('Gallop')
  walk.action.timeScale = 0
  gallop.action.timeScale = 0

  const back = scene.getObjectByName('Torso2')
  const head = scene.getObjectByName('Head')
  if (!back || !head) throw new Error('У коня нет костей спины и головы')
  // Эти кости доворачиваются поверх клипа: шея смотрит в поворот, передние ноги поджимаются на развороте.
  const extra = (names: string[]) => names.map((name) => scene.getObjectByName(name)).filter((bone) => bone !== undefined).map((bone) => ({ bone, clip: bone.quaternion.clone() }))
  const neck = extra(['Neck1', 'Neck2', 'Neck3', 'Head'])
  const arms = extra(['FrontUpperLegL', 'FrontUpperLegR'])
  const shins = extra(['FrontLowerLegL', 'FrontLowerLegR'])
  const posed = [...neck, ...arms, ...shins]
  const animate = (frame: RideFrame) => {
    // Клип пишет кость, только если она в нём сдвинулась. Без возврата добавки копились бы от кадра к кадру.
    for (const { bone, clip } of posed) bone.quaternion.copy(clip)
    idle.action.setEffectiveWeight(Math.max(0, 1 - frame.walk - frame.gallop))
    walk.action.setEffectiveWeight(frame.walk)
    gallop.action.setEffectiveWeight(frame.gallop)
    walk.action.time = frame.phase * walk.duration
    gallop.action.time = frame.phase * gallop.duration
    mixer.update(frame.delta)
    for (const { bone, clip } of posed) clip.copy(bone.quaternion)
    if (Math.abs(frame.look) > 0.002) for (const { bone } of neck) swing(scene, bone, -frame.look * 0.19, UP)
    if (frame.rear > 0.002) {
      arms.forEach(({ bone }, i) => swing(scene, bone, -(i ? 0.95 : 0.62) * frame.rear))
      shins.forEach(({ bone }, i) => swing(scene, bone, (i ? 1.5 : 1.15) * frame.rear))
    }
  }
  // Во сколько раз местные единицы головы мельче единиц героя.
  const reach = head.getWorldScale(new Vector3()).x
  return { scene, body, animate, back, head, reach }
}

function createKnight(model: Model) {
  const root = new Group()
  const figure = clone(model.scene) as Group
  // Под пластинами кольчуга: она видна на сгибах рук и ног.
  const mail = craft(new MeshStandardMaterial({ vertexColors: true, roughness: 0.42, metalness: 1 }), { map: relief.mail(), size: 0.17, depth: 1.5, rough: -0.3, stain: 0.85 })
  polish(mail, 0.9)
  const body = fuseSkin(figure, mail, (name, color) => color.set(name === 'Armor' ? '#aab2bb' : '#8a929b'))
  // Голова целиком внутри шлема, кисти — в рукавицах: без них ничего не выглядывает из-под пластин.
  smoothBody(model, body, (geometry) => crop(geometry, (x, _, z) => z < 3.96 && Math.abs(x) < 2.3))
  for (const name of ['Helmet', 'ShoulderPads', 'Sword']) figure.getObjectByName(name)?.removeFromParent()

  // Ступни в исходном скелете висят отдельно от голени.
  for (const side of ['L', 'R']) {
    const shin = figure.getObjectByName(`LowerLeg${side}_end`)
    const foot = figure.getObjectByName(`Foot${side}`)
    figure.updateWorldMatrix(true, true)
    if (shin && foot) shin.attach(foot)
  }
  for (const [side, sign] of [['L', 1], ['R', -1]] as const) {
    aimBone(figure, `UpperLeg${side}`, `LowerLeg${side}`, sign * 0.62, -0.5, 0.6)
    aimBone(figure, `LowerLeg${side}`, `LowerLeg${side}_end`, sign * 0.06, -1, -0.12)
    aimBone(figure, `Foot${side}`, `Foot${side}_end`, sign * 0.22, 0.05, 1)
  }
  aimBone(figure, 'UpperArmR', 'LowerArmR', -0.5, -0.84, 0.05)
  aimBone(figure, 'LowerArmR', 'PalmR', -0.12, 0.12, 1)
  aimBone(figure, 'UpperArmL', 'LowerArmL', 0.42, -0.86, 0.22)
  aimBone(figure, 'LowerArmL', 'PalmL', -0.42, -0.05, 0.9)

  const fix = (boneName: string, part: Object3D, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0) => {
    const bone = figure.getObjectByName(boneName)
    if (!bone) return
    part.position.set(x, y, z)
    part.rotation.set(rx, ry, rz)
    figure.add(part)
    figure.updateWorldMatrix(true, true)
    bone.attach(part)
  }
  const at = (boneName: string) => {
    const point = new Vector3()
    figure.getObjectByName(boneName)?.getWorldPosition(point)
    return point
  }

  /** Детали уже стоят на своём месте в фигуре, остаётся привязать их к кости. */
  const wear = (boneName: string, part: Object3D) => {
    figure.add(part)
    figure.updateWorldMatrix(true, true)
    figure.getObjectByName(boneName)?.attach(part)
  }
  const plates = (boneName: string, parts: () => BufferGeometry[]) => wear(boneName, stocked(boneName, parts, metal))
  const joint = (boneName: string) => at(boneName).toArray() as Vec

  const [palmR, palmL] = [joint('PalmR'), joint('PalmL')]
  const lanceGrip: Vec = [palmR[0] - 4, palmR[1] - 4, palmR[2] + 22]
  const reinGrip: Vec = [palmL[0] - 9, palmL[1], palmL[2] + 20]
  const reinHand = new Object3D()
  reinHand.position.set(...reinGrip)
  wear('PalmL', reinHand)

  plates('Head', () => [...helmetParts(), ...coronetParts()])
  const plume = createPlume()
  fix('Head', plume, 0, 553, -8)
  plates('Torso', () => [...cuirassParts(), ...chainParts(), ...claspParts()])
  wear('Torso', createTabard())
  plates('Hips', waistParts)
  fix('Hips', stocked('sword', swordParts, metal), 78, 208, 4, 1.12, 0, 0.34)
  for (const [side, sign] of [['L', 1], ['R', -1]] as const) {
    const [shoulder, elbow, palm] = [joint(`UpperArm${side}`), joint(`LowerArm${side}`), joint(`Palm${side}`)]
    const [hip, knee, ankle, toe] = [joint(`UpperLeg${side}`), joint(`LowerLeg${side}`), joint(`Foot${side}`), joint(`Foot${side}_end`)]
    plates(`UpperArm${side}`, () => pauldronParts(sign, shoulder, elbow))
    plates(`LowerArm${side}`, () => forearmParts(sign, elbow, palm))
    plates(`Palm${side}`, () => side === 'L' ? fistParts(palm, reinGrip, [0.25, 1, 0.1], [1, 0.2, 0], 5) : fistParts(palm, lanceGrip, [0, 1, 0], [-1, 0, 0], 8.6))
    plates(`UpperLeg${side}`, () => thighParts(sign, hip, knee))
    plates(`LowerLeg${side}`, () => shinParts(sign, knee, ankle))
    const heel: Vec = [ankle[0], ankle[1] - 8, ankle[2] - 12]
    plates(`Foot${side}`, () => footParts(heel, [toe[0] + sign * 3, toe[1] - 14, toe[2] + 36]))
    const stirrup = stocked('stirrup', stirrupParts, metal)
    stirrup.scale.setScalar(1 / KNIGHT_SCALE)
    stirrup.position.set(ankle[0] + sign * 2, ankle[1] - 26, ankle[2] + 30)
    wear(`Foot${side}`, stirrup)
  }
  const cape = createCape()
  fix('Torso', cape.mesh, 0, 376, -64)
  const { lance, wavePennant } = createLance()
  fix('PalmR', lance, ...lanceGrip, 0.07, 0, 0.05)
  const arm = at('LowerArmL')
  fix('LowerArmL', createShield(), arm.x + 40, arm.y - 6, arm.z + 40, 0, -0.3, 0.1)

  figure.updateWorldMatrix(true, true)
  figure.position.copy(at('Hips')).multiplyScalar(-KNIGHT_SCALE)
  figure.scale.setScalar(KNIGHT_SCALE)
  root.add(figure)

  const torso = figure.getObjectByName('Torso')
  const head = figure.getObjectByName('Head')
  const torsoRest = torso?.quaternion.clone()
  const headRest = head?.quaternion.clone()
  const lanceArm = figure.getObjectByName('UpperArmR')
  const armRest = lanceArm?.quaternion.clone()
  const lanceHand = figure.getObjectByName('PalmR')
  const handRest = lanceHand?.quaternion.clone()
  const plumeRest = plume.rotation.clone()
  const move = (frame: RideFrame) => {
    const beat = Math.sin(frame.phase * Math.PI * 2 + 0.6)
    root.rotation.set(frame.lean * 0.55, 0, frame.bank)
    if (torso && torsoRest) {
      torso.quaternion.copy(torsoRest)
      torso.rotateX(frame.lean * 0.45 + beat * (0.02 * frame.walk + 0.06 * frame.gallop) + Math.sin(frame.time * 1.5) * 0.012)
    }
    if (head && headRest) {
      head.quaternion.copy(headRest)
      head.rotateX(-frame.lean * 0.7 - beat * 0.04 * frame.gallop)
      head.rotateY(Math.sin(frame.time * 0.45) * 0.22 * Math.max(0, 1 - frame.walk - frame.gallop) - clamp(frame.look, -0.9, 0.9) * 0.5)
    }
    if (lanceArm && armRest && lanceHand && handRest) {
      lanceArm.quaternion.copy(armRest)
      lanceHand.quaternion.copy(handRest)
      if (frame.salute > 0) {
        // Рука идёт вперёд и вверх, кисть отклоняется обратно: копьё поднимается, но стоит прямо.
        swing(root, lanceArm, -1.35 * frame.salute)
        swing(root, lanceHand, 1.35 * frame.salute)
      }
    }
    cape.wave(frame.time, frame.wind)
    // Перья отклоняет встречный ветер и покачивает шаг.
    plume.rotation.set(plumeRest.x - frame.wind * 0.22 + beat * 0.05 * (frame.walk + frame.gallop) + Math.sin(frame.time * 1.9) * 0.025, plumeRest.y, plumeRest.z + Math.sin(frame.time * 1.3) * 0.02)
    wavePennant(frame.time, frame.wind)
  }
  return { root, move, reinHand }
}

const ACROSS = new Vector3(1, 0, 0)
const UP = new Vector3(0, 1, 0)
const side = new Vector3()
const turn = new Quaternion()
const parentTurn = new Quaternion()

/** Поворачивает кость вокруг оси фигуры, по умолчанию поперечной, как бы ни были развёрнуты кости выше. */
function swing(root: Object3D, bone: Object3D, angle: number, axis = ACROSS) {
  if (!bone.parent) return
  bone.parent.getWorldQuaternion(parentTurn)
  side.copy(axis).applyQuaternion(root.getWorldQuaternion(turn)).applyQuaternion(parentTurn.invert())
  bone.quaternion.premultiply(turn.setFromAxisAngle(side.normalize(), angle))
}
