import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { Object3D, type BufferGeometry, type InstancedMesh } from 'three'
import { crowdGeometry, folkMaterial, folkShadow } from './folk.ts'

export interface Pose {
  x: number
  y: number
  z: number
  yaw: number
  scale: number
  /** Фаза шага в радианах, размах от 0 до 1, наклон головы. */
  phase: number
  stride: number
  bow: number
}

const dummy = new Object3D()

/** Фигуры одного вида. `move` меняет позы на месте, вызывается каждый кадр. */
export function Crowd({ shape, poses, move }: { shape: BufferGeometry; poses: Pose[]; move: (pose: Pose, index: number, delta: number, time: number) => void }) {
  const ref = useRef<InstancedMesh>(null)
  const { geometry, gait } = useMemo(() => crowdGeometry(shape, poses.length), [shape, poses])
  useEffect(() => () => geometry.dispose(), [geometry])
  useFrame(({ clock }, frame) => {
    const mesh = ref.current
    if (!mesh) return
    const delta = Math.min(frame, 0.1)
    poses.forEach((pose, index) => {
      move(pose, index, delta, clock.elapsedTime)
      dummy.position.set(pose.x, pose.y, pose.z)
      dummy.rotation.y = pose.yaw
      dummy.scale.setScalar(pose.scale)
      dummy.updateMatrix()
      mesh.setMatrixAt(index, dummy.matrix)
      gait.setXYZ(index, pose.phase, pose.stride, pose.bow)
    })
    mesh.instanceMatrix.needsUpdate = true
    gait.needsUpdate = true
  })
  return <instancedMesh ref={ref} args={[geometry, folkMaterial, poses.length]} customDepthMaterial={folkShadow} frustumCulled={false} castShadow receiveShadow raycast={() => null} />
}
