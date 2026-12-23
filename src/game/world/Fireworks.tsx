import { useEffect, useMemo } from 'react'
import { useFrame } from '@react-three/fiber'
import { AdditiveBlending, BufferAttribute, BufferGeometry, Color, ShaderMaterial } from 'three'
import { useGameStore } from '../../store/gameStore.ts'
import { mulberry32, prefersCalm } from '../math.ts'

const BURSTS = 16
const SPARKS = 240
const PERIOD = 6.4
const COLORS = ['#ffd36b', '#ff7a5c', '#7fc4ff', '#9dff9a', '#ffb3e6']

/** Салют в финале. Все вспышки — один объект, движение искр считает видеокарта. */
export function Fireworks() {
  const finale = useGameStore((state) => state.finale)
  if (!finale || prefersCalm()) return null
  return <Salute />
}

function Salute() {
  const { geometry, material } = useMemo(() => build(), [])
  useFrame(({ gl }, delta) => {
    material.uniforms.uTime.value += Math.min(delta, 0.1)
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

function build() {
  const rand = mulberry32(77)
  const count = BURSTS * SPARKS
  const position = new Float32Array(count * 3)
  const push = new Float32Array(count * 3)
  const color = new Float32Array(count * 3)
  const delay = new Float32Array(count)
  const tint = new Color()
  for (let burst = 0; burst < BURSTS; burst += 1) {
    const origin = [(rand() - 0.5) * 62, 13 + rand() * 9, (rand() - 0.5) * 62]
    const power = 5.5 + rand() * 3.5
    const start = (burst / BURSTS) * PERIOD
    tint.set(COLORS[burst % COLORS.length])
    for (let spark = 0; spark < SPARKS; spark += 1) {
      const index = burst * SPARKS + spark
      const lift = rand() * 2 - 1
      const angle = rand() * Math.PI * 2
      const flat = Math.sqrt(1 - lift * lift)
      const reach = power * (0.45 + Math.sqrt(rand()) * 0.55)
      position.set(origin, index * 3)
      push.set([Math.cos(angle) * flat * reach, lift * reach, Math.sin(angle) * flat * reach], index * 3)
      color.set([tint.r, tint.g, tint.b], index * 3)
      delay[index] = start
    }
  }
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new BufferAttribute(position, 3))
  geometry.setAttribute('push', new BufferAttribute(push, 3))
  geometry.setAttribute('tint', new BufferAttribute(color, 3))
  geometry.setAttribute('delay', new BufferAttribute(delay, 1))
  const material = new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
    uniforms: { uTime: { value: 0 }, uPixels: { value: 900 } },
    vertexShader: `
      attribute vec3 push;
      attribute vec3 tint;
      attribute float delay;
      uniform float uTime;
      uniform float uPixels;
      varying vec3 vTint;
      varying float vLife;
      void main() {
        float since = uTime - delay;
        float age = since < 0.0 ? 9.0 : mod(since, ${PERIOD.toFixed(1)});
        vLife = 1.0 - smoothstep(0.7, 2.3, age);
        vTint = mix(vec3(1.0), tint, smoothstep(0.0, 0.25, age));
        vec3 p = position + push * (1.0 - exp(-age * 2.6)) - vec3(0.0, age * age * 0.75, 0.0);
        vec4 view = viewMatrix * vec4(p, 1.0);
        gl_PointSize = vLife > 0.0 ? max(2.5, 0.55 * uPixels / -view.z) : 0.0;
        gl_Position = projectionMatrix * view;
      }`,
    fragmentShader: `
      varying vec3 vTint;
      varying float vLife;
      void main() {
        float glow = max(0.0, 1.0 - length(gl_PointCoord - 0.5) * 2.0);
        gl_FragColor = vec4(vTint * 2.2, glow * glow * vLife);
      }`,
  })
  return { geometry, material }
}
