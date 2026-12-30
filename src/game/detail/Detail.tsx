import { useFrame } from '@react-three/fiber'
import { graphicsLevel, useGameStore } from '../../store/gameStore.ts'
import { lookFrom } from './eye.ts'

/** Раз в кадр решает, что рисовать подробно, что легко, а что не рисовать вовсе. Стоит в сцене сразу после камеры. */
export function Detail() {
  useFrame(({ gl, camera }) => lookFrom(camera, gl.domElement.height, graphicsLevel(useGameStore.getState())))
  return null
}
