export function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value))
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t
}

export function smoothstep(edge0: number, edge1: number, value: number): number {
  const t = clamp((value - edge0) / (edge1 - edge0), 0, 1)
  return t * t * (3 - 2 * t)
}

/** Случайные числа с одним и тем же результатом при каждом запуске. */
export function mulberry32(seed: number): () => number {
  let state = seed
  return () => {
    state += 0x6d2b79f5
    let t = state
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/**
 * Считает один раз на всё приложение. `useMemo` здесь не годится: пока грузятся модели,
 * React начинает рендер заново и выбрасывает его результат.
 */
export function once<T>(build: () => T): () => T {
  let value: { result: T } | null = null
  return () => (value ??= { result: build() }).result
}

const calmQuery = typeof window === 'undefined' ? null : window.matchMedia('(prefers-reduced-motion: reduce)')

/** Пользователь попросил систему убрать лишнее движение. */
export function prefersCalm(): boolean {
  return calmQuery?.matches ?? false
}
