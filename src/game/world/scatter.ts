import { CASTLES, HALF, HOUSES, LAKES, LANDMARKS, MAP_SCALE, PEAKS, SITES } from '../../config/worldConfig.ts'
import { mulberry32 } from '../math.ts'
import { distanceToRoad } from '../navigation/RoadGraph.ts'
import { waterDistance } from '../navigation/waterMath.ts'
import { heightAt, WATER_LEVEL } from './height.ts'

export interface InstanceItem {
  x: number
  y: number
  z: number
  rot: number
  scale: number
}

export interface FigureSpot {
  x: number
  z: number
  kind: 'guard' | 'farmer' | 'merchant'
}

function nearCastle(x: number, z: number, radius: number): boolean {
  const onCastle = CASTLES.some((castle) => {
    const pad = radius * ((castle.size ?? 11) / 11)
    return Math.hypot(x - castle.position.x, z - castle.position.z) < pad
  })
  const onSite = SITES.some((site) => Math.hypot(x - site.position.x, z - site.position.z) < radius + 2)
  const onBuilding = [...LANDMARKS, ...HOUSES].some((item) => Math.hypot(x - item.x, z - item.z) < 2.9)
  return onCastle || onSite || onBuilding
}

const BEACH = 2.6
const isWater = (x: number, z: number) => waterDistance(x, z) < BEACH

