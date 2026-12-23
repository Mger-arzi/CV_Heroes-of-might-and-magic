import { useEffect, useMemo } from 'react'
import { useFrame } from '@react-three/fiber'
import { AdditiveBlending, BufferGeometry, DoubleSide, Float32BufferAttribute, InstancedBufferAttribute, InstancedBufferGeometry, ShaderMaterial } from 'three'
import { HALF, LANDMARKS } from '../../config/worldConfig.ts'
import { LIGHT_GLSL, lightUniforms } from '../lighting/sceneLight.ts'
import { mulberry32 } from '../math.ts'
import { surfaceY } from './height.ts'
import { roadLanterns } from './lanterns.ts'
import { getNature } from './scatter.ts'

/** Ореолы фонарей, живой огонь костра и солнечные лучи между деревьями. */
export function Glow() {
  return (
    <group>
      <Halos />
      <Campfire />
      <Shafts />
    </group>
  )
}

const pixels = { value: 900 }

function Halos() {
  const { geometry, material } = useMemo(() => {
    const positions = roadLanterns().flatMap((item) => [item.x + Math.sin(item.rot) * 0.33, item.y + 1.33, item.z + Math.cos(item.rot) * 0.33])
    const points = new BufferGeometry()
    points.setAttribute('position', new Float32BufferAttribute(positions, 3))
    const shader = new ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
      uniforms: { ...lightUniforms, uPixels: pixels },
      vertexShader: `
        uniform float uPixels;
        uniform float uTime;
        varying float vFlicker;
        void main() {
          vFlicker = 0.88 + 0.12 * sin(uTime * 7.0 + position.x * 9.0) * sin(uTime * 4.3 + position.z * 5.0);
          vec4 view = viewMatrix * vec4(position, 1.0);
          view.z += 0.4;
          gl_PointSize = 2.7 * uPixels / -view.z;
          gl_Position = projectionMatrix * view;
        }`,
      fragmentShader: `
        uniform float uNight;
        varying float vFlicker;
        void main() {
          float glow = max(0.0, 1.0 - length(gl_PointCoord - 0.5) * 2.0);
          glow = glow * glow * 0.3 + pow(glow, 7.0) * 1.3;
          gl_FragColor = vec4(vec3(1.0, 0.56, 0.2) * glow * vFlicker * uNight, 1.0);
        }`,
    })
    return { geometry: points, material: shader }
  }, [])
  useFrame(({ gl }) => {
    pixels.value = gl.domElement.height * 1.74
    material.visible = lightUniforms.uNight.value > 0.02
  })
  useDispose(geometry, material)
  return <points geometry={geometry} material={material} frustumCulled={false} raycast={() => null} />
}

/** Языки пламени и искры над костром. */
function Campfire() {
  const { geometry, material } = useMemo(() => {
    const camp = LANDMARKS.find((item) => item.kind === 'camp')
    const rand = mulberry32(14)
    const positions: number[] = []
    const seeds: number[] = []
    if (camp) {
      const yaw = Math.atan2(-camp.x, 8 - camp.z)
      for (let i = 0; i < 64; i += 1) {
        const angle = rand() * Math.PI * 2
        const reach = Math.sqrt(rand()) * 0.2
        positions.push(camp.x + Math.sin(yaw) * 0.2 + Math.cos(angle) * reach, surfaceY(camp.x, camp.z) + 0.15, camp.z + Math.cos(yaw) * 0.2 + Math.sin(angle) * reach)
        // Каждая четвёртая точка — искра: мельче, живёт дольше и улетает выше.
        seeds.push(rand(), rand(), i % 4 === 0 ? 1 : 0)
      }
    }
    const points = new BufferGeometry()
    points.setAttribute('position', new Float32BufferAttribute(positions, 3))
    points.setAttribute('seed', new Float32BufferAttribute(seeds, 3))
    const shader = new ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
      uniforms: { ...lightUniforms, uPixels: pixels },
      vertexShader: `
        attribute vec3 seed;
        uniform float uTime;
        uniform float uPixels;
        varying vec3 vFire;
        void main() {
          float life = fract(uTime * mix(1.3, 0.42, seed.z) + seed.x);
          vec3 p = position;
          p.y += life * mix(0.95, 2.9, seed.z) * (0.6 + seed.y * 0.6);
          p.xz += sin(uTime * vec2(5.0, 4.1) + seed.xy * 30.0) * mix(0.05, 0.35, seed.z) * life;
          p.xz = mix(p.xz, position.xz * 0.35 + p.xz * 0.65, life * (1.0 - seed.z));
          vFire = mix(vec3(1.0, 0.72, 0.26), vec3(1.0, 0.2, 0.04), life) * (1.0 - life) * mix(0.75, 2.6, seed.z);
          vec4 view = viewMatrix * vec4(p, 1.0);
          gl_PointSize = max(1.5, mix(0.52 * (1.0 - life * 0.75), 0.07, seed.z) * uPixels / -view.z);
          gl_Position = projectionMatrix * view;
        }`,
      fragmentShader: `
        varying vec3 vFire;
        void main() {
          float glow = max(0.0, 1.0 - length(gl_PointCoord - 0.5) * 2.0);
          gl_FragColor = vec4(vFire * glow * glow, 1.0);
        }`,
    })
    return { geometry: points, material: shader }
  }, [])
  useDispose(geometry, material)
  return <points geometry={geometry} material={material} frustumCulled={false} raycast={() => null} />
}

