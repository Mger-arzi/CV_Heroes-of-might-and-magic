import { useMemo } from 'react'
import { Color, MeshBasicMaterial } from 'three'
import { lanternMaterial, mat, windowMaterial } from '../materials.ts'
import { facetMaterial } from '../world/shapes.ts'
import type { BuiltCastleConfig } from './builtCastles.ts'
import { Banner } from './Banner.tsx'
import type { CastlePlan } from './masonry.ts'
import { pennantMaterial, pennantShape } from './pennants.ts'
import { Windows } from './Windows.tsx'

const goldMaterial = mat('#e2b04a', 0.26, 0.9)
/** Ярче белого, чтобы вокруг проёма появился ореол. */
const radianceMaterial = new MeshBasicMaterial({ color: new Color(1.7, 1.55, 1.2) })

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
  const flags = useMemo(() => (plan.pennants.length ? pennantShape(plan.pennants) : null), [plan])
  const cloth = useMemo(() => pennantMaterial(accent), [accent])
  return (
    <group>
      {/* Клики ловит общий цилиндр вокруг постройки. */}
      <mesh geometry={plan.body} material={facetMaterial} castShadow receiveShadow raycast={() => null} />
      {plan.lamps && <mesh geometry={plan.lamps} material={lanternMaterial} raycast={() => null} />}
      {plan.glass && <mesh geometry={plan.glass} material={windowMaterial} raycast={() => null} />}
      {plan.gold && <mesh geometry={plan.gold} material={goldMaterial} castShadow raycast={() => null} />}
      {plan.radiance && <mesh geometry={plan.radiance} material={radianceMaterial} raycast={() => null} />}
      {flags && <mesh geometry={flags} material={cloth} castShadow raycast={() => null} />}
      <Windows items={plan.windows} />
    </group>
  )
}
