import { Component, Suspense, useMemo, useRef, type ReactNode } from 'react'
import { useFrame } from '@react-three/fiber'
import { useGLTF } from '@react-three/drei'
import type { Group, Mesh } from 'three'
import { assetFiles } from '../../config/assets.ts'
import { clamp, lerp, smoothstep } from '../math.ts'
import { useGameStore } from '../../store/gameStore.ts'
import { introSalute } from '../intro.ts'
import { motion } from '../motion.ts'
import { surfaceY } from '../world/height.ts'
import { ProceduralHero } from './Hero.tsx'
import { HoofDust } from './HoofDust.tsx'
import { createMountedKnight } from './mountedKnight.ts'
import { CRUISE_SPEED } from './steering.ts'

/** Длина полного шага в клипах коня, измерена по копытам. Темп считается из неё, чтобы ноги не скользили. */
const WALK_STRIDE = 1.35
const GALLOP_STRIDE = 2.5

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
  const pose = useRef({ walk: 0, gallop: 0, phase: 0, pitch: 0, roll: 0, bank: 0, wind: 0, speed: 0, lean: 0 })

  useFrame((state, frameDelta) => {
    const group = root.current
    if (!group) return
    const delta = Math.min(frameDelta, 0.05)
    const now = pose.current
    const scale = assetFiles.heroScale
    const ease = (rate: number) => 1 - Math.exp(-rate * delta)

    // На развороте на месте конь переступает ногами.
    const pace = Math.max(motion.speed, Math.abs(motion.turn) * 0.75)
    const gallop = smoothstep(2.8, 5.4, pace)
    const walk = smoothstep(0.05, 0.8, pace) * (1 - gallop)
    now.walk += (walk - now.walk) * ease(9)
    now.gallop += (gallop - now.gallop) * ease(9)
    now.phase = (now.phase + (pace * delta) / (lerp(WALK_STRIDE, GALLOP_STRIDE, now.gallop) * scale)) % 1

    const reach = 0.95 * scale
    const forwardX = Math.sin(motion.yaw)
    const forwardZ = -Math.cos(motion.yaw)
    const rise =
      surfaceY(motion.x + forwardX * reach, motion.z + forwardZ * reach) -
      surfaceY(motion.x - forwardX * reach, motion.z - forwardZ * reach)
    const tilt =
      surfaceY(motion.x - forwardZ * 0.4, motion.z + forwardX * 0.4) -
      surfaceY(motion.x + forwardZ * 0.4, motion.z - forwardX * 0.4)
    now.pitch += (clamp(Math.atan2(rise, reach * 2), -0.4, 0.4) - now.pitch) * ease(8)
    now.roll += (clamp(Math.atan2(tilt, 0.8) * 0.4, -0.14, 0.14) - now.roll) * ease(8)
    now.bank += (clamp(motion.turn * motion.speed * 0.02, -0.17, 0.17) - now.bank) * ease(6)

    const change = delta > 0 ? (motion.speed - now.speed) / delta : 0
    now.speed = motion.speed
    const drive = motion.speed / CRUISE_SPEED
    now.wind += (drive - now.wind) * ease(3)
    now.lean += (drive * 0.2 + clamp(change * 0.018, -0.12, 0.1) - now.pitch * 0.5 - now.lean) * ease(6)

    group.position.set(motion.x, motion.y - 0.06, motion.z)
    group.rotation.set(-now.pitch, Math.PI - motion.yaw, now.roll + now.bank, 'YXZ')
    hero.update({
      walk: now.walk,
      gallop: now.gallop,
      phase: now.phase,
      delta,
      time: state.clock.elapsedTime,
      wind: now.wind,
      lean: now.lean,
      bank: now.bank * 0.5,
      salute: useGameStore.getState().phase === 'intro' ? introSalute() : 0,
    })
    // Игровой круг под конём на крупном плане лишний.
    if (ring.current) ring.current.visible = useGameStore.getState().phase === 'playing'
  })

  return (
    <group ref={root} scale={assetFiles.heroScale}>
      <mesh ref={ring} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.1, 0]} raycast={() => null}>
        <ringGeometry args={[1.42, 1.58, 40]} />
        <meshBasicMaterial color="#ffe7a3" transparent opacity={0.6} depthWrite={false} polygonOffset polygonOffsetFactor={-30} polygonOffsetUnits={-60} />
      </mesh>
      <primitive object={hero.group} />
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
