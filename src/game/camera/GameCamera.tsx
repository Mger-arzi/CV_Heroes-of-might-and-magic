import { useEffect, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { PerspectiveCamera, Vector3 } from 'three'
import { HALF } from '../../config/worldConfig.ts'
import { canRide, useGameStore } from '../../store/gameStore.ts'
import { clamp, lerp, prefersCalm, smoothstep } from '../math.ts'
import { INTRO_SECONDS, START_CLOSER, finishIntro } from '../intro.ts'
import { motion } from '../motion.ts'
import { introShot, overviewZoom, shotZoom } from './introShot.ts'

const ZOOM_MIN = 0.2
const ZOOM_MAX = 1.35
const DISTANCE = 98
const DRAG_START = 6
const LIMIT = HALF + 10
/** Дальше этого масштаба играть неудобно: на узком экране игра начинается не с общего вида, а отсюда. */
const PLAY_FAR = 1.12
const PLAY_NARROW = 0.7
/** Высота подписей на экране, px: вблизи и на общем виде. */
const LABEL_NEAR = 9.5
const LABEL_FAR = 12

export interface Pose {
  px: number
  py: number
  pz: number
  lx: number
  ly: number
  lz: number
}

/** Куда камера смотрит на самом деле. `motion.zoom` и герой — это цели, сюда они приходят плавно. */
const view = {
  x: 0,
  z: 0,
  zoom: motion.zoom,
  slideX: 0,
  slideZ: 0,
  /** Скорость камеры и прошлое место всадника: по ним она едет вровень с ним. */
  speedX: 0,
  speedZ: 0,
  heroX: NaN,
  heroZ: NaN,
  /** Точка карты, которая должна остаться под курсором при масштабе колесом. */
  anchor: null as null | { sx: number; sy: number; x: number; z: number },
}

export function GameCamera() {
  const camera = useThree((state) => state.camera)
  const gl = useThree((state) => state.gl)
  const pose = useRef<Pose | null>(null)
  const pointer = useRef({ clientX: NaN, clientY: NaN })
  const labelSize = useRef(0)

  useEffect(() => {
    const element = gl.domElement
    let mode: 'none' | 'pan' | 'orbit' = 'none'
    let startX = 0
    let startY = 0
    let lastX = 0
    let lastTime = 0
    let grabbed: { x: number; z: number } | null = null
    let moved = false

    /** Пальцы на экране. Вдвоём они меняют масштаб и поворачивают карту. */
    const fingers = new Map<number, { x: number; y: number }>()
    let pinch: { span: number; angle: number; x: number; y: number } | null = null
    const readPinch = () => {
      const [a, b] = [...fingers.values()]
      return { span: Math.max(20, Math.hypot(b.x - a.x, b.y - a.y)), angle: Math.atan2(b.y - a.y, b.x - a.x), x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }
    }

    const canMove = () => canRide(useGameStore.getState())
    const onDown = (event: PointerEvent) => {
      if (event.pointerType === 'touch') {
        if (fingers.size === 0) motion.suppressClick = false
        fingers.set(event.pointerId, { x: event.clientX, y: event.clientY })
        if (fingers.size === 2 && canMove()) {
          mode = 'none'
          moved = false
          motion.dragging = false
          motion.suppressClick = true
          motion.follow = false
          view.slideX = 0
          view.slideZ = 0
          pinch = readPinch()
          grabbed = groundUnder(camera, element, pinch.x, pinch.y)
        }
        if (fingers.size > 1) return
      } else motion.suppressClick = false
      if (event.button === 1) event.preventDefault()
      if (event.button > 2 || !canMove()) return
      mode = event.button === 1 ? 'orbit' : 'pan'
      motion.dragging = true
      moved = false
      startX = event.clientX
      startY = event.clientY
      lastX = event.clientX
      view.slideX = 0
      view.slideZ = 0
      grabbed = groundUnder(camera, element, event.clientX, event.clientY)
    }
    const onMove = (event: PointerEvent) => {
      if (event.pointerType === 'touch') {
        const finger = fingers.get(event.pointerId)
        if (finger) {
          finger.x = event.clientX
          finger.y = event.clientY
        }
        if (pinch && fingers.size === 2) {
          const now = readPinch()
          motion.zoom = clamp((motion.zoom * pinch.span) / now.span, ZOOM_MIN, ZOOM_MAX)
          motion.orbit += Math.atan2(Math.sin(now.angle - pinch.angle), Math.cos(now.angle - pinch.angle))
          view.anchor = grabbed && { sx: now.x, sy: now.y, x: grabbed.x, z: grabbed.z }
          pinch = now
          return
        }
      } else {
        // Прокрутка у края экрана нужна мыши. Палец после касания остался бы «у края» навсегда.
        pointer.current.clientX = event.clientX
        pointer.current.clientY = event.clientY
      }
      if (mode === 'none') return
      // Порог считается от места нажатия, поэтому медленное движение тоже распознаётся как перетаскивание.
      if (!moved && Math.hypot(event.clientX - startX, event.clientY - startY) < DRAG_START) return
      if (!moved) {
        moved = true
        motion.suppressClick = true
        motion.follow = false
        view.anchor = null
        element.style.cursor = 'grabbing'
        lastTime = event.timeStamp
      }
      if (mode === 'orbit') {
        motion.orbit += (event.clientX - lastX) * 0.008
        lastX = event.clientX
        return
      }
      const now = groundUnder(camera, element, event.clientX, event.clientY)
      if (!now || !grabbed) return
      const dx = grabbed.x - now.x
      const dz = grabbed.z - now.z
      slide(dx, dz)
      applyPose(camera, playPose())
      const span = Math.max(8, event.timeStamp - lastTime) / 1000
      lastTime = event.timeStamp
      view.slideX = lerp(view.slideX, dx / span, 0.35)
      view.slideZ = lerp(view.slideZ, dz / span, 0.35)
    }
    const onUp = (event: PointerEvent) => {
      if (event.pointerType === 'touch') {
        fingers.delete(event.pointerId)
        if (pinch) {
          if (fingers.size === 0) {
            pinch = null
            window.setTimeout(() => (motion.suppressClick = false), 0)
          }
          return
        }
      }
      if (mode === 'none') return
      if (moved) {
        motion.suppressClick = true
        element.style.cursor = 'auto'
        // Клик приходит сразу после pointerup. Если он ушёл мимо сцены, флаг не должен съесть следующий.
        window.setTimeout(() => (motion.suppressClick = false), 0)
      }
      if (event.timeStamp - lastTime > 70 || prefersCalm()) {
        view.slideX = 0
        view.slideZ = 0
      }
      mode = 'none'
      motion.dragging = false
      moved = false
    }
    const blockWheelClick = (event: MouseEvent) => {
      if (event.button === 1) event.preventDefault()
    }
    const onWheel = (event: WheelEvent) => {
      if (!canMove()) return
      event.preventDefault()
      const lines = event.deltaMode === 1 ? event.deltaY * 32 : event.deltaY
      // Умножение, а не сложение: шаг колеса одинаково заметен и вблизи, и издалека.
      motion.zoom = clamp(motion.zoom * Math.exp(clamp(lines, -240, 240) * 0.0013), ZOOM_MIN, ZOOM_MAX)
      if (motion.riding) return
      motion.follow = false
      const spot = groundUnder(camera, element, event.clientX, event.clientY)
      view.anchor = spot && { sx: event.clientX, sy: event.clientY, x: spot.x, z: spot.z }
    }
    const onMenu = (event: Event) => event.preventDefault()
    const onLeave = () => {
      pointer.current.clientX = NaN
    }

    element.addEventListener('pointerdown', onDown)
    element.addEventListener('mousedown', blockWheelClick)
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
    window.addEventListener('pointercancel', onUp)
    document.documentElement.addEventListener('pointerleave', onLeave)
    element.addEventListener('wheel', onWheel, { passive: false })
    element.addEventListener('contextmenu', onMenu)
    return () => {
      element.removeEventListener('pointerdown', onDown)
      element.removeEventListener('mousedown', blockWheelClick)
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
      window.removeEventListener('pointercancel', onUp)
      document.documentElement.removeEventListener('pointerleave', onLeave)
      element.removeEventListener('wheel', onWheel)
      element.removeEventListener('contextmenu', onMenu)
    }
  }, [camera, gl])

  useFrame((_, frameDelta) => {
    const delta = Math.min(frameDelta, 0.05)
    const state = useGameStore.getState()
    const playing = state.phase === 'playing'
    const ease = (rate: number) => 1 - Math.exp(-rate * delta)

    if (motion.riding && !motion.dragging && !wasRiding) motion.follow = true
    wasRiding = motion.riding

    if (state.phase === 'intro') {
      if (!filming) {
        filming = true
        // Последний кадр вступления — вся карта целиком, на любом экране.
        view.zoom = camera instanceof PerspectiveCamera ? overviewZoom(camera, (zoom) => orbitPose(...lookAt(zoom), zoom)) : 1
        motion.zoom = view.zoom
      }
    } else if (filming) {
      filming = false
      // После общего вида камера плавно спускается ближе к рыцарю.
      landing = (view.zoom > PLAY_FAR ? PLAY_NARROW : view.zoom) * START_CLOSER
      motion.zoom = landing
    }

    // Гость сам сменил масштаб или камера уже на месте: спуск окончен.
    if (motion.zoom !== landing || view.zoom - landing < 0.005) landing = 0
    view.zoom += (motion.zoom - view.zoom) * (motion.snapCamera && prefersCalm() ? 1 : ease(filming ? 0 : landing ? 2 : 9))
    if (motion.follow || !playing) {
      followHero(heroLook(view.zoom), motion.snapCamera || !playing ? 0 : delta)
      view.anchor = null
    } else if (!motion.dragging) {
      if (playing && !state.openCastleId) edgeScroll(gl.domElement, pointer.current, delta)
      view.heroX = NaN
      view.speedX = 0
      view.speedZ = 0
      slide(view.slideX * delta, view.slideZ * delta)
      view.slideX *= Math.exp(-5.5 * delta)
      view.slideZ *= Math.exp(-5.5 * delta)
    }

    let goal = state.phase === 'intro' ? introShot(Math.min(motion.intro, 1), playPose()) : playing ? playPose() : idlePose(_.clock.elapsedTime)
    if (playing && state.openCastleId && motion.focus) goal = orbitPose(motion.focus.x, motion.focus.z, 0.34)

    const settled = pose.current && !motion.snapCamera && playing
    // Во время перетаскивания камера не должна отставать от руки. Сглаживание нужно на переходах между режимами.
    if (settled && (state.openCastleId || transition > 0)) {
      if (state.openCastleId) transition = 1
      else transition = Math.max(0, transition - delta / 1.1)
      pose.current = mixPose(pose.current as Pose, goal, ease(state.openCastleId ? 3.2 : 3.2 + (1 - transition) * 22))
    } else {
      pose.current = goal
    }
    motion.snapCamera = false
    applyPose(camera, pose.current)

    if (view.anchor && playing && !motion.dragging && !state.openCastleId) {
      const spot = groundUnder(camera, gl.domElement, view.anchor.sx, view.anchor.sy)
      if (spot) {
        slide(view.anchor.x - spot.x, view.anchor.z - spot.z)
        if (transition === 0) {
          pose.current = playPose()
          applyPose(camera, pose.current)
        }
      }
      if (Math.abs(view.zoom - motion.zoom) < 0.002) view.anchor = null
    }

    motion.lookX = playing ? view.x : pose.current.lx
    motion.lookZ = playing ? view.z : pose.current.lz
    motion.viewZoom = filming ? shotZoom(pose.current, SHOT_UNIT) : view.zoom
    if (playing) writeCorners(camera, gl.domElement)

    const size = LABEL_NEAR + (LABEL_FAR - LABEL_NEAR) * smoothstep(0.3, 0.95, view.zoom)
    if (Math.abs(size - labelSize.current) > 0.03) {
      labelSize.current = size
      document.documentElement.style.setProperty('--label-size', `${size.toFixed(2)}px`)
    }

    if (state.phase === 'intro') {
      // Подвисший кадр не должен съедать кусок сцены.
      motion.intro += Math.min(frameDelta, 0.1) / INTRO_SECONDS
      if (motion.intro >= 1) finishIntro()
    }
  })

  return null
}

function writeCorners(camera: unknown, element: HTMLElement) {
  const { left, right, top, bottom } = element.getBoundingClientRect()
  // У скрытого холста нет размера, и углы получились бы NaN.
  if (right <= left || bottom <= top) return
  const corners = [[left, top], [right, top], [right, bottom], [left, bottom]]
  corners.forEach(([x, y], index) => {
    const spot = groundUnder(camera, element, x, y)
    if (!spot) return
    motion.viewCorners[index * 2] = spot.x
    motion.viewCorners[index * 2 + 1] = spot.z
  })
}

let wasRiding = false
/** Идёт вступление, и общий план для него уже рассчитан. */
let filming = false
/** Масштаб, к которому камера спускается после вступления. Ноль — спуска нет. */
let landing = 0
/** Расстояние от камеры до центра кадра при масштабе 1. */
const SHOT_UNIT = DISTANCE * Math.hypot(1.02, 1.05)
/** От 1 до 0: сколько осталось от плавного возврата после закрытия окна. */
let transition = 0

function slide(dx: number, dz: number) {
  view.x = clamp(view.x + dx, -LIMIT, LIMIT)
  view.z = clamp(view.z + dz, -LIMIT, LIMIT)
}

/** Жёсткость, с которой камера держится за всадника. */
const HOLD = 5.2

/**
 * Камера на пружине. Она знает скорость всадника, поэтому на ровном ходу не отстаёт от него,
 * а на старте и остановке трогается и тормозит мягко. Нулевой шаг ставит её на место сразу.
 */
function followHero(target: { x: number; z: number }, delta: number) {
  const fresh = delta === 0 || Number.isNaN(view.heroX)
  const goX = fresh ? 0 : (target.x - view.heroX) / delta
  const goZ = fresh ? 0 : (target.z - view.heroZ) / delta
  view.heroX = target.x
  view.heroZ = target.z
  if (delta === 0) {
    view.x = target.x
    view.z = target.z
    view.speedX = 0
    view.speedZ = 0
    return
  }
  // Короткими шагами: на редких кадрах пружина не раскачивается.
  const parts = Math.ceil(delta / 0.017)
  const step = delta / parts
  for (let i = parts - 1; i >= 0; i -= 1) {
    const atX = target.x - goX * step * i
    const atZ = target.z - goZ * step * i
    view.speedX += ((atX - view.x) * HOLD * HOLD + (goX - view.speedX) * 2 * HOLD) * step
    view.speedZ += ((atZ - view.z) * HOLD * HOLD + (goZ - view.speedZ) * 2 * HOLD) * step
    view.x += view.speedX * step
    view.z += view.speedZ * step
  }
}

/** Издалека видно всё королевство, вблизи камера держится за всадника. */
function heroLook(zoom: number) {
  const close = 1 - smoothstep(0.42, 0.85, zoom)
  return {
    x: lerp(motion.x * 0.22 - 3, motion.x, close),
    z: lerp(motion.z * 0.22 + 1, motion.z, close),
  }
}

function orbitPose(x: number, z: number, zoom: number): Pose {
  const distance = DISTANCE * zoom
  const spin = Math.PI / 4 + motion.orbit
  return {
    px: x + Math.sin(spin) * distance * 1.02,
    py: distance * 1.05,
    pz: z + Math.cos(spin) * distance * 1.02,
    lx: x,
    ly: 0,
    lz: z,
  }
}

function lookAt(zoom: number): [number, number] {
  const look = heroLook(zoom)
  return [look.x, look.z]
}

function playPose(): Pose {
  return orbitPose(view.x, view.z, view.zoom)
}

/** Стартовый экран: медленный облёт королевства за карточкой. */
function idlePose(time: number): Pose {
  const angle = prefersCalm() ? 0.6 : 0.6 + time * 0.035
  return { px: Math.sin(angle) * 62, py: 44, pz: Math.cos(angle) * 62, lx: 0, ly: 0, lz: 0 }
}

function mixPose(a: Pose, b: Pose, k: number): Pose {
  return {
    px: lerp(a.px, b.px, k),
    py: lerp(a.py, b.py, k),
    pz: lerp(a.pz, b.pz, k),
    lx: lerp(a.lx, b.lx, k),
    ly: lerp(a.ly, b.ly, k),
    lz: lerp(a.lz, b.lz, k),
  }
}

function applyPose(camera: { position: Vector3; lookAt: (x: number, y: number, z: number) => void; updateMatrixWorld: () => void }, pose: Pose) {
  camera.position.set(pose.px, pose.py, pose.pz)
  camera.lookAt(pose.lx, pose.ly, pose.lz)
  camera.updateMatrixWorld()
}

const ray = new Vector3()

/** Точка на уровне земли под курсором. */
function groundUnder(camera: unknown, element: HTMLElement, clientX: number, clientY: number) {
  if (!(camera instanceof PerspectiveCamera)) return null
  const rect = element.getBoundingClientRect()
  ray.set(((clientX - rect.left) / rect.width) * 2 - 1, 1 - ((clientY - rect.top) / rect.height) * 2, 0.5)
  ray.unproject(camera).sub(camera.position)
  if (ray.y > -1e-3) return null
  const t = -camera.position.y / ray.y
  return { x: camera.position.x + ray.x * t, z: camera.position.z + ray.z * t }
}

function edgeScroll(element: HTMLElement, pointer: { clientX: number; clientY: number }, delta: number) {
  const { clientX, clientY } = pointer
  if (!Number.isFinite(clientX) || document.elementFromPoint(clientX, clientY) !== element) return
  const rect = element.getBoundingClientRect()
  const margin = 28
  const side = clientX - rect.left < margin ? -1 : rect.right - clientX < margin ? 1 : 0
  const up = clientY - rect.top < margin ? 1 : rect.bottom - clientY < margin ? -1 : 0
  if (!side && !up) return
  const spin = Math.PI / 4 + motion.orbit
  const speed = 34 * view.zoom * delta
  slide((Math.cos(spin) * side - Math.sin(spin) * up) * speed, (-Math.sin(spin) * side - Math.cos(spin) * up) * speed)
}
