import type { Point } from '../../types/game.ts'
import { clamp } from '../math.ts'
import { motion } from '../motion.ts'
import { isWalkable } from '../navigation/RoadGraph.ts'

export const CRUISE_SPEED = 7.2
const ACCELERATION = 4.2
const BRAKING = 4.8
/** Боковое ускорение, которое конь держит в повороте. */
const GRIP = 6.5
const MAX_TURN = 3.2

interface RidePlan {
  path: Point[]
  /** Пройденный путь до каждой точки. */
  along: number[]
  /** Предел скорости в каждой точке: по кривизне и по тормозному пути. */
  limit: number[]
  length: number
}

let plan: RidePlan | null = null
let travelled = 0

function buildPlan(path: Point[]): RidePlan {
  const along = [0]
  for (let i = 1; i < path.length; i += 1) {
    along.push(along[i - 1] + Math.hypot(path[i].x - path[i - 1].x, path[i].z - path[i - 1].z))
  }
  const limit = path.map((point, i) => {
    const before = path[Math.max(0, i - 2)]
    const after = path[Math.min(path.length - 1, i + 2)]
    const ax = point.x - before.x
    const az = point.z - before.z
    const bx = after.x - point.x
    const bz = after.z - point.z
    const span = (Math.hypot(ax, az) + Math.hypot(bx, bz)) / 2
    if (span < 1e-4) return CRUISE_SPEED
    const bend = Math.abs(Math.atan2(ax * bz - az * bx, ax * bx + az * bz)) / span
    return Math.min(CRUISE_SPEED, Math.sqrt(GRIP / Math.max(bend, 1e-4)))
  })
  limit[limit.length - 1] = 0
  for (let i = limit.length - 2; i >= 0; i -= 1) {
    limit[i] = Math.min(limit[i], Math.sqrt(limit[i + 1] ** 2 + 2 * BRAKING * (along[i + 1] - along[i])))
  }
  return { path, along, limit, length: along[along.length - 1] }
}

function segmentAt(ride: RidePlan, distance: number): { index: number; t: number } {
  let index = Math.min(motion.pathIndex, ride.path.length - 2)
  while (index > 0 && ride.along[index] > distance) index -= 1
  while (index < ride.path.length - 2 && ride.along[index + 1] <= distance) index += 1
  const span = ride.along[index + 1] - ride.along[index]
  return { index, t: span > 0 ? clamp((distance - ride.along[index]) / span, 0, 1) : 0 }
}

function pointAt(ride: RidePlan, distance: number): Point {
  const { index, t } = segmentAt(ride, clamp(distance, 0, ride.length))
  const a = ride.path[index]
  const b = ride.path[index + 1]
  return { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t }
}

/**
 * Едет по маршруту. Положение всегда на линии пути, поэтому конь не застревает и не виляет,
 * а корпус догоняет направление с инерцией. Возвращает true, когда конь встал в цели.
 */
export function followRoute(step: number): boolean {
  if (motion.path.length < 2) return true
  if (plan?.path !== motion.path) {
    plan = buildPlan(motion.path)
    travelled = 0
  }
  const ride = plan
  const ahead = pointAt(ride, travelled + 0.55 + motion.speed * 0.14)
  const dx = ahead.x - motion.x
  const dz = ahead.z - motion.z
  const facing = Math.hypot(dx, dz) > 0.12 ? Math.atan2(dx, -dz) : motion.yaw
  const off = turnToward(facing, step)

  const { index, t } = segmentAt(ride, travelled)
  motion.pathIndex = index
  const limit = ride.limit[index] + (ride.limit[index + 1] - ride.limit[index]) * t
  // Пока конь смотрит в другую сторону, он сначала разворачивается на месте.
  const aligned = clamp((1.15 - Math.abs(off)) / 0.7, 0, 1)
  approachSpeed(Math.max(limit, 0.5) * aligned, step)

  travelled += motion.speed * step
  if (ride.length - travelled < 0.03) {
    const end = ride.path[ride.path.length - 1]
    motion.x = end.x
    motion.z = end.z
    return true
  }
  const place = pointAt(ride, travelled)
  motion.x = place.x
  motion.z = place.z
  return false
}

/** Поворот как пружина с затуханием: корпус разгоняется и мягко останавливается. Возвращает оставшийся угол. */
function turnToward(yaw: number, step: number): number {
  const off = wrapAngle(yaw - motion.yaw)
  motion.turn = clamp(motion.turn + (off * 34 - motion.turn * 10.5) * step, -MAX_TURN, MAX_TURN)
  motion.yaw = wrapAngle(motion.yaw + motion.turn * step)
  return off
}

export interface RideKeys {
  forward: boolean
  back: boolean
  left: boolean
  right: boolean
}

export function rideWithKeys(keys: RideKeys, step: number) {
  const side = Number(keys.right) - Number(keys.left)
  const throttle = Number(keys.forward) - Number(keys.back)
  motion.turn += (side * (motion.speed > 4 ? 1.9 : 2.5) - motion.turn) * Math.min(1, step * 9)
  motion.yaw = wrapAngle(motion.yaw + motion.turn * step)
  const target = throttle > 0 ? (side ? 4.6 : CRUISE_SPEED) : throttle < 0 ? 1.7 : 0
  approachSpeed(target, step)
  if (motion.speed > 0) advance(motion.speed * step * (throttle < 0 ? -1 : 1))
}

/** Отпустили управление: конь докатывается вперёд и перестаёт поворачивать. */
export function coast(step: number) {
  motion.turn *= Math.exp(-8 * step)
  motion.yaw = wrapAngle(motion.yaw + motion.turn * step)
  approachSpeed(0, step)
  if (motion.speed > 0) advance(motion.speed * step)
}

const SLIDES = [0, 0.3, -0.3, 0.6, -0.6, 0.95, -0.95, 1.3, -1.3]

/** Шаг вперёд. У края дороги конь скользит вдоль неё и доворачивает, а не упирается. */
function advance(distance: number) {
  for (const slide of SLIDES) {
    const heading = motion.yaw + slide
    const length = distance * Math.cos(slide)
    const x = motion.x + Math.sin(heading) * length
    const z = motion.z - Math.cos(heading) * length
    if (!isWalkable(x, z)) continue
    motion.x = x
    motion.z = z
    motion.yaw = wrapAngle(motion.yaw + slide * Math.min(1, Math.abs(distance) * 0.9))
    return
  }
  motion.speed *= 0.7
}

function approachSpeed(target: number, step: number) {
  const change = target - motion.speed
  motion.speed += clamp(change, -BRAKING * 1.6 * step, ACCELERATION * step)
  if (motion.speed < 0.02 && target === 0) motion.speed = 0
}

export function wrapAngle(angle: number): number {
  return Math.atan2(Math.sin(angle), Math.cos(angle))
}
