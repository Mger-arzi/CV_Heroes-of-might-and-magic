import { BufferAttribute, BufferGeometry, CatmullRomCurve3, Vector3 } from 'three'
import { mulberry32 } from '../math.ts'
import type { Vec } from './surface.ts'

const S = new Vector3()
const N = new Vector3()
const T = new Vector3()
const P = new Vector3()

export function build(position: number[], normal: number[], color: number[], index: number[]): BufferGeometry {
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(position), 3))
  geometry.setAttribute('normal', new BufferAttribute(new Float32Array(normal), 3))
  geometry.setAttribute('color', new BufferAttribute(new Float32Array(color), 3))
  geometry.setIndex(index)
  return geometry
}

/** Страусиное перо: по кривой идут тонкие бородки, к концу сходятся в нить и загибаются. */
export function feather(points: Vec[], width: number, outward: Vec, seed: number, barbs = 84): BufferGeometry {
  const curve = new CatmullRomCurve3(points.map((point) => new Vector3(...point)), false, 'centripetal')
  const spacing = curve.getLength() / barbs
  const random = mulberry32(seed)
  const [position, normal, color, index]: [number[], number[], number[], number[]] = [[], [], [], []]
  const cuts = 4
  for (let i = 0; i < barbs; i += 1) {
    const t = i / (barbs - 1)
    curve.getPointAt(t, P)
    curve.getTangentAt(t, T)
    const wide = Math.min(1, 0.3 + t * 3.4) * Math.sqrt(1 - 0.6 * Math.max(0, (t - 0.55) / 0.45) ** 2)
    for (const side of [-1, 1]) {
      S.crossVectors(T, N.set(...outward)).normalize()
      N.crossVectors(S, T).normalize()
      S.multiplyScalar(side)
      const long = width * wide * (0.74 + random() * 0.5)
      const curl = 0.28 + random() * 0.5
      const lean = 0.35 + t * 0.95 + random() * 0.2
      const tone = 0.86 + random() * 0.26
      const first = position.length / 3
      for (let k = 0; k <= cuts; k += 1) {
        const q = k / cuts
        const half = spacing * 1.9 * (1 - q) ** 0.75 + 0.02 * spacing
        const [a, b, c] = [long * q * 0.86, long * q * lean * 0.62, -long * curl * q * q]
        for (const rim of [-1, 1]) {
          position.push(P.x + S.x * a + T.x * (b + rim * half) + N.x * c, P.y + S.y * a + T.y * (b + rim * half) + N.y * c, P.z + S.z * a + T.z * (b + rim * half) + N.z * c)
          const [nx, ny, nz] = [N.x + S.x * q + T.x * rim * 0.25, N.y + S.y * q + T.y * rim * 0.25, N.z + S.z * q + T.z * rim * 0.25]
          const size = Math.hypot(nx, ny, nz)
          normal.push(nx / size, ny / size, nz / size)
          const shade = tone * (0.55 + 0.6 * q ** 0.8)
          color.push(shade, shade, shade)
        }
        if (k < cuts) {
          const at = first + k * 2
          index.push(at, at + 1, at + 2, at + 1, at + 3, at + 2)
        }
      }
    }
  }
  return build(position, normal, color, index)
}

/** Прядь: лента с приподнятой серединой, к концу сходится. Возвращает вершины и долю пути в каждой. */
export function lock(points: Vec[], outward: Vec[], width: (t: number) => number, tone: number, steps: number) {
  const curve = new CatmullRomCurve3(points.map((point) => new Vector3(...point)), false, 'centripetal')
  const [position, normal, color, index, along]: [number[], number[], number[], number[], number[]] = [[], [], [], [], []]
  for (let i = 0; i <= steps; i += 1) {
    const t = i / steps
    curve.getPoint(t, P)
    curve.getTangent(t, T)
    const at = t * (outward.length - 1)
    const [a, b] = [outward[Math.floor(at)], outward[Math.min(outward.length - 1, Math.floor(at) + 1)]]
    const mix = at - Math.floor(at)
    N.set(a[0] + (b[0] - a[0]) * mix, a[1] + (b[1] - a[1]) * mix, a[2] + (b[2] - a[2]) * mix)
    N.addScaledVector(T, -N.dot(T)).normalize()
    S.crossVectors(T, N)
    const half = width(t) / 2
    for (const rim of [-1, 0, 1]) {
      const rise = rim ? 0 : half * 0.36
      position.push(P.x + S.x * half * rim + N.x * rise, P.y + S.y * half * rim + N.y * rise, P.z + S.z * half * rim + N.z * rise)
      const [nx, ny, nz] = [N.x + S.x * rim * 0.8, N.y + S.y * rim * 0.8, N.z + S.z * rim * 0.8]
      const size = Math.hypot(nx, ny, nz)
      normal.push(nx / size, ny / size, nz / size)
      const shade = tone * (0.7 + 0.55 * t) * (rim ? 0.8 : 1.1)
      color.push(shade, shade, shade)
      along.push(t)
    }
    if (i < steps) {
      const k = i * 3
      index.push(k, k + 1, k + 3, k + 1, k + 4, k + 3, k + 1, k + 2, k + 4, k + 2, k + 5, k + 4)
    }
  }
  return { position, normal, color, index, along }
}
