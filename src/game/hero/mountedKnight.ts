import { AnimationMixer, Box3, Group, LoopRepeat, MeshStandardMaterial, Quaternion, Vector3, type AnimationClip, type Mesh, type Object3D } from 'three'
import { clone } from 'three/addons/utils/SkeletonUtils.js'
import { HERALDRY } from './heraldicCloth.ts'
import { addBridle, addMane, createCrest, createHousing, createReins, createStirrup, skinPoint } from './horseGear.ts'
import { createBelt, createCape, createCop, createCoronet, createGorget, createLame, createLance, createPlume, createSaddle, createShield } from './knightGear.ts'
import { aimBone, clothOver, flagFigure, fuseSkin } from './skinned.ts'
import { polish } from '../materials.ts'

const HORSE_HEIGHT = 2.35
const KNIGHT_SCALE = 0.00305
/** Спина коня над костью Torso2. */
const BACK = 0.235
/** Таз рыцаря над спиной. */
const SEAT = 0.13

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

  const still = { walk: 0, gallop: 0, phase: 0, delta: 0, time: 0, wind: 0, lean: 0, bank: 0, salute: 0 }
  horse.animate(still)
  // Именно этот вызов обновляет привязку скелета, без него точки на коже коня считаются неверно.
  group.updateMatrixWorld(true)
  addMane(horse.scene, horse.body)
  const crest = createCrest()
  crest.position.copy(skinPoint(horse.body, 0, -27.6, 43.9)).y -= 0.02
  group.add(crest)
  horse.head.attach(crest)
  const reins = createReins(group, horse.head, horse.body, rider.reinHand)
  const housing = createHousing(horse.back.getWorldPosition(new Vector3()))
  group.add(reins.mesh, housing.group)

  // Попона наклоняется вслед за спиной коня.
  const spineRest = horse.back.getWorldQuaternion(new Quaternion()).invert()
  const spine = new Quaternion()
  const upright = new Quaternion()

  const seat = new Vector3()
  const update = (frame: RideFrame) => {
    horse.animate(frame)
    group.updateWorldMatrix(true, true)
    horse.back.getWorldPosition(seat)
    group.worldToLocal(seat)
    horse.back.getWorldQuaternion(spine).premultiply(group.getWorldQuaternion(upright).invert()).multiply(spineRest)
    housing.group.position.copy(seat)
    housing.group.quaternion.identity().slerp(spine, 0.8)
    housing.wave(frame.time, frame.phase, frame.walk * 0.55 + frame.gallop, frame.wind)
    saddle.position.set(0, seat.y + BACK, seat.z - 0.04)
    // Всадник пружинит в седле: на галопе приподнимается вместе с тактом.
    const post = Math.sin(frame.phase * Math.PI * 2) * (0.012 * frame.walk + 0.035 * frame.gallop)
    rider.root.position.set(0, seat.y + BACK + SEAT + Math.max(0, post), seat.z - 0.04)
    rider.move(frame)
    rider.root.updateWorldMatrix(true, true)
    reins.update()
  }
  update(still)
  return { group, update }
}

