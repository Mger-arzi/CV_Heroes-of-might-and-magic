import { useMemo } from 'react'
import { PASTURE } from '../../config/worldConfig.ts'
import type { Point } from '../../types/game.ts'
import { Crowd, type Pose } from '../characters/Crowd.tsx'
import { mulberry32, prefersCalm } from '../math.ts'
import { farmShape, sheepShape, soilMaterial, soilShape, wheatItems } from './farmShapes.ts'
import { heightAt } from './height.ts'
import { Instances } from './Instances.tsx'
import { facetMaterial, grassBladeMaterial, wheatShape } from './shapes.ts'

const WHEAT: [number, number, number][] = [[1, 1, 1], [1.08, 1.02, 0.9], [0.92, 0.95, 0.86]]

/** Пшеничные поля и луг с овцами. */
export function Countryside() {
  const wheat = useMemo(() => [wheatShape(), wheatShape(true)], [])
  return (
    <group>
      <mesh geometry={soilShape()} material={soilMaterial} receiveShadow raycast={() => null} />
      <mesh geometry={farmShape()} material={facetMaterial} castShadow receiveShadow raycast={() => null} />
      <Instances items={wheatItems()} geometry={wheat[0]} light={wheat[1]} material={grassBladeMaterial} tints={WHEAT} receiveShadow small />
      <Flock />
    </group>
  )
}

/** Полкорпуса овцы: ближе к предмету она не подходит. */
const BODY = 0.65
const OBSTACLES = [PASTURE.stack, PASTURE.trough, PASTURE.shepherd]

/** Прямой путь не задевает стог, поилку и пастуха. */
function clearPath(from: Point, to: Point): boolean {
  const [dx, dz] = [to.x - from.x, to.z - from.z]
  const square = dx * dx + dz * dz || 1
  return OBSTACLES.every(({ x, z, size }) => {
    const t = Math.min(1, Math.max(0, ((x - from.x) * dx + (z - from.z) * dz) / square))
    return Math.hypot(from.x + dx * t - x, from.z + dz * t - z) > size + BODY
  })
}

/** Отодвигает точку от предметов, если она оказалась слишком близко. */
function besideObstacles(spot: Point): Point {
  for (const { x, z, size } of OBSTACLES) {
    const distance = Math.hypot(spot.x - x, spot.z - z)
    const free = size + BODY + 0.05
    if (distance < free) return { x: x + ((spot.x - x) / distance) * free, z: z + ((spot.z - z) / distance) * free }
  }
  return spot
}

interface Sheep {
  goal: Point
  /** Сколько ещё щипать траву. */
  graze: number
}

/** Овцы щиплют траву и время от времени переходят на новое место. */
function Flock() {
  const { poses, minds, rand } = useMemo(() => {
    const random = mulberry32(71)
    const spots = Array.from({ length: 11 }, (_, i) => {
      const angle = i * 2.4
      const out = PASTURE.radius * Math.sqrt((i + 0.6) / 11.5) * 0.92
      return besideObstacles({ x: PASTURE.x + Math.cos(angle) * out, z: PASTURE.z + Math.sin(angle) * out })
    })
    return {
      poses: spots.map(({ x, z }, i): Pose => ({ x, y: heightAt(x, z), z, yaw: random() * 6, scale: i > 8 ? 0.72 : 1.12 + random() * 0.2, phase: 0, stride: 0, bow: 0.9 })),
      minds: spots.map((goal): Sheep => ({ goal, graze: 1 + random() * 9 })),
      rand: random,
    }
  }, [])
  const calm = prefersCalm()
  const move = (pose: Pose, index: number, delta: number, time: number) => {
    if (calm) return
    const mind = minds[index]
    const dx = mind.goal.x - pose.x
    const dz = mind.goal.z - pose.z
    const distance = Math.hypot(dx, dz)
    mind.graze -= delta
    const walking = mind.graze < 0 && distance > 0.1
    if (mind.graze < 0 && !walking) {
      mind.graze = 5 + rand() * 9
      const angle = rand() * Math.PI * 2
      const goal = { x: pose.x + Math.cos(angle) * 1.3, z: pose.z + Math.sin(angle) * 1.3 }
      const inside = Math.hypot(goal.x - PASTURE.x, goal.z - PASTURE.z) < PASTURE.radius
      // Новое место свободно, если рядом не стоит и туда не идёт другая овца.
      const free = minds.every((other, i) => i === index || (Math.hypot(other.goal.x - goal.x, other.goal.z - goal.z) > 1 && Math.hypot(poses[i].x - goal.x, poses[i].z - goal.z) > 1))
      if (inside && free && clearPath(pose, goal)) mind.goal = goal
      else mind.graze = 1
    }
    if (walking) {
      const step = Math.min(0.5 * delta, distance)
      pose.x += (dx / distance) * step
      pose.z += (dz / distance) * step
      pose.y = heightAt(pose.x, pose.z)
      pose.phase += step * 11
      const turn = Math.atan2(dx, dz) - pose.yaw
      pose.yaw += Math.atan2(Math.sin(turn), Math.cos(turn)) * (1 - Math.exp(-4 * delta))
    }
    const ease = 1 - Math.exp(-4 * delta)
    pose.stride += ((walking ? 1 : 0) - pose.stride) * ease
    // Почти всё время голова в траве, иногда овца осматривается.
    const look = Math.sin(time * 0.37 + index * 1.9) > 0.72
    const bow = walking ? 0.15 : look ? -0.05 : 0.95 + Math.sin(time * 5 + index) * 0.07
    pose.bow += (bow - pose.bow) * ease
  }
  return <Crowd shape={sheepShape()} poses={poses} move={move} />
}
