import type { Point } from '../../types/game.ts'
import { isWalkable } from './RoadGraph.ts'

const STEP = 0.5
const PASSES = 18

/** Точки через равные промежутки, концы остаются на месте. */
function resample(points: Point[]): Point[] {
  const result: Point[] = [points[0]]
  let carry = 0
  for (let i = 1; i < points.length; i += 1) {
    const a = points[i - 1]
    const b = points[i]
    const length = Math.hypot(b.x - a.x, b.z - a.z)
    if (length < 1e-6) continue
    let at = STEP - carry
    while (at < length) {
      const t = at / length
      result.push({ x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t })
      at += STEP
    }
    carry = length - (at - STEP)
  }
  const last = points[points.length - 1]
  const tail = result[result.length - 1]
  if (result.length > 1 && Math.hypot(tail.x - last.x, tail.z - last.z) < STEP * 0.4) result.pop()
  result.push(last)
  return result
}

/**
 * Скругляет повороты маршрута, чтобы конь шёл дугой, а не ломаной.
 * Точка не сдвигается, если новое место непроходимо: на мосту и у воды путь остаётся прежним.
 */
export function smoothRoute(from: Point, path: Point[]): Point[] {
  if (path.length === 0) return []
  const points = resample([{ x: from.x, z: from.z }, ...path])
  for (let pass = 0; pass < PASSES; pass += 1) {
    let previous = points[0]
    for (let i = 1; i < points.length - 1; i += 1) {
      const current = points[i]
      const next = points[i + 1]
      const x = (previous.x + 2 * current.x + next.x) / 4
      const z = (previous.z + 2 * current.z + next.z) / 4
      previous = current
      if (isWalkable(x, z)) points[i] = { x, z }
    }
  }
  return points
}
