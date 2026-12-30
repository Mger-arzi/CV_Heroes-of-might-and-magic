import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { IcosahedronGeometry, MeshStandardMaterial, Object3D, type InstancedMesh } from 'three'
import { prefersCalm } from '../math.ts'
import { motion } from '../motion.ts'
import { HAUNCH } from './steering.ts'

const COUNT = 48
const LIFE = 0.75
/** Секунд между облачками, когда конь рвёт с места, тормозит или разворачивается. */
const BURST = 0.022
const dummy = new Object3D()

/** Пыль из-под копыт: небольшой запас облачков, которые переиспользуются по кругу. */
export function HoofDust() {
  const mesh = useRef<InstancedMesh>(null)
  const puffs = useRef(Array.from({ length: COUNT }, () => ({ age: LIFE, x: 0, y: 0, z: 0, size: 0, drift: 0 })))
  const cursor = useRef({ next: 0, wait: 0, burst: 0, speed: 0 })
  const [geometry, material] = useMemo(
    () => [
      new IcosahedronGeometry(1, 1),
      new MeshStandardMaterial({ color: '#d8cdb6', roughness: 1, transparent: true, opacity: 0.42, depthWrite: false }),
    ],
    [],
  )

  useFrame((_, delta) => {
    const target = mesh.current
    if (!target) return
    const state = cursor.current
    const effort = Math.min(1, Math.max(Math.abs(motion.speed - state.speed) / Math.max(delta, 0.004) / 26, motion.rear))
    state.speed = motion.speed
    const puffAt = (size: number) => {
      const puff = puffs.current[state.next]
      state.next = (state.next + 1) % COUNT
      const side = (Math.random() - 0.5) * 0.7
      puff.x = motion.x - Math.sin(motion.yaw) * HAUNCH + Math.cos(motion.yaw) * side
      puff.z = motion.z + Math.cos(motion.yaw) * HAUNCH + Math.sin(motion.yaw) * side
      puff.y = motion.y + 0.05
      puff.size = size
      puff.drift = side
      puff.age = 0
    }
    if (!prefersCalm()) {
      state.wait -= delta * motion.speed
      if (motion.speed > 3 && state.wait <= 0) {
        state.wait = 1.1
        puffAt(0.24 + Math.random() * 0.12)
      }
      state.burst = effort > 0.35 ? state.burst + Math.min(delta, 0.05) : 0
      for (; state.burst > BURST; state.burst -= BURST) puffAt((0.13 + Math.random() * 0.13) * (0.7 + effort * 0.6))
    }
    let alive = false
    puffs.current.forEach((puff, index) => {
      puff.age += delta
      const t = Math.min(1, puff.age / LIFE)
      if (t < 1) alive = true
      dummy.position.set(puff.x + puff.drift * t * 0.6, puff.y + t * 0.45, puff.z)
      dummy.scale.setScalar(t >= 1 ? 0 : puff.size * (0.6 + t * 1.6) * (1 - t * t))
      dummy.updateMatrix()
      target.setMatrixAt(index, dummy.matrix)
    })
    target.visible = alive
    target.instanceMatrix.needsUpdate = true
  })

  return <instancedMesh ref={mesh} args={[geometry, material, COUNT]} frustumCulled={false} raycast={() => null} />
}