function build(): {
  pines: InstanceItem[]
  oaks: InstanceItem[]
  clumps: InstanceItem[]
  bushes: InstanceItem[]
  flowers: InstanceItem[]
  rocks: InstanceItem[]
  reeds: InstanceItem[]
  lilies: InstanceItem[]
  tufts: InstanceItem[]
  figures: FigureSpot[]
} {
  const rand = mulberry32(20261007)
  const pines: InstanceItem[] = []
  const oaks: InstanceItem[] = []
  const clumps: InstanceItem[] = []
  const bushes: InstanceItem[] = []
  const flowers: InstanceItem[] = []
  const rocks: InstanceItem[] = []
  const reeds: InstanceItem[] = []
  const lilies: InstanceItem[] = []
  const tufts: InstanceItem[] = []
  const figures: FigureSpot[] = []

  const pushTree = (list: InstanceItem[], x: number, z: number, scale: number) => {
    const y = heightAt(x, z)
    list.push({ x, y, z, rot: rand() * Math.PI * 2, scale })
  }

  const canTree = (x: number, z: number, roadGap: number) => {
    const ax = Math.abs(x)
    const az = Math.abs(z)
    const inside = ax < HALF - 4 && az < HALF - 4
    const border = ax < HALF + 24 && az < HALF + 24 && (ax > HALF - 10 || az > HALF - 10)
    if (!inside && !border) return false
    if (distanceToRoad(x, z) < roadGap) return false
    if (isWater(x, z)) return false
    if (nearCastle(x, z, 7)) return false
    const y = heightAt(x, z)
    if (y < -0.15 || y > 6.2) return false
    return true
  }

  const groves: { x: number; z: number; r: number; kind: 'pine' | 'oak' | 'bush'; n: number }[] = [
    { x: -16 * MAP_SCALE, z: -34 * MAP_SCALE, r: 14 * MAP_SCALE, kind: 'pine', n: 20 },
    { x: 16 * MAP_SCALE, z: 8 * MAP_SCALE, r: 11 * MAP_SCALE, kind: 'oak', n: 12 },
    { x: -44 * MAP_SCALE, z: 16 * MAP_SCALE, r: 11 * MAP_SCALE, kind: 'oak', n: 8 },
    { x: 56 * MAP_SCALE, z: -34 * MAP_SCALE, r: 11 * MAP_SCALE, kind: 'pine', n: 13 },
    { x: -16 * MAP_SCALE, z: 52 * MAP_SCALE, r: 10 * MAP_SCALE, kind: 'pine', n: 11 },
    { x: 36 * MAP_SCALE, z: 18 * MAP_SCALE, r: 9 * MAP_SCALE, kind: 'bush', n: 8 },
  ]

  for (const grove of groves) {
    let guard = 0
    let placed = 0
    while (placed < grove.n && guard < 80) {
      guard += 1
      const x = grove.x + (rand() - 0.5) * grove.r * 2
      const z = grove.z + (rand() - 0.5) * grove.r * 2
      const gap = (grove.kind === 'bush' ? 4.4 : 5.6) * MAP_SCALE
      if (!canTree(x, z, gap)) continue
      const scale = 0.75 + rand() * 0.7
      if (grove.kind === 'pine') pushTree(pines, x, z, scale)
      if (grove.kind === 'oak') pushTree(oaks, x, z, scale)
      if (grove.kind === 'bush') pushTree(bushes, x, z, 0.6 + rand() * 0.5)
      placed += 1
    }
  }

  let guard = 0
  while (pines.length < 92 && guard < 2500) {
    guard += 1
    const x = (rand() - 0.5) * HALF * 1.7
    const z = (rand() - 0.5) * HALF * 1.7
    if (!canTree(x, z, 5.8 * MAP_SCALE)) continue
    if (z > 10 * MAP_SCALE && rand() > 0.45) continue
    pushTree(pines, x, z, 0.8 + rand() * 0.85)
  }

  guard = 0
  while (oaks.length < 56 && guard < 2500) {
    guard += 1
    const x = (rand() - 0.5) * HALF * 1.7
    const z = (rand() - 0.5) * HALF * 1.7
    if (!canTree(x, z, 5.8 * MAP_SCALE)) continue
    pushTree(oaks, x, z, 0.75 + rand() * 0.7)
  }

  guard = 0
  while (bushes.length < 90 && guard < 2500) {
    guard += 1
    const x = (rand() - 0.5) * HALF * 1.7
    const z = (rand() - 0.5) * HALF * 1.7
    if (!canTree(x, z, 4.3 * MAP_SCALE)) continue
    pushTree(bushes, x, z, 0.45 + rand() * 0.55)
  }

  guard = 0
  while (flowers.length < 170 && guard < 2000) {
    guard += 1
    const x = (rand() - 0.5) * HALF * 1.6
    const z = (rand() - 0.5) * HALF * 1.6
    if (distanceToRoad(x, z) < 6 * MAP_SCALE) continue
    if (isWater(x, z) || nearCastle(x, z, 6)) continue
    const y = heightAt(x, z)
    if (y < 0 || y > 2.4) continue
    // Цветы растут полянами, а не поодиночке.
    for (let i = 0; i < 6; i += 1) {
      const fx = x + (rand() - 0.5) * 1.9
      const fz = z + (rand() - 0.5) * 1.9
      flowers.push({ x: fx, y: heightAt(fx, fz), z: fz, rot: rand() * 6, scale: 0.75 + rand() * 0.6 })
    }
  }

  for (const peak of PEAKS) {
    for (let i = 0; i < 7; i += 1) {
      const x = peak.x + (rand() - 0.5) * peak.radius * 0.7
      const z = peak.z + (rand() - 0.5) * peak.radius * 0.7
      if (distanceToRoad(x, z) < 6 * MAP_SCALE) continue
      rocks.push({
        x,
        y: heightAt(x, z),
        z,
        rot: rand() * 6,
        scale: 1.4 + rand() * 1.8,
      })
    }
  }

  guard = 0
  while (rocks.length < 55 && guard < 2000) {
    guard += 1
    const x = (rand() - 0.5) * HALF * 1.8
    const z = (rand() - 0.5) * HALF * 1.8
    const y = heightAt(x, z)
    const road = distanceToRoad(x, z)
    const lining = road > 4.6 * MAP_SCALE && road < 8 * MAP_SCALE && y < 2
    const slope = y > 2.4
    if (!lining && !slope) continue
    if (isWater(x, z) || nearCastle(x, z, 6)) continue
    rocks.push({ x, y, z, rot: rand() * 6, scale: lining ? 0.35 + rand() * 0.35 : 0.7 + rand() * 1.1 })
  }

  const wet = (x: number, z: number, from: number, to: number) => {
    const depth = WATER_LEVEL - heightAt(x, z)
    return depth > from && depth < to && distanceToRoad(x, z) > 3.4 * MAP_SCALE
  }
  const shore = mulberry32(20261222)
  for (const lake of LAKES) {
    for (let i = 0; i < 160 && reeds.length < 34; i += 1) {
      const angle = shore() * Math.PI * 2
      const reach = 0.85 + shore() * 0.5
      const x = lake.x + Math.cos(angle) * lake.rx * reach
      const z = lake.z + Math.sin(angle) * lake.rz * reach
      if (wet(x, z, -0.05, 0.22)) reeds.push({ x, y: WATER_LEVEL - 0.1, z, rot: shore() * 6, scale: 0.8 + shore() * 0.6 })
      else if (wet(x, z, 0.3, 2) && lilies.length < 26) lilies.push({ x, y: WATER_LEVEL + 0.015, z, rot: shore() * 6, scale: 0.8 + shore() * 0.7 })
    }
  }
  for (let i = 0; i < 9000 && reeds.length < 110; i += 1) {
    const x = (shore() - 0.5) * HALF * 2.1
    const z = (shore() - 0.5) * HALF * 2.1
    if (wet(x, z, -0.04, 0.2)) reeds.push({ x, y: WATER_LEVEL - 0.1, z, rot: shore() * 6, scale: 0.7 + shore() * 0.6 })
  }

  const outer = mulberry32(20261105)
  const kinds = ['guard', 'farmer', 'merchant', 'guard', 'farmer', 'merchant'] as const

  const canOuter = (x: number, z: number, slope: number) => {
    const span = Math.max(Math.abs(x), Math.abs(z))
    if (span < HALF + 4 || span > 74) return false
    if (distanceToRoad(x, z) < 7) return false
    if (isWater(x, z) || nearCastle(x, z, 9)) return false
    const y = heightAt(x, z)
    if (y < -0.05 || y > slope) return false
    return true
  }

  const clearOfFigures = (x: number, z: number, gap: number) =>
    figures.every((figure) => Math.hypot(figure.x - x, figure.z - z) >= gap)

  let guardOuter = 0
  while (figures.length < kinds.length && guardOuter < 2000) {
    guardOuter += 1
    const edge = Math.floor(outer() * 4)
    const along = (outer() - 0.5) * 2
    const span = HALF + 8 + outer() * 22
    const x = edge % 2 === 0 ? span * (edge === 0 ? 1 : -1) : along * span
    const z = edge % 2 === 1 ? span * (edge === 1 ? 1 : -1) : along * span
    if (!canOuter(x, z, 2.6)) continue
    if (!clearOfFigures(x, z, 14)) continue
    figures.push({ x, z, kind: kinds[figures.length] })
  }

  const pushOuter = (list: InstanceItem[], x: number, z: number, scale: number) => {
    list.push({ x, y: heightAt(x, z), z, rot: outer() * Math.PI * 2, scale })
  }

  guardOuter = 0
  let pinesAdded = 0
  while (pinesAdded < 90 && guardOuter < 2500) {
    guardOuter += 1
    const x = (outer() - 0.5) * 148
    const z = (outer() - 0.5) * 148
    if (!canOuter(x, z, 6.4) || !clearOfFigures(x, z, 2.4)) continue
    pushOuter(pines, x, z, 0.9 + outer() * 0.7)
    pinesAdded += 1
  }

  guardOuter = 0
  while (clumps.length < 64 && guardOuter < 4000) {
    guardOuter += 1
    const x = (outer() - 0.5) * 170
    const z = (outer() - 0.5) * 170
    if (Math.max(Math.abs(x), Math.abs(z)) < HALF + 5 || heightAt(x, z) > 7) continue
    if (isWater(x, z) || nearCastle(x, z, 9) || !clearOfFigures(x, z, 4)) continue
    pushOuter(clumps, x, z, 0.95 + outer() * 0.5)
  }

  guardOuter = 0
  let oaksAdded = 0
  while (oaksAdded < 34 && guardOuter < 2500) {
    guardOuter += 1
    const x = (outer() - 0.5) * 148
    const z = (outer() - 0.5) * 148
    if (!canOuter(x, z, 5.6) || !clearOfFigures(x, z, 2.4)) continue
    pushOuter(oaks, x, z, 0.85 + outer() * 0.65)
    oaksAdded += 1
  }

  guardOuter = 0
  let bushesAdded = 0
  while (bushesAdded < 30 && guardOuter < 2500) {
    guardOuter += 1
    const x = (outer() - 0.5) * 148
    const z = (outer() - 0.5) * 148
    if (!canOuter(x, z, 6) || !clearOfFigures(x, z, 1.8)) continue
    pushOuter(bushes, x, z, 0.55 + outer() * 0.5)
    bushesAdded += 1
  }

  guardOuter = 0
  let rocksAdded = 0
  while (rocksAdded < 28 && guardOuter < 2500) {
    guardOuter += 1
    const x = (outer() - 0.5) * 148
    const z = (outer() - 0.5) * 148
    if (!canOuter(x, z, 8) || !clearOfFigures(x, z, 1.8)) continue
    const boulder = outer() > 0.82
    pushOuter(rocks, x, z, boulder ? 1.15 + outer() * 0.7 : 0.4 + outer() * 0.55)
    rocksAdded += 1
  }

  guard = 0
  while (tufts.length < 520 && guard < 6000) {
    guard += 1
    const x = (rand() - 0.5) * HALF * 1.75
    const z = (rand() - 0.5) * HALF * 1.75
    if (distanceToRoad(x, z) < 3.4 * MAP_SCALE) continue
    if (isWater(x, z) || nearCastle(x, z, 5.5)) continue
    const y = heightAt(x, z)
    if (y < 0.05 || y > 3) continue
    tufts.push({ x, y, z, rot: rand() * Math.PI * 2, scale: 0.7 + rand() * 0.7 })
  }

  // Ель у западной дороги закрывала бы рыцаря на крупном плане вступления. Отсев в конце не меняет остальной лес.
  const openPines = pines.filter((tree) => Math.hypot(tree.x + 2.8, tree.z - 1.3) > 1.2)
  // Низины вдали от воды по высоте похожи на берег, но камыш там не растёт.
  const shoreReeds = reeds.filter((reed) => waterDistance(reed.x, reed.z) < 0.9)
  return { pines: openPines, clumps, oaks, bushes, flowers, rocks, reeds: shoreReeds, lilies, tufts, figures }
}

let cache: ReturnType<typeof build> | null = null

export function getNature() {
  if (!cache) cache = build()
  return cache
}
