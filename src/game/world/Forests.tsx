import { useMemo } from 'react'
import type { BufferGeometry } from 'three'
import { once } from '../math.ts'
import { getNature, type InstanceItem } from './scatter.ts'
import { Instances } from './Instances.tsx'
import { treeMaterial, treeShadow } from './foliage.ts'
import { facetMaterial, flowerShapes, grassBladeMaterial, lilyShapes, reedShapes, tuftShape } from './shapes.ts'
import { broadleafShapes, bushShape, clumpShapes, pineShapes } from './treeShapes.ts'

type Tint = [number, number, number]

/** Соседние деревья слегка разные. */
const PINE_TINTS: Tint[] = [[1, 1, 1], [0.86, 0.94, 0.98], [1.16, 1.08, 0.86], [0.95, 1.05, 0.9]]
const OAK_TINTS: Tint[] = [[1, 1, 1], [0.84, 0.92, 0.9], [1.22, 1.06, 0.82], [0.92, 1.04, 0.88]]

const share = (items: InstanceItem[], parts: number, slot: number) => items.filter((_, index) => index % parts === slot)

/** Подробная фигура и её дальняя версия. */
const both = <T,>(build: (far?: boolean) => T): [T, T] => [build(), build(true)]
const pairs = ([near, far]: [BufferGeometry[], BufferGeometry[]]) => near.map((shape, slot) => ({ shape, light: far[slot] }))

const plantShapes = once(() => ({
  pines: pairs(both(pineShapes)),
  clumps: clumpShapes(),
  broadleaf: pairs(both(broadleafShapes)),
  reeds: reedShapes(),
  lilies: lilyShapes(),
  bush: both(bushShape),
  tuft: both(tuftShape),
  flowers: flowerShapes(),
}))

export function Forests() {
  const nature = getNature()
  const shapes = plantShapes()
  const groups = useMemo(
    () => ({
      firs: [
        ...shapes.pines.map((pair, slot) => ({ ...pair, items: share(nature.pines, shapes.pines.length, slot) })),
        ...shapes.clumps.map((shape, slot) => ({ shape, light: undefined, items: share(nature.clumps, shapes.clumps.length, slot) })),
      ],
      broadleaf: shapes.broadleaf.map((pair, slot) => ({ ...pair, items: share(nature.oaks, shapes.broadleaf.length, slot) })),
      flowers: shapes.flowers.map((shape, slot) => ({ shape, items: share(nature.flowers, shapes.flowers.length, slot) })),
      reeds: shapes.reeds.map((shape, slot) => ({ shape, items: share(nature.reeds, 2, slot) })),
      lilies: shapes.lilies.map((shape, slot) => ({ shape, items: share(nature.lilies, 2, slot) })),
    }),
    [nature, shapes],
  )

  return (
    <group>
      {groups.firs.map(({ shape, light, items }) => (
        <Instances key={shape.uuid} items={items} geometry={shape} light={light} material={treeMaterial} shadow={treeShadow} tints={PINE_TINTS} castShadow receiveShadow />
      ))}
      {groups.broadleaf.map(({ shape, light, items }) => (
        <Instances key={shape.uuid} items={items} geometry={shape} light={light} material={treeMaterial} shadow={treeShadow} size={1.06} tints={OAK_TINTS} castShadow receiveShadow />
      ))}
      <Instances items={nature.bushes} geometry={shapes.bush[0]} light={shapes.bush[1]} material={treeMaterial} shadow={treeShadow} size={1.1} tints={OAK_TINTS} castShadow receiveShadow />
      <Instances items={nature.tufts} geometry={shapes.tuft[0]} light={shapes.tuft[1]} material={grassBladeMaterial} receiveShadow small />
      {groups.flowers.map(({ shape, items }) => (
        <Instances key={shape.uuid} items={items} geometry={shape} material={grassBladeMaterial} receiveShadow small />
      ))}
      {groups.reeds.map(({ shape, items }) => (
        <Instances key={shape.uuid} items={items} geometry={shape} material={grassBladeMaterial} />
      ))}
      {groups.lilies.map(({ shape, items }) => (
        <Instances key={shape.uuid} items={items} geometry={shape} material={facetMaterial} receiveShadow small />
      ))}
    </group>
  )
}
