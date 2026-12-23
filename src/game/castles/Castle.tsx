import { useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { MeshBasicMaterial, type Mesh } from 'three'
import { CASTLES, INTERACT_RADIUS } from '../../config/worldConfig.ts'
import type { CastleConfig } from '../../types/game.ts'
import { visitPlace } from '../commands.ts'
import { motion } from '../motion.ts'
import { useGameStore } from '../../store/gameStore.ts'
import { surfaceY } from '../world/height.ts'
import { MapLabel } from '../../ui/MapLabel.tsx'
import { BuiltCastle } from './BuiltCastle.tsx'
import { BUILT } from './builtCastles.ts'

const BASE_WIDTH = 11
const LABEL_Y = 8.2

export function Castles() {
  return (
    <group>
      {CASTLES.map((castle) => (
        <Castle key={castle.id} castle={castle} />
      ))}
    </group>
  )
}

function Castle({ castle }: { castle: CastleConfig }) {
  const hover = useRef(false)
  const ring = useRef<Mesh>(null)
  const gl = useThree((state) => state.gl)
  const ringMaterial = useMemo(
    () => new MeshBasicMaterial({ color: '#f0d48a', transparent: true, opacity: 0, depthWrite: false }),
    [],
  )
  const yaw = Math.atan2(castle.approach.x - castle.position.x, castle.approach.z - castle.position.z)
  const y = surfaceY(castle.position.x, castle.position.z)
  const fit = (castle.size ?? BASE_WIDTH) / BASE_WIDTH
  const built = BUILT[castle.style]

  useFrame((state) => {
    const distance = Math.hypot(motion.x - castle.approach.x, motion.z - castle.approach.z)
    const isNear = distance <= INTERACT_RADIUS
    const visible = isNear || hover.current
    if (ring.current) {
      ring.current.material = ringMaterial
      ringMaterial.opacity = visible ? 0.55 + Math.sin(state.clock.elapsedTime * 3) * 0.2 : 0
    }
  })

  return (
    <group>
      <group
        position={[castle.position.x, y, castle.position.z]}
        rotation={[0, yaw, 0]}
        onClick={(event) => {
          event.stopPropagation()
          if (motion.suppressClick) {
            motion.suppressClick = false
            return
          }
          visitPlace(castle)
        }}
        onPointerOver={(event) => {
          event.stopPropagation()
          hover.current = true
          gl.domElement.style.cursor = 'pointer'
          useGameStore.getState().setHoveredCastle(castle.id)
        }}
        onPointerOut={() => {
          hover.current = false
          gl.domElement.style.cursor = 'auto'
          if (useGameStore.getState().hoveredCastleId === castle.id) {
            useGameStore.getState().setHoveredCastle(null)
          }
        }}
      >
        <BuiltCastle config={built} />
        <mesh position={[0, 5.5 * fit, 0]}>
          <cylinderGeometry args={[5.4 * fit, 5.4 * fit, 12 * fit, 8]} />
          <meshBasicMaterial transparent opacity={0} depthWrite={false} />
        </mesh>
        <MapLabel place={castle} height={built.label ?? LABEL_Y * fit} />
      </group>
      <mesh
        ref={ring}
        position={[castle.approach.x, surfaceY(castle.approach.x, castle.approach.z) + 0.12, castle.approach.z]}
        rotation={[-Math.PI / 2, 0, 0]}
        material={ringMaterial}
        raycast={() => null}
      >
        <ringGeometry args={[1.7, 2.15, 28]} />
      </mesh>
    </group>
  )
}
