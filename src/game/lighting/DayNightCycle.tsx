import { useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { Color, Fog, Vector3, type DirectionalLight, type HemisphereLight, type Scene } from 'three'
import { useThree } from '@react-three/fiber'
import type { GraphicsLevel, TimeOfDay } from '../../types/game.ts'
import { prefersCalm } from '../math.ts'
import { syncGlow, syncShine } from '../materials.ts'
import { motion, visual } from '../motion.ts'
import { graphicsLevel, useGameStore } from '../../store/gameStore.ts'
import { groundUniforms } from '../world/groundMaterials.ts'
import { lightUniforms } from './sceneLight.ts'

interface SkyPreset {
  sun: string
  ambient: string
  fog: string
  sky: string
  ground: string
  intensity: number
  ambientIntensity: number
  offset: [number, number, number]
  near: number
  far: number
  night: number
  mist: number
  shallow: string
  deep: string
  /** Цвет неба над головой. */
  zenith: string
  rays: number
  /** Множители теней и светов в цветокоррекции. */
  shade: [number, number, number]
  light: [number, number, number]
}

const PRESETS: Record<TimeOfDay, SkyPreset> = {
  morning: {
    sun: '#ffd093',
    ambient: '#c9d6e6',
    fog: '#dfe3d6',
    sky: '#d5e6f4',
    ground: '#6d8a52',
    intensity: 2.1,
    ambientIntensity: 0.4,
    offset: [34, 22, 10],
    near: 150,
    far: 320,
    night: 0.18,
    mist: 0.34,
    shallow: '#7fb9c4',
    deep: '#2f6f96',
    zenith: '#4f93d6',
    rays: 0.17,
    shade: [0.94, 0.99, 1.07],
    light: [1.05, 1.01, 0.94],
  },
  day: {
    sun: '#fff4dc',
    ambient: '#e7f0ff',
    fog: '#c5dff0',
    sky: '#e8f3ff',
    ground: '#6b9048',
    intensity: 2.05,
    ambientIntensity: 0.42,
    offset: [24, 40, 16],
    near: 170,
    far: 340,
    night: 0,
    mist: 0.04,
    shallow: '#62abb8',
    deep: '#1f5f8c',
    zenith: '#3b86d6',
    rays: 0.035,
    shade: [0.94, 0.99, 1.06],
    light: [1.03, 1.01, 0.95],
  },
  evening: {
    sun: '#ff9c4a',
    ambient: '#f0c4a4',
    fog: '#e8b48a',
    sky: '#ffc7a0',
    ground: '#6a5438',
    intensity: 1.9,
    ambientIntensity: 0.36,
    offset: [-26, 16, 10],
    near: 140,
    far: 300,
    night: 0.38,
    mist: 0.12,
    shallow: '#8ea0b4',
    deep: '#33507e',
    zenith: '#56609f',
    rays: 0.16,
    shade: [0.92, 0.94, 1.12],
    light: [1.09, 1, 0.88],
  },
  night: {
    sun: '#8aa4ff',
    ambient: '#1b2740',
    fog: '#10192a',
    sky: '#243456',
    ground: '#1a2218',
    intensity: 0.62,
    ambientIntensity: 0.3,
    offset: [-14, 34, -10],
    near: 120,
    far: 280,
    night: 1,
    mist: 0.2,
    shallow: '#4a86a8',
    deep: '#1c3f66',
    zenith: '#050a1a',
    rays: 0.05,
    shade: [0.86, 0.95, 1.18],
    light: [1.05, 1, 0.94],
  },
}

export function DayNightCycle() {
  const sun = useRef<DirectionalLight>(null)
  const hemi = useRef<HemisphereLight>(null)
  const scene = useThree((state) => state.scene)
  const gl = useThree((state) => state.gl)
  const colors = useRef({
    sun: new Color(PRESETS.day.sun),
    ambient: new Color(PRESETS.day.ambient),
    fog: new Color(PRESETS.day.fog),
    sky: new Color(PRESETS.day.sky),
    ground: new Color(PRESETS.day.ground),
    shallow: new Color(PRESETS.day.shallow),
    deep: new Color(PRESETS.day.deep),
  })
  const scratch = useRef(new Color())
  const strength = useRef({ intensity: 1.2, ambient: 0.5, near: 50, far: 180, night: 0, mist: 0, x: 16, y: 46, z: 12 })
  const frame = useRef(0)

  const level = useGameStore(graphicsLevel)

  useFrame((_, delta) => {
    const light = sun.current
    const sky = hemi.current
    if (!light || !sky) return
    const preset = PRESETS[useGameStore.getState().timeOfDay]
    const blend = 1 - Math.exp(-1.4 * delta)
    const bag = colors.current
    const next = scratch.current
    bag.sun.lerp(next.set(preset.sun), blend)
    bag.ambient.lerp(next.set(preset.ambient), blend)
    bag.fog.lerp(next.set(preset.fog), blend)
    bag.sky.lerp(next.set(preset.sky), blend)
    bag.ground.lerp(next.set(preset.ground), blend)
    bag.shallow.lerp(next.set(preset.shallow), blend)
    bag.deep.lerp(next.set(preset.deep), blend)
    if (light.target.parent !== scene) scene.add(light.target)
    strength.current.intensity = lerpNum(strength.current.intensity, preset.intensity, blend)
    strength.current.ambient = lerpNum(strength.current.ambient, preset.ambientIntensity, blend)
    strength.current.near = lerpNum(strength.current.near, preset.near, blend)
    strength.current.far = lerpNum(strength.current.far, preset.far, blend)
    strength.current.night = lerpNum(strength.current.night, preset.night, blend)
    strength.current.mist = lerpNum(strength.current.mist, preset.mist, blend)

    light.color.copy(bag.sun)
    light.intensity = strength.current.intensity
    const angle = strength.current
    angle.x = lerpNum(angle.x, preset.offset[0], blend)
    angle.y = lerpNum(angle.y, preset.offset[1], blend)
    angle.z = lerpNum(angle.z, preset.offset[2], blend)
    aimShadows(light, angle.x, angle.y, angle.z)
    // Пока конь стоит, тени можно считать реже: на глаз это незаметно, а видеокарте легче.
    // На скаку тень обновляется чаще, иначе она отстаёт от коня и дёргается.
    gl.shadowMap.autoUpdate = false
    frame.current += 1
    // После смены качества карты теней ещё нет. Без неё земля и замки не рисуются, поэтому ждать нельзя.
    const every = motion.riding || motion.speed > 0 ? SHADOWS[level].riding : SHADOWS[level].every
    if (frame.current % every === 0 || !light.shadow.map) gl.shadowMap.needsUpdate = true
    sky.color.copy(bag.sky)
    sky.groundColor.copy(bag.ground)
    sky.intensity = strength.current.ambient
    // HDRI остаётся отражениями: днём мягкий заполняющий, ночью почти гаснет.
    scene.environmentIntensity = 0.34 * (1 - strength.current.night * 0.74)

    const fog = scene.fog as Fog
    fog.color.copy(bag.fog)
    // На узком экране вступление поднимает камеру выше обычного: туман отступает вместе с ней.
    const reach = Math.max(1, motion.viewZoom / 1.2)
    fog.near = strength.current.near * reach
    fog.far = strength.current.far * reach
    paintBackground(scene, bag.fog)
    groundUniforms.uShallow.value.copy(bag.shallow)
    groundUniforms.uDeep.value.copy(bag.deep)
    visual.night = strength.current.night
    visual.mist = strength.current.mist
    if (!prefersCalm()) visual.time.value += Math.min(delta, 0.1)
    lightUniforms.uSunDir.value.copy(sunDirection).normalize()
    lightUniforms.uSunColor.value.copy(bag.sun).multiplyScalar(strength.current.intensity)
    lightUniforms.uHorizon.value.copy(bag.fog)
    lightUniforms.uZenith.value.lerp(next.set(preset.zenith), blend)
    lightUniforms.uRays.value = lerpNum(lightUniforms.uRays.value, preset.rays, blend)
    visual.gradeShadow.lerp(tone.set(...preset.shade), blend)
    visual.gradeLight.lerp(tone.set(...preset.light), blend)
    syncShine(scene.environment, visual.night)
    groundUniforms.uClouds.value = 0.32 * (1 - visual.night)
    groundUniforms.uNight.value = Math.max(0, visual.night - 0.15)
    groundUniforms.uMist.value = visual.mist
    groundUniforms.uMistColor.value.copy(bag.fog)
    syncGlow(visual.night)
  })

  return (
    <>
      <hemisphereLight ref={hemi} args={['#e8f3ff', '#6b9048', 0.55]} />
      <ambientLight color="#e7f0ff" intensity={0.1} />
      <directionalLight
        key={SHADOWS[level].size}
        ref={sun}
        castShadow
        intensity={1.3}
        shadow-mapSize-width={SHADOWS[level].size}
        shadow-mapSize-height={SHADOWS[level].size}
        shadow-camera-near={0.5}
        shadow-camera-far={260}
        shadow-bias={-0.00025}
        shadow-normalBias={0.02}
        shadow-radius={SHADOWS[level].soft}
      />
      <fog attach="fog" args={['#c5dff0', 170, 340]} />
    </>
  )
}

/** Размер карты теней, мягкость края и через сколько кадров её обновлять: когда конь стоит и когда скачет. */
const SHADOWS: Record<GraphicsLevel, { size: number; soft: number; every: number; riding: number }> = {
  ultra: { size: 4096, soft: 2.4, every: 1, riding: 1 },
  high: { size: 2048, soft: 1.5, every: 2, riding: 1 },
  medium: { size: 2048, soft: 1, every: 2, riding: 1 },
  low: { size: 1024, soft: 1, every: 6, riding: 2 },
}
const tone = new Vector3()
const SHADOW_STEPS = [22, 34, 50, 70, 92]
const sunDirection = new Vector3()

/**
 * Тени лежат там, куда смотрит камера. Охват меняется ступенями, а центр — целыми шагами сетки,
 * поэтому края теней не дрожат при движении.
 */
function aimShadows(light: DirectionalLight, x: number, y: number, z: number) {
  const need = motion.viewZoom * 62
  const reach = SHADOW_STEPS.find((step) => step >= need) ?? SHADOW_STEPS[SHADOW_STEPS.length - 1]
  const camera = light.shadow.camera
  if (camera.right !== reach) {
    camera.left = -reach
    camera.right = reach
    camera.top = reach
    camera.bottom = -reach
    camera.updateProjectionMatrix()
  }
  const step = reach / 32
  const cx = Math.round(motion.lookX / step) * step
  const cz = Math.round(motion.lookZ / step) * step
  sunDirection.set(x, y, z).setLength(130)
  light.position.set(cx + sunDirection.x, sunDirection.y, cz + sunDirection.z)
  light.target.position.set(cx, 0, cz)
  light.target.updateMatrixWorld()
}

function paintBackground(scene: Scene, color: Color) {
  if (!scene.background || !(scene.background instanceof Color)) scene.background = color.clone()
  else scene.background.copy(color)
}

function lerpNum(a: number, b: number, t: number) {
  return a + (b - a) * t
}
