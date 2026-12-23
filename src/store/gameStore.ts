import { RESUME_HASH } from '../app/route.ts'
import { PLACES, SPAWN } from '../config/worldConfig.ts'
import { timeFromClock } from '../game/lighting/timeOfDay.ts'
import type { Locale } from '../i18n/l10n.ts'
import type { AppView, GamePhase, GraphicsLevel, HeroSnapshot, HudPanel, Point, TimeMode, TimeOfDay } from '../types/game.ts'
import { create } from 'zustand'

const LANGUAGE_KEY = 'portfo.language'
const JOURNEY_KEY = 'portfo.journey'
const GRAPHICS_KEY = 'portfo.graphics'
const GUEST_KEY = 'portfo.guest'

/** Длиннее имя не помещается в карточку всадника. */
export const GUEST_NAME_LIMIT = 24

function loadLanguage(): Locale {
  try {
    const saved = localStorage.getItem(LANGUAGE_KEY)
    if (saved === 'ru' || saved === 'en') return saved
  } catch {
    /* localStorage может быть недоступен */
  }
  return 'ru'
}

function tidyName(value: string) {
  return value.replace(/\s+/g, ' ').trimStart().slice(0, GUEST_NAME_LIMIT)
}

function loadGuestName(): string {
  try {
    return tidyName(localStorage.getItem(GUEST_KEY) ?? '')
  } catch {
    return ''
  }
}

interface Journey {
  visited: string[]
  /** Финал показывается один раз за путешествие. */
  celebrated: boolean
}

function loadJourney(): Journey {
  try {
    const saved = JSON.parse(localStorage.getItem(JOURNEY_KEY) ?? '{}') as Partial<Journey>
    const visited = Array.isArray(saved.visited) ? saved.visited : []
    return { visited: PLACES.map((place) => place.id).filter((id) => visited.includes(id)), celebrated: saved.celebrated === true }
  } catch {
    return { visited: [], celebrated: false }
  }
}

function save(key: string, value: string) {
  try {
    localStorage.setItem(key, value)
  } catch {
    /* без сохранения всё работает до закрытия страницы */
  }
}

function loadGraphics(): GraphicsLevel | 'auto' {
  try {
    const saved = localStorage.getItem(GRAPHICS_KEY)
    if (saved === 'ultra' || saved === 'high' || saved === 'medium' || saved === 'low') return saved
  } catch {
    /* localStorage может быть недоступен */
  }
  return 'auto'
}

interface GameStore {
  /** Королевство или обычная страница-резюме. */
  view: AppView
  /** Имя гостя. Он вводит его перед началом пути. */
  guestName: string
  journey: Journey
  finale: boolean
  panel: HudPanel | null
  graphics: GraphicsLevel | 'auto'
  /** Уровень, который подобрал автомат. */
  autoGraphics: GraphicsLevel
  phase: GamePhase
  worldReady: boolean
  timeMode: TimeMode
  timeOfDay: TimeOfDay
  openCastleId: string | null
  nearbyCastleId: string | null
  hoveredCastleId: string | null
  hero: HeroSnapshot
  destination: Point | null
  path: Point[]
  musicOn: boolean
  sfxOn: boolean
  musicVolume: number
  sfxVolume: number
  language: Locale
  setView: (view: AppView) => void
  setGuestName: (name: string) => void
  markVisited: (id: string) => void
  startFinale: () => void
  endFinale: () => void
  resetJourney: () => void
  togglePanel: (panel: HudPanel) => void
  closePanel: () => void
  setGraphics: (graphics: GraphicsLevel | 'auto') => void
  setAutoGraphics: (level: GraphicsLevel) => void
  markReady: () => void
  setPhase: (phase: GamePhase) => void
  setTimeMode: (mode: TimeMode) => void
  setTimeOfDay: (time: TimeOfDay) => void
  setOpenCastle: (id: string | null) => void
  setNearbyCastle: (id: string | null) => void
  setHoveredCastle: (id: string | null) => void
  syncHero: (hero: HeroSnapshot) => void
  setRoute: (path: Point[], destination: Point | null) => void
  setMusicOn: (value: boolean) => void
  setSfxOn: (value: boolean) => void
  setMusicVolume: (value: number) => void
  setSfxVolume: (value: number) => void
  setLanguage: (language: Locale) => void
}

