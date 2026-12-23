import { useMemo } from 'react'
import { once } from '../math.ts'
import { getNature, type InstanceItem } from './scatter.ts'
import { Instances } from './Instances.tsx'
import { useKit } from './kit.ts'
import { bushShape, flowerShape, foliageMaterial, grassBladeMaterial, oakShape, tuftShape } from './shapes.ts'

type Tint = [number, number, number]

/** Зелень набора холодная, поэтому её немного утепляем. Соседние деревья слегка разные. */
const PINE_TINTS: Tint[] = [[1.5, 1.08, 0.72], [1.15, 0.94, 0.72], [1.9, 1.2, 0.7], [1.3, 1, 0.8]]
const OAK_TINTS: Tint[] = [[1, 1, 1], [0.84, 0.92, 0.9], [1.22, 1.06, 0.82], [0.92, 1.04, 0.88]]
const FLOWER_TINTS: Tint[] = [[1, 0.93, 0.8], [0.95, 0.3, 0.32], [1, 0.78, 0.22], [0.62, 0.5, 0.95]]

const share = (items: InstanceItem[], parts: number, slot: number) => items.filter((_, index) => index % parts === slot)

const plantShapes = once(() => ({ oak: oakShape(), bush: bushShape(), tuft: tuftShape(), flower: flowerShape() }))

export function Forests() {
  const nature = getNature()
  const kit = useKit()
  const shapes = plantShapes()
  const groups = useMemo(
    () => ({
      pines: ['tree_single_A', 'tree_single_B'].map((name, slot) => ({ name, items: share(nature.pines, 2, slot) })),
      clumps: ['trees_A_medium', 'trees_B_medium'].map((name, slot) => ({ name, items: share(nature.clumps, 2, slot) })),
      reeds: ['waterplant_B', 'waterplant_C'].map((name, slot) => ({ name, items: share(nature.reeds, 2, slot) })),
      lilies: ['waterlily_A', 'waterlily_B'].map((name, slot) => ({ name, items: share(nature.lilies, 2, slot) })),
    }),
    [nature],
  )

  return (
    <group>
      {[...groups.pines, ...groups.clumps].map(({ name, items }) => (
        <Instances key={name} items={items} geometry={kit.geometry(name)} material={kit.leaves} size={2.9} tints={PINE_TINTS} castShadow receiveShadow />
      ))}
      <Instances items={nature.oaks} geometry={shapes.oak} material={foliageMaterial} size={1.12} tints={OAK_TINTS} castShadow receiveShadow />
      <Instances items={nature.bushes} geometry={shapes.bush} material={foliageMaterial} size={1.1} tints={OAK_TINTS} castShadow receiveShadow />
      <Instances items={nature.tufts} geometry={shapes.tuft} material={grassBladeMaterial} receiveShadow />
      <Instances items={nature.flowers} geometry={shapes.flower} material={foliageMaterial} tints={FLOWER_TINTS} />
      {groups.reeds.map(({ name, items }) => (
        <Instances key={name} items={items} geometry={kit.geometry(name)} material={kit.leaves} size={3.4} />
      ))}
      {groups.lilies.map(({ name, items }) => (
        <Instances key={name} items={items} geometry={kit.geometry(name)} material={kit.material} size={3.2} receiveShadow />
      ))}
    </group>
  )
}