function createHorse(model: Model) {
  const scene = clone(model.scene) as Group
  const coat = new MeshStandardMaterial({ vertexColors: true, roughness: 0.78, metalness: 0 })
  const body = fuseSkin(scene, coat, (name, color) => {
    if (name === 'Main') color.set('#7a4a2a')
    if (name === 'Main_Dark') color.set('#4c2c1a')
    if (name === 'Main_Light') color.set('#efe3d0')
    if (name === 'Hair') color.set('#2b1c16')
  })

  // В позе привязки конь смотрит в -Y, вверх идёт Z, длина тела около 0.053.
  clothOver(body, {
    lift: 0.00042,
    color: HERALDRY.cloth,
    trim: HERALDRY.gold,
    band: 0.0011,
    shape: `
      float along = -p.y;
      // Ниже начинаются свободные полотнища попоны.
      float low = p.z - 0.0222;
      float front = 0.0172 - along + max(0.0, 0.031 - p.z) * 0.35;
      float back = along + 0.0178;
      return low < 0.0 ? -1.0 : min(front, back);`,
    pattern: `
      vec2 cell = fract(vec2(p.y * 150.0, p.z * 150.0)) - 0.5;
      return step(abs(cell.x) + abs(cell.y), 0.17) * step(0.0215, p.z);`,
  })
  clothOver(body, {
    lift: 0.0003,
    color: HERALDRY.steel,
    trim: HERALDRY.gold,
    roughness: 0.4,
    metalness: 0.5,
    band: 0.05,
    shape: `
      if (-p.y < 0.0262 || p.z < 0.0345) return -1.0;
      return min(dot(n, normalize(vec3(0.0, -0.45, 0.85))) - 0.42, 0.0325 + p.y < 0.0 ? -1.0 : 1.0);`,
    pattern: `return step(abs(p.x), 0.00035);`,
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
  const animate = (frame: RideFrame) => {
    idle.action.setEffectiveWeight(Math.max(0, 1 - frame.walk - frame.gallop))
    walk.action.setEffectiveWeight(frame.walk)
    gallop.action.setEffectiveWeight(frame.gallop)
    walk.action.time = frame.phase * walk.duration
    gallop.action.time = frame.phase * gallop.duration
    mixer.update(frame.delta)
  }
  return { scene, body, animate, back, head }
}

function createKnight(model: Model) {
  const root = new Group()
  const figure = clone(model.scene) as Group
  const steel = new MeshStandardMaterial({ vertexColors: true, roughness: 0.32, metalness: 0.72 })
  polish(steel, 1)
  const body = fuseSkin(figure, steel, (name, color) => {
    if (name === 'Armor') color.set(HERALDRY.steel)
    // Кисти в латных рукавицах, лица под шлемом не видно.
    if (name === 'Skin') color.set(HERALDRY.darkSteel)
    if (name === 'Boots') color.set(HERALDRY.darkSteel)
  })
  // Сетка рыцаря привязана в T-позе: вверх идёт Z, руки разведены по X.
  clothOver(body, {
    lift: 0.035,
    color: HERALDRY.cloth,
    trim: HERALDRY.gold,
    band: 0.07,
    shape: `
      float side = 0.4 + max(0.0, 2.6 - p.z) * 0.5 - abs(p.x);
      return min(min(p.z - 1.45, 3.72 - p.z), side);`,
    pattern: `
      if (p.y > 0.0) return 0.0;
      float post = step(abs(p.x), 0.06) * step(2.45, p.z) * step(p.z, 3.5);
      float bar = step(abs(p.x), 0.22) * step(abs(p.z - 3.12), 0.06);
      return max(post, bar);`,
  })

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

  const helmet = figure.getObjectByName('Helmet')
  if (helmet) {
    helmet.scale.setScalar(0.86)
    fix('Head', helmet, 0, 462, 2)
  }
  const pads = figure.getObjectByName('ShoulderPads')
  if (pads) fix('Torso', pads, 0, 376, -8)
  const sword = figure.getObjectByName('Sword')
  if (sword) fix('Hips', sword, 74, 212, 6, -2.02, 0, -0.34)
  shine(figure)

  fix('Head', createPlume(), 0, 554, 0)
  fix('Head', createCoronet(), 0, 531, 0)
  fix('Torso', createGorget(), 0, 388, -4)
  for (const side of ['L', 'R']) {
    const put = (boneName: string, part: Mesh) => {
      figure.add(part)
      figure.updateWorldMatrix(true, true)
      figure.getObjectByName(boneName)?.attach(part)
    }
    // Наплечники в три пластины, латные рукавицы, наколенники и поножи.
    const [shoulder, elbow, palm] = [at(`UpperArm${side}`), at(`LowerArm${side}`), at(`Palm${side}`)]
    const [knee, ankle] = [at(`LowerLeg${side}`), at(`Foot${side}`)]
    for (const [t, radius] of [[0.3, 40], [0.47, 37], [0.64, 34]]) put(`UpperArm${side}`, createLame(shoulder, elbow, t, radius, 22))
    put(`LowerArm${side}`, createLame(palm, elbow, 0.34, 27, 34, 1.35))
    const cop = createCop(25)
    cop.position.copy(elbow)
    cop.rotation.y = side === 'L' ? 1.9 : -1.9
    put(`LowerArm${side}`, cop)
    const cap = createCop(30)
    cap.position.copy(knee)
    cap.rotation.y = side === 'L' ? 0.5 : -0.5
    put(`LowerLeg${side}`, cap)
    put(`LowerLeg${side}`, createLame(knee, ankle, 0.42, 25, 22))
    put(`LowerLeg${side}`, createLame(knee, ankle, 0.78, 23, 20))
    const stirrup = createStirrup()
    stirrup.scale.setScalar(1 / KNIGHT_SCALE)
    stirrup.position.copy(ankle).add(new Vector3(side === 'L' ? 6 : -6, -14, 26))
    put(`Foot${side}`, stirrup)
  }
  fix('Hips', createBelt(), 0, 206, -4)
  const cape = createCape()
  fix('Torso', cape.mesh, 0, 372, -46)
  const { lance, wavePennant } = createLance()
  const grip = at('PalmR')
  fix('PalmR', lance, grip.x - 4, grip.y - 4, grip.z + 22, 0.07, 0, 0.05)
  const arm = at('LowerArmL')
  fix('LowerArmL', createShield(), arm.x + 26, arm.y - 6, arm.z + 36, 0, -0.3, 0.1)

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
      head.rotateY(Math.sin(frame.time * 0.45) * 0.22 * Math.max(0, 1 - frame.walk - frame.gallop))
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
    wavePennant(frame.time, frame.wind)
  }
  const reinHand = figure.getObjectByName('PalmL')
  if (!reinHand) throw new Error('У рыцаря нет левой кисти')
  return { root, move, reinHand }
}

const side = new Vector3()
const turn = new Quaternion()
const parentTurn = new Quaternion()

/** Поворачивает кость вокруг поперечной оси всадника, как бы ни были развёрнуты кости выше. */
function swing(root: Object3D, bone: Object3D, angle: number) {
  if (!bone.parent) return
  bone.parent.getWorldQuaternion(parentTurn)
  side.set(1, 0, 0).applyQuaternion(root.getWorldQuaternion(turn)).applyQuaternion(parentTurn.invert())
  bone.quaternion.premultiply(turn.setFromAxisAngle(side.normalize(), angle))
}

function shine(figure: Object3D) {
  for (const name of ['Helmet', 'ShoulderPads', 'Sword']) {
    figure.getObjectByName(name)?.traverse((obj) => {
      const mesh = obj as Mesh
      if (!mesh.isMesh) return
      flagFigure(mesh)
      const material = (mesh.material as MeshStandardMaterial).clone()
      const golden = material.name.startsWith('Gold')
      if (golden) material.color.set(HERALDRY.gold)
      else if (material.name === 'Grey' || material.name === 'Metal') material.color.set('#cfd6de')
      material.metalness = 0.85
      material.roughness = golden ? 0.24 : 0.27
      polish(material, 1.1)
      mesh.material = material
    })
  }
}
