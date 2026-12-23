import { ROAD_NODES, SPAWN } from '../config/worldConfig.ts'
import { useGameStore } from '../store/gameStore.ts'
import type { Point, TimeOfDay } from '../types/game.ts'
import { audio } from './audio/AudioManager.ts'
import { cancelRoute } from './commands.ts'
import { clamp, once, prefersCalm, smoothstep } from './math.ts'
import { motion } from './motion.ts'
import { findRoute } from './navigation/Pathfinding.ts'
import { smoothRoute } from './navigation/smoothRoute.ts'

/** Длина вступления в секундах. Всё ниже размечено долями от 0 до 1 на этой шкале. */
export const INTRO_SECONDS = 16
/** Игра начинается ближе к рыцарю, чем последний кадр вступления: 0.75 — ближе на четверть. */
export const START_CLOSER = 0.65
/** Когда рыцарь останавливается, когда светает и когда звучит рог над открывшейся картой. */
const HALT = 0.4
const SUNRISE = 0.3
const REVEAL = 0.66
/** Сколько рыцарь проезжает шагом до перекрёстка. */
const RIDE = 8.5
/** Доля пути, на которой конь сбавляет ход. */
const SLOWING = 0.35

let timeAfter: TimeOfDay | null = null
let horn = false

/** Последний отрезок западной дороги. Рыцарь едет навстречу солнцу, поэтому на крупном плане он на свету. */
const road = once(() => {
  const full = smoothRoute(ROAD_NODES.west, findRoute(ROAD_NODES.west, SPAWN))
  const marks: { point: Point; left: number }[] = [{ point: full[full.length - 1], left: 0 }]
  for (let i = full.length - 2; i >= 0 && marks[0].left < RIDE + 1; i -= 1) {
    const next = marks[0]
    marks.unshift({ point: full[i], left: next.left + Math.hypot(next.point.x - full[i].x, next.point.z - full[i].z) })
  }
  return marks
})

function roadPoint(left: number): Point {
  const marks = road()
  let i = 0
  while (i < marks.length - 2 && marks[i + 1].left > left) i += 1
  const from = marks[i]
  const to = marks[i + 1]
  const t = clamp((from.left - left) / (from.left - to.left), 0, 1)
  return { x: from.point.x + (to.point.x - from.point.x) * t, z: from.point.z + (to.point.z - from.point.z) * t }
}

/** Ставит рыцаря на дорогу по времени вступления: ровный шаг, затем плавная остановка. */
export function rideIntro() {
  const cruise = RIDE / (HALT * (1 - SLOWING / 2))
  const t = Math.min(motion.intro, HALT)
  const brakeFrom = HALT * (1 - SLOWING)
  const slow = Math.max(0, t - brakeFrom)
  const span = HALT * SLOWING
  const gone = cruise * (Math.min(t, brakeFrom) + slow - (slow * slow) / (2 * span))
  const left = Math.max(0, RIDE - gone)
  const here = roadPoint(left)
  // Направление берётся по отрезку длиной с коня, иначе корпус дрожал бы на стыках точек.
  const tail = roadPoint(left + 0.9)
  const nose = left > 0.3 ? roadPoint(left - 0.3) : here
  motion.x = here.x
  motion.z = here.z
  motion.yaw = Math.atan2(nose.x - tail.x, tail.z - nose.z)
  motion.speed = (cruise * (1 - slow / span)) / INTRO_SECONDS
  motion.turn = 0

  if (motion.intro > SUNRISE && timeAfter) restoreTime()
  if (motion.intro > REVEAL && !horn) {
    horn = true
    audio.play('horn')
  }
}

/** Салют копьём после остановки: от 0 до 1 и обратно. */
export function introSalute(): number {
  return smoothstep(HALT, HALT + 0.07, motion.intro) * (1 - smoothstep(HALT + 0.2, HALT + 0.28, motion.intro))
}

function restoreTime() {
  if (timeAfter) useGameStore.getState().setTimeOfDay(timeAfter)
  timeAfter = null
}

export function startIntro() {
  const state = useGameStore.getState()
  cancelRoute()
  motion.follow = true
  motion.orbit = 0
  motion.greeted = null
  motion.snapCamera = true
  if (prefersCalm()) {
    motion.zoom = 0.8 * START_CLOSER
    finishIntro()
    return
  }
  motion.intro = 0
  horn = false
  // Днём вступление начинается на рассвете. Вечер и ночь остаются как есть.
  timeAfter = state.timeOfDay === 'day' ? 'day' : null
  if (timeAfter) state.setTimeOfDay('morning')
  state.setNearbyCastle(null)
  state.closePanel()
  state.setPhase('intro')
  rideIntro()
}

/** Конец вступления, в том числе досрочный: рыцарь на перекрёстке, свет настоящий. */
export function finishIntro() {
  motion.intro = 1
  motion.snapCamera = true
  horn = true
  rideIntro()
  restoreTime()
  motion.speed = 0
  useGameStore.getState().setPhase('playing')
}
