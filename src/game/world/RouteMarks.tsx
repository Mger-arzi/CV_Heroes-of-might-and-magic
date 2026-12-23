import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { Color, DoubleSide, Float32BufferAttribute, MeshBasicMaterial, Object3D, Shape, ShapeGeometry, type InstancedMesh } from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { useGameStore } from '../../store/gameStore.ts'
import { once } from '../math.ts'
import { motion } from '../motion.ts'
import { surfaceY } from './height.ts'
import { pennantMaterial, pennantShape } from '../castles/pennants.ts'
import { facetMaterial, goalPoleShape } from './shapes.ts'

const STEP = 1.5
const LIMIT = 160

/** Стрелка лежит на земле остриём вдоль +Z. Тёмный кант нужен, чтобы её было видно на светлой мостовой. */
function chevron(size: number, lift: number, hex: string) {
  const shape = new Shape()
  shape.moveTo(0, 0.42 * size)
  shape.lineTo(0.36 * size, -0.3 * size)
  shape.lineTo(0, -0.12 * size)
  shape.lineTo(-0.36 * size, -0.3 * size)
  const geometry = new ShapeGeometry(shape).rotateX(Math.PI / 2).translate(0, lift, 0)
  const color = new Color(hex)
  const count = geometry.getAttribute('position').count
  geometry.setAttribute('color', new Float32BufferAttribute(Array.from({ length: count }, () => color.toArray()).flat(), 3))
  return geometry
}

const arrow = mergeGeometries([chevron(1.4, 0, '#3b1708'), chevron(1, 0.02, '#ffb52e')])
const arrowMaterial = new MeshBasicMaterial({ vertexColors: true, side: DoubleSide })
const mark = new Object3D()
const goalFlag = once(() => ({ pole: goalPoleShape(), cloth: pennantShape([{ x: 0, y: 1.68, z: 0 }]), fabric: pennantMaterial('#c22f33') }))

/** Маршрут стрелками по дороге. Пройденные стрелки исчезают, на цели стоит флаг. */
export function RouteMarks() {
  const path = useGameStore((state) => state.path)
  const goal = useGameStore((state) => state.destination)
  const ref = useRef<InstancedMesh>(null)
  const spots = useMemo(() => {
    const items: { x: number; z: number; yaw: number }[] = []
    let left = STEP
    for (let i = 1; i < path.length; i += 1) {
      const a = path[i - 1]
      const b = path[i]
      const length = Math.hypot(b.x - a.x, b.z - a.z)
      if (length === 0) continue
      for (; left <= length && items.length < LIMIT; left += STEP) {
        const t = left / length
        items.push({ x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t, yaw: Math.atan2(b.x - a.x, b.z - a.z) })
      }
      left -= length
    }
    return items
  }, [path])
  const passed = useRef({ spots, count: 0 })

  useFrame(() => {
    const mesh = ref.current
    if (!mesh) return
    if (passed.current.spots !== spots) passed.current = { spots, count: 0 }
    const state = passed.current
    while (state.count < spots.length && Math.hypot(spots[state.count].x - motion.x, spots[state.count].z - motion.z) < 1.7) state.count += 1
    let shown = 0
    for (let i = state.count; i < spots.length; i += 1) {
      const spot = spots[i]
      mark.position.set(spot.x, surfaceY(spot.x, spot.z) + 0.09, spot.z)
      mark.rotation.y = spot.yaw
      mark.updateMatrix()
      mesh.setMatrixAt(shown, mark.matrix)
      shown += 1
    }
    mesh.count = shown
    mesh.visible = shown > 0
    mesh.instanceMatrix.needsUpdate = true
  })

  return (
    <group>
      <instancedMesh ref={ref} args={[arrow, arrowMaterial, LIMIT]} frustumCulled={false} raycast={() => null} />
      {goal && (
        <group position={[goal.x, surfaceY(goal.x, goal.z), goal.z]}>
          <mesh geometry={goalFlag().pole} material={facetMaterial} castShadow raycast={() => null} />
          <mesh geometry={goalFlag().cloth} material={goalFlag().fabric} rotation={[0, -Math.PI / 4, 0]} castShadow raycast={() => null} />
        </group>
      )}
    </group>
  )
}
