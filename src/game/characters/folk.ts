import { InstancedBufferAttribute, MeshDepthMaterial, RGBADepthPacking, DynamicDrawUsage, Float32BufferAttribute, BufferGeometry, type WebGLProgramParametersWithUniforms } from 'three'
import { woven } from '../detail/woven.ts'
import { joined, tinted } from '../world/shapes.ts'
import type { SkinId } from '../world/skins.ts'
import { surfaceMaterial } from '../world/surfaceMaterial.ts'

/**
 * Сустав детали: высота и глубина точки вращения, размах, высота колена.
 * Нулевая высота — деталь неподвижна. Колено −1 — это голова: она только наклоняется.
 */
export type Joint = [number, number, number, number]

export const FIXED: Joint = [0, 0, 0, 0]

/** Раскрашивает деталь и привязывает её к суставу. */
export function limbPart(geometry: BufferGeometry, top: string, bottom = top, joint = FIXED, skin?: SkinId, zoom = 1): BufferGeometry {
  return pinned(tinted(geometry, top, bottom, skin, zoom), joint)
}

/** Привязывает к суставу уже раскрашенную деталь. */
export function pinned(part: BufferGeometry, joint: Joint): BufferGeometry {
  const count = part.getAttribute('position').count
  part.setAttribute('joint', new Float32BufferAttribute(Array.from({ length: count }, () => joint).flat(), 4))
  return part
}

export const assembled = (parts: BufferGeometry[]) => joined(parts)

/** Копия фигуры для толпы. У каждого в ней свои фаза шага, размах и наклон головы. */
export function crowdGeometry(source: BufferGeometry, count: number) {
  const shape = woven(source)
  // Вершины общие для всех копий, свои у толпы только фазы шага.
  const geometry = new BufferGeometry()
  for (const [name, attribute] of Object.entries(shape.attributes)) geometry.setAttribute(name, attribute)
  geometry.setIndex(shape.index)
  const gait = new InstancedBufferAttribute(new Float32Array(count * 3), 3).setUsage(DynamicDrawUsage)
  geometry.setAttribute('gait', gait)
  return { geometry, gait }
}

/** Руки и ноги качает видеокарта: вся толпа одного вида рисуется одним вызовом. */
function bendLimbs(shader: WebGLProgramParametersWithUniforms) {
  shader.vertexShader = shader.vertexShader
    .replace(
      '#include <common>',
      `#include <common>
      attribute vec4 joint;
      attribute vec3 gait;
      vec2 swing(vec2 p, float a) { return vec2(p.x * cos(a) + p.y * sin(a), p.y * cos(a) - p.x * sin(a)); }`,
    )
    .replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
      if (joint.w > 0.0) {
        float knee = -1.7 * abs(joint.z) * gait.y * max(0.0, sign(joint.z) * cos(gait.x));
        transformed.yz = vec2(joint.w, joint.y) + swing(transformed.yz - vec2(joint.w, joint.y), knee);
      }
      if (joint.x > 0.0) {
        float angle = joint.w < 0.0 ? -gait.z : joint.z * gait.y * sin(gait.x);
        transformed.yz = joint.xy + swing(transformed.yz - joint.xy, angle);
      }`,
    )
}

export const folkMaterial = surfaceMaterial()
const lit = folkMaterial.onBeforeCompile
folkMaterial.onBeforeCompile = (shader, renderer) => {
  lit(shader, renderer)
  bendLimbs(shader)
}
folkMaterial.customProgramCacheKey = () => 'scene-folk'

/** Тень шагает вместе с фигурой. */
export const folkShadow = new MeshDepthMaterial({ depthPacking: RGBADepthPacking })
folkShadow.onBeforeCompile = bendLimbs
folkShadow.customProgramCacheKey = () => 'folk-shadow'
