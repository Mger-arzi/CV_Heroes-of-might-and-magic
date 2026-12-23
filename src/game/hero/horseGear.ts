import { BufferAttribute, BufferGeometry, ConeGeometry, CylinderGeometry, DoubleSide, Group, Mesh, MeshStandardMaterial, SphereGeometry, TorusGeometry, Vector3, type Object3D, type SkinnedMesh } from 'three'
import { HERALDRY, housingFabric } from './heraldicCloth.ts'
import { fuse, matte, metal } from './knightGear.ts'
import { clothOver, flagFigure, paint } from './skinned.ts'

/** Все размеры головы в шейдере — в тысячных долях исходной модели: s идёт от затылка к носу, v вверх поперёк. */
const HEAD = `
  vec3 q = vec3(abs(p.x), -p.y, p.z) * 1000.0;
  float s = 0.8 * q.y - 0.6 * q.z;
  float v = 0.6 * q.y + 0.8 * q.z;`

/** Уздечка по форме головы: ремни на носу, щеках и затылке, с золотыми бляхами. */
export function addBridle(body: SkinnedMesh) {
  clothOver(body, {
    lift: 0.00046,
    color: '#33190e',
    trim: HERALDRY.gold,
    roughness: 0.6,
    band: 0,
    shape: `${HEAD}
      if (q.y < 25.6 || q.z < 33.0) return -1.0;
      float nose = 0.34 - abs(s - 3.3);
      float cheek = min(0.32 - abs(v - 48.7), min(s + 3.4, 3.4 - s));
      float crown = 0.34 - abs(s + 3.2);
      return max(nose, max(cheek, crown));`,
    pattern: `${HEAD}
      float studs = step(length(vec2(s - 3.3, v - 48.7)), 0.62);
      studs = max(studs, step(length(vec2(s + 3.0, v - 48.7)), 0.55));
      float dots = step(abs(fract(s * 1.1) - 0.5), 0.14) * step(abs(v - 48.7), 0.16);
      return max(studs, dots);`,
  })
}

const vertex = new Vector3()

/** Точка на коже коня, ближайшая к месту в позе привязки (в тысячных долях). Возвращает мировые координаты. */
export function skinPoint(body: SkinnedMesh, x: number, y: number, z: number): Vector3 {
  const position = body.geometry.attributes.position
  let best = 0
  let near = Infinity
  for (let i = 0; i < position.count; i += 1) {
    const gap = Math.hypot(position.getX(i) * 1000 - x, position.getY(i) * 1000 - y, position.getZ(i) * 1000 - z)
    if (gap < near) {
      near = gap
      best = i
    }
  }
  vertex.fromBufferAttribute(position, best)
  body.applyBoneTransform(best, vertex)
  return vertex.applyMatrix4(body.matrixWorld).clone()
}

/** Султан между ушами: перья в золотой чаше. */
export function createCrest(): Mesh {
  const parts: BufferGeometry[] = [
    paint(new ConeGeometry(0.05, 0.1, 8).rotateX(Math.PI).translate(0, 0.03, 0), HERALDRY.gold),
    paint(new TorusGeometry(0.05, 0.014, 5, 10).rotateX(Math.PI / 2).translate(0, 0.08, 0), HERALDRY.gold),
  ]
  for (let i = 0; i < 7; i += 1) {
    const angle = (i / 7) * Math.PI * 2
    const out = i === 0 ? 0 : 0.05
    const feather = paint(new SphereGeometry(1, 6, 5), i % 2 ? HERALDRY.ivory : HERALDRY.cloth)
    feather.scale(0.04, i === 0 ? 0.17 : 0.125, 0.04)
    feather.rotateX(Math.cos(angle) * (i === 0 ? 0 : 0.5) - 0.12)
    feather.rotateZ(-Math.sin(angle) * (i === 0 ? 0 : 0.5))
    feather.translate(Math.sin(angle) * out, i === 0 ? 0.24 : 0.18, Math.cos(angle) * out - 0.02)
    parts.push(feather)
  }
  return fuse(parts, matte)
}

