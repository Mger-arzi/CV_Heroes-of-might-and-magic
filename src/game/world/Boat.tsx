import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { BufferGeometry, Float32BufferAttribute, MeshLambertMaterial, type Group } from 'three'
import { RIVER } from '../../config/worldConfig.ts'
import type { Point } from '../../types/game.ts'
import { Crowd, type Pose } from '../characters/Crowd.tsx'
import { person } from '../characters/people.ts'
import { lanternMaterial } from '../materials.ts'
import { once, prefersCalm, smoothstep } from '../math.ts'
import { boatShape } from './farmShapes.ts'
import { WATER_LEVEL } from './height.ts'
import { facetMaterial } from './shapes.ts'

const closeBoatman = () => person('boatman', true)

const SPEED = 0.75
/** Лодка держится дальнего берега: у ближнего стоит мельничное колесо. */
const ASIDE = 0.3

/** Плёс от Лазурного замка до моста, с длиной пройденного пути в каждой точке. */
const course = once(() => {
  const line: (Point & { at: number })[] = []
  const from = RIVER.findIndex((point) => point.z > -29)
  const to = RIVER.findIndex((point) => point.z > 8.5)
  for (let i = from; i <= to; i += 1) {
    const [before, after] = [RIVER[i - 1], RIVER[i + 1]]
    const length = Math.hypot(after.x - before.x, after.z - before.z)
    const x = RIVER[i].x + ((after.z - before.z) / length) * ASIDE
    const z = RIVER[i].z - ((after.x - before.x) / length) * ASIDE
    const last = line.at(-1)
    line.push({ x, z, at: last ? last.at + Math.hypot(x - last.x, z - last.z) : 0 })
  }
  return line
})

function spotAt(way: number): Point {
  const line = course()
  const next = Math.max(1, line.findIndex((point) => point.at >= way))
  const [a, b] = [line[next - 1], line[next]]
  const t = (way - a.at) / (b.at - a.at)
  return { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t }
}

/** След на воде: два мягких уса от носа и бурун за кормой. Прозрачность лежит в вершинах, поэтому края тают. */
function wakeShape(): BufferGeometry {
  const points: number[] = []
  const colors: number[] = []
  const strip = (rows: number, columns: number, spot: (u: number, v: number) => [number, number], strength: (u: number, v: number) => number) => {
    const put = (u: number, v: number) => {
      const [x, z] = spot(u, v)
      points.push(x, 0, z)
      colors.push(0.9, 0.97, 1, Math.max(0, strength(u, v)))
    }
    for (let row = 0; row < rows; row += 1) {
      for (let column = 0; column < columns; column += 1) {
        const [u, v, right, far] = [column / columns, row / rows, (column + 1) / columns, (row + 1) / rows]
        put(u, v)
        put(u, far)
        put(right, v)
        put(right, v)
        put(u, far)
        put(right, far)
      }
    }
  }
  const soft = (u: number) => Math.max(0, Math.sin(u * Math.PI)) ** 1.4
  // Обе полосы и бурун идут справа налево и от носа к корме: так треугольники смотрят вверх.
  for (const side of [-1, 1]) {
    strip(
      26,
      6,
      (u, v) => {
        const across = side > 0 ? u : 1 - u
        return [side * (0.08 + v ** 0.8 * 1.15 + Math.sin(v * 26) * 0.03 * v - across * (0.1 + v * 0.34)), 1.25 - v * 4.4]
      },
      (u, v) => soft(u) * (1 - v) ** 1.3 * Math.min(1, v * 7) * (0.72 + Math.sin(v * 38 + u * 4) * 0.28),
    )
  }
  strip(18, 6, (u, v) => [(0.5 - u) * (0.5 + v * 0.5), -1.12 - v * 2.6], (u, v) => soft(u) * (1 - v) ** 1.6 * (0.5 + Math.sin(v * 30 + Math.sin(u * 9) * 2) * 0.34))
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new Float32BufferAttribute(points, 3))
  geometry.setAttribute('normal', new Float32BufferAttribute(points.map((_, k) => (k % 3 === 1 ? 1 : 0)), 3))
  geometry.setAttribute('color', new Float32BufferAttribute(colors, 4))
  return geometry
}

const WAKE = 0.62
const wakeMaterial = new MeshLambertMaterial({ vertexColors: true, transparent: true, opacity: WAKE, depthWrite: false })

/** Лодочник возит груз между замком и мостом. */
export function Boat() {
  const boat = useRef<Group>(null)
  const wake = useMemo(() => wakeShape(), [])
  const crew = useMemo((): Pose[] => [{ x: 0, y: 0.05, z: -0.78, yaw: 0, scale: 0.86, phase: 0, stride: 0.6, bow: 0 }], [])
  const trip = useRef({ way: 16, heading: 1, yaw: Number.NaN, speed: 0 })
  const calm = prefersCalm()

  useFrame(({ clock }, frame) => {
    const group = boat.current
    if (!group) return
    const delta = calm ? 0 : Math.min(frame, 0.1)
    const state = trip.current
    const total = course().at(-1)?.at ?? 0
    const left = state.heading > 0 ? total - state.way : state.way
    // У конца плёса лодка сбавляет ход и разворачивается.
    if (left < 0.1) state.heading *= -1
    const here = spotAt(Math.min(total, Math.max(0, state.way)))
    const ahead = spotAt(Math.min(total, Math.max(0, state.way + state.heading * 0.8)))
    const course0 = Math.hypot(ahead.x - here.x, ahead.z - here.z) > 0.05 ? Math.atan2(ahead.x - here.x, ahead.z - here.z) : state.yaw
    if (Number.isNaN(state.yaw)) state.yaw = course0
    const turn = Math.atan2(Math.sin(course0 - state.yaw), Math.cos(course0 - state.yaw))
    state.yaw += Math.sign(turn) * Math.min(Math.abs(turn), 0.7 * delta)
    const ready = 1 - smoothstep(0.3, 1.2, Math.abs(turn))
    const goal = SPEED * ready * (0.15 + 0.85 * smoothstep(0, 2.5, left))
    state.speed += (goal - state.speed) * (1 - Math.exp(-2 * delta))
    state.way = Math.min(total, Math.max(0, state.way + state.heading * state.speed * delta))
    const time = clock.elapsedTime
    group.position.set(here.x, WATER_LEVEL + 0.03 + Math.sin(time * 1.3) * 0.018, here.z)
    group.rotation.set(Math.sin(time * 1.1) * 0.012, state.yaw, Math.sin(time * 0.9) * 0.03)
    wakeMaterial.opacity = WAKE * (state.speed / SPEED)
  })

  return (
    <group ref={boat}>
      <mesh geometry={boatShape()} material={facetMaterial} castShadow receiveShadow raycast={() => null} />
      <mesh position={[0, 0.82, 1.58]} material={lanternMaterial} raycast={() => null}>
        <boxGeometry args={[0.086, 0.15, 0.086]} />
      </mesh>
      <mesh geometry={wake} material={wakeMaterial} position={[0, 0.02, 0]} raycast={() => null} />
      <Crowd
        shape={person('boatman')}
        close={closeBoatman}
        poses={crew}
        move={(pose, _, __, time) => {
          pose.phase = calm ? 0 : time * 1.4
        }}
      />
    </group>
  )
}
