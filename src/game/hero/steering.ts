import type { Point } from '../../types/game.ts'
import { clamp, smoothstep } from '../math.ts'
import { motion } from '../motion.ts'
import { findRoute } from '../navigation/Pathfinding.ts'
import { isWalkable } from '../navigation/RoadGraph.ts'
import { smoothRoute } from '../navigation/smoothRoute.ts'

/** Ход коня. На маршруте он один и тот же на прямой и в повороте. */
export const CRUISE_SPEED = 9
/** Разгон и торможение короткие: полный ход набирается за четверть секунды. */
const LAUNCH = 36
const BRAKING = 26
const BACKING = 2
/** Скорость поворота с клавиатуры, рад/с. */
const KEY_TURN = 2.9
/** От середины коня до задних копыт: вокруг них он разворачивается. */
export const HAUNCH = 0.92
/** Если дорога уходит в сторону не сильнее этого, конь выезжает дугой. Иначе сначала разворот: стоя и на ходу. */
const ARC_STILL = 0.75
const ARC_MOVING = 1.7

/** С этой доли разворота конь уже берёт с места: передние ноги опускаются в первый скачок. */
const LEAP = 0.7

/** Разворот на задних ногах. */
interface Pivot {
  x: number
  z: number
  arm: number
  from: number
  angle: number
  time: number
  gone: number
}

interface Ride {
  path: Point[]
  /** Пройденный путь и направление в каждой точке. Направление без скачков через полный оборот. */
  along: number[]
  yaw: number[]
  length: number
  /** Сколько осталось проскользить по прямой до разворота. */
  slide: number
  pivot: Pivot | null
  gone: number
  /** На сколько конь ещё не довернулся до линии и не встал на неё. Тает за первые метры. */
  slip: number
  slipX: number
  slipZ: number
}

let ride: Ride | null = null

/** В какую сторону конь поедет по этой дороге. Хватает её начала, вся линия для этого не нужна. */
function leaving(from: Point, route: Point[]): number {
  let length = 0
  let count = 1
  while (count < route.length && length < 7) {
    length += Math.hypot(route[count].x - route[count - 1].x, route[count].z - route[count - 1].z)
    count += 1
  }
  const line = smoothRoute(from, route.slice(0, count))
  if (line.length < 2) return motion.yaw
  let i = 1
  while (i < line.length - 1 && Math.hypot(line[i].x - from.x, line[i].z - from.z) < 1) i += 1
  return Math.atan2(line[i].x - from.x, from.z - line[i].z)
}

/** Не заденет ли конь стену или воду, поворачиваясь вокруг задних копыт. */
function spinClear(hind: Point, arm: number, angle: number): boolean {
  for (let k = 1; k <= 6; k += 1) {
    const yaw = motion.yaw + (angle * k) / 6
    if (!isWalkable(hind.x + Math.sin(yaw) * arm, hind.z - Math.cos(yaw) * arm)) return false
  }
  return true
}

function measure(path: Point[]): Ride {
  const along = [0]
  const yaw: number[] = []
  const last = path.length - 1
  for (let i = 1; i <= last; i += 1) along.push(along[i - 1] + Math.hypot(path[i].x - path[i - 1].x, path[i].z - path[i - 1].z))
  for (let i = 0; i <= last; i += 1) {
    const [a, b] = [path[Math.max(0, i - 1)], path[Math.min(last, i + 1)]]
    const facing = Math.atan2(b.x - a.x, a.z - b.z)
    yaw.push(i ? yaw[i - 1] + wrapAngle(facing - yaw[i - 1]) : facing)
  }
  return { path, along, yaw, length: along[last], slide: 0, pivot: null, gone: 0, slip: wrapAngle(motion.yaw - yaw[0]), slipX: 0, slipZ: 0 }
}

/** Сколько можно проскользить прямо, не выехав за дорогу. */
function slideRoom(wanted: number): number {
  let room = 0
  while (room < wanted && isWalkable(motion.x + Math.sin(motion.yaw) * (room + 0.2), motion.z - Math.cos(motion.yaw) * (room + 0.2))) room += 0.2
  return Math.min(room, wanted)
}

/**
 * Прокладывает езду до точки. Возвращает линию для стрелок и мини-карты или null, если дороги нет.
 * Вперёд и вбок конь уходит дугой, а чтобы поехать назад, поворачивается на задних ногах.
 */
