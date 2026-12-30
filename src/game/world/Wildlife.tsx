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
      <Flyers items={birds} shape={birdShape} beat={8} wander={0.9} />
      <Flyers items={moths} shape={mothShape} beat={15} wander={0.45} />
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

/**
 * Фигура летуна: вершины и число `mark` у каждой. От 0 до 1 — место на крыле от корня к краю,
 * 2 — тело, 3 — клюв. Нос смотрит вдоль +z, крылья разведены по x.
 */
interface FlyerShape {
  position: number[]
  mark: number[]
}

type Point = [number, number, number]

function fan(shape: FlyerShape, root: Point, edge: Point[], mark: (point: Point) => number, inner = 0) {
  for (let i = 0; i + 1 < edge.length; i += 1) {
    shape.position.push(...root, ...edge[i], ...edge[i + 1])
    shape.mark.push(inner, mark(edge[i]), mark(edge[i + 1]))
  }
}

/** Тело — вытянутое веретено с шестью гранями. */
function spindle(shape: FlyerShape, rings: [number, number][], beak: number) {
  const sides = 6
  const point = (ring: number, side: number): Point => {
    const [z, r] = rings[ring]
    const angle = (side / sides) * Math.PI * 2
    return [Math.cos(angle) * r, Math.sin(angle) * r, z]
  }
  for (let ring = 0; ring + 1 < rings.length; ring += 1) {
    for (let side = 0; side < sides; side += 1) {
      const [a, b, c, d] = [point(ring, side), point(ring, side + 1), point(ring + 1, side + 1), point(ring + 1, side)]
      shape.position.push(...a, ...b, ...c, ...a, ...c, ...d)
      shape.mark.push(...Array.from({ length: 6 }, () => (ring >= beak ? 3 : 2)))
    }
  }
}

/** Птица: обтекаемое тело с клювом, широкие крылья с пальцами перьев и хвост веером. */
function birdShape(): FlyerShape {
  const shape: FlyerShape = { position: [], mark: [] }
  spindle(shape, [[-0.42, 0.01], [-0.2, 0.09], [0.1, 0.13], [0.34, 0.1], [0.46, 0.085], [0.55, 0.035], [0.68, 0.004]], 5)
  const span = (point: Point) => Math.min(1, Math.abs(point[0]) / 1.35)
  for (const side of [-1, 1]) {
    const at = (x: number, z: number): Point => [side * x, 0.05, z]
    fan(shape, at(0.05, 0.05), [at(0.06, -0.2), at(0.3, -0.24), at(0.62, -0.16), at(0.62, 0.24), at(0.32, 0.27), at(0.06, 0.24)], span)
    // Маховые перья расходятся на конце крыла.
    fan(shape, at(0.62, 0.05), [at(0.62, -0.16), at(0.8, -0.3), at(0.84, -0.18), at(1.02, -0.32), at(1.04, -0.16), at(1.22, -0.26), at(1.2, -0.08), at(1.35, -0.1), at(1.14, 0.12), at(0.86, 0.22), at(0.62, 0.24)], span, 0.45)
  }
  fan(shape, [0, 0, -0.28], [[-0.17, 0, -0.66], [-0.08, 0, -0.72], [0, 0, -0.68], [0.08, 0, -0.72], [0.17, 0, -0.66]], () => 1, 0.4)
  return shape
}

/** Бабочка: две пары округлых крыльев с тёмной каймой и тонкое тельце. */
function mothShape(): FlyerShape {
  const shape: FlyerShape = { position: [], mark: [] }
  spindle(shape, [[-0.42, 0.012], [-0.15, 0.05], [0.12, 0.06], [0.28, 0.05], [0.36, 0.01]], 9)
  for (const side of [-1, 1]) {
    const at = (x: number, z: number, y = 0): Point => [side * x, y, z]
    fan(shape, at(0.03, 0.08), [at(0.06, 0.2), at(0.3, 0.62), at(0.62, 0.86), at(0.92, 0.86), at(1.04, 0.62), at(0.98, 0.3), at(0.78, 0.04), at(0.3, -0.02), at(0.05, 0)], () => 1)
    fan(shape, at(0.03, 0.02, -0.02), [at(0.1, 0.02, -0.02), at(0.62, -0.02, -0.02), at(0.82, -0.24, -0.02), at(0.74, -0.56, -0.02), at(0.5, -0.74, -0.02), at(0.24, -0.56, -0.02), at(0.05, -0.1, -0.02)], () => 1)
    // Усики.
    fan(shape, at(0.01, 0.32, 0.03), [at(0.14, 0.62, 0.1), at(0.17, 0.62, 0.1)], () => 2, 2)
  }
  return shape
}

