import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import type { Group } from 'three'
import { lanternMaterial, windowMaterial } from '../materials.ts'
import type { InstanceItem } from './scatter.ts'
import { facetMaterial } from './shapes.ts'
import { FLOOR, glassShape, houseShape, lampShape, signShape } from './tavernShape.ts'

/** Таверна у западного перекрёстка: камень, фахверк, черепица, вывеска с кружкой и стол у входа. */
export function Tavern({ item }: { item: InstanceItem }) {
  const shapes = useMemo(() => ({ house: houseShape(), glass: glassShape(), light: lampShape(), sign: signShape() }), [])
  const sign = useRef<Group>(null)
  useFrame((state) => {
    if (sign.current) sign.current.rotation.x = Math.sin(state.clock.elapsedTime * 1.5) * 0.1
  })
  return (
    <group position={[item.x, item.y + FLOOR, item.z]} rotation={[0, item.rot, 0]}>
      <mesh geometry={shapes.house} material={facetMaterial} castShadow receiveShadow raycast={() => null} />
      <mesh geometry={shapes.glass} material={windowMaterial} raycast={() => null} />
      <mesh geometry={shapes.light} material={lanternMaterial} raycast={() => null} />
      <group ref={sign} position={[-1.02, 1.98, 1.72]}>
        <mesh geometry={shapes.sign} material={facetMaterial} castShadow raycast={() => null} />
      </group>
    </group>
  )
}
