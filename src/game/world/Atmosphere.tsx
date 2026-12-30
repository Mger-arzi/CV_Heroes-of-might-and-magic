import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import {
  AdditiveBlending,
  BoxGeometry,
  BufferGeometry,
  Color,
  Float32BufferAttribute,
  Object3D,
  ShaderMaterial,
  Vector2,
  type InstancedMesh,
} from 'three'
import { HALF, HOUSES, LANDMARKS } from '../../config/worldConfig.ts'
import { mulberry32, smoothstep } from '../math.ts'
import { motion, visual } from '../motion.ts'
import { CLOUD_HALF, cloudMaterial } from './cloudVolume.ts'
import { surfaceY } from './height.ts'
import { TAVERN_CHIMNEY } from './tavernShape.ts'
import { villageHouses } from './villageShapes.ts'

/** Дым, пыльца, светлячки и облака. Всё считает видеокарта по общему времени. */
export function Atmosphere() {
  return (
    <group>
      <Smoke />
      <Motes />
      <Clouds />
    </group>
  )
}

const softDot = `
  float edge = length(gl_PointCoord - 0.5) * 2.0;
  if (edge > 1.0) discard;
`

function Smoke() {
  const { geometry, material } = useMemo(() => {
    const rand = mulberry32(5)
    const sources: [number, number, number, number][] = [
      ...HOUSES.filter((house) => house.kind === 'tavern').map((house) => ({ x: house.x, z: house.z, yaw: Math.atan2(house.face.x - house.x, house.face.z - house.z), chimney: TAVERN_CHIMNEY })),
      ...villageHouses().map(({ item, chimney }) => ({ x: item.x, z: item.z, yaw: item.rot, chimney })),
    ].map((house): [number, number, number, number] => {
      const { yaw } = house
      const [side, top, front] = house.chimney
      const x = house.x + Math.cos(yaw) * side + Math.sin(yaw) * front
      const z = house.z - Math.sin(yaw) * side + Math.cos(yaw) * front
      return [x, surfaceY(house.x, house.z) + top, z, 0.7]
    })
    const camp = LANDMARKS.find((item) => item.kind === 'camp')
    if (camp) sources.push([camp.x, surfaceY(camp.x, camp.z) + 0.8, camp.z, 1])
    const positions: number[] = []
    const seeds: number[] = []
    for (const [x, y, z, power] of sources) {
      const start = rand()
      for (let i = 0; i < 9; i += 1) {
        positions.push(x, y, z)
        seeds.push((i / 9 + start) % 1, rand(), power)
      }
    }
    const points = new BufferGeometry()
    points.setAttribute('position', new Float32BufferAttribute(positions, 3))
    points.setAttribute('seed', new Float32BufferAttribute(seeds, 3))
    const shader = new ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { uTime: visual.time, uColor: { value: new Color('#e6e1d8') }, uPixels: { value: 900 } },
      vertexShader: `
        attribute vec3 seed;
        uniform float uTime;
        uniform float uPixels;
        varying float vFade;
        void main() {
          float life = fract(uTime * 0.11 + seed.x);
          vec3 p = position;
          p.y += life * 3.4 * seed.z;
          p.x += life * life * 1.8 + sin(life * 6.0 + seed.y * 6.28) * 0.12;
          p.z += life * life * 0.7;
          vFade = smoothstep(0.0, 0.12, life) * (1.0 - life) * 0.42;
          vec4 view = viewMatrix * vec4(p, 1.0);
          gl_PointSize = (0.35 + life * 1.5) * seed.z * uPixels / -view.z;
          gl_Position = projectionMatrix * view;
        }`,
      fragmentShader: `
        uniform vec3 uColor;
        varying float vFade;
        void main() {
          ${softDot}
          gl_FragColor = vec4(uColor, vFade * (1.0 - edge * edge));
        }`,
    })
    return { geometry: points, material: shader }
  }, [])
  useFrame(({ gl }) => {
    material.uniforms.uPixels.value = gl.domElement.height * 1.74
    material.uniforms.uColor.value.setRGB(0.8, 0.78, 0.74).multiplyScalar(1 - visual.night * 0.8)
  })
  useEffect(
    () => () => {
      geometry.dispose()
      material.dispose()
    },
    [geometry, material],
  )
  return <points geometry={geometry} material={material} frustumCulled={false} raycast={() => null} />
}

const BOX = 46

