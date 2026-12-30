import { useEffect, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { INTERACT_RADIUS, PLACES } from '../../config/worldConfig.ts'
import { canRide, useGameStore } from '../../store/gameStore.ts'
import type { HeroAnim } from '../../types/game.ts'
import { audio } from '../audio/AudioManager.ts'
import { cancelRoute, closeCastle, closeFinale, nearestPlace, openCastle } from '../commands.ts'
import { rideIntro } from '../intro.ts'
import { motion } from '../motion.ts'
import { distanceToRiver, lakeFactor } from '../navigation/waterMath.ts'
import { surfaceY } from '../world/height.ts'
import { coast, followRoute, rideWithKeys } from './steering.ts'

const keys = { forward: false, back: false, left: false, right: false }

export function HeroController() {
  const syncTimer = useRef(0)

  useEffect(() => {
    const down = (event: KeyboardEvent) => setKey(event, true)
    const up = (event: KeyboardEvent) => setKey(event, false)
    window.addEventListener('keydown', down)
    window.addEventListener('keyup', up)
    window.addEventListener('blur', releaseKeys)
    return () => {
      window.removeEventListener('keydown', down)
      window.removeEventListener('keyup', up)
      window.removeEventListener('blur', releaseKeys)
      releaseKeys()
    }
  }, [])

  useFrame((_, delta) => {
    const step = Math.min(delta, 0.05)
    const state = useGameStore.getState()
    const active = canRide(state)
    audio.tick(step)

    const filming = state.phase === 'intro'
    if (active) ride(step)
    else if (filming) rideIntro()
    else {
      motion.speed = Math.max(0, motion.speed - 12 * step)
      motion.turn = 0
      motion.riding = false
      motion.rear = 0
      motion.look = 0
    }

    motion.anim = active || filming ? chooseAnim() : 'idle'
    const ground = surfaceY(motion.x, motion.z)
    // Мелкие неровности сглаживаются, как это делают ноги коня.
    motion.y += (ground - motion.y) * (Math.abs(ground - motion.y) > 2 ? 1 : 1 - Math.exp(-16 * step))
    if (active) {
      updateNearby()
      audio.waterAmount = distanceToRiver(motion.x, motion.z) < 12 || lakeFactor(motion.x, motion.z) > 0 ? 1 : 0
    }
    audio.updateHoof(active || filming ? motion.speed : 0, step)
    rememberHero(syncTimer, step)
  })

  return null
}

function ride(step: number) {
  const keyboard = keys.forward || keys.back || keys.left || keys.right
  if (keyboard) {
    cancelRoute()
    rideWithKeys(keys, step)
  } else if (motion.path.length > 0) {
    if (followRoute(step)) finishRoute()
  } else {
    coast(step)
  }
  motion.riding = keyboard || motion.path.length > 0
}

function releaseKeys() {
  keys.forward = false
  keys.back = false
  keys.left = false
  keys.right = false
}

function setKey(event: KeyboardEvent, pressed: boolean) {
  const target = event.target as HTMLElement | null
  if (target?.tagName === 'INPUT' || target?.tagName === 'TEXTAREA') return
  if (pressed && useGameStore.getState().view !== 'game') return
  if (event.code === 'ArrowUp' || event.code === 'KeyW') keys.forward = pressed
  if (event.code === 'ArrowDown' || event.code === 'KeyS') keys.back = pressed
  if (event.code === 'ArrowLeft' || event.code === 'KeyA') keys.left = pressed
  if (event.code === 'ArrowRight' || event.code === 'KeyD') keys.right = pressed
  if (event.code.startsWith('Arrow') && canRide(useGameStore.getState())) event.preventDefault()
  if (!pressed || event.repeat) return
  if (event.code === 'Escape') {
    // Последнее окно само открывает финал, поэтому одно нажатие закрывает что-то одно.
    if (useGameStore.getState().finale) closeFinale()
    else closeCastle()
  }
  if (event.code === 'Enter' && target?.tagName !== 'BUTTON' && target?.tagName !== 'A') {
    const store = useGameStore.getState()
    if (store.nearbyCastleId && canRide(store)) openCastle(store.nearbyCastleId)
  }
}

function finishRoute() {
  const goal = motion.dest
  motion.speed = 0
  motion.turn = 0
  motion.look = 0
  cancelRoute()
  audio.play('arrive')
  const place = goal && PLACES.find((item) => Math.hypot(goal.x - item.approach.x, goal.z - item.approach.z) < 0.6)
  if (place) openCastle(place.id)
}

function chooseAnim(): HeroAnim {
  if (motion.speed < 0.3) {
    if (Math.abs(motion.turn) > 0.5) return 'turn'
    return motion.speed > 0.05 ? 'stop' : 'idle'
  }
  if (motion.speed < 2.6) return 'walk'
  if (motion.speed < 5.2) return 'trot'
  return 'gallop'
}

function updateNearby() {
  const best = nearestPlace()
  useGameStore.getState().setNearbyCastle(best?.place.id ?? null)
  if (!best) {
    motion.greeted = null
    return
  }
  // На маршруте окно открывает finishRoute, здесь только ручная езда: подъехал и остановился.
  if (best.place.id === motion.greeted || motion.path.length > 0 || motion.speed > 0.4 || best.distance > INTERACT_RADIUS * 0.6) return
  openCastle(best.place.id)
}

function rememberHero(timer: { current: number }, step: number) {
  timer.current += step
  if (timer.current < 0.12) return
  timer.current = 0
  useGameStore.getState().syncHero({
    x: motion.x,
    z: motion.z,
    yaw: motion.yaw,
    speed: motion.speed,
    anim: motion.anim,
  })
}
