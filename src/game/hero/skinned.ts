import {
  BufferAttribute,
  Color,
  Mesh,
  MeshStandardMaterial,
  Quaternion,
  SkinnedMesh,
  Vector3,
  type BufferGeometry,
  type Object3D,
} from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

const KEEP = new Set(['position', 'normal', 'color', 'skinIndex', 'skinWeight'])

/** Красит всю геометрию одним цветом. Так части с разными материалами рисуются одним вызовом. */
export function paint(geometry: BufferGeometry, color: Color | string): BufferGeometry {
  const tint = new Color(color)
  const count = geometry.attributes.position.count
  const colors = new Float32Array(count * 3)
  for (let i = 0; i < count; i += 1) tint.toArray(colors, i * 3)
  geometry.setAttribute('color', new BufferAttribute(colors, 3))
  return geometry
}

function strip(source: BufferGeometry): BufferGeometry {
  const geometry = source.clone()
  for (const name of Object.keys(geometry.attributes)) if (!KEEP.has(name)) geometry.deleteAttribute(name)
  geometry.morphAttributes = {}
  return geometry
}

/** Склеивает части одной фигуры в один SkinnedMesh. Цвет материала уходит в вершины. */
export function fuseSkin(root: Object3D, material: MeshStandardMaterial, recolor: (name: string, color: Color) => void): SkinnedMesh {
  const parts: SkinnedMesh[] = []
  root.traverse((obj) => {
    if ((obj as SkinnedMesh).isSkinnedMesh) parts.push(obj as SkinnedMesh)
  })
  if (parts.length === 0) throw new Error('В модели нет скелета')
  const painted = parts.map((part) => {
    const source = part.material as MeshStandardMaterial
    const color = source.color.clone()
    recolor(source.name, color)
    return paint(strip(part.geometry), color)
  })
  const geometry = mergeGeometries(painted)
  if (!geometry) throw new Error('Части модели не склеились')
  const first = parts[0]
  const body = new SkinnedMesh(geometry, material)
  body.position.copy(first.position)
  body.quaternion.copy(first.quaternion)
  body.scale.copy(first.scale)
  body.bind(first.skeleton, first.bindMatrix)
  first.parent?.add(body)
  for (const part of parts) part.removeFromParent()
  return flagFigure(body)
}

export interface ClothOptions {
  /** Насколько ткань отходит от тела, в единицах исходной модели. */
  lift: number
  color: string
  trim: string
  roughness?: number
  metalness?: number
  /**
   * GLSL: по `p` (вершина в позе привязки) и `n` (нормаль) вернуть расстояние до края ткани.
   * Меньше нуля — ткани нет, от нуля до `band` — кайма.
   */
  shape: string
  band: number
  /** GLSL: по `p` и `n` вернуть от 0 до 1 — где по полю ткани идёт узор цвета каймы. */
  pattern?: string
  /** GLSL: высота стёжки в метрах. */
  quilt?: string
  /** Кайма и узор вышиты золотом: блестят и чуть приподняты. */
  gilded?: boolean
  /** Какая часть тела нужна. Остальные треугольники не рисуются вовсе. */
  keep?: (x: number, y: number, z: number) => boolean
  /** Мелкий рельеф материала. */
  finish?: (material: MeshStandardMaterial) => void
}

/** Оставляет только нужные треугольники, вершины общие. */
export function crop(geometry: BufferGeometry, keep: (x: number, y: number, z: number) => boolean) {
  const { position } = geometry.attributes
  const inside = Array.from({ length: position.count }, (_, i) => keep(position.getX(i), position.getY(i), position.getZ(i)))
  const index = geometry.index ? Array.from(geometry.index.array) : Array.from({ length: position.count }, (_, i) => i)
  const kept: number[] = []
  for (let f = 0; f < index.length; f += 3) if (inside[index[f]] || inside[index[f + 1]] || inside[index[f + 2]]) kept.push(index[f], index[f + 1], index[f + 2])
  geometry.setIndex(kept)
}

