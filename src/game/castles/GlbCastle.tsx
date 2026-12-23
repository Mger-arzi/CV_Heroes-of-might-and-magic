import { useMemo } from 'react'
import { useGLTF } from '@react-three/drei'
import { CylinderGeometry, DoubleSide, MeshLambertMaterial, PlaneGeometry, SphereGeometry } from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import type { CastleStyle } from '../../types/game.ts'
import { mat } from '../materials.ts'
import { visual } from '../motion.ts'
import { useKit } from '../world/kit.ts'
import { prepareBuilding } from './building.ts'
import { Windows } from './Windows.tsx'

const WIDTH = 11

/** Своя модель и свой геральдический цвет у каждого замка. */
const CASTLES: Record<CastleStyle, { file: string; accent: string }> = {
  azure: { file: '/models/castles/castle-stone.glb', accent: '#2c5fa3' },
  timber: { file: '/models/castles/castle-wood.glb', accent: '#3c7a3f' },
  sand: { file: '/models/castles/castle-fortress.glb', accent: '#c08a2b' },
  river: { file: '/models/castles/castle-wood.glb', accent: '#2f7f86' },
  fortress: { file: '/models/castles/castle-fortress.glb', accent: '#7a3b74' },
  mage: { file: '/models/castles/castle-stone.glb', accent: '#6a4aa3' },
  ivory: { file: '/models/castles/castle-gate.glb', accent: '#a3282f' },
}

for (const style of ['azure', 'timber', 'sand', 'ivory'] as const) useGLTF.preload(CASTLES[style].file)

export function GlbCastle({ style, width = WIDTH }: { style: CastleStyle; width?: number }) {
  const { file, accent } = CASTLES[style]
  const { scene } = useGLTF(file)
  const castle = useMemo(() => prepareBuilding(scene, width, true, accent), [scene, width, accent])
  return (
    <group>
      <primitive object={castle.model} />
      <Windows items={castle.windows} />
      <Banner x={-2.1} z={castle.depth / 2 + 0.7} color={accent} />
      <Banner x={2.1} z={castle.depth / 2 + 0.7} color={accent} />
      {style === 'ivory' && <Courtyard />}
    </group>
  )
}

/** Городок внутри стен замка-крепости с пустым двором. */
function Courtyard() {
  const kit = useKit()
  const houses = [
    { name: 'building_home_B_red', x: 0.4, z: -2.1, turn: 0, size: 2.5 },
    { name: 'building_home_A_red', x: -2.5, z: -0.3, turn: Math.PI / 2, size: 2.1 },
    { name: 'building_home_A_red', x: 2.7, z: -0.1, turn: -Math.PI / 2, size: 2 },
  ]
  return (
    <group>
      {houses.map((house) => (
        <mesh
          key={house.x}
          geometry={kit.geometry(house.name)}
          material={kit.material}
          position={[house.x, 0, house.z]}
          rotation={[0, house.turn, 0]}
          scale={house.size}
          castShadow
          receiveShadow
        />
      ))}
    </group>
  )
}

const clothShape = (() => {
  const cloth = new PlaneGeometry(0.78, 1.7, 4, 6)
  const position = cloth.getAttribute('position')
  // Нижний край с вырезом «ласточкин хвост».
  for (let i = 0; i < position.count; i += 1) {
    if (position.getY(i) < -0.8) position.setY(i, -0.85 + (0.39 - Math.abs(position.getX(i))) * 0.75)
  }
  cloth.translate(0, 2.3, 0.07)
  cloth.computeVertexNormals()
  return cloth
})()

const poleShape = mergeGeometries([
  new CylinderGeometry(0.05, 0.065, 3.4, 6).translate(0, 1.7, 0),
  new CylinderGeometry(0.03, 0.03, 0.95, 5).rotateZ(Math.PI / 2).translate(0, 3.15, 0.05),
])
const knobShape = new SphereGeometry(0.1, 8, 6).translate(0, 3.47, 0)
const poleMaterial = mat('#4d3826', 0.9, 0)
const goldMaterial = mat('#e2b04a', 0.26, 0.9)

const clothMaterials = new Map<string, MeshLambertMaterial>()

/** Полотнище с золотой каймой и крестом. Волна идёт сверху вниз, у перекладины ткань закреплена. */
function clothMaterial(color: string): MeshLambertMaterial {
  const saved = clothMaterials.get(color)
  if (saved) return saved
  const material = new MeshLambertMaterial({ color, side: DoubleSide })
  material.customProgramCacheKey = () => 'castle-banner'
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = visual.time
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uTime;\nvarying vec2 vCloth;')
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vCloth = vec2(position.x, position.y - 2.3);
        float loose = (3.15 - position.y) / 1.7;
        transformed.z += (sin(uTime * 2.1 + position.y * 2.6 + modelMatrix[3].x) * 0.12 + 0.07) * loose;`,
      )
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vCloth;')
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        float trim = step(0.32, abs(vCloth.x)) + step(0.78, vCloth.y);
        float cross = step(abs(vCloth.x), 0.045) * step(abs(vCloth.y - 0.2), 0.34) + step(abs(vCloth.y - 0.28), 0.045) * step(abs(vCloth.x), 0.2);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.72, 0.42, 0.06), min(trim + cross, 1.0));`,
      )
  }
  clothMaterials.set(color, material)
  return material
}

function Banner({ x, z, color }: { x: number; z: number; color: string }) {
  return (
    <group position={[x, 0, z]}>
      <mesh geometry={poleShape} material={poleMaterial} castShadow />
      <mesh geometry={knobShape} material={goldMaterial} />
      <mesh geometry={clothShape} material={clothMaterial(color)} castShadow />
    </group>
  )
}
