import { BufferAttribute, BufferGeometry, DoubleSide, Group, InstancedMesh, Matrix4, Mesh, MeshStandardMaterial, SkinnedMesh, TorusGeometry, Vector3, type Object3D } from 'three'
import { polish } from '../materials.ts'
import { mulberry32 } from '../math.ts'
import { visual } from '../motion.ts'
import { GEM, GOLD, IVORY, rivet, rosette } from './armour.ts'
import { craft, downy, dress, fuse, metal, relief, weld } from './craft.ts'
import { HERALDRY, TABS, hemAt, housingFabric } from './heraldicCloth.ts'
import { CREST_FEATHERS, tassel } from './knightGear.ts'
import { clothOver, flagFigure } from './skinned.ts'
import { build, feather, lock } from './strands.ts'
import { hem, profile, sheet, type Patch, type Vec } from './surface.ts'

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
    roughness: 0.55,
    band: 0,
    gilded: true,
    keep: (_, y, z) => y < -0.0245 && z > 0.032,
    finish: (material) => polish(craft(material, { map: relief.hide(), size: 0.12, depth: 0.6, rough: 0.3, stain: 0.5 }), 0.7),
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

/** Вершина кожи коня, ближайшая к месту в позе привязки (в тысячных долях). */
export function skinSpot(body: SkinnedMesh, x: number, y: number, z: number): number {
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
  return best
}

/** Где эта вершина сейчас, в мировых координатах. */
export function skinAt(body: SkinnedMesh, spot: number, target = new Vector3()): Vector3 {
  vertex.fromBufferAttribute(body.geometry.attributes.position, spot)
  body.applyBoneTransform(spot, vertex)
  return target.copy(vertex.applyMatrix4(body.matrixWorld))
}

/** Султан между ушами: страусиные перья в золотой чаше. */
export function createCrest(): Group {
  const cup: Patch = (u, v) => {
    const [y, radius] = profile([[0, -0.03, 0.004], [0.3, 0.01, 0.03], [0.55, 0.035, 0.024], [1, 0.1, 0.056]], v)
    const angle = u * Math.PI * 2
    return [Math.sin(angle) * radius, y, Math.cos(angle) * radius]
  }
  const gold = [dress(sheet(cup, 28, 14), GOLD), dress(hem(cup, 1, 0.009, { closed: true, steps: 24 }), GOLD), dress(hem(cup, 0.55, 0.008, { closed: true, steps: 18 }), GOLD)]
  for (let i = 0; i < 6; i += 1) gold.push(rivet(cup, i / 6, 0.78, [0, 0.07, 0], 0.011, 0.008, i % 2 ? IVORY : GEM))
  const plumes = Array.from({ length: 7 }, (_, i) => {
    const angle = (i / 6) * Math.PI * 2
    const [x, z] = i === 6 ? [0, -0.02] : [Math.sin(angle), Math.cos(angle)]
    const tall = i === 6 ? 0.4 : 0.29
    const reach = i === 6 ? 0.02 : 0.15
    const points: Vec[] = [[x * 0.02, 0.06, z * 0.02], [x * reach * 0.35, 0.06 + tall * 0.5, z * reach * 0.35], [x * reach * 0.75, 0.06 + tall * 0.92, z * reach * 0.75 - 0.02], [x * reach * 1.25, 0.06 + tall * 0.82, z * reach * 1.25 - 0.06]]
    return dress(feather(points, 0.062, [-x, 0.4, i === 6 ? 1 : -z], 60 + i, 64), CREST_FEATHERS[i % 2])
  })
  const crest = new Group()
  crest.add(fuse(gold, metal), fuse(plumes, downy))
  return crest
}

/** Сила встречного ветра для гривы и хвоста. */
export const gust = { value: 0 }

