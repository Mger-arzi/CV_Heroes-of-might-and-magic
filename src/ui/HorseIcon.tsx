import { Suspense, useLayoutEffect, useMemo } from 'react'
import { Canvas, useThree } from '@react-three/fiber'
import { useGLTF } from '@react-three/drei'
import { assetFiles } from '../config/assets.ts'
import { createMountedKnight } from '../game/hero/mountedKnight.ts'

/** Портрет героя. Рисуется один раз, а не каждый кадр: второй холст иначе заметно ест видеокарту. */
export function HorseIcon() {
  if (!assetFiles.horseModel || !assetFiles.knightModel) return <span className="portrait">♞</span>
  return (
    <span className="portrait" aria-hidden="true">
      <Canvas frameloop="demand" dpr={2} camera={{ fov: 24, near: 0.1, far: 40 }} gl={{ alpha: true, antialias: true }}>
        <hemisphereLight args={['#fff3d6', '#4a3a28', 1.5]} />
        <directionalLight position={[3, 4, 3]} intensity={2.6} />
        <Suspense fallback={null}>
          <Portrait />
        </Suspense>
      </Canvas>
    </span>
  )
}

function Portrait() {
  const horse = useGLTF(assetFiles.horseModel)
  const knight = useGLTF(assetFiles.knightModel)
  const hero = useMemo(() => createMountedKnight(horse, knight), [horse, knight])
  const camera = useThree((state) => state.camera)
  const invalidate = useThree((state) => state.invalidate)

  useLayoutEffect(() => {
    camera.position.set(4.1, 2.9, 5)
    camera.lookAt(0.05, 2.02, 0.35)
    invalidate()
  }, [camera, hero, invalidate])

  return <primitive object={hero.group} />
}