/** Днём — пыльца в солнечном воздухе, ночью — светлячки. Облако точек едет вместе с камерой. */
function Motes() {
  const { geometry, material } = useMemo(() => {
    const rand = mulberry32(9)
    const positions: number[] = []
    const seeds: number[] = []
    for (let i = 0; i < 150; i += 1) {
      positions.push(rand() * BOX, 0.5 + rand() * 4.5, rand() * BOX)
      seeds.push(rand())
    }
    const points = new BufferGeometry()
    points.setAttribute('position', new Float32BufferAttribute(positions, 3))
    points.setAttribute('seed', new Float32BufferAttribute(seeds, 1))
    const shader = new ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
      uniforms: { uTime: visual.time, uCenter: { value: new Vector2() }, uNight: { value: 0 }, uPixels: { value: 900 } },
      vertexShader: `
        attribute float seed;
        uniform float uTime;
        uniform vec2 uCenter;
        uniform float uPixels;
        varying float vShine;
        void main() {
          vec3 p = position;
          p.xz += vec2(uTime * 0.35, uTime * 0.2) + sin(uTime * vec2(0.5, 0.4) + seed * 40.0) * 0.7;
          p.xz = mod(p.xz - uCenter, ${BOX.toFixed(1)}) - ${(BOX / 2).toFixed(1)} + uCenter;
          p.y += sin(uTime * 0.7 + seed * 30.0) * 0.5;
          vShine = 0.5 + 0.5 * sin(uTime * (1.2 + seed) + seed * 50.0);
          vec4 view = viewMatrix * vec4(p, 1.0);
          gl_PointSize = max(1.5, 0.11 * uPixels / -view.z);
          gl_Position = projectionMatrix * view;
        }`,
      fragmentShader: `
        uniform float uNight;
        varying float vShine;
        void main() {
          ${softDot}
          vec3 color = mix(vec3(1.0, 0.95, 0.78) * 0.4, vec3(0.9, 1.0, 0.35) * 1.6, uNight);
          gl_FragColor = vec4(color, vShine * (1.0 - edge) * 0.7);
        }`,
    })
    return { geometry: points, material: shader }
  }, [])
  useFrame(({ gl }) => {
    material.uniforms.uCenter.value.set(motion.lookX, motion.lookZ)
    material.uniforms.uNight.value = visual.night
    material.uniforms.uPixels.value = gl.domElement.height * 1.74
  })
  useEffect(
    () => () => {
      geometry.dispose()
      material.dispose()
    },
    [geometry, material],
  )
  return <points geometry={geometry} material={material} frustumCulled={false} raycast={() => null} />
}

const CLOUDS = 11
const SPAN = HALF + 62
const cloud = new Object3D()

/** Облака плывут над окраинами и тают, когда камера опускается, чтобы не закрывать дорогу. */
function Clouds() {
  const geometry = useMemo(() => new BoxGeometry(CLOUD_HALF.x * 2, CLOUD_HALF.y * 2, CLOUD_HALF.z * 2), [])
  const ref = useRef<InstancedMesh>(null)
  const material = useMemo(() => cloudMaterial(), [])
  const seeds = useMemo(() => {
    const rand = mulberry32(31)
    return Array.from({ length: CLOUDS }, (_, i) => ({
      x: rand() * SPAN * 2,
      z: (i % 2 ? 1 : -1) * (HALF + 6 + rand() * 34),
      y: 15 + rand() * 7,
      size: 3 + rand() * 2.6,
      turn: rand() * 6,
      speed: 0.35 + rand() * 0.35,
    }))
  }, [])
  useFrame(() => {
    const mesh = ref.current
    if (!mesh) return
    const shown = smoothstep(0.5, 0.8, motion.viewZoom)
    mesh.visible = shown > 0.01
    if (!mesh.visible) return
    material.uniforms.uShown.value = 0.92 * shown
    seeds.forEach((item, index) => {
      const x = ((item.x + visual.time.value * item.speed) % (SPAN * 2)) - SPAN
      const edge = Math.max(0.001, smoothstep(0, 22, SPAN - Math.abs(x)))
      cloud.position.set(x, item.y, item.z)
      cloud.rotation.y = item.turn
      cloud.scale.set(item.size * edge, item.size * edge * 0.72, item.size * edge)
      cloud.updateMatrix()
      mesh.setMatrixAt(index, cloud.matrix)
    })
    mesh.instanceMatrix.needsUpdate = true
  })
  useEffect(
    () => () => {
      geometry.dispose()
      material.dispose()
    },
    [geometry, material],
  )
  return <instancedMesh ref={ref} args={[geometry, material, CLOUDS]} frustumCulled={false} raycast={() => null} />
}