const hair = (() => {
  const material = new MeshStandardMaterial({ vertexColors: true, roughness: 0.46, side: DoubleSide })
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = visual.time
    shader.uniforms.uGust = gust
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float sway;\nuniform float uTime;\nuniform float uGust;')
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        float beat = uTime * (1.6 + uGust * 4.0) + position.y * 420.0 + position.z * 160.0;
        transformed.x += sin(beat) * sway * (0.00025 + uGust * 0.0007);
        transformed.y += (uGust * 0.0022 + cos(beat * 0.8) * (0.00015 + uGust * 0.0006)) * sway;`,
      )
  }
  material.customProgramCacheKey = () => 'hair'
  return craft(material, { map: relief.hair(), size: 0.22, depth: 0.5, rough: 0.3, stain: 0.45 })
})()
polish(hair, 0.5)

interface Root {
  strands: ReturnType<typeof lock>[]
  /** Вершина тела, за которую держится каждая точка пряди. */
  hold: number[][]
}

function weave(body: SkinnedMesh, { strands, hold }: Root): BufferGeometry {
  const { skinIndex, skinWeight } = body.geometry.attributes
  const [position, normal, color, index, sway, bones, shares]: number[][] = [[], [], [], [], [], [], []]
  strands.forEach((strand, k) => {
    const first = position.length / 3
    position.push(...strand.position.map((value) => value / 1000))
    normal.push(...strand.normal)
    color.push(...strand.color)
    index.push(...strand.index.map((at) => at + first))
    strand.along.forEach((t) => {
      sway.push(t * t)
      const at = hold[k][Math.min(hold[k].length - 1, Math.round(t * (hold[k].length - 1)))]
      for (let j = 0; j < 4; j += 1) {
        bones.push(skinIndex.getComponent(at, j))
        shares.push(skinWeight.getComponent(at, j))
      }
    })
  })
  const geometry = build(position, normal, color, index)
  geometry.setAttribute('sway', new BufferAttribute(new Float32Array(sway), 1))
  geometry.setAttribute('skinIndex', new BufferAttribute(new Uint16Array(bones), 4))
  geometry.setAttribute('skinWeight', new BufferAttribute(new Float32Array(shares), 4))
  return geometry
}

const grown = new WeakMap<BufferGeometry, BufferGeometry>()

/** Грива и хвост из отдельных прядей на том же скелете, что и конь: качаются вместе с шеей и хвостом. */
export function addHair(body: SkinnedMesh) {
  const known = grown.get(body.geometry)
  const geometry = known ?? weave(body, comb(body))
  if (!known) grown.set(body.geometry, geometry)
  const mesh = new SkinnedMesh(geometry, hair)
  mesh.position.copy(body.position)
  mesh.quaternion.copy(body.quaternion)
  mesh.scale.copy(body.scale)
  mesh.bind(body.skeleton, body.bindMatrix)
  body.parent?.add(mesh)
  flagFigure(mesh)
}

/** Гребень шеи и середина хвоста в позе привязки, в тысячных долях: вперёд-назад и вверх. */
const CREST: [number, number][] = [[-11.6, 37.6], [-14, 39.4], [-16.6, 41], [-18.8, 42.4], [-20.8, 43.9], [-23, 45], [-25.4, 45.4]]
const TAIL: number[][] = [[0, 16, 32.4, 0.8], [0.1, 18, 32.7, 1.5], [0.24, 20.4, 30.6, 1.9], [0.4, 21, 27, 2.1], [0.56, 20.8, 23, 2.3], [0.72, 21, 18.6, 2.2], [0.87, 21.8, 14, 1.8], [1, 23, 8.6, 1]]

/** Раскладывает пряди по гребню шеи и вдоль хвоста. */
function comb(body: SkinnedMesh): Root {
  const position = body.geometry.attributes.position
  const points = Array.from({ length: position.count }, (_, i): Vec => [position.getX(i) * 1000, position.getY(i) * 1000, position.getZ(i) * 1000])
  const neck = points.map((point, i) => ({ point, i })).filter(({ point }) => point[1] < -8 && point[1] > -28 && point[2] > 26)
  const rump = points.map((point, i) => ({ point, i })).filter(({ point }) => point[1] > 16 && Math.abs(point[0]) < 2.4 && point[2] > 12)
  const nearest = (list: typeof neck, x: number, y: number, z: number) => {
    let [best, near] = [0, Infinity]
    for (const { point, i } of list) {
      const gap = (point[0] - x) ** 2 + (point[1] - y) ** 2 + (point[2] - z) ** 2
      if (gap < near) [best, near] = [i, gap]
    }
    return best
  }
  /** Полутолщина шеи в этом месте: пряди ложатся на неё, а не проваливаются. */
  const thick = (y: number, z: number) => {
    let wide = 0
    for (const { point } of neck) if ((point[1] - y) ** 2 + (point[2] - z) ** 2 < 1.6) wide = Math.max(wide, Math.abs(point[0]))
    return wide
  }
  const random = mulberry32(17)
  const root: Root = { strands: [], hold: [] }
  const tint = (tone: number): Vec => [0.034 * tone, 0.018 * tone, 0.012 * tone]
  const grow = (path: Vec[], out: Vec[], wide: number, hold: number[]) => {
    const strand = lock(path, out, (t) => wide * Math.min(1, 0.45 + t * 2.4) * (1 - t ** 3 * 0.92), 1, 9)
    const base = tint(0.7 + random() * 0.9)
    strand.color = strand.color.map((value, k) => value * base[k % 3])
    root.strands.push(strand)
    root.hold.push(hold)
  }
  const count = 112
  for (let layer = 0; layer < 2; layer += 1) {
    for (const side of [-1, 1]) {
      for (let i = 0; i < count; i += 1) {
        const at = Math.min(0.999, (i + random() * 0.9) / count) * (CREST.length - 1)
        const [low, high] = [CREST[Math.floor(at)], CREST[Math.min(CREST.length - 1, Math.floor(at) + 1)]]
        const mix = at - Math.floor(at)
        const [y, z] = [low[0] + (high[0] - low[0]) * mix, low[1] + (high[1] - low[1]) * mix]
        const long = (layer ? 4.6 : 6.4) * (0.75 + random() * 0.5) * (0.75 + 0.25 * Math.sin((i / count) * Math.PI))
        const drift = 0.12 + random() * 0.3
        const lift = 0.25 + layer * 0.3 + random() * 0.35
        const path: Vec[] = [[side * 0.1, y, z - 0.2], [side * 0.75, y + 0.15, z + 0.35 + layer * 0.25]]
        for (const d of [0.22, 0.5, 0.78, 1]) {
          const [py, pz] = [y + long * d * drift + Math.sin(d * 5 + i) * 0.14, z - long * d]
          path.push([side * (Math.max(thick(py, pz), 0.9) + lift + d * 0.15), py, pz])
        }
        grow(path, [[side * 0.3, 0, 1], [side * 0.8, 0, 0.6], [side, 0, 0.1], [side, 0, 0]], 0.36 + random() * 0.34, [nearest(neck, side * 0.8, y, z)])
      }
    }
  }
  for (let i = 0; i < 230; i += 1) {
    const angle = (i / 230) * Math.PI * 14 + random() * 0.4
    const [from, to] = [random() * 0.2, 0.72 + random() * 0.32]
    const spread = 0.72 + random() * 0.42
    const [path, out, hold]: [Vec[], Vec[], number[]] = [[], [], []]
    for (let k = 0; k <= 6; k += 1) {
      const t = from + ((to - from) * k) / 6
      const [y, z, radius] = profile(TAIL, t)
      const [ay, az] = profile(TAIL, Math.min(1, t + 0.03))
      const [by, bz] = profile(TAIL, Math.max(0, t - 0.03))
      const size = Math.hypot(ay - by, az - bz) || 1
      const [ny, nz] = [-(az - bz) / size, (ay - by) / size]
      const swirl = angle + t * 0.8
      const [s, c] = [Math.sin(swirl), Math.cos(swirl)]
      const wide = radius * spread * (1 + Math.sin(t * 9 + i) * 0.08)
      const point: Vec = [s * wide * 1.12, y + ny * c * wide, z + nz * c * wide]
      path.push(point)
      out.push([s, ny * c, nz * c])
      hold.push(nearest(rump, point[0] * 0.6, y, z))
    }
    grow(path, out, 0.44 + random() * 0.4, hold)
  }
  return root
}

const REIN_STEPS = 24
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
    const ring = fuse([dress(new TorusGeometry(0.045, 0.01, 8, 28).rotateY(Math.PI / 2), GOLD), ...rosette([side * 0.012, 0.05, 0], [side, 0, 0], 0.03)], metal)
    ring.position.copy(skinAt(body, skinSpot(body, side * 1.6, -32.2, 36.5)))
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
const STITCHES = 12
const COLUMNS = TABS * STITCHES
const ROWS = 10
/** Последние два ряда загибают край: у ткани появляется толщина. */
const LIP = [[0.013, -0.003], [0.013, 0.014]]
const TOP = 1.36
const DROP = 0.64

/** Попона: два свободных полотнища по бокам. Ноль в кости спины, чтобы ткань наклонялась вместе с телом. */
export function createHousing(back: Vector3) {
  const group = new Group()
  const line = smoothLine()
  const rows = ROWS + LIP.length
  const fringe = weld(tassel(0.0042))
  const panels = [1, -1].map((side) => {
    const geometry = new BufferGeometry()
    const count = (COLUMNS + 1) * (rows + 1)
    const position = new BufferAttribute(new Float32Array(count * 3), 3)
    const uv = new Float32Array(count * 2)
    const index: number[] = []
    for (let row = 0; row <= rows; row += 1) {
      for (let i = 0; i <= COLUMNS; i += 1) {
        const at = row * (COLUMNS + 1) + i
        uv[at * 2] = i / COLUMNS
        uv[at * 2 + 1] = 1 - Math.min(1, row / ROWS) * hemAt(i / COLUMNS) + 0.004
        if (row < rows && i < COLUMNS) index.push(at, at + COLUMNS + 1, at + 1, at + 1, at + COLUMNS + 1, at + COLUMNS + 2)
      }
    }
    geometry.setAttribute('position', position)
    geometry.setAttribute('uv', new BufferAttribute(uv, 2))
    geometry.setIndex(index)
    const tassels = flagFigure(new InstancedMesh(fringe, downy, TABS))
    group.add(flagFigure(new Mesh(geometry, housingFabric())), tassels)
    return { side, geometry, position, tassels }
  })

  const spot = new Matrix4()
  /** `beat` — доля шага, `swing` — сила раскачки, `wind` — встречный ветер. */
  const wave = (time: number, beat: number, swing: number, wind: number) => {
    for (const { side, geometry, position, tassels } of panels) {
      for (let i = 0; i <= COLUMNS; i += 1) {
        const { x, z, nx, nz } = line[i]
        const u = i / COLUMNS
        const pleat = Math.sin(u * Math.PI * 18) * 0.026 + Math.sin(u * Math.PI * 41 + 1) * 0.006
        const sway = Math.sin(beat * Math.PI * 2 + u * 7 + side * 0.8) * 0.055 * swing + Math.sin(time * 1.7 + u * 9 + side) * 0.012
        const long = hemAt(u)
        for (let row = 0; row <= rows; row += 1) {
          const d = Math.min(1, row / ROWS) * long
          const [lipOut, lipUp] = row > ROWS ? LIP[row - ROWS - 1] : [0, 0]
          const out = d * (0.075 + wind * 0.04) + d * d * (pleat + sway) + lipOut
          const y = TOP - DROP * d + d * d * Math.abs(sway) * 0.5 + lipUp
          position.setXYZ(row * (COLUMNS + 1) + i, side * (x + nx * out) - back.x, y - back.y, z + nz * out - d * d * wind * 0.16 - back.z)
        }
      }
      position.needsUpdate = true
      geometry.computeVertexNormals()
      for (let i = 0; i < TABS; i += 1) {
        const at = ROWS * (COLUMNS + 1) + i * STITCHES + STITCHES / 2
        const tilt = Math.sin(beat * Math.PI * 2 + i + side) * 0.35 * swing + Math.sin(time * 2.1 + i * 1.7) * 0.05
        tassels.setMatrixAt(i, spot.makeRotationX(tilt - wind * 0.4).setPosition(position.getX(at), position.getY(at) + 0.012, position.getZ(at)))
      }
      tassels.instanceMatrix.needsUpdate = true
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