/** То же, что `leaned` в craft.ts: своё имя, потому что оба приёма встречаются в одном материале. */
const CLOTH_GLSL = `
vec3 clothLean(vec3 n, vec2 rise) {
  vec3 px = dFdx(-vViewPosition);
  vec3 py = dFdy(-vViewPosition);
  vec3 r1 = cross(py, n);
  float area = dot(px, r1);
  if (abs(area) < 1e-12) return n;
  vec3 bent = n - (rise.x * r1 + rise.y * cross(n, px)) / area;
  float size = length(bent);
  return size > 1e-4 && size < 1e4 ? bent / size : n;
}`

/**
 * Ткань или пластина точно по форме фигуры: та же сетка, чуть раздутая по нормалям,
 * лишнее отрезается в шейдере. Двигается вместе с костями, поэтому не проваливается в тело.
 */
export function clothOver(body: SkinnedMesh, options: ClothOptions): SkinnedMesh {
  const material = new MeshStandardMaterial({
    color: options.color,
    roughness: options.roughness ?? 0.85,
    metalness: options.metalness ?? 0,
  })
  const float = (value: number) => value.toFixed(6)
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uTrim = { value: new Color(options.trim) }
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vBind;\nvarying vec3 vBindNormal;')
      .replace(
        '#include <begin_vertex>',
        `vec3 transformed = position + normal * ${float(options.lift)};
        vBind = position;
        vBindNormal = normal;`,
      )
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 vBind;
        varying vec3 vBindNormal;
        uniform vec3 uTrim;
        float clothEdge(vec3 p, vec3 n) { ${options.shape} }
        float clothPattern(vec3 p, vec3 n) { ${options.pattern ?? 'return 0.0;'} }
        float clothQuilt(vec3 p) { ${options.quilt ?? 'return 0.0;'} }`,
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        float edge = clothEdge(vBind, normalize(vBindNormal));
        if (edge < 0.0) discard;
        float trim = clamp(max(1.0 - step(${float(options.band)}, edge), clothPattern(vBind, normalize(vBindNormal))), 0.0, 1.0);
        float quilt = clothQuilt(vBind);
        diffuseColor.rgb = mix(diffuseColor.rgb, uTrim, trim);`,
      )
      .replace('#include <normal_pars_fragment>', `#include <normal_pars_fragment>\n${CLOTH_GLSL}`)
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nfloat risen = quilt + trim * 0.004;\nnormal = clothLean(normal, vec2(dFdx(risen), dFdy(risen)));')
    if (!options.gilded) return
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.3, trim);')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor = mix(metalnessFactor, 0.9, trim);')
  }
  material.customProgramCacheKey = () => `cloth-${options.shape}-${options.lift}-${options.band}-${options.pattern ?? ''}-${options.quilt ?? ''}-${options.gilded}`
  options.finish?.(material)
  const geometry = strip(body.geometry)
  geometry.deleteAttribute('color')
  if (options.keep) crop(geometry, options.keep)
  const cloth = new SkinnedMesh(geometry, material)
  cloth.position.copy(body.position)
  cloth.quaternion.copy(body.quaternion)
  cloth.scale.copy(body.scale)
  cloth.bind(body.skeleton, body.bindMatrix)
  body.parent?.add(cloth)
  flagFigure(cloth)
  cloth.castShadow = false
  return cloth
}

const fromDir = new Vector3()
const toDir = new Vector3()
const origin = new Vector3()
const turn = new Quaternion()
const world = new Quaternion()
const parentWorld = new Quaternion()

/** Поворачивает кость так, чтобы следующая кость оказалась в направлении (x, y, z). */
export function aimBone(root: Object3D, boneName: string, childName: string, x: number, y: number, z: number) {
  const bone = root.getObjectByName(boneName)
  const child = root.getObjectByName(childName)
  if (!bone?.parent || !child) return
  bone.updateWorldMatrix(true, true)
  child.updateWorldMatrix(true, false)
  child.getWorldPosition(fromDir).sub(bone.getWorldPosition(origin)).normalize()
  toDir.set(x, y, z).normalize()
  turn.setFromUnitVectors(fromDir, toDir)
  bone.getWorldQuaternion(world).premultiply(turn)
  bone.parent.getWorldQuaternion(parentWorld)
  bone.quaternion.copy(parentWorld.invert().multiply(world))
  bone.updateWorldMatrix(false, true)
}

export function flagFigure<T extends Mesh>(mesh: T): T {
  mesh.castShadow = true
  mesh.receiveShadow = true
  mesh.frustumCulled = false
  mesh.raycast = () => undefined
  return mesh
}
