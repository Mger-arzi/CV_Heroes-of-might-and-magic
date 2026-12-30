import { useEffect, useMemo, useRef, useState } from 'react'
import { useFrame } from '@react-three/fiber'
import { Object3D, Vector3, type BufferGeometry, type InstancedMesh } from 'three'
import { coarse } from '../detail/coarse.ts'
import { eye, farEnough, inView, watchEye } from '../detail/eye.ts'
import { later } from '../detail/later.ts'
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
const spot = new Vector3()
/** Ближе этого фигура рисуется самой подробной. */
const NEAR = 17
/** Ячейка упрощения для дальнего плана в метрах. */
const CELL = 0.034
/** Рост с запасом на тень за кадром. */
const ROOM = 5

interface CrowdProps {
  shape: BufferGeometry
  /** Подробная фигура для крупного плана. Собирается по очереди, пока открыт стартовый экран. */
  close?: () => BufferGeometry
  poses: Pose[]
  /** Меняет позы на месте, вызывается каждый кадр. */
  move: (pose: Pose, index: number, delta: number, time: number) => void
}

/** Фигуры одного вида. Каждая рисуется в одной из трёх подробностей, смотря как далеко камера. За кадром — ни в какой. */
export function Crowd({ shape, close, poses, move }: CrowdProps) {
  const [fine, setFine] = useState<BufferGeometry | null>(null)
  const [rough, setRough] = useState<BufferGeometry | null>(null)
  const middle = useLevel(shape, poses.length)
  const near = useLevel(fine, poses.length)
  const far = useLevel(rough, poses.length)

  useEffect(() => later(() => setRough(coarse(shape, CELL))), [shape])
  useEffect(() => (close ? later(() => setFine(close())) : undefined), [close])

  useFrame(({ clock }, frame) => {
    const delta = Math.min(frame, 0.1)
    poses.forEach((pose, index) => move(pose, index, delta, clock.elapsedTime))
  })

  useEffect(() => {
    const levels = [middle, near, far]
    return watchEye(() => {
      const holder = middle.ref.current?.parent
      if (!holder) return
      for (const { ref } of levels) if (ref.current) ref.current.count = 0
      for (const pose of poses) {
        dummy.position.set(pose.x, pose.y, pose.z)
        // Лодочник стоит в лодке: его место считается вместе с ней.
        const distance = spot.copy(dummy.position).applyMatrix4(holder.matrixWorld).distanceTo(eye.position)
        if (!inView(spot, ROOM)) continue
        dummy.rotation.y = pose.yaw
        dummy.scale.setScalar(pose.scale)
        dummy.updateMatrix()
        const level = near.ref.current && distance < NEAR ? near : far.ref.current && farEnough(distance, CELL * pose.scale, false) ? far : middle
        const mesh = level.ref.current
        if (!mesh || !level.shape) continue
        mesh.setMatrixAt(mesh.count, dummy.matrix)
        level.shape.gait.setXYZ(mesh.count, pose.phase, pose.stride, pose.bow)
        mesh.count += 1
      }
      for (const { ref, shape: body } of levels) {
        if (!ref.current || !body) continue
        ref.current.visible = ref.current.count > 0
        ref.current.instanceMatrix.needsUpdate = true
        body.gait.needsUpdate = true
      }
    })
  }, [poses, middle, near, far])

  return (
    <>
      {[middle, near, far].map(({ ref, shape: body }, i) => body && <instancedMesh key={i} ref={ref} args={[body.geometry, folkMaterial, poses.length]} customDepthMaterial={folkShadow} frustumCulled={false} castShadow receiveShadow raycast={() => null} />)}
    </>
  )
}

function useLevel(source: BufferGeometry | null, count: number) {
  const ref = useRef<InstancedMesh>(null)
  const shape = useMemo(() => source && crowdGeometry(source, count), [source, count])
  useEffect(() => () => shape?.geometry.dispose(), [shape])
  return useMemo(() => ({ ref, shape }), [shape])
}
