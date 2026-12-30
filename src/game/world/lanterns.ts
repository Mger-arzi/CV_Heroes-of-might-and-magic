import { CASTLES, SITES } from '../../config/worldConfig.ts'
import { distanceToRoad, POLY_EDGES } from '../navigation/RoadGraph.ts'
import { waterDistance } from '../navigation/waterMath.ts'
import { surfaceY } from './height.ts'
import type { InstanceItem } from './scatter.ts'

let cache: InstanceItem[] | null = null

/** Фонари вдоль главных дорог, по очереди слева и справа. */
export function roadLanterns(): InstanceItem[] {
  cache ??= build()
  return cache
}

function build(): InstanceItem[] {
  const items: InstanceItem[] = []
  for (const edge of POLY_EDGES) {
    if (edge.kind === 'path' || edge.kind === 'bridge') continue
    for (let i = 3; i < edge.points.length - 1; i += 6) {
      const point = edge.points[i]
      const prev = edge.points[i - 1]
      const length = Math.hypot(point.x - prev.x, point.z - prev.z) || 1
      const side = i % 12 === 3 ? 1 : -1
      const x = point.x + ((point.z - prev.z) / length) * 1.5 * side
      const z = point.z - ((point.x - prev.x) / length) * 1.5 * side
      if (CASTLES.some((castle) => Math.hypot(x - castle.position.x, z - castle.position.z) < (castle.size ?? 11) * 0.62)) continue
      if (SITES.some((site) => Math.hypot(x - site.position.x, z - site.position.z) < site.size * 0.6)) continue
      if (waterDistance(x, z) < 1.5 || distanceToRoad(x, z) < 1.3) continue
      // Здесь конь срезает поворот к мосту. Света хватает от фонарей самого моста.
      if (Math.hypot(x + 2.6, z - 13.7) < 0.5) continue
      items.push({ x, y: surfaceY(x, z) - 0.05, z, rot: Math.atan2(point.x - x, point.z - z), scale: 1 })
    }
  }
  return items
}