/** Грива: пряди вдоль шеи, перевязанные золотом. Каждая прядь держится за свою кость. */
export function addMane(scene: Object3D, body: SkinnedMesh) {
  const crest: [string, number, number, number][] = [
    ['Neck1', 0, -12.6, 38.4],
    ['Neck1', 0, -15.2, 40.2],
    ['Neck2', 0, -17.7, 41.5],
    ['Neck2', 0, -19.8, 43],
    ['Neck3', 0, -21.8, 44.4],
    ['Neck3', 0, -24, 44.6],
  ]
  crest.forEach(([boneName, x, y, z], index) => {
    const bone = scene.getObjectByName(boneName)
    if (!bone) return
    const lock = new Group()
    lock.position.copy(skinPoint(body, x, y, z))
    const parts: BufferGeometry[] = []
    for (const side of [-1, 1]) {
      const long = 0.15 + (index % 2) * 0.03
      parts.push(paint(new SphereGeometry(1, 6, 5).scale(0.045, long, 0.075).rotateZ(side * 0.42).translate(side * 0.085, -long * 0.62, -0.01), '#2b1c16'))
      parts.push(paint(new TorusGeometry(0.03, 0.012, 4, 8).rotateX(Math.PI / 2).rotateZ(side * 0.42).translate(side * 0.128, -long * 1.18, -0.01), HERALDRY.gold))
      parts.push(paint(new ConeGeometry(0.03, 0.08, 6).rotateX(Math.PI).rotateZ(side * 0.3).translate(side * 0.142, -long * 1.45, -0.01), '#2b1c16'))
    }
    lock.add(fuse(parts, matte))
    lock.scale.setScalar(0.9)
    scene.parent?.add(lock)
    bone.attach(lock)
  })
}

const REIN_STEPS = 10
const reinMaterial = new MeshStandardMaterial({ color: '#3f2113', roughness: 0.7, side: DoubleSide })

/** Поводья от удил к левой руке. Ремень пересчитывается каждый кадр: голова и рука движутся отдельно. */
export function createReins(space: Object3D, head: Object3D, body: SkinnedMesh, hand: Object3D) {
  const geometry = new BufferGeometry()
  const position = new BufferAttribute(new Float32Array((REIN_STEPS + 1) * 2 * 2 * 3), 3)
  geometry.setAttribute('position', position)
  const index: number[] = []
  for (let line = 0; line < 2; line += 1) {
    for (let i = 0; i < REIN_STEPS; i += 1) {
      const a = (line * (REIN_STEPS + 1) + i) * 2
      index.push(a, a + 1, a + 2, a + 1, a + 3, a + 2)
    }
  }
  geometry.setIndex(index)
  const mesh = flagFigure(new Mesh(geometry, reinMaterial))
  const bits = [-1, 1].map((side) => {
    const ring = fuse([paint(new TorusGeometry(0.045, 0.012, 5, 12).rotateY(Math.PI / 2), HERALDRY.gold)], metal)
    ring.position.copy(skinPoint(body, side * 1.6, -32.2, 36.5))
    ring.position.x += side * 0.03
    space.add(ring)
    space.updateWorldMatrix(true, true)
    head.attach(ring)
    return ring
  })
  const from = new Vector3()
  const to = new Vector3()
  const bend = new Vector3()
  const point = new Vector3()
  const update = () => {
    hand.getWorldPosition(to)
    space.worldToLocal(to)
    bits.forEach((ring, line) => {
      const side = line ? 1 : -1
      ring.getWorldPosition(from)
      space.worldToLocal(from)
      // Ремни обходят шею с двух сторон и сходятся в кулаке.
      bend.set(side * 0.36, Math.min(from.y, to.y) - 0.02, 0.5)
      for (let i = 0; i <= REIN_STEPS; i += 1) {
        const t = i / REIN_STEPS
        point.copy(from).multiplyScalar((1 - t) ** 2).addScaledVector(bend, 2 * t * (1 - t)).addScaledVector(to, t * t)
        const at = (line * (REIN_STEPS + 1) + i) * 2
        position.setXYZ(at, point.x, point.y + 0.016, point.z)
        position.setXYZ(at + 1, point.x, point.y - 0.016, point.z)
      }
    })
    position.needsUpdate = true
    geometry.computeVertexNormals()
  }
  return { mesh, update }
}

/** Линия, по которой попона висит на левом боку: вбок и вперёд, от груди к хвосту. */
const SIDE_LINE: [number, number][] = [
  [0.05, 0.66],
  [0.18, 0.61],
  [0.29, 0.47],
  [0.325, 0.25],
  [0.31, 0],
  [0.305, -0.3],
  [0.325, -0.55],
  [0.375, -0.78],
  [0.37, -0.98],
  [0.27, -1.13],
  [0.1, -1.2],
]
const COLUMNS = 40
const ROWS = 5
const TOP = 1.36
const DROP = 0.62

