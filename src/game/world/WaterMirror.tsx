import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { HalfFloatType, PerspectiveCamera, Plane, Vector3, Vector4, WebGLRenderTarget } from 'three'
import { graphicsLevel, useGameStore } from '../../store/gameStore.ts'
import { mirrorUniforms } from '../lighting/sceneLight.ts'
import { waterMaterial } from './groundMaterials.ts'
import { WATER_LEVEL } from './height.ts'

/** Отражение рисуется после движения фигур и камеры, но до основного кадра (у него порядок 1), иначе оно отставало бы на шаг. */
const AFTER_MOVES = 0.5

/** Настоящее отражение берегов, моста и неба: сцена ещё раз рисуется камерой из-под воды. */
export function WaterMirror() {
  const level = useGameStore(graphicsLevel)
  return level === 'ultra' ? <Mirror /> : null
}

const forward = new Vector3()
const plane = new Plane()
const clip = new Vector4()
const corner = new Vector4()

function Mirror() {
  const target = useMemo(() => new WebGLRenderTarget(960, 540, { type: HalfFloatType }), [])
  const eye = useMemo(() => new PerspectiveCamera(), [])
  const frame = useRef(0)

  useEffect(() => {
    mirrorUniforms.uMirror.value = target.texture
    return () => {
      mirrorUniforms.uMirrorOn.value = 0
      mirrorUniforms.uMirror.value = null
      target.dispose()
    }
  }, [target])

  useFrame(({ gl, scene, camera }) => {
    frame.current += 1
    if (frame.current % 2 || !(camera instanceof PerspectiveCamera)) return
    camera.updateMatrixWorld()
    camera.getWorldDirection(forward)
    eye.position.set(camera.position.x, 2 * WATER_LEVEL - camera.position.y, camera.position.z)
    eye.up.set(0, 1, 0).applyQuaternion(camera.quaternion)
    eye.up.y *= -1
    eye.lookAt(eye.position.x + forward.x, eye.position.y - forward.y, eye.position.z + forward.z)
    eye.projectionMatrix.copy(camera.projectionMatrix)
    eye.updateMatrixWorld()

    mirrorUniforms.uMirrorMatrix.value
      .set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1)
      .multiply(eye.projectionMatrix)
      .multiply(eye.matrixWorldInverse)

    // Ближняя плоскость ложится на воду: дно и всё, что под водой, в отражение не попадает.
    plane.set(forward.set(0, 1, 0), -WATER_LEVEL + 0.04).applyMatrix4(eye.matrixWorldInverse)
    clip.set(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant)
    const lens = eye.projectionMatrix.elements
    corner.set((Math.sign(clip.x) + lens[8]) / lens[0], (Math.sign(clip.y) + lens[9]) / lens[5], -1, (1 + lens[10]) / lens[14])
    clip.multiplyScalar(2 / clip.dot(corner))
    lens[2] = clip.x
    lens[6] = clip.y
    lens[10] = clip.z + 1
    lens[14] = clip.w
    eye.projectionMatrixInverse.copy(eye.projectionMatrix).invert()

    const before = gl.getRenderTarget()
    waterMaterial.visible = false
    gl.setRenderTarget(target)
    gl.clear()
    gl.render(scene, eye)
    gl.setRenderTarget(before)
    waterMaterial.visible = true
    mirrorUniforms.uMirrorOn.value = 1
  }, AFTER_MOVES)

  return null
}
