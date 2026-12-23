import { lazy, Suspense, useEffect, useState } from 'react'
import { portfolioData } from '../config/portfolioData.ts'
import { timeFromClock } from '../game/lighting/timeOfDay.ts'
import { useI18n } from '../i18n/useI18n.ts'
import { useGameStore } from '../store/gameStore.ts'
import { LanguageCorner } from '../ui/LanguageSwitch.tsx'
import { isTouch } from '../ui/media.ts'
import { LoadingBar, StartCard } from '../ui/StartCard.tsx'
import { ErrorBoundary } from './ErrorBoundary.tsx'
import { RESUME_HASH, showResume } from './route.ts'

/** Трёхмерный мир грузится отдельно: резюме открывается сразу и без него. */
const Game = lazy(() => import('./Game.tsx').then((module) => ({ default: module.Game })))
const ResumePage = lazy(() => import('../ui/resume/ResumePage.tsx').then((module) => ({ default: module.ResumePage })))

const smallTouch = isTouch && window.matchMedia('(max-width: 1024px)').matches

export function App() {
  const view = useGameStore((state) => state.view)
  const { language } = useI18n()
  const webgl = useState(hasWebGL)[0]
  // Мир монтируется при первом входе и остаётся в памяти, пока гость читает резюме.
  const [entered, setEntered] = useState(!smallTouch)
  const [gameSeen, setGameSeen] = useState(view === 'game')
  if (view === 'game' && !gameSeen) setGameSeen(true)

  useEffect(() => {
    document.documentElement.lang = language
    const { site, profile } = portfolioData
    // На странице резюме заголовок вкладки становится именем файла PDF.
    document.title = view === 'resume' ? `${profile.name[language]} — ${profile.role[language]}` : site.title[language]
    document.querySelector('meta[name="description"]')?.setAttribute('content', portfolioData.site.meta[language])
  }, [language, view])

  useEffect(() => {
    const apply = () => {
      const state = useGameStore.getState()
      if (state.timeMode === 'auto') state.setTimeOfDay(timeFromClock())
    }
    const timer = window.setInterval(apply, 60_000)
    return () => window.clearInterval(timer)
  }, [])

  useEffect(() => {
    const read = () => useGameStore.getState().setView(window.location.hash === RESUME_HASH ? 'resume' : 'game')
    window.addEventListener('hashchange', read)
    window.addEventListener('popstate', read)
    return () => {
      window.removeEventListener('hashchange', read)
      window.removeEventListener('popstate', read)
    }
  }, [])

  return (
    <>
      {gameSeen && (
        <div className="view" hidden={view !== 'game'}>
          {!webgl ? (
            <NoWebGL />
          ) : entered ? (
            <ErrorBoundary>
              <Suspense fallback={<Waiting />}>
                <Game />
              </Suspense>
            </ErrorBoundary>
          ) : (
            <PhoneStart onEnter={() => setEntered(true)} />
          )}
        </div>
      )}
      {view === 'resume' && (
        <Suspense fallback={null}>
          <ResumePage />
        </Suspense>
      )}
    </>
  )
}

function Waiting() {
  return (
    <div className="loading">
      <LanguageCorner />
      <StartCard>
        <LoadingBar progress={0} />
      </StartCard>
    </div>
  )
}

/** На телефоне мир не загружается, пока его не попросят: это мегабайты трафика. */
function PhoneStart({ onEnter }: { onEnter: () => void }) {
  const { t } = useI18n()
  return (
    <div className="loading">
      <LanguageCorner />
      <StartCard link={false}>
        <p className="muted">{t.phone.body}</p>
        <div className="start-choice">
          <button type="button" className="game-btn gold" onClick={showResume}>
            {t.loading.resume}
          </button>
          <button type="button" className="game-btn" onClick={onEnter}>
            {t.phone.open}
          </button>
        </div>
      </StartCard>
    </div>
  )
}

function NoWebGL() {
  const { t } = useI18n()
  return (
    <div className="loading">
      <LanguageCorner />
      <div className="loading-card frame">
        <h1>{t.webgl.title}</h1>
        <p>{t.webgl.body}</p>
        <button type="button" className="game-btn gold" onClick={showResume}>
          {t.loading.resume}
        </button>
      </div>
    </div>
  )
}

function hasWebGL() {
  try {
    const canvas = document.createElement('canvas')
    const context = canvas.getContext('webgl2')
    context?.getExtension('WEBGL_lose_context')?.loseContext()
    return Boolean(context)
  } catch {
    return false
  }
}
