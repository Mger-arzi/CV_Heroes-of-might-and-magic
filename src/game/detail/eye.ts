import { Frustum, Matrix4, PerspectiveCamera, Sphere, Vector3, type Camera } from 'three'
import type { GraphicsLevel } from '../../types/game.ts'

/** На сколько пикселей экрана лёгкая фигура может отличаться от подробной. */
const ERROR: Record<GraphicsLevel, number> = { ultra: 1, high: 1.3, medium: 1.7, low: 2.6 }

const frustum = new Frustum()
const matrix = new Matrix4()
const seen = new Matrix4()
const sphere = new Sphere()

/** Откуда сейчас смотрит камера. Меняется раз в кадр, после движения камеры. */
export const eye = {
  position: new Vector3(),
  /** Допустимое отличие в метрах на расстоянии одного метра. */
  grain: 0,
  /** Растёт, когда камера сдвинулась или сменилось качество. Пока камера стоит, пересчитывать нечего. */
  version: 0,
}

const watchers = new Set<() => void>()

/** Вызывает функцию каждый кадр после движения камеры. Возвращает отписку. */
export function watchEye(watcher: () => void) {
  watchers.add(watcher)
  return () => {
    watchers.delete(watcher)
  }
}

export function lookFrom(camera: Camera, height: number, level: GraphicsLevel) {
  camera.updateMatrixWorld()
  matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
  const angle = camera instanceof PerspectiveCamera ? camera.fov : 32
  const grain = ((2 * Math.tan((angle * Math.PI) / 360)) / Math.max(1, height)) * ERROR[level]
  if (grain !== eye.grain || !matrix.equals(seen)) {
    seen.copy(matrix)
    frustum.setFromProjectionMatrix(matrix)
    eye.position.setFromMatrixPosition(camera.matrixWorld)
    eye.grain = grain
    eye.version += 1
  }
  for (const watcher of watchers) watcher()
}

/** Попадает ли шар в кадр. */
export function inView(spot: Vector3, radius: number): boolean {
  sphere.center.copy(spot)
  sphere.radius = radius
  return frustum.intersectsSphere(sphere)
}

/** Хватит ли на таком расстоянии фигуры с деталями не мельче `cell`. Запас не даёт ей мигать на границе. */
export const farEnough = (distance: number, cell: number, already: boolean) => cell < distance * eye.grain * (already ? 1.08 : 0.94)
