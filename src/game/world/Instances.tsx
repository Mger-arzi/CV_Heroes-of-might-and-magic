import { useLayoutEffect, useRef } from 'react'
import { Color, Object3D, type BufferGeometry, type InstancedMesh, type Material } from 'three'
import type { InstanceItem } from './scatter.ts'

const dummy = new Object3D()
const shade = new Color()

/** Одинаковые деревья и камни рисуются одним вызовом, а не отдельным объектом. */
export function Instances({
  items,
  geometry,
  material,
  size = 1,
  tints,
  castShadow = false,
  receiveShadow = false,
}: {
  items: InstanceItem[]
  geometry: BufferGeometry
  material: Material
  /** Общий множитель размера модели. */
  size?: number
  /** Оттенки, которые чередуются между экземплярами. Умножаются на цвет модели. */
  tints?: [number, number, number][]
  castShadow?: boolean
  receiveShadow?: boolean
}) {
  const ref = useRef<InstancedMesh>(null)

  useLayoutEffect(() => {
    const mesh = ref.current
    if (!mesh) return
    items.forEach((item, index) => {
      dummy.position.set(item.x, item.y, item.z)
      dummy.rotation.set(0, item.rot, 0)
      dummy.scale.setScalar(item.scale * size)
      dummy.updateMatrix()
      mesh.setMatrixAt(index, dummy.matrix)
      if (tints) mesh.setColorAt(index, shade.setRGB(...tints[Math.floor(Math.abs(item.x * 7.3 + item.z * 3.1)) % tints.length]))
    })
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
    mesh.computeBoundingSphere()
    mesh.instanceMatrix.needsUpdate = true
  }, [items, size, tints])

  if (items.length === 0) return null

  return (
    <instancedMesh
      ref={ref}
      args={[geometry, material, items.length]}
      castShadow={castShadow}
      receiveShadow={receiveShadow}
      raycast={() => null}
    />
  )
}