/** Попона: два свободных полотнища по бокам. Ноль в кости спины, чтобы ткань наклонялась вместе с телом. */
export function createHousing(back: Vector3) {
  const group = new Group()
  const line = smoothLine()
  const panels = [1, -1].map((side) => {
    const geometry = new BufferGeometry()
    const count = (COLUMNS + 1) * (ROWS + 1)
    const position = new BufferAttribute(new Float32Array(count * 3), 3)
    const uv = new Float32Array(count * 2)
    const index: number[] = []
    for (let row = 0; row <= ROWS; row += 1) {
      for (let i = 0; i <= COLUMNS; i += 1) {
        const at = row * (COLUMNS + 1) + i
        uv[at * 2] = i / COLUMNS
        uv[at * 2 + 1] = 1 - row / ROWS
        if (row < ROWS && i < COLUMNS) index.push(at, at + COLUMNS + 1, at + 1, at + 1, at + COLUMNS + 1, at + COLUMNS + 2)
      }
    }
    geometry.setAttribute('position', position)
    geometry.setAttribute('uv', new BufferAttribute(uv, 2))
    geometry.setIndex(index)
    group.add(flagFigure(new Mesh(geometry, housingFabric())))
    return { side, geometry, position }
  })

  /** `beat` — доля шага, `swing` — сила раскачки, `wind` — встречный ветер. */
  const wave = (time: number, beat: number, swing: number, wind: number) => {
    for (const { side, geometry, position } of panels) {
      for (let i = 0; i <= COLUMNS; i += 1) {
        const { x, z, nx, nz } = line[i]
        const u = i / COLUMNS
        const pleat = Math.sin(u * Math.PI * 18) * 0.024
        const sway = Math.sin(beat * Math.PI * 2 + u * 7 + side * 0.8) * 0.055 * swing + Math.sin(time * 1.7 + u * 9 + side) * 0.012
        for (let row = 0; row <= ROWS; row += 1) {
          const d = row / ROWS
          const out = d * (0.075 + wind * 0.04) + d * d * (pleat + sway)
          const y = TOP - DROP * d + d * d * Math.abs(sway) * 0.5
          position.setXYZ(row * (COLUMNS + 1) + i, side * (x + nx * out) - back.x, y - back.y, z + nz * out - d * d * wind * 0.16 - back.z)
        }
      }
      position.needsUpdate = true
      geometry.computeVertexNormals()
    }
  }
  wave(0, 0, 0, 0)
  return { group, wave }
}

/** Ломаная, пройденная равными шагами, с нормалью наружу в каждой точке. */
function smoothLine() {
  const spans = SIDE_LINE.slice(1).map(([x, z], i) => Math.hypot(x - SIDE_LINE[i][0], z - SIDE_LINE[i][1]))
  const total = spans.reduce((sum, span) => sum + span, 0)
  const at = (target: number): [number, number] => {
    let rest = Math.min(Math.max(target, 0), 1) * total
    for (let i = 0; i < spans.length; i += 1) {
      if (rest <= spans[i] || i === spans.length - 1) {
        const t = rest / spans[i]
        const [ax, az] = SIDE_LINE[i]
        const [bx, bz] = SIDE_LINE[i + 1]
        return [ax + (bx - ax) * t, az + (bz - az) * t]
      }
      rest -= spans[i]
    }
    return SIDE_LINE[SIDE_LINE.length - 1]
  }
  return Array.from({ length: COLUMNS + 1 }, (_, i) => {
    const u = i / COLUMNS
    const [x, z] = at(u)
    const [ax, az] = at(u - 0.04)
    const [bx, bz] = at(u + 0.04)
    const length = Math.hypot(bx - ax, bz - az)
    return { x, z, nx: -(bz - az) / length, nz: (bx - ax) / length }
  })
}

/** Стремя под ступнёй и ремень к седлу. */
export function createStirrup(): Mesh {
  const arch = new TorusGeometry(0.075, 0.013, 5, 12, Math.PI).translate(0, 0.02, 0)
  const tread = new CylinderGeometry(0.016, 0.016, 0.17, 6).rotateZ(Math.PI / 2).translate(0, 0.02, 0)
  return fuse([paint(arch, HERALDRY.gold), paint(tread, HERALDRY.gold)], metal)
}
