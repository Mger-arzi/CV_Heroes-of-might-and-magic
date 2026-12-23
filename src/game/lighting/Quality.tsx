import { useEffect, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { graphicsLevel, useGameStore } from '../../store/gameStore.ts'
import type { GraphicsLevel } from '../../types/game.ts'

const LOWER: Record<GraphicsLevel, GraphicsLevel> = { ultra: 'high', high: 'medium', medium: 'low', low: 'low' }
/** Ниже этой частоты автомат упрощает картинку. */
const SLOW_FPS = 27
const WARMUP = 3
const WINDOW = 3

/**
 * Следит за частотой кадров и сам снижает уровень графики на слабой видеокарте.
 * Обратно не поднимает: иначе картинка мигала бы между двумя уровнями.
 */
export function Quality() {
  const level = useGameStore(graphicsLevel)
  const auto = useGameStore((state) => state.graphics === 'auto')
  const meter = useRef({ wait: WARMUP, time: 0, frames: 0 })

  useEffect(() => {
    meter.current = { wait: WARMUP, time: 0, frames: 0 }
  }, [level])

  useFrame((_, delta) => {
    const state = useGameStore.getState()
    const count = meter.current
    // Паузы длиннее четверти секунды — это свёрнутая вкладка, а не слабая видеокарта.
    if (!auto || state.phase !== 'playing' || delta > 0.25) return
    if (count.wait > 0) {
      count.wait -= delta
      return
    }
    count.time += delta
    count.frames += 1
    if (count.time < WINDOW) return
    if (count.frames / count.time < SLOW_FPS && level !== 'low') state.setAutoGraphics(LOWER[level])
    count.time = 0
    count.frames = 0
  })

  return null
}
