import { useMemo } from 'react'
import { FIELDS, LANDMARKS, PASTURE, ROAD_NODES } from '../../config/worldConfig.ts'
import type { Point } from '../../types/game.ts'
import { motion } from '../motion.ts'
import { isWalkable } from '../navigation/RoadGraph.ts'
import { surfaceY } from '../world/height.ts'
import { getNature } from '../world/scatter.ts'
import { Crowd, type Pose } from './Crowd.tsx'
import { person, type Role } from './people.ts'

const SCALE = 0.95
const SPEED = 1.35
/** Путь за полный цикл из двух шагов. */
const CYCLE = 1.5
const CENTER: Point = { x: 0, z: 0 }

interface Standing extends Point {
  role: Role
  face: Point
}

interface Walking {
  role: Role
  route: Point[]
  along: number
}

const STANDING: Standing[] = [
  { role: 'guard', ...offset(ROAD_NODES.west, 1.7, 1.15), face: ROAD_NODES.west },
  { role: 'girl', ...offset(mark('well'), -1.7, -1.45), face: mark('well') },
  { role: 'merchant', ...offset(mark('ruins'), 2.05, 1.15), face: mark('ruins') },
  { role: 'shepherd', x: PASTURE.shepherd.x, z: PASTURE.shepherd.z, face: PASTURE },
  ...FIELDS.map((field): Standing => ({ role: 'reaper', x: field.x + field.reaper.x, z: field.z + field.reaper.z, face: field })),
]

const WALKING: Walking[] = [
  { role: 'farmer', route: [ROAD_NODES.spawn, ROAD_NODES.north, ROAD_NODES.expMid], along: 0.2 },
  { role: 'guard', route: [ROAD_NODES.east, ROAD_NODES.p2], along: 0.55 },
  { role: 'merchant', route: [ROAD_NODES.south, ROAD_NODES.se, ROAD_NODES.east], along: 0.35 },
  { role: 'woman', route: [ROAD_NODES.west, ROAD_NODES.nw, ROAD_NODES.p1], along: 0.7 },
  { role: 'girl', route: [ROAD_NODES.east, ROAD_NODES.expMid, ROAD_NODES.north], along: 0.4 },
  { role: 'guard', route: [ROAD_NODES.south, ROAD_NODES.p4mid, ROAD_NODES.p4], along: 0.15 },
  { role: 'merchant', route: [ROAD_NODES.bridgeA, ROAD_NODES.bridgeB, ROAD_NODES.sw], along: 0.6 },
  { role: 'woman', route: [ROAD_NODES.spawn, ROAD_NODES.east, ROAD_NODES.se], along: 0.8 },
]

interface Person {
  role: Role
  pose: Pose
  /** Где человек был бы, если бы ему не пришлось уступать дорогу, и на сколько он отступил. */
  home: Point
  aside: Point
  /** Следующая точка маршрута и пауза на ней. У стоящих маршрута нет. */
  walk: { route: Point[]; index: number; pause: number } | null
}

/** Крестьяне, стража и торговцы. Одинаковые фигуры рисуются вместе. */
export function Characters() {
  const crowds = useMemo(() => {
    const everyone = residents()
    return [...new Set(everyone.map((member) => member.role))].map((role) => {
      const members = everyone.filter((member) => member.role === role)
      return { role, members, poses: members.map(({ pose }) => pose), close: () => person(role, true) }
    })
  }, [])
  return (
    <group>
      {crowds.map(({ role, members, poses, close }) => (
        <Crowd key={role} shape={person(role)} close={close} poses={poses} move={(pose, index, delta, time) => step(members[index], pose, index, delta, time)} />
      ))}
    </group>
  )
}