export function planRide(goal: Point): Point[] | null {
  const here = { x: motion.x, z: motion.z }
  const direct = findRoute(here, goal)
  if (direct.length === 0) return null
  const moving = motion.speed > 1.5
  const off = wrapAngle(leaving(here, direct) - motion.yaw)
  if (Math.abs(off) <= (moving ? ARC_MOVING : ARC_STILL)) {
    const path = smoothRoute(here, direct, motion.yaw)
    if (path.length > 1) ride = measure(path)
    return path
  }

  const slide = moving ? slideRoom(motion.speed ** 2 / (2 * BRAKING)) : 0
  const stop = { x: here.x + Math.sin(motion.yaw) * slide, z: here.z - Math.cos(motion.yaw) * slide }
  // Цель совсем рядом: конь поворачивается на месте, чтобы не проскочить её.
  const reach = clamp(Math.hypot(goal.x - stop.x, goal.z - stop.z) / 2 - 0.3, 0, HAUNCH)
  // У воды и стен размаха на всю длину корпуса нет, тогда конь поворачивается теснее.
  for (const arm of [reach, reach * 0.5, 0]) {
    const turn = pivotAround(stop, arm, off, goal)
    if (!turn || (arm > 0 && !spinClear(turn.pivot, arm, turn.pivot.angle))) continue
    if (turn.path.length < 2) return turn.path
    ride = measure(turn.path)
    ride.slide = slide
    ride.slip = 0
    ride.pivot = turn.pivot
    return turn.path
  }
  return null
}

/** Разворот вокруг задних копыт и дорога, по которой конь поскачет после него. */
function pivotAround(stop: Point, arm: number, off: number, goal: Point): { pivot: Pivot; path: Point[] } | null {
  const hind = { x: stop.x - Math.sin(motion.yaw) * arm, z: stop.z + Math.cos(motion.yaw) * arm }
  const frontAt = (yaw: number) => ({ x: hind.x + Math.sin(yaw) * arm, z: hind.z - Math.cos(yaw) * arm })
  // После разворота конь стоит чуть дальше, поэтому направление уточняется уже оттуда.
  const turned = frontAt(motion.yaw + off)
  const guess = findRoute(turned, goal)
  if (guess.length === 0) return null
  const yaw = leaving(turned, guess)
  const front = frontAt(yaw)
  const route = findRoute(front, goal)
  if (route.length === 0) return null
  const angle = wrapAngle(yaw - motion.yaw)
  return {
    pivot: { ...hind, arm, from: motion.yaw, angle, time: 0.2 + Math.abs(angle) * 0.13, gone: 0 },
    path: smoothRoute(front, route, yaw),
  }
}

function indexAt({ along }: Ride, distance: number): number {
  let index = Math.min(motion.pathIndex, along.length - 2)
  while (index > 0 && along[index] > distance) index -= 1
  while (index < along.length - 2 && along[index + 1] <= distance) index += 1
  return index
}

/**
 * Едет по маршруту. Скорость одна на весь путь: конь сразу берёт полный ход, держит его на поворотах
 * и останавливается точно в цели. Возвращает true, когда конь встал.
 */
export function followRoute(step: number): boolean {
  if (motion.path.length < 2) return true
  if (ride?.path !== motion.path) ride = measure(motion.path)
  if (ride.slide > 0) {
    skid(ride, step)
    return false
  }
  if (ride.pivot) {
    if (spin(ride.pivot, step)) {
      ride.pivot = null
      ride.slip = wrapAngle(motion.yaw - ride.yaw[0])
      ride.slipX = motion.x - ride.path[0].x
      ride.slipZ = motion.z - ride.path[0].z
    }
    return false
  }

  const { path, along, yaw, length } = ride
  motion.rear = 0
  const limit = Math.min(CRUISE_SPEED, Math.sqrt(2 * BRAKING * (length - ride.gone)))
  approachSpeed(limit, step)
  ride.gone += motion.speed * step
  if (length - ride.gone < 0.03) {
    const end = path[path.length - 1]
    motion.x = end.x
    motion.z = end.z
    return true
  }
  const index = indexAt(ride, ride.gone)
  const t = clamp((ride.gone - along[index]) / Math.max(1e-6, along[index + 1] - along[index]), 0, 1)
  motion.pathIndex = index
  const settle = Math.exp(-10 * step)
  ride.slip *= settle
  ride.slipX *= settle
  ride.slipZ *= settle
  motion.x = path[index].x + (path[index + 1].x - path[index].x) * t + ride.slipX
  motion.z = path[index].z + (path[index + 1].z - path[index].z) * t + ride.slipZ
  face(yaw[index] + (yaw[index + 1] - yaw[index]) * t + ride.slip, step)
  // Конь смотрит туда, куда сейчас повернёт.
  const ahead = indexAt(ride, Math.min(length, ride.gone + 2.6))
  motion.look = wrapAngle(yaw[ahead] - motion.yaw)
  return false
}

