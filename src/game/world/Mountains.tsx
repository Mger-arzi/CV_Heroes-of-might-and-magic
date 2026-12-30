import { use } from 'react'
import { HALF, PEAKS } from '../../config/worldConfig.ts'
import { mulberry32, once } from '../math.ts'
import { distanceToRiver } from '../navigation/waterMath.ts'
import { heightAt } from './height.ts'
import { Instances } from './Instances.tsx'
import { getNature, type InstanceItem } from './scatter.ts'
import { range } from './peaks.ts'
import { rockShapes } from './rockShapes.ts'
import { mountainMaterial, stoneMaterial } from './stoneMaterial.ts'

const ROCK_KINDS = 4
const STONE: [number, number, number][] = [[1.04, 1, 0.95], [0.88, 0.88, 0.88], [1.14, 1.08, 1]]
/** Гряда на горизонте далеко: ей хватает лёгкой сетки. */
const HORIZON = 46

/** Горные вершины по краям карты и гряда на горизонте. */
const placed = once((): { near: InstanceItem[][]; far: InstanceItem[][] } => {
  const rand = mulberry32(40)
  const near: InstanceItem[][] = [[], [], []]
  const far: InstanceItem[][] = [[], [], []]
  let turn = 0
  const add = (groups: InstanceItem[][], x: number, z: number, scale: number) => {
    if (distanceToRiver(x, z) < scale + 4) return
    const rot = rand() * 6
    // На склоне гора садится глубже, чтобы нижний край подножия не завис.
    let low = heightAt(x, z) - 0.6
    const floor = low - scale * 0.2
    for (let i = 0; i < 12; i += 1) low = Math.min(low, heightAt(x + Math.cos(i * 0.5236) * scale * 0.9, z + Math.sin(i * 0.5236) * scale * 0.9) + scale * 0.06)
    groups[turn % 3].push({ x, y: Math.min(Math.max(low, floor), 6), z, rot, scale })
    turn += 1
  }
  for (const peak of PEAKS) {
    const out = Math.hypot(peak.x, peak.z)
    const x = peak.x * (1 + 9 / out)
    const z = peak.z * (1 + 9 / out)
    add(near, x, z, peak.height * 0.95)
    for (let i = 0; i < 3; i += 1) {
      const angle = rand() * Math.PI * 2
      add(near, x + Math.cos(angle) * peak.height * 0.9, z + Math.sin(angle) * peak.height * 0.9, peak.height * (0.4 + rand() * 0.25))
    }
  }
  for (let i = 0; i < HORIZON; i += 1) {
    const angle = (i / HORIZON) * Math.PI * 2 + rand() * 0.1
    const away = HALF + 62 + rand() * 40
    add(far, Math.cos(angle) * away, Math.sin(angle) * away, 13 + rand() * 13)
  }
  // Сами холмы под вершинами гладкие: их накрывает гора, а бурый склон остаётся осыпью между гребнями.
  PEAKS.forEach((peak, i) => {
    if (heightAt(peak.x, peak.z) < peak.height * 0.8) return
    const scale = peak.height * 1.1
    // Подножие лежит вровень с лугом вокруг, а не с макушкой холма.
    const around = Array.from({ length: 24 }, (_, k) => heightAt(peak.x + Math.cos(k * 0.2618) * scale * 0.85, peak.z + Math.sin(k * 0.2618) * scale * 0.85)).sort((a, b) => a - b)
    near[(i + 1) % 3].push({ x: peak.x, y: around[12] + scale * 0.08, z: peak.z, rot: i * 1.9, scale })
  })
  return { near, far }
})

// Расчёт начинается сразу, пока грузится остальное.
const carved = range()
const material = once(() => carved.then(({ map }) => mountainMaterial(map)))

const scatteredRocks = once(() => rockShapes().map((shape, slot) => ({ shape, items: getNature().rocks.filter((_, index) => index % ROCK_KINDS === slot) })))

export function Mountains() {
  const { near, far } = placed()
  const shapes = use(carved)
  const slopes = use(material())
  return (
    <group>
      {near.map((items, index) => (
        <Instances key={index} items={items} geometry={shapes.near[index]} material={slopes} castShadow receiveShadow />
      ))}
      {far.map((items, index) => (
        <Instances key={index} items={items} geometry={shapes.far[index]} material={slopes} />
      ))}
      {scatteredRocks().map(({ shape, items }, slot) => (
        <Instances key={slot} items={items} geometry={shape} material={stoneMaterial} tints={STONE} castShadow receiveShadow />
      ))}
    </group>
  )
}
