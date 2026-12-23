import { PerspectiveCamera, Vector3 } from 'three'
import { PLACES } from '../../config/worldConfig.ts'
import { clamp, lerp, smoothstep } from '../math.ts'
import { motion } from '../motion.ts'
import { surfaceY } from '../world/height.ts'
import type { Pose } from './GameCamera.tsx'

/** Первый кадр: шлем и щит крупно, камера со стороны щита. */
const CLOSE = { distance: 5.2, angle: 2.55, lift: 0.08, lookY: 3.5 }

/**
 * Один непрерывный отъезд от рыцаря до общего вида.
 * Расстояние растёт в разы за равное время, поэтому скорость отдаления кажется постоянной.
 */
export function introShot(t: number, end: Pose): Pose {
  // Сначала облёт вплотную, потом отъезд: так камера минует рощу у перекрёстка.
  const away = smoothstep(0.13, 0.95, t)
  const endX = end.px - end.lx
  const endY = end.py - end.ly
  const endZ = end.pz - end.lz
  const endFlat = Math.hypot(endX, endZ)
  const distance = Math.exp(lerp(Math.log(CLOSE.distance), Math.log(Math.hypot(endFlat, endY)), away))
  const angle = lerp(CLOSE.angle, Math.atan2(endX, endZ), smoothstep(0, 0.6, t))
  const lift = lerp(CLOSE.lift, Math.atan2(endY, endFlat), smoothstep(0.1, 0.6, t))

  // Пока рыцарь крупный, он в центре кадра. Центр карты перехватывает взгляд уже на высоте.
  const map = smoothstep(0.45, 0.94, t)
  const lx = lerp(motion.x, end.lx, map)
  const lz = lerp(motion.z, end.lz, map)
  const ly = lerp(CLOSE.lookY, end.ly, smoothstep(0.12, 0.7, t))

  // Лёгкое дыхание камеры вблизи: без него крупный план выглядит застывшим.
  const breath = 1 - smoothstep(0.1, 0.5, t)
  const px = lx + Math.sin(angle) * Math.cos(lift) * distance + Math.sin(t * 17) * 0.05 * breath
  const pz = lz + Math.cos(angle) * Math.cos(lift) * distance + Math.cos(t * 13) * 0.05 * breath
  const py = Math.max(ly + Math.sin(lift) * distance + Math.sin(t * 21) * 0.03 * breath, surfaceY(px, pz) + 1.1)
  return { px, py, pz, lx, ly, lz }
}

const probe = new PerspectiveCamera()
const spot = new Vector3()

/** Наименьший масштаб, при котором все семь мест помещаются в кадр этого экрана. */
export function overviewZoom(camera: PerspectiveCamera, poseAt: (zoom: number) => Pose): number {
  probe.fov = camera.fov
  probe.aspect = camera.aspect
  probe.near = 1
  probe.far = 1000
  probe.updateProjectionMatrix()
  for (let zoom = 0.7; zoom < 3; zoom += 0.02) {
    const pose = poseAt(zoom)
    probe.position.set(pose.px, pose.py, pose.pz)
    probe.lookAt(pose.lx, pose.ly, pose.lz)
    probe.updateMatrixWorld()
    const fits = PLACES.every((place) =>
      [0, 9].every((y) => {
        spot.set(place.position.x, y, place.position.z).project(probe)
        return Math.abs(spot.x) < 0.92 && Math.abs(spot.y) < 0.9
      }),
    )
    if (fits) return zoom
  }
  return 3
}

/** Каким масштабом на самом деле снят кадр: по нему живут тени и облака. */
export function shotZoom(pose: Pose, unit: number): number {
  return clamp(Math.hypot(pose.px - pose.lx, pose.py - pose.ly, pose.pz - pose.lz) / unit, 0.06, 3)
}
