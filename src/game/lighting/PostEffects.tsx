import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { Bloom, DepthOfField, EffectComposer, N8AO, SMAA, ToneMapping, Vignette } from '@react-three/postprocessing'
import { ToneMappingMode, type DepthOfFieldEffect } from 'postprocessing'
import { Vector3 } from 'three'
import { graphicsLevel, useGameStore } from '../../store/gameStore.ts'
import { smoothstep } from '../math.ts'
import { motion } from '../motion.ts'
import { GradeEffect } from './gradeEffect.ts'

/**
 * Обработка кадра. Свечение считается в HDR, до ACES, чтобы ловить золото, воду и окна,
 * а не всю траву. SMAA вместо MSAA канваса.
 */
export function PostEffects() {
  const level = useGameStore(graphicsLevel)
  const filming = useGameStore((state) => state.phase === 'intro')
  // Без обработки цвет сводит сам рендерер: тот же ACES, только без свечения и сглаживания.
  if (level === 'low') return null
  if (level === 'medium') {
    return (
      <EffectComposer multisampling={0} enableNormalPass={false}>
        <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
        <Grade />
        <SMAA />
      </EffectComposer>
    )
  }
  if (level === 'high') {
    return (
      <EffectComposer multisampling={0} enableNormalPass={false}>
        {/* Смена набора эффектов даёт заминку. Она приходится на чёрный экран и на последний неподвижный кадр. */}
        {filming ? <Lens /> : <></>}
        <Bloom intensity={0.5} luminanceThreshold={0.88} luminanceSmoothing={0.3} mipmapBlur radius={0.62} />
        <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
        <Grade />
        <Vignette eskil={false} offset={0.3} darkness={0.34} />
        <SMAA />
      </EffectComposer>
    )
  }
  return (
    <EffectComposer multisampling={0} enableNormalPass={false}>
      <N8AO aoRadius={1.6} distanceFalloff={0.7} intensity={2.4} color="#16203a" quality="medium" halfRes depthAwareUpsampling />
      <Lens />
      <Bloom intensity={0.6} luminanceThreshold={0.86} luminanceSmoothing={0.3} mipmapBlur radius={0.7} />
      <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
      <Grade />
      <Vignette eskil={false} offset={0.3} darkness={0.36} />
      <SMAA />
    </EffectComposer>
  )
}

function Grade() {
  const effect = useMemo(() => new GradeEffect(), [])
  return <primitive object={effect} dispose={null} />
}

/** Глубина резкости: вблизи фокус держится на всаднике, на общем плане размытия нет. */
function Lens() {
  const ref = useRef<DepthOfFieldEffect>(null)
  const focus = useMemo(() => new Vector3(), [])
  useFrame(({ camera }) => {
    const lens = ref.current
    if (!lens) return
    focus.set(motion.x, motion.y + 2, motion.z)
    const distance = camera.position.distanceTo(focus)
    lens.cocMaterial.worldFocusDistance = distance
    // На крупном плане резкость мелкая, как у портретного объектива.
    lens.cocMaterial.worldFocusRange = 7 + distance * 0.9
    lens.bokehScale = 3.4 * (1 - smoothstep(0.24, 0.6, motion.viewZoom))
  })
  return <DepthOfField ref={ref} bokehScale={0} resolutionScale={0.5} />
}
