import { BufferGeometry, Float32BufferAttribute } from 'three'
import type { Point } from '../../types/game.ts'

/** Лента вдоль линии: русло реки и настил моста. UV в мировых единицах. */
export function buildRibbon(lines: Point[][], halfWidth: number, yAt: (x: number, z: number) => number): BufferGeometry {
  const positions: number[] = []
  const uvs: number[] = []
  const indices: number[] = []

  for (const points of lines) {
    if (points.length < 2) continue
    const base = positions.length / 3
    let along = 0
    points.forEach((point, i) => {
      const prev = points[Math.max(0, i - 1)]
      const next = points[Math.min(points.length - 1, i + 1)]
      const length = Math.hypot(next.x - prev.x, next.z - prev.z) || 1
      const sideX = (-(next.z - prev.z) / length) * halfWidth
      const sideZ = ((next.x - prev.x) / length) * halfWidth
      if (i > 0) along += Math.hypot(point.x - prev.x, point.z - prev.z)
      const y = yAt(point.x, point.z)
      positions.push(point.x + sideX, y, point.z + sideZ, point.x - sideX, y, point.z - sideZ)
      uvs.push(along, 0, along, halfWidth * 2)
      if (i === 0) return
      const a = base + (i - 1) * 2
      indices.push(a, a + 2, a + 1, a + 1, a + 2, a + 3)
    })
  }

  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3))
  geometry.setAttribute('uv', new Float32BufferAttribute(uvs, 2))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()
  return geometry
}