/** Ставит корпус в нужную сторону и запоминает скорость поворота: по ней конь кренится. */
function face(yaw: number, step: number) {
  const rate = step > 0 ? wrapAngle(yaw - motion.yaw) / step : 0
  motion.turn += (rate - motion.turn) * (1 - Math.exp(-16 * step))
  motion.yaw = wrapAngle(yaw)
}

/** Резкая остановка на ходу: конь садится на задние ноги и проскальзывает вперёд. */
function skid(plan: Ride, step: number) {
  motion.speed = Math.min(motion.speed, Math.sqrt(2 * BRAKING * plan.slide))
  const move = Math.min(plan.slide, Math.max(motion.speed, 0.8) * step)
  motion.x += Math.sin(motion.yaw) * move
  motion.z -= Math.cos(motion.yaw) * move
  motion.turn *= Math.exp(-12 * step)
  motion.look = clamp(plan.pivot?.angle ?? 0, -0.8, 0.8)
  plan.slide -= move
  if (plan.slide > 0.02) return
  plan.slide = 0
  if (!plan.pivot) return
  // Копыта встали, где получилось: разворот идёт вокруг них.
  motion.speed = 0
}

/** Разворот: передние ноги в воздухе, корпус описывает дугу вокруг задних. Возвращает true, когда пора скакать. */
function spin(pivot: Pivot, step: number): boolean {
  pivot.gone = Math.min(LEAP, pivot.gone + step / pivot.time)
  const { gone } = pivot
  motion.speed = 0
  face(pivot.from + pivot.angle * smoothstep(0, 1, gone), step)
  motion.x = pivot.x + Math.sin(motion.yaw) * pivot.arm
  motion.z = pivot.z - Math.cos(motion.yaw) * pivot.arm
  motion.rear = Math.sin(Math.PI * Math.min(1, gone * 1.15 + 0.08)) * clamp(Math.abs(pivot.angle) / 2.2, 0.3, 1)
  motion.look = pivot.angle * 0.35 * (1 - gone)
  return gone >= LEAP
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
  motion.rear = 0
  motion.look = side * 0.45
  motion.turn += (side * KEY_TURN - motion.turn) * (1 - Math.exp(-11 * step))
  motion.yaw = wrapAngle(motion.yaw + motion.turn * step)
  // Чтобы попятиться, конь сначала останавливается.
  const backing = throttle < 0 && (motion.reverse || motion.speed < 0.2)
  if (motion.reverse && throttle > 0) motion.speed = 0
  motion.reverse = backing
  approachSpeed(throttle > 0 ? CRUISE_SPEED : backing ? BACKING : 0, step)
  if (motion.speed > 0) advance(motion.speed * step * (backing ? -1 : 1))
}

/** Отпустили управление: конь останавливается и перестаёт поворачивать. */
export function coast(step: number) {
  motion.rear = 0
  motion.look *= Math.exp(-6 * step)
  motion.turn *= Math.exp(-10 * step)
  motion.yaw = wrapAngle(motion.yaw + motion.turn * step)
  approachSpeed(0, step)
  if (motion.speed > 0) advance(motion.speed * step * (motion.reverse ? -1 : 1))
  else motion.reverse = false
}

const SLIDES = [0, 0.3, -0.3, 0.6, -0.6, 0.95, -0.95, 1.3, -1.3]

/** Шаг вперёд. У края дороги конь идёт вдоль неё тем же ходом и доворачивает, а не упирается. */
function advance(distance: number) {
  for (const slide of SLIDES) {
    const heading = motion.yaw + slide
    const x = motion.x + Math.sin(heading) * distance
    const z = motion.z - Math.cos(heading) * distance
    // Если маршрут привёл коня вплотную к краю, выехать обратно можно всегда.
    if (!isWalkable(x, z) && isWalkable(motion.x, motion.z)) continue
    motion.x = x
    motion.z = z
    motion.yaw = wrapAngle(motion.yaw + slide * Math.min(1, Math.abs(distance) * 0.9))
    return
  }
  motion.speed *= 0.7
}

function approachSpeed(target: number, step: number) {
  motion.speed += clamp(target - motion.speed, -BRAKING * 1.4 * step, LAUNCH * step)
  if (motion.speed < 0.02 && target === 0) motion.speed = 0
}

export function wrapAngle(angle: number): number {
  return Math.atan2(Math.sin(angle), Math.cos(angle))
}
