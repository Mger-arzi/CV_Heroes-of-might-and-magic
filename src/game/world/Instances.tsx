import { useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import { DynamicDrawUsage, InstancedBufferAttribute, Object3D, Vector3, type BufferGeometry, type InstancedMesh, type Material } from 'three'
import { eye, farEnough, inView, watchEye } from '../detail/eye.ts'
import { woven } from '../detail/woven.ts'
import type { InstanceItem } from './scatter.ts'

/** Слой мелочи: трава, цветы, колосья. Основная камера его видит, отражение в воде — нет. */
export const SMALL_LAYER = 1

const dummy = new Object3D()
/** Насколько мелкие детали различимы у подробной фигуры, в метрах. Дальше, чем это видно, хватает лёгкой. */
const CELL = 0.036
/** Тень предмета за кадром ещё может лежать в кадре: он пропадает с запасом. */
const SHADOW_REACH = 3.2

interface InstancesProps {
  items: InstanceItem[]
  geometry: BufferGeometry
  /** Та же фигура попроще: рисуется, когда разницы уже не видно. */
  light?: BufferGeometry
  material: Material
  /** Общий множитель размера модели. */
  size?: number
  /** Оттенки, которые чередуются между экземплярами. Умножаются на цвет модели. */
  tints?: [number, number, number][]
  /** Свой материал тени: нужен сквозной листве. */
  shadow?: Material
  castShadow?: boolean
  receiveShadow?: boolean
  /** Слишком мелкое, чтобы отражаться в воде. */
  small?: boolean
}

/** Одинаковые деревья и камни рисуются одним вызовом. Кто за кадром, не рисуется, кто далеко — рисуется проще. */
export function Instances({ items, geometry, light, material, size = 1, tints, shadow, castShadow = false, receiveShadow = false, small = false }: InstancesProps) {
  const near = useRef<InstancedMesh>(null)
  const far = useRef<InstancedMesh>(null)
  const shapes = useMemo(() => [woven(geometry), light && woven(light)], [geometry, light])
  useEffect(() => () => shapes.forEach((shape) => shape && shape !== geometry && shape !== light && shape.dispose()), [shapes, geometry, light])

  const placed = useMemo(() => {
    const matrices = new Float32Array(items.length * 16)
    const colors = tints && new Float32Array(items.length * 3)
    items.forEach((item, index) => {
      dummy.position.set(item.x, item.y, item.z)
      dummy.rotation.set(0, item.rot, 0)
      dummy.scale.setScalar(item.scale * size)
      dummy.updateMatrix()
      dummy.matrix.toArray(matrices, index * 16)
      if (tints) colors?.set(tints[Math.floor(Math.abs(item.x * 7.3 + item.z * 3.1)) % tints.length], index * 3)
    })
    return { matrices, colors }
  }, [items, size, tints])

  useLayoutEffect(() => {
    const levels = [near.current, far.current]
    const first = near.current
    if (!first) return
    for (const mesh of levels) {
      if (!mesh) continue
      mesh.layers.set(small ? SMALL_LAYER : 0)
      mesh.instanceMatrix.setUsage(DynamicDrawUsage)
      if (placed.colors) mesh.instanceColor = new InstancedBufferAttribute(new Float32Array(placed.colors.length), 3).setUsage(DynamicDrawUsage)
    }
    geometry.computeBoundingSphere()
    const body = geometry.boundingSphere
    const girth = body ? (body.center.length() + body.radius) * size * (castShadow ? SHADOW_REACH : 1.1) : Infinity

    let spots: Vector3[] | null = null
    let grow = 1
    let version = -1
    // Кто как рисуется: 0 — за кадром, 1 — подробно, 2 — просто.
    const picks = new Uint8Array(items.length).fill(9)
    const pack = () => {
      if (version === eye.version) return
      version = eye.version
      if (!spots) {
        first.updateWorldMatrix(true, false)
        grow = first.matrixWorld.getMaxScaleOnAxis()
        spots = items.map((item) => new Vector3(item.x, item.y, item.z).applyMatrix4(first.matrixWorld))
      }
      let changed = false
      const away = spots.map((spot, index) => {
        const distance = spot.distanceTo(eye.position)
        const pick = !inView(spot, girth * items[index].scale * grow) ? 0 : levels[1] && farEnough(distance, CELL * items[index].scale, picks[index] === 2) ? 2 : 1
        if (picks[index] !== pick) changed = true
        picks[index] = pick
        return distance
      })
      if (!changed) return
      // Ближние первыми: заслонённое ими видеокарта пропускает.
      const order = items.map((_, index) => index).sort((a, b) => away[a] - away[b])
      levels.forEach((mesh, level) => {
        if (!mesh) return
        let count = 0
        for (const index of order) {
          if (picks[index] !== level + 1) continue
          mesh.instanceMatrix.array.set(placed.matrices.subarray(index * 16, index * 16 + 16), count * 16)
          if (placed.colors) mesh.instanceColor?.array.set(placed.colors.subarray(index * 3, index * 3 + 3), count * 3)
          count += 1
        }
        mesh.count = count
        mesh.visible = count > 0
        mesh.instanceMatrix.needsUpdate = true
        if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
      })
    }
    pack()
    return watchEye(pack)
  }, [items, placed, geometry, shapes, size, castShadow, small])

  if (items.length === 0) return null

  return (
    <>
      {shapes.map(
        (shape, level) =>
          shape && (
            <instancedMesh
              key={level}
              ref={level ? far : near}
              args={[shape, material, items.length]}
              customDepthMaterial={shadow}
              frustumCulled={false}
              castShadow={castShadow}
              receiveShadow={receiveShadow}
              raycast={() => null}
            />
          ),
      )}
    </>
  )
}