const initialHero: HeroSnapshot = {
  x: SPAWN.x,
  z: SPAWN.z,
  yaw: 0,
  speed: 0,
  anim: 'idle',
}

export const useGameStore = create<GameStore>((set, get) => ({
  view: window.location.hash === RESUME_HASH ? 'resume' : 'game',
  guestName: loadGuestName(),
  journey: loadJourney(),
  finale: false,
  panel: null,
  graphics: loadGraphics(),
  autoGraphics: 'high',
  phase: 'loading',
  worldReady: false,
  timeMode: 'auto',
  timeOfDay: timeFromClock(),
  openCastleId: null,
  nearbyCastleId: null,
  hoveredCastleId: null,
  hero: initialHero,
  destination: null,
  path: [],
  musicOn: true,
  sfxOn: true,
  musicVolume: 0.1,
  sfxVolume: 0.4,
  language: loadLanguage(),

  setView: (view) => set({ view }),

  setGuestName: (value) => {
    const guestName = tidyName(value)
    save(GUEST_KEY, guestName)
    set({ guestName })
  },

  markVisited: (id) => {
    const { journey } = get()
    if (journey.visited.includes(id)) return
    const next = { ...journey, visited: [...journey.visited, id] }
    save(JOURNEY_KEY, JSON.stringify(next))
    set({ journey: next })
  },

  startFinale: () => {
    const next = { ...get().journey, celebrated: true }
    save(JOURNEY_KEY, JSON.stringify(next))
    set({ journey: next, finale: true, panel: null })
  },

  endFinale: () => set({ finale: false }),

  resetJourney: () => {
    const next = { visited: [], celebrated: false }
    save(JOURNEY_KEY, JSON.stringify(next))
    set({ journey: next })
  },

  togglePanel: (panel) => set({ panel: get().panel === panel ? null : panel }),

  closePanel: () => set({ panel: null }),

  setGraphics: (graphics) => {
    save(GRAPHICS_KEY, graphics)
    set({ graphics })
  },
  setAutoGraphics: (autoGraphics) => set({ autoGraphics }),

  markReady: () => {
    const phase = get().phase
    set({ worldReady: true, phase: phase === 'loading' ? 'ready' : phase })
  },

  setPhase: (phase) => set({ phase }),
  setTimeMode: (timeMode) => set({ timeMode }),
  setTimeOfDay: (timeOfDay) => set({ timeOfDay }),

  setOpenCastle: (openCastleId) => set({ openCastleId, panel: null }),

  setNearbyCastle: (nearbyCastleId) => {
    if (get().nearbyCastleId !== nearbyCastleId) set({ nearbyCastleId })
  },

  setHoveredCastle: (hoveredCastleId) => {
    if (get().hoveredCastleId !== hoveredCastleId) set({ hoveredCastleId })
  },

  syncHero: (hero) => {
    const prev = get().hero
    const samePlace = Math.hypot(prev.x - hero.x, prev.z - hero.z) < 0.04
    const sameYaw = Math.abs(prev.yaw - hero.yaw) < 0.02
    if (samePlace && sameYaw && prev.anim === hero.anim && Math.abs(prev.speed - hero.speed) < 0.15) return
    set({ hero })
  },

  setRoute: (path, destination) => set({ path, destination }),

  setMusicOn: (musicOn) => set({ musicOn }),
  setSfxOn: (sfxOn) => set({ sfxOn }),
  setMusicVolume: (musicVolume) => set({ musicVolume }),
  setSfxVolume: (sfxVolume) => set({ sfxVolume }),
  setLanguage: (language) => {
    save(LANGUAGE_KEY, language)
    set({ language })
  },
}))

export function castleById(id: string | null) {
  if (!id) return undefined
  return PLACES.find((place) => place.id === id)
}

/** Всадник слушается управления: мир на экране, и поверх него ничего не открыто. */
export function canRide(state: GameStore) {
  return state.view === 'game' && state.phase === 'playing' && !state.openCastleId && !state.finale
}

export function graphicsLevel(state: GameStore): GraphicsLevel {
  return state.graphics === 'auto' ? state.autoGraphics : state.graphics
}
