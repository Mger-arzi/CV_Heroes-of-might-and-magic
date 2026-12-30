import { Vector3, type BufferGeometry, type Mesh, type Object3D } from 'three'
import { coarse } from './coarse.ts'
import { eye, farEnough, watchEye } from './eye.ts'
import { later } from './later.ts'

const copies = new WeakMap<BufferGeometry, BufferGeometry>()
const spot = new Vector3()

/**
 * Издалека фигура из многих частей носит упрощённые копии жёстких деталей, вблизи — настоящие.
 * Подходят только детали с пометкой `userData.rigid`: ткань и ремни меняют форму каждый кадр, их трогать нельзя.
 */
export function easeFigure(figure: Object3D, cell: number) {
  const parts: { mesh: Mesh; full: BufferGeometry; plain: BufferGeometry }[] = []
  figure.updateWorldMatrix(true, true)
  figure.traverse((node) => {
    const mesh = node as Mesh
    if (!mesh.isMesh || !mesh.geometry.userData.rigid || 'isSkinnedMesh' in mesh || 'isInstancedMesh' in mesh) return
    parts.push({ mesh, full: mesh.geometry, plain: mesh.geometry })
  })
  const cancel = parts.map((part) =>
    later(() => {
      const known = copies.get(part.full) ?? coarse(part.full, cell / part.mesh.matrixWorld.getMaxScaleOnAxis())
      copies.set(part.full, known)
      part.plain = known
    }),
  )
  let far = false
  const unwatch = watchEye(() => {
    far = farEnough(spot.setFromMatrixPosition(figure.matrixWorld).distanceTo(eye.position), cell, far)
    for (const { mesh, full, plain } of parts) mesh.geometry = far ? plain : full
  })
  return () => {
    unwatch()
    cancel.forEach((stop) => stop())
    for (const { mesh, full } of parts) mesh.geometry = full
  }
}