/** Лучи стоят вдоль света у опушек и поворачиваются к камере вокруг своей оси. */
function Shafts() {
  const { geometry, material } = useMemo(() => {
    const rand = mulberry32(52)
    const nature = getNature()
    const homes: number[] = []
    const seeds: number[] = []
    const groves = [...nature.oaks, ...nature.pines].filter((tree) => Math.max(Math.abs(tree.x), Math.abs(tree.z)) < HALF && rand() < 0.3)
    for (const tree of groves) {
      homes.push(tree.x + (rand() - 0.5) * 3, tree.y, tree.z + (rand() - 0.5) * 3)
      seeds.push(0.35 + rand() * 0.75, rand())
    }
    const quads = new InstancedBufferGeometry()
    quads.setAttribute('position', new Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3))
    quads.setIndex([0, 1, 2, 0, 2, 3])
    quads.setAttribute('home', new InstancedBufferAttribute(new Float32Array(homes), 3))
    quads.setAttribute('seed', new InstancedBufferAttribute(new Float32Array(seeds), 2))
    quads.instanceCount = groves.length
    const shader = new ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: DoubleSide,
      blending: AdditiveBlending,
      uniforms: lightUniforms,
      vertexShader: `
        attribute vec3 home;
        attribute vec2 seed;
        uniform vec3 uSunDir;
        uniform float uTime;
        varying vec2 vPlace;
        varying float vPower;
        void main() {
          vec3 axis = normalize(uSunDir + vec3(0.0, 0.25, 0.0));
          vec3 middle = home + axis * 4.0;
          vec3 side = normalize(cross(axis, cameraPosition - middle));
          vec3 p = home + axis * position.y * 9.0 + side * position.x * seed.x;
          vPlace = position.xy;
          vPower = 0.55 + 0.45 * sin(uTime * 0.35 + seed.y * 40.0);
          // Вплотную к камере луч превратился бы в пелену на весь экран.
          vPower *= smoothstep(6.0, 16.0, distance(cameraPosition, middle));
          gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
        }`,
      fragmentShader: `
        ${LIGHT_GLSL}
        uniform float uRays;
        varying vec2 vPlace;
        varying float vPower;
        void main() {
          float edge = 1.0 - vPlace.x * vPlace.x;
          float fade = smoothstep(0.0, 0.25, vPlace.y) * smoothstep(1.0, 0.45, vPlace.y);
          gl_FragColor = vec4(uSunColor * edge * edge * fade * vPower * uRays, 1.0);
        }`,
    })
    return { geometry: quads, material: shader }
  }, [])
  useFrame(() => {
    material.visible = lightUniforms.uRays.value > 0.01
  })
  useDispose(geometry, material)
  return <mesh geometry={geometry} material={material} frustumCulled={false} raycast={() => null} />
}

function useDispose(geometry: BufferGeometry, material: ShaderMaterial) {
  useEffect(
    () => () => {
      geometry.dispose()
      material.dispose()
    },
    [geometry, material],
  )
}
