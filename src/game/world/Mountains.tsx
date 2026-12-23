import { HALF, PEAKS } from '../../config/worldConfig.ts'
import { mulberry32, once } from '../math.ts'
import { distanceToRiver } from '../navigation/waterMath.ts'
import { heightAt } from './height.ts'
import { Instances } from './Instances.tsx'
import { useKit } from './kit.ts'
import { getNature, type InstanceItem } from './scatter.ts'
import { facetMaterial, peakShape } from './shapes.ts'

const ROCKS = ['rock_single_B', 'rock_single_C', 'rock_single_E']
const STONE: [number, number, number][] = [[1.06, 1.02, 0.94], [0.9, 0.88, 0.84], [1.16, 1.1, 1]]

/** Горные вершины по краям карты и гряда на горизонте. */
const ranges = once((): InstanceItem[][] => {
  const rand = mulberry32(40)
  const groups: InstanceItem[][] = [[], [], []]
  let turn = 0
  const add = (x: number, z: number, scale: number) => {
    if (distanceToRiver(x, z) < scale + 4) return
    groups[turn % 3].push({ x, y: Math.min(heightAt(x, z) - 0.6, 6), z, rot: rand() * 6, scale })
    turn += 1
  }
  for (const peak of PEAKS) {
    const out = Math.hypot(peak.x, peak.z)
    const x = peak.x * (1 + 9 / out)
    const z = peak.z * (1 + 9 / out)
    add(x, z, peak.height * 0.95)
    for (let i = 0; i < 3; i += 1) {
      const angle = rand() * Math.PI * 2
      add(x + Math.cos(angle) * peak.height * 0.9, z + Math.sin(angle) * peak.height * 0.9, peak.height * (0.4 + rand() * 0.25))
    }
  }
  for (let i = 0; i < 46; i += 1) {
    const angle = (i / 46) * Math.PI * 2 + rand() * 0.1
    const far = HALF + 62 + rand() * 40
    add(Math.cos(angle) * far, Math.sin(angle) * far, 13 + rand() * 13)
  }
  return groups
})

const peakShapes = once(() => [peakShape(3, true), peakShape(8, false), peakShape(21, true)])

const scatteredStones = once(() => ROCKS.map((_, slot) => getNature().rocks.filter((__, index) => index % ROCKS.length === slot)))

export function Mountains() {
  const kit = useKit()
  const peaks = ranges()
  const shapes = peakShapes()
  const stones = scatteredStones()
  return (
    <group>
      {peaks.map((items, index) => (
        <Instances key={index} items={items} geometry={shapes[index]} material={facetMaterial} castShadow receiveShadow />
      ))}
      {ROCKS.map((name, slot) => (
        <Instances key={name} items={stones[slot]} geometry={kit.geometry(name)} material={kit.material} size={4.4} tints={STONE} castShadow receiveShadow />
      ))}
    </group>
  )
}
