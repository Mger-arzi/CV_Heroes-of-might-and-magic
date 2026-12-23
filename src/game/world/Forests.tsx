import { useMemo } from 'react'
import { once } from '../math.ts'
import { getNature, type InstanceItem } from './scatter.ts'
import { Instances } from './Instances.tsx'
import { bushShape, facetMaterial, flowerShape, foliageMaterial, grassBladeMaterial, lilyShapes, reedShapes, tuftShape } from './shapes.ts'
import { broadleafShapes, clumpShapes, pineShapes } from './treeShapes.ts'

type Tint = [number, number, number]

/** Соседние деревья слегка разные. */
const PINE_TINTS: Tint[] = [[1, 1, 1], [0.86, 0.94, 0.98], [1.16, 1.08, 0.86], [0.95, 1.05, 0.9]]
const OAK_TINTS: Tint[] = [[1, 1, 1], [0.84, 0.92, 0.9], [1.22, 1.06, 0.82], [0.92, 1.04, 0.88]]
const FLOWER_TINTS: Tint[] = [[1, 0.93, 0.8], [0.95, 0.3, 0.32], [1, 0.78, 0.22], [0.62, 0.5, 0.95]]

const share = (items: InstanceItem[], parts: number, slot: number) => items.filter((_, index) => index % parts === slot)

const plantShapes = once(() => ({ pines: pineShapes(), clumps: clumpShapes(), broadleaf: broadleafShapes(), reeds: reedShapes(), lilies: lilyShapes(), bush: bushShape(), tuft: tuftShape(), flower: flowerShape() }))

export function Forests() {
  const nature = getNature()
  const shapes = plantShapes()
  const groups = useMemo(
    () => ({
      firs: [
        ...shapes.pines.map((shape, slot) => ({ shape, items: share(nature.pines, shapes.pines.length, slot) })),
        ...shapes.clumps.map((shape, slot) => ({ shape, items: share(nature.clumps, shapes.clumps.length, slot) })),
      ],
      broadleaf: shapes.broadleaf.map((shape, slot) => ({ shape, items: share(nature.oaks, shapes.broadleaf.length, slot) })),
      reeds: shapes.reeds.map((shape, slot) => ({ shape, items: share(nature.reeds, 2, slot) })),
      lilies: shapes.lilies.map((shape, slot) => ({ shape, items: share(nature.lilies, 2, slot) })),
    }),
    [nature, shapes],
  )

  return (
    <group>
      {groups.firs.map(({ shape, items }) => (
        <Instances key={shape.uuid} items={items} geometry={shape} material={foliageMaterial} tints={PINE_TINTS} castShadow receiveShadow />
      ))}
      {groups.broadleaf.map(({ shape, items }) => (
        <Instances key={shape.uuid} items={items} geometry={shape} material={foliageMaterial} size={1.06} tints={OAK_TINTS} castShadow receiveShadow />
      ))}
      <Instances items={nature.bushes} geometry={shapes.bush} material={foliageMaterial} size={1.1} tints={OAK_TINTS} castShadow receiveShadow />
      <Instances items={nature.tufts} geometry={shapes.tuft} material={grassBladeMaterial} receiveShadow />
      <Instances items={nature.flowers} geometry={shapes.flower} material={foliageMaterial} tints={FLOWER_TINTS} />
      {groups.reeds.map(({ shape, items }) => (
        <Instances key={shape.uuid} items={items} geometry={shape} material={grassBladeMaterial} />
      ))}
      {groups.lilies.map(({ shape, items }) => (
        <Instances key={shape.uuid} items={items} geometry={shape} material={facetMaterial} receiveShadow />
      ))}
    </group>
  )
}
