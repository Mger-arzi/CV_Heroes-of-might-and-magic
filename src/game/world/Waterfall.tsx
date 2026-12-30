import { useEffect, useMemo } from 'react'
import { useFrame } from '@react-three/fiber'
import { BufferGeometry, CircleGeometry, DoubleSide, Float32BufferAttribute, ShaderMaterial } from 'three'
import { WATERFALL } from '../../config/worldConfig.ts'
import { lightUniforms } from '../lighting/sceneLight.ts'
import { mulberry32, once } from '../math.ts'
import { WATER_LEVEL } from './height.ts'
import { crag, heap } from './rockShapes.ts'
import { stoneMaterial } from './stoneMaterial.ts'

/** Путь воды сверху вниз: назад от озера, высота, полуширина. */
const PATH: [number, number, number][] = [
  [-4.6, 5.7, 0.4], [-3.4, 5.15, 0.46], [-2.5, 4.85, 0.52], [-2.0, 4.75, 0.56], [-1.72, 4.45, 0.58], [-1.58, 3.7, 0.62], [-1.5, 2.9, 0.68], [-1.42, 2.42, 0.76],
  [-1.1, 2.3, 0.86], [-0.6, 2.26, 0.9], [-0.3, 2.12, 0.92], [-0.12, 1.6, 0.96], [-0.03, 0.8, 1.02], [0.04, -0.12, 1.1],
]

/** Скалы вокруг струи: верхний порог, нижний порог и берега по бокам. */
const cliffShape = once((): BufferGeometry =>
  heap([
    crag(701, { size: [1.3, 2.9, 1.5], at: [0, 1.95, -3.35], corners: 18, taper: 0.12, moss: 0.2 }),
    crag(702, { size: [1.5, 1.25, 0.95], at: [0, 0.9, -1.35], corners: 18, taper: 0.08, moss: 0.3 }),
    crag(703, { size: [0.95, 2.9, 1.15], at: [-1.55, 2.3, -2.5], lean: [0, 0.06, 0.4], corners: 18, taper: 0.4, moss: 0.4 }),
    crag(704, { size: [0.95, 2.7, 1.1], at: [1.6, 2.1, -2.6], lean: [0, -0.08, 1.1], corners: 18, taper: 0.42, moss: 0.4 }),
    crag(705, { size: [0.8, 1.6, 0.8], at: [-1.75, 0.9, -0.85], lean: [0.05, 0.1, 0.8], taper: 0.35, moss: 0.6 }),
    crag(706, { size: [0.8, 1.45, 0.85], at: [1.8, 0.8, -0.95], lean: [0.05, -0.1, 2.1], taper: 0.35, moss: 0.6 }),
    crag(707, { size: [0.6, 0.6, 0.55], at: [-1.75, 0.05, 0.35], taper: 0.3, moss: 0.7 }),
    crag(708, { size: [0.55, 0.5, 0.5], at: [1.75, 0, 0.4], taper: 0.3, moss: 0.7 }),
    crag(709, { size: [1.5, 2.6, 1.3], at: [-2.6, 1.6, -3.6], lean: [0, 0.1, 2.4], corners: 18, taper: 0.5, moss: 0.4 }),
    crag(710, { size: [1.4, 2.3, 1.3], at: [2.7, 1.4, -3.7], lean: [0, -0.1, 0.9], corners: 18, taper: 0.5, moss: 0.4 }),
    crag(711, { size: [0.3, 0.26, 0.28], at: [-0.75, 0.0, 0.7], moss: 0 }),
    crag(712, { size: [0.24, 0.22, 0.26], at: [0.85, -0.02, 0.85], moss: 0 }),
  ]),
)

const LIGHT = `
  uniform vec3 uSunColor;
  uniform vec3 uHorizon;
  vec3 lit(vec3 color) { return color * (uSunColor * 0.62 + uHorizon * 0.34 + 0.02); }
`
const FINISH = `
  #include <tonemapping_fragment>
  #include <colorspace_fragment>`

/** Лента воды. uv.x поперёк от −1 до 1, uv.y — пройденный путь, uv2 — насколько круто падает. */
function sheetShape(): BufferGeometry {
  const positions: number[] = []
  const flows: number[] = []
  const index: number[] = []
  let way = 0
  PATH.forEach(([z, y, half], i) => {
    const [pz, py] = PATH[Math.max(0, i - 1)]
    const step = Math.hypot(z - pz, y - py)
    way += step
    const steep = step ? Math.abs(y - py) / step : 0
    for (let k = 0; k <= 6; k += 1) {
      const across = k / 3 - 1
      // Середина струи чуть выпуклая.
      const bulge = (1 - across * across) * 0.12
      positions.push(across * half, y + bulge * (1 - steep), z + bulge * steep)
      flows.push(across, way, steep)
      if (i && k) {
        const at = i * 7 + k
        index.push(at - 8, at - 1, at - 7, at - 7, at - 1, at)
      }
    }
  })
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3))
  geometry.setAttribute('flow', new Float32BufferAttribute(flows, 3))
  geometry.setIndex(index)
  return geometry
}

