import { BufferGeometry, Color, DoubleSide, Float32BufferAttribute, IcosahedronGeometry, MeshDepthMaterial, MeshLambertMaterial, RGBADepthPacking, Vector3, type WebGLProgramParametersWithUniforms } from 'three'
import { blend } from '../materials.ts'
import { mulberry32 } from '../math.ts'
import { RELIEF_GLSL } from '../relief.ts'
import { Leaf, leafAtlas, TILE, type LeafKind } from './leafAtlas.ts'
import { tinted, type Spot } from './shapes.ts'
import { Skin, SKIN_GLSL, skinUniforms } from './skins.ts'

/** Насколько крупно лист виден на экране: вдали листва редеет, и её надо уплотнить. */
const LEAF_GLSL = `
uniform sampler2D uLeaves;
vec4 leafAt(vec2 at) {
  vec4 leaf = texture2D(uLeaves, at);
  vec2 across = dFdx(at) * ${(TILE * 2).toFixed(1)};
  vec2 down = dFdy(at) * ${(TILE * 2).toFixed(1)};
  float level = 0.5 * log2(max(max(dot(across, across), dot(down, down)), 1.0));
  leaf.a *= 1.0 + level * 0.36;
  return leaf;
}`

/** Деревья и кусты: ветки с листьями, стволы с корой. Всё одним материалом. */
export const treeMaterial = new MeshLambertMaterial({ vertexColors: true, side: DoubleSide })
blend(treeMaterial, { wind: 0.035 })
{
  const scene = treeMaterial.onBeforeCompile
  treeMaterial.onBeforeCompile = (shader, renderer) => {
    scene.call(treeMaterial, shader, renderer)
    Object.assign(shader.uniforms, skinUniforms(), { uLeaves: { value: leafAtlas() } })
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float skin;\nvarying float vWood;\nvarying float vBark;\nvarying vec2 vLeafUv;')
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vWood = step(0.5, skin);
        vBark = step(${Skin.bark}.0 - 0.5, skin);
        vLeafUv = uv;
        // Листья дрожат сами по себе, ствол стоит.
        transformed += normal * sin(uTime * 2.6 + position.x * 9.0 + position.z * 7.0 + position.y * 5.0) * 0.014 * (1.0 - vWood);`,
      )
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vWood;\nvarying float vBark;\nvarying vec2 vLeafUv;')
      .replace('#include <normal_pars_fragment>', `#include <normal_pars_fragment>\n${SKIN_GLSL}\n${LEAF_GLSL}`)
      .replace('#include <lights_lambert_pars_fragment>', `#include <lights_lambert_pars_fragment>\n${RELIEF_GLSL}`)
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        vec4 leaf = leafAt(vLeafUv);
        vec4 bark = skinAt(vLeafUv, ${Skin.bark});
        vec2 rise = vec2(dot(bark.xy, dFdx(vLeafUv)), dot(bark.xy, dFdy(vLeafUv))) * vBark;
        if (vWood < 0.5 && leaf.a < 0.5) discard;
        diffuseColor.rgb *= vWood < 0.5 ? leaf.rgb * 2.45 : vec3(mix(1.0, (0.5 + bark.z * 0.95) * (1.0 - bark.w * 0.55), vBark));
        diffuseColor.rgb *= mix(0.72, 1.1, vFacing * 0.5 + 0.5);`,
      )
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
        // Обе стороны листа освещены одинаково: крона — объём, а не набор пластинок.
        normal = leaned(normalize(vNormal), rise);`,
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        float through = max(dot(normalize(vPlace - cameraPosition), uSunDir), 0.0);
        totalEmissiveRadiance += diffuseColor.rgb * uSunColor * (0.045 + through * through * 0.7) * (1.0 - vWood);`,
      )
  }
  treeMaterial.customProgramCacheKey = () => 'tree'
}

/** Тень от кроны тоже сквозная, с просветами между листьями. */
export const treeShadow = new MeshDepthMaterial({ depthPacking: RGBADepthPacking, side: DoubleSide })
treeShadow.onBeforeCompile = (shader: WebGLProgramParametersWithUniforms) => {
  shader.uniforms.uLeaves = { value: leafAtlas() }
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', '#include <common>\nattribute float skin;\nvarying float vWood;\nvarying vec2 vLeafUv;')
    .replace('#include <begin_vertex>', '#include <begin_vertex>\nvWood = step(0.5, skin);\nvLeafUv = uv;')
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', `#include <common>\nvarying float vWood;\nvarying vec2 vLeafUv;\n${LEAF_GLSL}`)
    .replace('#include <map_fragment>', '#include <map_fragment>\nif (leafAt(vLeafUv).a < 0.5 && vWood < 0.5) discard;')
}
treeShadow.customProgramCacheKey = () => 'tree-shadow'

const EDGE = 5 / TILE
/** Точка рисунка по долям 0…1 внутри своей клетки. */
const onSheet = (kind: LeafKind, u: number, v: number): [number, number] => [(Leaf[kind][0] + EDGE + u * (1 - EDGE * 2)) / 2, (Leaf[kind][1] + EDGE + v * (1 - EDGE * 2)) / 2]

/** Собирает ветки в одну фигуру. */
export class Branches {
  private positions: number[] = []
  private normals: number[] = []
  private colors: number[] = []
  private uvs: number[] = []

  corner(at: Vector3, normal: Vector3, color: Color, [u, v]: [number, number]) {
    this.positions.push(at.x, at.y, at.z)
    this.normals.push(normal.x, normal.y, normal.z)
    this.colors.push(color.r, color.g, color.b)
    this.uvs.push(u, v)
  }

  finish(): BufferGeometry {
    const geometry = new BufferGeometry()
    geometry.setAttribute('position', new Float32BufferAttribute(this.positions, 3))
    geometry.setAttribute('normal', new Float32BufferAttribute(this.normals, 3))
    geometry.setAttribute('color', new Float32BufferAttribute(this.colors, 3))
    geometry.setAttribute('uv', new Float32BufferAttribute(this.uvs, 2))
    geometry.setAttribute('skin', new Float32BufferAttribute(new Float32Array(this.positions.length / 3), 1))
    return geometry
  }
}

export type Puff = [x: number, y: number, z: number, radius: number, squash: number]

interface Crown {
  puffs: Puff[]
  kind: LeafKind
  light: string
  dark: string
  /** Сторона одной веточки в метрах и сколько раз ветки перекрывают крону. */
  twig: number
  cover: number
  seed: number
  /** Доля кома, занятая тёмной сердцевиной. */
  heart?: number
  /** Крона для дальнего плана: веток вдвое меньше, зато они крупнее. */
  far?: boolean
}

const FAR_TWIG = 1.45

/** Крона: ветки смотрят наружу со всех сторон каждого кома, внутри тёмная сердцевина. */
export function crown({ puffs, kind, light, dark, twig: near, cover, seed, heart = 0.66, far = false }: Crown): BufferGeometry[] {
  const twig = near * (far ? FAR_TWIG : 1)
  // Крупные ветки выступают дальше, поэтому сидят глубже: размер кроны тот же.
  const sit = far ? 0.8 : 0.9
  const rand = mulberry32(seed)
  const branches = new Branches()
  const [bright, deep] = [new Color(light), new Color(dark)]
  const shade = `#${deep.clone().multiplyScalar(0.62).getHexString()}`
  const low = Math.min(...puffs.map(([, y, , radius, squash]) => y - radius * squash))
  const high = Math.max(...puffs.map(([, y, , radius, squash]) => y + radius * squash))
  const center = new Vector3(...puffs.reduce<Spot>((sum, [x, y, z]) => [sum[0] + x / puffs.length, sum[1] + y / puffs.length, sum[2] + z / puffs.length], [0, 0, 0]))
  const [out, along, over, at, normal, middle, color] = [new Vector3(), new Vector3(), new Vector3(), new Vector3(), new Vector3(), new Vector3(), new Color()]
  const cores = puffs.map(([x, y, z, radius, squash]) => tinted(new IcosahedronGeometry(radius * heart, far ? 0 : 1).scale(1, squash, 1).translate(x, y, z), shade, shade, Skin.bark))
  for (const [x, y, z, radius, squash] of puffs) {
    const count = Math.max(8, Math.round((4 * Math.PI * radius * radius * squash * cover) / (twig * twig)))
    for (let i = 0; i < count; i += 1) {
      const level = 1 - ((i + 0.5) / count) * 2
      const angle = i * 2.39996 + rand() * 0.8
      const flat = Math.sqrt(1 - level * level)
      out.set(Math.cos(angle) * flat, level, Math.sin(angle) * flat)
      middle.set(x + out.x * radius * sit, y + out.y * radius * sit * squash, z + out.z * radius * sit)
      // Ветка чуть повёрнута от своего направления: края торчат, силуэт живой.
      normal.set(out.x + (rand() - 0.5) * 0.9, out.y / squash + (rand() - 0.5) * 0.9 + 0.12, out.z + (rand() - 0.5) * 0.9).normalize()
      along.set(rand() - 0.5, rand() - 0.5, rand() - 0.5).cross(normal).normalize()
      over.crossVectors(normal, along)
      const half = twig * (0.42 + rand() * 0.2)
      const height = (middle.y - low) / (high - low)
      const lit = Math.min(1, 0.12 + height * 0.55 + Math.max(0, out.y) * 0.3 + rand() * 0.24)
      color.copy(deep).lerp(bright, lit)
      color.r *= 0.92 + rand() * 0.18
      const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => {
        at.copy(middle).addScaledVector(along, a * half).addScaledVector(over, b * half)
        const soft = new Vector3(at.x - x, (at.y - y) / squash, at.z - z).normalize().multiplyScalar(0.75)
        soft.addScaledVector(new Vector3().subVectors(at, center).normalize(), 0.45)
        soft.y += 0.12
        return { at: at.clone(), normal: soft.normalize(), uv: onSheet(kind, (a + 1) / 2, (b + 1) / 2) }
      })
      for (const k of [0, 1, 2, 0, 2, 3]) branches.corner(corners[k].at, corners[k].normal, color, corners[k].uv)
    }
  }
  return [...cores, branches.finish()]
}

