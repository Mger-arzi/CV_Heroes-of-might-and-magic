import { useEffect, useMemo } from 'react'
import { useFrame } from '@react-three/fiber'
import { Color, DoubleSide, Float32BufferAttribute, InstancedBufferAttribute, InstancedBufferGeometry, ShaderMaterial } from 'three'
import { lightUniforms } from '../lighting/sceneLight.ts'
import { mulberry32, prefersCalm } from '../math.ts'
import { getNature } from './scatter.ts'

interface Flyer {
  home: [number, number, number]
  /** Радиус круга, скорость по кругу, начальный угол, размер. */
  path: [number, number, number, number]
  color: string
}

/** Стаи птиц над долиной и бабочки у цветов. Ночью все спят. */
export function Wildlife() {
  const birds = useMemo(() => flocks(), [])
  const moths = useMemo(() => butterflies(), [])
  if (prefersCalm()) return null
  return (
    <group>
      <Flyers items={birds} beat={8} wander={0.9} />
      <Flyers items={moths} beat={15} wander={0.45} />
    </group>
  )
}

function flocks(): Flyer[] {
  const rand = mulberry32(88)
  const circles = [[-14, 13, -8, 17, 0.17], [16, 15, 12, 21, -0.13], [2, 17, -24, 14, 0.2]]
  return circles.flatMap(([x, y, z, radius, speed], flock) =>
    Array.from({ length: 7 }, (_, i): Flyer => {
      // Клин: вожак впереди, остальные расходятся за ним в две стороны.
      const row = Math.ceil(i / 2)
      return {
        home: [x, y + rand() * 0.7, z],
        path: [radius + row * 1.1 * (i % 2 ? 1 : -1), speed, flock * 2 - (row * 1.15 * Math.sign(speed)) / radius, 0.42 + rand() * 0.1],
        color: flock === 1 ? '#f4f1ea' : '#3b3a42',
      }
    }),
  )
}

function butterflies(): Flyer[] {
  const rand = mulberry32(61)
  const colors = ['#ffb238', '#7fb8ff', '#fff3d6', '#ff7f6b', '#c79bff']
  return getNature()
    .flowers.filter((_, index) => index % 5 === 0)
    .slice(0, 70)
    .map((flower) => ({
      home: [flower.x, flower.y + 0.6 + rand() * 0.5, flower.z],
      path: [0.4 + rand() * 0.9, (rand() < 0.5 ? -1 : 1) * (0.6 + rand() * 0.7), rand() * 6, 0.12 + rand() * 0.05],
      color: colors[Math.floor(rand() * colors.length)],
    }))
}

/** Крылья — четыре треугольника на птицу. Полёт целиком считает видеокарта. */
function Flyers({ items, beat, wander }: { items: Flyer[]; beat: number; wander: number }) {
  const { geometry, material } = useMemo(() => {
    const wings = new InstancedBufferGeometry()
    wings.setAttribute(
      'position',
      new Float32BufferAttribute([0, 0, 0.55, 0, 0, -0.4, 0.62, 0, 0.12, 0.62, 0, 0.12, 0, 0, -0.4, 1.2, 0, -0.32, 0, 0, 0.55, -0.62, 0, 0.12, 0, 0, -0.4, -0.62, 0, 0.12, -1.2, 0, -0.32, 0, 0, -0.4], 3),
    )
    const color = new Color()
    wings.setAttribute('home', new InstancedBufferAttribute(new Float32Array(items.flatMap((item) => item.home)), 3))
    wings.setAttribute('path', new InstancedBufferAttribute(new Float32Array(items.flatMap((item) => item.path)), 4))
    wings.setAttribute('tint', new InstancedBufferAttribute(new Float32Array(items.flatMap((item) => color.set(item.color).toArray())), 3))
    wings.instanceCount = items.length
    const shader = new ShaderMaterial({
      side: DoubleSide,
      uniforms: { ...lightUniforms, uBeat: { value: beat }, uWander: { value: wander } },
      vertexShader: `
        attribute vec3 home;
        attribute vec4 path;
        attribute vec3 tint;
        uniform float uTime;
        uniform float uBeat;
        uniform float uWander;
        varying vec3 vTint;
        void main() {
          float angle = uTime * path.y + path.z;
          float phase = path.z * 17.0 + path.x * 5.0;
          // Машут порывами: несколько взмахов, потом планируют.
          float effort = smoothstep(-0.5, 0.3, sin(uTime * 0.7 + phase));
          float lift = sin(uTime * uBeat + phase) * mix(0.15, 0.85, effort);
          vec3 wing = position * path.w;
          wing.y += abs(position.x) * lift * path.w;
          vec2 ahead = vec2(-sin(angle), cos(angle)) * sign(path.y);
          vec3 p = home + vec3(cos(angle) * path.x, sin(uTime * 0.8 + phase) * uWander, sin(angle) * path.x);
          p.xz += ahead * wing.z + vec2(ahead.y, -ahead.x) * wing.x;
          p.y += wing.y;
          vTint = tint * (0.75 + 0.35 * lift);
          gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
        }`,
      fragmentShader: `
        uniform vec3 uSunColor;
        uniform vec3 uHorizon;
        varying vec3 vTint;
        void main() {
          gl_FragColor = vec4(vTint * (uSunColor * 0.6 + uHorizon * 0.3), 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    })
    return { geometry: wings, material: shader }
  }, [items, beat, wander])
  useFrame(() => {
    material.visible = lightUniforms.uNight.value < 0.5
  })
  useEffect(
    () => () => {
      geometry.dispose()
      material.dispose()
    },
    [geometry, material],
  )
  return <mesh geometry={geometry} material={material} frustumCulled={false} raycast={() => null} />
}