/** Водопад с горы в озеро: две ступени, пена и водяная пыль. */
export function Waterfall() {
  const { sheet, sheetMaterial, foam, foamMaterial, spray, sprayMaterial } = useMemo(() => {
    const uniforms = { ...lightUniforms, uPixels: { value: 900 } }
    const water = new ShaderMaterial({
      side: DoubleSide,
      transparent: true,
      uniforms,
      vertexShader: `
        attribute vec3 flow;
        varying vec3 vFlow;
        void main() {
          vFlow = flow;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }`,
      fragmentShader: `
        uniform float uTime;
        varying vec3 vFlow;
        ${LIGHT}
        float hash(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }
        float noise(vec2 p) {
          vec2 i = floor(p), f = fract(p);
          f = f * f * (3.0 - 2.0 * f);
          return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
        }
        void main() {
          float fall = smoothstep(0.35, 0.9, vFlow.z);
          float run = vFlow.y - uTime * mix(0.9, 2.6, fall);
          float strands = noise(vec2(vFlow.x * 7.0, run * 1.1)) * 0.6 + noise(vec2(vFlow.x * 15.0 + 4.0, run * 2.2)) * 0.4;
          float white = mix(smoothstep(0.62, 0.85, strands) * 0.7, smoothstep(0.28, 0.72, strands), fall);
          // Пена на обеих ступенях, где струя разбивается.
          white = max(white, smoothstep(0.55, 0.0, abs(vFlow.y - 6.2)) * 0.8);
          vec3 color = mix(vec3(0.16, 0.42, 0.58), vec3(0.93, 0.98, 1.0), white);
          float rim = abs(vFlow.x) + (noise(vec2(vFlow.x * 3.0, run * 1.6)) - 0.5) * 0.36;
          gl_FragColor = vec4(lit(color), (1.0 - smoothstep(0.8, 1.0, rim)) * mix(0.9, 0.96, white));
          ${FINISH}
        }`,
    })
    const ripples = new ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms,
      vertexShader: `
        varying vec2 vSpot;
        void main() {
          vSpot = position.xz;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }`,
      fragmentShader: `
        uniform float uTime;
        varying vec2 vSpot;
        ${LIGHT}
        void main() {
          float far = length(vSpot * vec2(0.8, 1.0));
          float wobble = sin(atan(vSpot.y, vSpot.x) * 9.0 + uTime) * 0.08;
          float rings = smoothstep(0.35, 1.0, sin((far + wobble) * 9.0 - uTime * 3.6));
          float fade = 1.0 - smoothstep(0.5, 2.3, far + wobble);
          float alpha = max(1.0 - smoothstep(0.35, 0.95, far + wobble * 2.0), rings * 0.55) * fade;
          gl_FragColor = vec4(lit(vec3(0.95, 0.99, 1.0)), alpha * 0.85);
          ${FINISH}
        }`,
    })
    const rand = mulberry32(72)
    const drops = Array.from({ length: 70 }, (_, i) => (i % 4 ? [(rand() - 0.5) * 2, -0.05, 0.1 + rand() * 0.3] : [(rand() - 0.5) * 1.4, 2.35, -1.25 + rand() * 0.2]))
    const points = new BufferGeometry()
    points.setAttribute('position', new Float32BufferAttribute(drops.flat(), 3))
    points.setAttribute('seed', new Float32BufferAttribute(drops.flatMap(() => [rand(), rand()]), 2))
    const mist = new ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms,
      vertexShader: `
        attribute vec2 seed;
        uniform float uTime;
        uniform float uPixels;
        varying float vLife;
        void main() {
          vLife = fract(uTime * (0.45 + seed.x * 0.3) + seed.y);
          vec3 p = position;
          p.x += (seed.x - 0.5) * 1.3 * vLife;
          p.z += seed.y * 0.9 * vLife;
          p.y += (1.7 * vLife - 1.6 * vLife * vLife) * (0.5 + seed.y * 0.7);
          vec4 view = modelViewMatrix * vec4(p, 1.0);
          gl_PointSize = max(1.5, (0.18 + vLife * 0.5) * uPixels / -view.z);
          gl_Position = projectionMatrix * view;
        }`,
      fragmentShader: `
        varying float vLife;
        ${LIGHT}
        void main() {
          float soft = max(0.0, 1.0 - length(gl_PointCoord - 0.5) * 2.0);
          gl_FragColor = vec4(lit(vec3(0.95, 0.99, 1.0)), soft * soft * 0.42 * (1.0 - vLife));
          ${FINISH}
        }`,
    })
    return { sheet: sheetShape(), sheetMaterial: water, foam: new CircleGeometry(2.6, 28).rotateX(-Math.PI / 2), foamMaterial: ripples, spray: points, sprayMaterial: mist }
  }, [])

  useFrame(({ gl }) => {
    sprayMaterial.uniforms.uPixels.value = gl.domElement.height * 1.74
  })
  useEffect(() => () => [sheet, sheetMaterial, foam, foamMaterial, spray, sprayMaterial].forEach((item) => item.dispose()), [sheet, sheetMaterial, foam, foamMaterial, spray, sprayMaterial])

  return (
    <group position={[WATERFALL.x, WATER_LEVEL, WATERFALL.z]} rotation={[0, WATERFALL.turn, 0]}>
      <mesh geometry={cliffShape()} material={stoneMaterial} castShadow receiveShadow raycast={() => null} />
      <mesh geometry={sheet} material={sheetMaterial} raycast={() => null} />
      <mesh geometry={foam} material={foamMaterial} position={[0, 0.03, 0.25]} renderOrder={1} raycast={() => null} />
      <points geometry={spray} material={sprayMaterial} renderOrder={2} raycast={() => null} />
    </group>
  )
}