/** Стая одной формы. Полёт целиком считает видеокарта. */
function Flyers({ items, shape, beat, wander }: { items: Flyer[]; shape: () => FlyerShape; beat: number; wander: number }) {
  const { geometry, material } = useMemo(() => {
    const wings = new InstancedBufferGeometry()
    const { position, mark } = shape()
    wings.setAttribute('position', new Float32BufferAttribute(position, 3))
    wings.setAttribute('mark', new Float32BufferAttribute(mark, 1))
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
        attribute float mark;
        uniform float uTime;
        uniform float uBeat;
        uniform float uWander;
        varying vec3 vTint;
        varying float vMark;
        varying vec2 vPlace;
        varying float vLift;
        void main() {
          float angle = uTime * path.y + path.z;
          float phase = path.z * 17.0 + path.x * 5.0;
          // Машут порывами: несколько взмахов, потом планируют.
          float effort = smoothstep(-0.5, 0.3, sin(uTime * 0.7 + phase));
          float lift = sin(uTime * uBeat + phase) * mix(0.15, 0.85, effort);
          vec3 wing = position * path.w;
          // Кончик крыла запаздывает за взмахом, поэтому крыло выгибается.
          float bend = sin(uTime * uBeat + phase - 0.9) * mix(0.1, 0.6, effort);
          float reach = abs(position.x);
          wing.y += (min(reach, 0.62) * lift + max(reach - 0.62, 0.0) * bend) * path.w * step(mark, 1.5);
          vec2 ahead = vec2(-sin(angle), cos(angle)) * sign(path.y);
          vec3 p = home + vec3(cos(angle) * path.x, sin(uTime * 0.8 + phase) * uWander, sin(angle) * path.x);
          p.xz += ahead * wing.z + vec2(ahead.y, -ahead.x) * wing.x;
          p.y += wing.y;
          vTint = tint;
          vMark = mark;
          vPlace = position.xz;
          vLift = lift;
          gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
        }`,
      fragmentShader: `
        uniform vec3 uSunColor;
        uniform vec3 uHorizon;
        uniform float uWander;
        varying vec3 vTint;
        varying float vMark;
        varying vec2 vPlace;
        varying float vLift;
        void main() {
          vec3 tint = vTint * (0.78 + 0.3 * vLift);
          if (vMark > 2.5) tint = vec3(0.85, 0.5, 0.12);
          else if (vMark > 1.5) tint = uWander < 0.6 ? vec3(0.07, 0.05, 0.04) : vTint * 0.85;
          else if (uWander < 0.6) {
            // Бабочка: тёмная кайма со светлыми пятнышками и глазок на верхнем крыле.
            float rim = smoothstep(0.7, 0.8, vMark);
            float beads = smoothstep(0.35, 0.6, sin(atan(vPlace.y, abs(vPlace.x)) * 26.0)) * smoothstep(0.84, 0.87, vMark) * smoothstep(0.95, 0.92, vMark);
            float eye = distance(vec2(abs(vPlace.x), vPlace.y), vec2(0.6, 0.5));
            tint *= mix(1.15, 0.85, vMark);
            tint = mix(tint, vec3(0.06, 0.045, 0.05), rim);
            tint = mix(tint, vec3(0.95, 0.9, 0.8), beads);
            tint = mix(tint, vec3(0.08, 0.06, 0.07), smoothstep(0.12, 0.09, eye));
            tint = mix(tint, vec3(0.95, 0.92, 0.85), smoothstep(0.05, 0.035, eye));
          } else {
            // Птица: концы перьев темнее, по крылу идут ряды.
            tint *= mix(1.05, 0.5, smoothstep(0.55, 1.0, vMark)) * (0.92 + 0.08 * step(0.5, fract(vPlace.y * 11.0)));
          }
          gl_FragColor = vec4(tint * (uSunColor * 0.6 + uHorizon * 0.3), 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    })
    return { geometry: wings, material: shader }
  }, [items, shape, beat, wander])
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
