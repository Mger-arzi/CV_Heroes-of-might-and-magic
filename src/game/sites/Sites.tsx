import { useState } from 'react'
import { useThree } from '@react-three/fiber'
import { SITES, type SiteConfig } from '../../config/worldConfig.ts'
import { BuiltPlan } from '../castles/BuiltCastle.tsx'
import { visitPlace } from '../commands.ts'
import { motion } from '../motion.ts'
import { MapLabel } from '../../ui/MapLabel.tsx'
import { surfaceY } from '../world/height.ts'
import { BUILT_SITES } from './builtSites.ts'

export function Sites() {
  return (
    <group>
      {SITES.map((site) => (
        <Site key={site.id} site={site} />
      ))}
    </group>
  )
}

function Site({ site }: { site: SiteConfig }) {
  const built = BUILT_SITES[site.section]
  const y = surfaceY(site.position.x, site.position.z)
  const yaw = Math.atan2(site.approach.x - site.position.x, site.approach.z - site.position.z)
  const [hover, setHover] = useState(false)
  const gl = useThree((state) => state.gl)

  return (
    <group
      position={[site.position.x, y, site.position.z]}
      rotation={[0, yaw, 0]}
      onClick={(event) => {
        event.stopPropagation()
        if (motion.suppressClick) {
          motion.suppressClick = false
          return
        }
        visitPlace(site)
      }}
      onPointerOver={(event) => {
        event.stopPropagation()
        setHover(true)
        gl.domElement.style.cursor = 'pointer'
      }}
      onPointerOut={() => {
        setHover(false)
        gl.domElement.style.cursor = 'auto'
      }}
    >
      <BuiltPlan plan={built.plan()} accent={built.accent} />
      <mesh position={[0, site.size * 0.45, 0]}>
        <cylinderGeometry args={[site.size * 0.42, site.size * 0.48, site.size, 12]} />
        <meshBasicMaterial transparent opacity={0} depthWrite={false} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.16, 0]} visible={hover} raycast={() => null}>
        <ringGeometry args={[site.size * 0.5, site.size * 0.53, 48]} />
        <meshBasicMaterial color="#f0d48a" transparent opacity={0.8} depthWrite={false} />
      </mesh>
      <MapLabel place={site} height={site.size + 0.7} />
    </group>
  )
}
