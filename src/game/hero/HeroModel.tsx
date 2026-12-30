import { Component, Suspense, useEffect, useMemo, useRef, type ReactNode } from 'react'
import { useFrame } from '@react-three/fiber'
import { useGLTF } from '@react-three/drei'
import type { Group, Mesh } from 'three'
import { assetFiles } from '../../config/assets.ts'
import { easeFigure } from '../detail/figure.ts'
import { clamp, lerp, smoothstep } from '../math.ts'
import { useGameStore } from '../../store/gameStore.ts'
import { introSalute } from '../intro.ts'
import { motion } from '../motion.ts'
import { surfaceY } from '../world/height.ts'
import { ProceduralHero } from './Hero.tsx'
import { HoofDust } from './HoofDust.tsx'
import { createMountedKnight } from './mountedKnight.ts'
import { CRUISE_SPEED, HAUNCH } from './steering.ts'

/** Длина полного шага в клипах коня, измерена по копытам. Темп считается из неё, чтобы ноги не скользили. */
const WALK_STRIDE = 1.2
const GALLOP_STRIDE = 2.95
/** На сколько поднимается перед коня на развороте, в радианах. */
const REAR = 0.42
/** Мельче этого детали доспеха с обычной высоты камеры не видны. */
const FAR_CELL = 0.03

if (assetFiles.horseModel) useGLTF.preload(assetFiles.horseModel)
if (assetFiles.knightModel) useGLTF.preload(assetFiles.knightModel)

export function Hero() {
  const fallback = <ProceduralHero />
  if (!assetFiles.horseModel || !assetFiles.knightModel) return fallback
  return (
    <Suspense fallback={fallback}>
      <HeroModelError fallback={fallback}>
        <MountedKnight />
        <HoofDust />
      </HeroModelError>
    </Suspense>
  )
}

function MountedKnight() {
  const horse = useGLTF(assetFiles.horseModel)
  const knight = useGLTF(assetFiles.knightModel)
  const hero = useMemo(() => createMountedKnight(horse, knight), [horse, knight])
  const root = useRef<Group>(null)
  const ring = useRef<Mesh>(null)
  const pose = useRef({ walk: 0, gallop: 0, phase: 0, pitch: 0, roll: 0, bank: 0, wind: 0, speed: 0, lean: 0, rear: 0, surge: 0, surgeSpeed: 0, look: 0 })

  useEffect(() => easeFigure(hero.group, FAR_CELL), [hero])

  useFrame((state, frameDelta) => {
    const group = root.current
    if (!group) return
    const delta = Math.min(frameDelta, 0.05)
    const now = pose.current
    const scale = assetFiles.heroScale
    const ease = (rate: number) => 1 - Math.exp(-rate * delta)

    now.rear += (motion.rear - now.rear) * ease(motion.rear > now.rear ? 18 : 11)
    now.look += (motion.look - now.look) * ease(9)

    // На развороте на месте конь переступает ногами.
    const pace = Math.max(motion.speed, Math.abs(motion.turn) * 0.75)
    const gallop = smoothstep(2.8, 5.4, motion.speed)
    const walk = smoothstep(0.05, 0.8, pace) * (1 - gallop) * (1 - now.rear)
    now.walk += (walk - now.walk) * ease(12)
    now.gallop += (gallop - now.gallop) * ease(12)
    const steps = (pace * delta) / (lerp(WALK_STRIDE, GALLOP_STRIDE, now.gallop) * scale)
    now.phase = (now.phase + (motion.reverse ? -steps : steps) + 1) % 1

    const reach = 0.95 * scale
    const forwardX = Math.sin(motion.yaw)
    const forwardZ = -Math.cos(motion.yaw)
    const rise =
      surfaceY(motion.x + forwardX * reach, motion.z + forwardZ * reach) -
      surfaceY(motion.x - forwardX * reach, motion.z - forwardZ * reach)
    const tilt =
      surfaceY(motion.x - forwardZ * 0.4, motion.z + forwardX * 0.4) -
      surfaceY(motion.x + forwardZ * 0.4, motion.z - forwardX * 0.4)
    now.pitch += (clamp(Math.atan2(rise, reach * 2), -0.4, 0.4) - now.pitch) * ease(11)
    now.roll += (clamp(Math.atan2(tilt, 0.8) * 0.4, -0.14, 0.14) - now.roll) * ease(9)
    now.bank += (clamp(motion.turn * motion.speed * 0.0095, -0.28, 0.28) - now.bank) * ease(8)

    const change = delta > 0 ? clamp((motion.speed - now.speed) / delta, -40, 40) : 0
    now.speed = motion.speed
    // На рывке и на торможении конь садится на задние ноги, потом пружинит обратно.
    const surge = change > 0 ? change * 0.003 : change * -0.0052
    now.surgeSpeed += ((surge - now.surge) * 210 - now.surgeSpeed * 15) * delta
    now.surge += now.surgeSpeed * delta
    const drive = motion.speed / CRUISE_SPEED
    now.wind += (drive - now.wind) * ease(5)
    const lift = now.rear * REAR + now.surge
    now.lean += (drive * 0.2 + clamp(change * 0.01, -0.2, 0.16) + now.rear * 0.34 - now.pitch * 0.5 - now.lean) * ease(9)

    // Перед поднимается вокруг задних копыт, поэтому они остаются на земле.
    const back = HAUNCH * (Math.cos(lift) - 1)
    group.position.set(motion.x + forwardX * back, motion.y - 0.06 + HAUNCH * Math.sin(lift), motion.z + forwardZ * back)
    group.rotation.set(-now.pitch - lift, Math.PI - motion.yaw, now.roll + now.bank, 'YXZ')
    hero.update({
      walk: now.walk,
      gallop: now.gallop,
      phase: now.phase,
      delta,
      time: state.clock.elapsedTime,
      wind: now.wind,
      lean: now.lean,
      bank: now.bank * 0.5,
      rear: now.rear,
      look: now.look,
      salute: useGameStore.getState().phase === 'intro' ? introSalute() : 0,
    })
    if (ring.current) {
      // Игровой круг на крупном плане лишний. Он лежит на земле, даже когда конь встаёт на задние ноги.
      ring.current.visible = useGameStore.getState().phase === 'playing'
      ring.current.position.set(motion.x, motion.y + 0.06, motion.z)
      ring.current.rotation.set(-now.pitch - Math.PI / 2, Math.PI - motion.yaw, 0, 'YXZ')
    }
  })

  return (
    <group>
      <mesh ref={ring} scale={assetFiles.heroScale} raycast={() => null}>
        <ringGeometry args={[1.42, 1.58, 40]} />
        <meshBasicMaterial color="#ffe7a3" transparent opacity={0.6} depthWrite={false} polygonOffset polygonOffsetFactor={-30} polygonOffsetUnits={-60} />
      </mesh>
      <group ref={root} scale={assetFiles.heroScale}>
        <primitive object={hero.group} />
      </group>
    </group>
  )
}

class HeroModelError extends Component<{ children: ReactNode; fallback: ReactNode }, { failed: boolean }> {
  state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  componentDidCatch(error: Error) {
    console.warn('[hero] Не удалось загрузить модель, используется встроенная.', error.message)
  }

  render() {
    if (this.state.failed) return this.props.fallback
    return this.props.children
  }
}