interface Paw {
  /** Высота, поворот, длина и ширина лапы. */
  y: number
  angle: number
  length: number
  width: number
  /** Какая часть рисунка идёт в дело: у коротких лап только кончик, иначе хвоя мельчает и пропадает. */
  part: number
  /** На сколько конец ниже начала. */
  droop: number
  low: Color
  high: Color
  /** Сколько изгибов вдоль лапы. */
  bends: number
}

/** Еловая лапа: сложена вдоль оси домиком и провисает к концу. */
export function paw(branches: Branches, { y, angle, length, width, part, droop, low, high, bends }: Paw) {
  const [cos, sin] = [Math.cos(angle), Math.sin(angle)]
  const rows = Array.from({ length: bends + 1 }, (_, i) => {
    const t = i / bends
    const far = 0.03 + length * t
    // Сначала вниз, у самого конца чуть вверх.
    const fall = y - droop * length * (t * 1.35 - t * t * 0.35)
    const half = (width / 2) * (0.75 + 0.25 * Math.sin(Math.PI * t))
    const color = low.clone().lerp(high, t ** 1.3)
    return [-1, 0, 1].map((side) => ({
      at: new Vector3(cos * far - sin * side * half, fall - Math.abs(side) * half * 0.42, sin * far + cos * side * half),
      normal: new Vector3(cos * (0.35 + t * 0.35) - sin * side * 0.42, 0.78, sin * (0.35 + t * 0.35) + cos * side * 0.42).normalize(),
      color: side ? color : color.clone().multiplyScalar(0.86),
      uv: onSheet('fir', 1 - part * (1 - t), 0.5 + side * 0.5 * Math.min(1, part * 1.15)),
    }))
  })
  for (let i = 0; i < bends; i += 1) {
    for (let k = 0; k < 2; k += 1) {
      const [a, b, c, d] = [rows[i][k], rows[i][k + 1], rows[i + 1][k], rows[i + 1][k + 1]]
      for (const { at, normal, color, uv } of [a, b, c, b, d, c]) branches.corner(at, normal, color, uv)
    }
  }
}
