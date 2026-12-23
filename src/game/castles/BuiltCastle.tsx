import { useMemo } from 'react'
import { BufferGeometry, Color, DoubleSide, MeshLambertMaterial, PlaneGeometry } from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { lanternMaterial, mat, windowMaterial } from '../materials.ts'
import { visual } from '../motion.ts'
import { facetMaterial } from '../world/shapes.ts'
import type { BuiltCastleConfig } from './builtCastles.ts'
import { Banner } from './Banner.tsx'
import type { CastlePlan, Pennant } from './masonry.ts'
import { Windows } from './Windows.tsx'

const goldMaterial = mat('#e2b04a', 0.26, 0.9)

/** Замок со знамёнами у дороги. */
export function BuiltCastle({ config: { plan, accent, banner } }: { config: BuiltCastleConfig }) {
  return (
    <group>
      <BuiltPlan plan={plan()} accent={accent} />
      <Banner x={-banner.x} z={banner.z} color={accent} />
      <Banner x={banner.x} z={banner.z} color={accent} />
    </group>
  )
}

/** Постройка, собранная кодом: одна фигура из камня плюс окна, фонари и флаги. */
export function BuiltPlan({ plan, accent }: { plan: CastlePlan; accent: string }) {
  const flags = useMemo(() => pennantShape(plan.pennants), [plan])
  const cloth = useMemo(() => pennantMaterial(accent), [accent])
  return (
    <group>
      {/* Клики ловит общий цилиндр вокруг постройки. */}
      <mesh geometry={plan.body} material={facetMaterial} castShadow receiveShadow raycast={() => null} />
      <mesh geometry={plan.lamps} material={lanternMaterial} raycast={() => null} />
      {plan.glass && <mesh geometry={plan.glass} material={windowMaterial} raycast={() => null} />}
      {plan.gold && <mesh geometry={plan.gold} material={goldMaterial} castShadow raycast={() => null} />}
      <mesh geometry={flags} material={cloth} castShadow raycast={() => null} />
      <Windows items={plan.windows} />
    </group>
  )
}

/** Узкие флажки на шпилях, все одним куском. uv.x растёт от древка к концу. */
function pennantShape(items: Pennant[]): BufferGeometry {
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

function pennantMaterial(color: string): MeshLambertMaterial {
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