function step(person: Person, pose: Pose, index: number, delta: number, time: number) {
  const { role, walk, home } = person
  const stepped = makeWay(person, delta)
  if (!walk) {
    const work = role === 'reaper'
    const hurry = delta > 0 ? Math.min(1, stepped / delta / 1.2) : 0
    pose.phase = stepped > 0.002 ? pose.phase + (stepped / CYCLE) * Math.PI * 2 : time * (work ? 2.6 : 1.1) + index * 1.7
    pose.stride = Math.max(work ? 1 : 0.07, hurry)
    pose.bow = work ? 0.32 : Math.sin(time * 0.5 + index * 2) * 0.07
    place(person)
    return
  }
  const target = walk.route[walk.index]
  const dx = target.x - home.x
  const dz = target.z - home.z
  const distance = Math.hypot(dx, dz)
  walk.pause = Math.max(0, walk.pause - delta)
  const moving = walk.pause === 0
  if (moving && distance < 0.45) {
    walk.index = (walk.index + 1) % walk.route.length
    walk.pause = 0.7
  } else if (moving) {
    const way = Math.min(SPEED * delta, distance)
    home.x += (dx / distance) * way
    home.z += (dz / distance) * way
    pose.phase += (Math.max(way, stepped) / CYCLE) * Math.PI * 2
    const turn = Math.atan2(dx, dz) - pose.yaw
    pose.yaw += Math.atan2(Math.sin(turn), Math.cos(turn)) * (1 - Math.exp(-6 * delta))
  }
  pose.stride += ((moving ? 1 : 0) - pose.stride) * (1 - Math.exp(-9 * delta))
  place(person)
}

function place({ pose, home, aside }: Person) {
  pose.x = home.x + aside.x
  pose.z = home.z + aside.z
  pose.y = surfaceY(pose.x, pose.z) + Math.abs(Math.cos(pose.phase)) * 0.035 * pose.stride
}

/** Сколько места нужно коню сбоку и за сколько до него люди начинают отходить. */
const BERTH = 1.45
const NOTICE = 7.5

/** Человек на пути всадника отступает к обочине, а потом возвращается. Возвращает длину шага. */
function makeWay({ home, aside }: Person, delta: number): number {
  const dx = home.x - motion.x
  const dz = home.z - motion.z
  const [fx, fz] = [Math.sin(motion.yaw), -Math.cos(motion.yaw)]
  const ahead = dx * fx + dz * fz
  const across = dz * fx - dx * fz
  const notice = motion.speed > 1 ? NOTICE : BERTH
  let shift = 0
  if (ahead > -2 && ahead < notice && Math.abs(across) < BERTH) shift = (across < 0 ? -1 : 1) * BERTH - across
  // На мосту и у воды отойти можно только до края.
  if (shift && isWalkable(home.x, home.z)) while (Math.abs(shift) > 0.1 && !isWalkable(home.x - fz * shift, home.z + fx * shift)) shift *= 0.8
  const ease = 1 - Math.exp(-(shift ? 6 : 1.8) * delta)
  const mx = (-fz * shift - aside.x) * ease
  const mz = (fx * shift - aside.z) * ease
  aside.x += mx
  aside.z += mz
  return Math.hypot(mx, mz)
}

function residents(): Person[] {
  const pose = (x: number, z: number, yaw: number): Pose => ({ x, y: surfaceY(x, z), z, yaw, scale: SCALE, phase: 0, stride: 0, bow: 0 })
  const still = ({ role, x, z, face }: Standing): Person => ({ role, pose: pose(x, z, Math.atan2(face.x - x, face.z - z)), home: { x, z }, aside: { x: 0, z: 0 }, walk: null })
  return [
    ...STANDING.map(still),
    ...getNature().figures.map(({ kind, x, z }) => still({ role: kind, x, z, face: CENTER })),
    ...WALKING.map(({ role, route, along }): Person => {
      const [from, to] = route
      const home = { x: from.x + (to.x - from.x) * along, z: from.z + (to.z - from.z) * along }
      return { role, pose: pose(home.x, home.z, Math.atan2(to.x - from.x, to.z - from.z)), home, aside: { x: 0, z: 0 }, walk: { route, index: 1, pause: 0 } }
    }),
  ]
}

function mark(kind: (typeof LANDMARKS)[number]['kind']): Point {
  const found = LANDMARKS.find((item) => item.kind === kind)
  if (!found) throw new Error(`Нет ориентира ${kind}`)
  return found
}

function offset(point: Point, dx: number, dz: number) {
  return { x: point.x + dx, z: point.z + dz }
}
