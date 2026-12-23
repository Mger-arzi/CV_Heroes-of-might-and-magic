import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { IcosahedronGeometry, MeshStandardMaterial, Object3D, type InstancedMesh } from 'three'
import { prefersCalm } from '../math.ts'
import { motion } from '../motion.ts'

const COUNT = 26
const LIFE = 0.75
const dummy = new Object3D()

/** Пыль из-под копыт: небольшой запас облачков, которые переиспользуются по кругу. */
export function HoofDust() {
  const mesh = useRef<InstancedMesh>(null)
  const puffs = useRef(Array.from({ length: COUNT }, () => ({ age: LIFE, x: 0, y: 0, z: 0, size: 0, drift: 0 })))
  const cursor = useRef({ next: 0, wait: 0 })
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
    state.wait -= delta * motion.speed
    if (motion.speed > 3 && state.wait <= 0 && !prefersCalm()) {
      state.wait = 1.1
      const puff = puffs.current[state.next]
      state.next = (state.next + 1) % COUNT
      const side = (Math.random() - 0.5) * 0.7
      puff.x = motion.x - Math.sin(motion.yaw) * 0.9 + Math.cos(motion.yaw) * side
      puff.z = motion.z + Math.cos(motion.yaw) * 0.9 + Math.sin(motion.yaw) * side
      puff.y = motion.y + 0.05
      puff.size = 0.14 + Math.random() * 0.12 + motion.speed * 0.012
      puff.drift = side
      puff.age = 0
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
