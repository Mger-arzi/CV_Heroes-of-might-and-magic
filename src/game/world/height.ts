import { CASTLES, HALF, MAP_SCALE, PEAKS, ROAD_HALF_WIDTH, SITES } from '../../config/worldConfig.ts'
import { smoothstep } from '../math.ts'
import { bridgeHit, distanceToRoad } from '../navigation/RoadGraph.ts'
import { waterDistance } from '../navigation/waterMath.ts'

export const WATER_LEVEL = -0.32
/** Ширина берега от воды до луга. */
const SHORE = 3.2

function blob(x: number, z: number, cx: number, cz: number, radius: number, height: number): number {
  const d = Math.hypot(x - cx, z - cz) / radius
  if (d >= 1) return 0
  const t = 1 - d
  return t * t * height
}

/** Высота земли. Дороги и площадки замков почти плоские, горы остаются по краям. */
export function heightAt(x: number, z: number): number {
  let h =
    Math.sin(x * 0.045) * Math.cos(z * 0.038) * 1.15 +
    Math.sin((x + z) * 0.02) * 0.55 +
    Math.sin(x * 0.075 + 0.6) * Math.cos(z * 0.062) * 1.45 +
    Math.sin(x * 0.16 + z * 0.11) * 0.55

  const span = Math.max(Math.abs(x), Math.abs(z))
  const gates = 0.32 + 0.68 * (0.5 + 0.5 * Math.cos(Math.atan2(z, x) * 4))
  const ridge =
    smoothstep(HALF + 4, HALF + 16, span) * (1 - smoothstep(HALF + 22, HALF + 48, span))
  h += ridge * 7.2 * gates

  for (const peak of PEAKS) {
    h += blob(x, z, peak.x, peak.z, peak.radius, peak.height)
  }

  const roadFlat = 8 * MAP_SCALE
  const road = distanceToRoad(x, z)
  if (road < roadFlat) {
    const t = smoothstep(0, roadFlat, road)
    h = h * (0.08 + 0.92 * t)
  }

  for (const castle of CASTLES) {
    const pad = ((castle.size ?? 11) / 11) * 7
    const d = Math.hypot(x - castle.position.x, z - castle.position.z)
    if (d < pad * 1.2) {
      const t = smoothstep(pad * 0.78, pad * 1.2, d)
      h = h * t + 0.3 * (1 - t)
    }
  }

  for (const site of SITES) {
    const d = Math.hypot(x - site.position.x, z - site.position.z)
    if (d < 9) {
      const t = smoothstep(4.6, 9, d)
      h = h * t + 0.35 * (1 - t)
    }
  }

  // Берег всегда чуть выше воды, а дальше поднимается полого: река лежит в долине, а не в ущелье.
  const water = waterDistance(x, z)
  if (water < SHORE + 26) {
    h = Math.min(h, 0.5 + Math.max(0, water - SHORE) * 0.5)
    if (water < SHORE) {
      const t = smoothstep(0, SHORE, water)
      const bed = WATER_LEVEL - 0.42 + Math.max(water, -1.4) * 0.35
      h = bed + (Math.max(h, 0.15) - bed) * t
    } else if (water < SHORE + 5) {
      h = Math.max(h, 0.15 * (1 - (water - SHORE) / 5) + Math.min(h, 0) * ((water - SHORE) / 5))
    }
  }

  return h
}

const BRIDGE_ARCH = 0.85

/** По чему ходят: земля, а на мосту — выгнутый настил, который сходится с дорогой на обоих концах. */
export function surfaceY(x: number, z: number): number {
  const deck = bridgeHit(x, z)
  if (deck.dist > ROAD_HALF_WIDTH.bridge + 0.45) return heightAt(x, z) + 0.04
  const start = heightAt(deck.a.x, deck.a.z)
  const end = heightAt(deck.b.x, deck.b.z)
  return start + (end - start) * deck.t + 0.06 + Math.sin(deck.t * Math.PI) ** 2 * BRIDGE_ARCH
}
