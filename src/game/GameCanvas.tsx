import { lazy, Suspense, useEffect, useState } from 'react'
import { Canvas } from '@react-three/fiber'
import { ACESFilmicToneMapping, PCFShadowMap, SRGBColorSpace } from 'three'
import { graphicsLevel, useGameStore } from '../store/gameStore.ts'
import type { GraphicsLevel } from '../types/game.ts'
import { GameCamera } from './camera/GameCamera.tsx'
import { Detail } from './detail/Detail.tsx'
import { Hero } from './hero/HeroModel.tsx'
import { HeroController } from './hero/HeroController.tsx'
import { DayNightCycle } from './lighting/DayNightCycle.tsx'
import { FillEnvironment } from './lighting/FillEnvironment.tsx'
import { PostEffects } from './lighting/PostEffects.tsx'
import { Quality } from './lighting/Quality.tsx'
import { Sky } from './lighting/Sky.tsx'
import { SMALL_LAYER } from './world/Instances.tsx'
import { World } from './world/World.tsx'

/** Счётчик кадров нужен редко, поэтому грузится только по F3. */
const Perf = lazy(() => import('r3f-perf').then((module) => ({ default: module.Perf })))

/** Предел плотности пикселей. Чем он ниже, тем меньше работы видеокарте. */
const DENSITY: Record<GraphicsLevel, number> = { ultra: 2, high: 1.6, medium: 1.2, low: 0.8 }

export function GameCanvas() {
  const level = useGameStore(graphicsLevel)
  const showPerf = usePerfToggle()
  // Пока открыто резюме, мир стоит на паузе и не греет компьютер.
  const paused = useGameStore((state) => state.view !== 'game')
  return (
    <Canvas
      shadows="percentage"
      dpr={Math.min(window.devicePixelRatio, DENSITY[level])}
      frameloop={paused ? 'never' : 'always'}
      camera={{ position: [40, 70, 40], fov: 32, near: 0.1, far: 700 }}
      gl={{ antialias: false, powerPreference: 'high-performance' }}
      onCreated={({ gl, camera }) => {
        camera.layers.enable(SMALL_LAYER)
        gl.shadowMap.enabled = true
        gl.shadowMap.type = PCFShadowMap
        gl.toneMapping = ACESFilmicToneMapping
        gl.toneMappingExposure = 1.05
        gl.outputColorSpace = SRGBColorSpace
        if (isPowerful(gl.getContext())) useGameStore.getState().setAutoGraphics('ultra')
      }}
    >
      <Suspense fallback={null}>
        <DayNightCycle />
        <FillEnvironment />
        <Sky />
        {/* Сначала считается движение, потом его рисуют модель и камера: иначе они расходились бы на кадр и конь дрожал. */}
        <HeroController />
        <World />
        <Hero />
        <GameCamera />
        <Detail />
        <PostEffects />
        <Quality />
        <SceneReady />
      </Suspense>
      <Suspense fallback={null}>{showPerf && <Perf position="bottom-right" />}</Suspense>
    </Canvas>
  )
}

/** Отдельная видеокарта или чип Apple: режим «Авто» сразу начинает с максимума. */
function isPowerful(context: WebGLRenderingContext | WebGL2RenderingContext): boolean {
  const info = context.getExtension('WEBGL_debug_renderer_info')
  const name = String(context.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : context.RENDERER))
  return /nvidia|geforce|quadro|radeon (rx|pro)|apple m\d|arc\(tm\)/i.test(name)
}

/** Появляется вместе со сценой, то есть после загрузки всех моделей. */
function SceneReady() {
  useEffect(() => useGameStore.getState().markReady(), [])
  return null
}

function usePerfToggle() {
  const [on, setOn] = useState(false)
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.code !== 'F3' || event.repeat) return
      const tag = (event.target as HTMLElement | null)?.tagName
      if (tag === 'INPUT' || tag === 'TEXTAREA') return
      event.preventDefault()
      setOn((value) => !value)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])
  return on
}
