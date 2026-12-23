import { BufferGeometry, Color, DoubleSide, MeshLambertMaterial, PlaneGeometry } from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { visual } from '../motion.ts'
import type { Pennant } from './masonry.ts'

/** Узкие флажки на шпилях, все одним куском. uv.x растёт от древка к концу. */
export function pennantShape(items: Pennant[]): BufferGeometry {
  return mergeGeometries(
    items.map(({ x, y, z }) => {
      const flag = new PlaneGeometry(0.95, 0.42, 6, 1)
      const position = flag.getAttribute('position')
      const uv = flag.getAttribute('uv')
      for (let i = 0; i < position.count; i += 1) position.setY(i, position.getY(i) * (1 - uv.getX(i) * 0.85))
      return flag.translate(0.49 + x, y, z)
    }),
  ) as BufferGeometry
}

/** Ткань, которая полощется на ветру. */
export function pennantMaterial(color: string): MeshLambertMaterial {
  const material = new MeshLambertMaterial({ color: new Color(color), side: DoubleSide })
  material.customProgramCacheKey = () => 'castle-pennant'
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = visual.time
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime;').replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
      transformed.z += sin(uTime * 4.2 - uv.x * 5.0 + position.y * 3.0) * 0.13 * uv.x;
      transformed.y += sin(uTime * 3.1 - uv.x * 4.0 + position.x) * 0.05 * uv.x;`,
    )
  }
  return material
}
