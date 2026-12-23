import { placeHash, showHash } from '../app/route.ts'
import { INTERACT_RADIUS, PLACES, SPAWN, type PlaceConfig } from '../config/worldConfig.ts'
import { audio } from '../game/audio/AudioManager.ts'
import { motion } from '../game/motion.ts'
import { findRoute } from '../game/navigation/Pathfinding.ts'
import { nearestRoadPoint } from '../game/navigation/RoadGraph.ts'
import { smoothRoute } from '../game/navigation/smoothRoute.ts'
import { canRide, castleById, useGameStore } from '../store/gameStore.ts'
import type { Point, TimeMode, TimeOfDay } from '../types/game.ts'

/** Клик в этих пределах от постройки ведёт к её воротам. */
const PLACE_REACH = 8

function publishPath(path: Point[], destination: Point | null) {
  motion.path = path
  motion.pathIndex = 0
  motion.dest = destination
  useGameStore.getState().setRoute(path, destination)
}

export function cancelRoute() {
  if (motion.path.length === 0 && !motion.dest) return
  publishPath([], null)
}

function closestPlace(measure: (place: PlaceConfig) => number, reach: number) {
  let best: { place: PlaceConfig; distance: number } | null = null
  for (const place of PLACES) {
    const distance = measure(place)
    if (distance < (best?.distance ?? reach)) best = { place, distance }
  }
  return best
}

/** Место, у ворот которого стоит всадник. */
export function nearestPlace() {
  return closestPlace((place) => Math.hypot(motion.x - place.approach.x, motion.z - place.approach.z), INTERACT_RADIUS)
}

export function commandMoveTo(x: number, z: number) {
  if (!canRide(useGameStore.getState())) return

  const target = closestPlace(
    (place) => Math.min(Math.hypot(x - place.approach.x, z - place.approach.z), Math.hypot(x - place.position.x, z - place.position.z)),
    PLACE_REACH,
  )
  const goal: Point = target?.place.approach ?? { x, z }
  const snapped = nearestRoadPoint(goal.x, goal.z)
  if (!snapped || (!target && snapped.dist > 6)) {
    audio.play('deny')
    return
  }

  const path = findRoute({ x: motion.x, z: motion.z }, { x: snapped.x, z: snapped.z })
  if (path.length < 1) {
    audio.play('deny')
    return
  }
  publishPath(smoothRoute(motion, path), { x: snapped.x, z: snapped.z })
  audio.play('route')
}

/** Клик по постройке или строке летописи: у ворот открывает окно, издалека отправляет всадника. */
export function visitPlace(place: PlaceConfig) {
  if (!canRide(useGameStore.getState())) return
  if (nearestPlace()?.place.id === place.id) openCastle(place.id)
  else commandMoveTo(place.approach.x, place.approach.z)
}

/** Клик по земле или воде. Клик после перетаскивания карты не считается. */
export function groundClick(event: { stopPropagation: () => void; point: Point }) {
  event.stopPropagation()
  if (motion.suppressClick) {
    motion.suppressClick = false
    return
  }
  commandMoveTo(event.point.x, event.point.z)
}

export function returnHome() {
  if (!canRide(useGameStore.getState())) return
  if (Math.hypot(motion.x - SPAWN.x, motion.z - SPAWN.z) < 0.5) return
  const path = findRoute({ x: motion.x, z: motion.z }, SPAWN)
  if (path.length < 1) {
    placeHero(SPAWN)
    return
  }
  publishPath(smoothRoute(motion, path), SPAWN)
  audio.play('route')
}

function placeHero(point: Point) {
  motion.x = point.x
  motion.z = point.z
  motion.speed = 0
  motion.snapCamera = true
  publishPath([], null)
}

export function openCastle(id: string) {
  const place = castleById(id)
  const state = useGameStore.getState()
  if (!place || !canRide(state)) return
  cancelRoute()
  motion.speed = 0
  motion.focus = { x: place.position.x, z: place.position.z }
  audio.play(state.journey.visited.includes(id) ? 'open' : 'discover')
  state.setOpenCastle(id)
  state.markVisited(id)
  showHash(placeHash(place))
}

export function closeCastle() {
  const state = useGameStore.getState()
  if (!state.openCastleId) return
  motion.focus = null
  motion.greeted = nearestPlace()?.place.id ?? null
  state.setOpenCastle(null)
  showHash('')
  audio.play('close')
  if (!state.journey.celebrated && state.journey.visited.length === PLACES.length) openFinale()
}

/** Ближайшее по дороге место, где всадник ещё не был. */
export function nextPlace(visited: string[]): PlaceConfig | null {
  let best: PlaceConfig | null = null
  let shortest = Infinity
  for (const place of PLACES) {
    if (visited.includes(place.id)) continue
    const path = findRoute({ x: motion.x, z: motion.z }, place.approach)
    let length = 0
    for (let i = 1; i < path.length; i += 1) length += Math.hypot(path[i].x - path[i - 1].x, path[i].z - path[i - 1].z)
    if (length < shortest) {
      shortest = length
      best = place
    }
  }
  return best
}

/** Прямая ссылка на раздел: без вступления, всадник уже стоит у нужных ворот. */
export function startAtPlace(place: PlaceConfig) {
  placeHero(place.approach)
  motion.yaw = Math.atan2(place.position.x - place.approach.x, place.approach.z - place.position.z)
  motion.intro = 1
  useGameStore.getState().setPhase('playing')
  openCastle(place.id)
}

let timeBefore: { mode: TimeMode; time: TimeOfDay } | null = null

/** Праздник в честь пройденного королевства: ночь, общий вид и салют. */
export function openFinale() {
  const state = useGameStore.getState()
  if (state.finale) return
  timeBefore = { mode: state.timeMode, time: state.timeOfDay }
  state.setTimeMode('manual')
  state.setTimeOfDay('night')
  motion.zoom = 0.95
  motion.follow = true
  state.startFinale()
  audio.play('fanfare')
}

export function closeFinale() {
  const state = useGameStore.getState()
  if (!state.finale) return
  if (timeBefore) {
    state.setTimeMode(timeBefore.mode)
    state.setTimeOfDay(timeBefore.time)
    timeBefore = null
  }
  motion.zoom = 0.8
  state.endFinale()
}
