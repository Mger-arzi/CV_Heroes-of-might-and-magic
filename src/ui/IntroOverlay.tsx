import { useEffect, useState } from 'react'
import { portfolioData } from '../config/portfolioData.ts'
import { audio } from '../game/audio/AudioManager.ts'
import { finishIntro } from '../game/intro.ts'
import { motion } from '../game/motion.ts'
import { useI18n } from '../i18n/useI18n.ts'
import { useGameStore } from '../store/gameStore.ts'
import { useGuestName } from './useGuestName.ts'

/** Титры по долям вступления: имя гостя у рыцаря, девиз на отъезде, название и автор над всей картой. */
const BEATS = [
  { from: 0.07, to: 0.3, name: 'who' },
  { from: 0.36, to: 0.58, name: 'motto' },
  { from: 0.66, to: 0.84, name: 'title' },
] as const

type Beat = (typeof BEATS)[number]['name'] | null

/** Кинорамка и титры. После вступления рамка разъезжается уже поверх игры. */
export function IntroOverlay() {
  const running = useGameStore((state) => state.phase === 'intro')
  const [shown, setShown] = useState(running)
  if (running && !shown) setShown(true)

  useEffect(() => {
    if (running || !shown) return
    const timer = window.setTimeout(() => setShown(false), 1200)
    return () => window.clearTimeout(timer)
  }, [running, shown])

  if (!shown) return null
  return <Frame running={running} />
}

function Frame({ running }: { running: boolean }) {
  const { t, tx, fill } = useI18n()
  const riderName = useGuestName()
  const [beat, setBeat] = useState<Beat>(null)
  const { profile, site } = portfolioData

  useEffect(() => {
    if (!running) return
    let request = 0
    const watch = () => {
      setBeat(BEATS.find((item) => motion.intro >= item.from && motion.intro < item.to)?.name ?? null)
      request = requestAnimationFrame(watch)
    }
    watch()
    const onKey = (event: KeyboardEvent) => {
      if (event.repeat || !['Escape', 'Space', 'Enter'].includes(event.code)) return
      // Кнопка под фокусом сработает сама.
      if ((event.target as HTMLElement | null)?.tagName === 'BUTTON' && event.code !== 'Escape') return
      event.preventDefault()
      finishIntro()
    }
    window.addEventListener('keydown', onKey)
    return () => {
      cancelAnimationFrame(request)
      window.removeEventListener('keydown', onKey)
    }
  }, [running])

  const line = (name: Beat, side: string) => `intro-line ${side}${beat === name ? ' is-on' : ''}`
  return (
    <div className={running ? 'intro' : 'intro is-leaving'}>
      <div className={line('who', 'is-side')}>
        <strong>{riderName}</strong>
        <span>{t.intro.guest}</span>
      </div>
      <p className={line('motto', 'is-side')}>{tx(site.slogan)}</p>
      <div className={line('title', 'is-center')}>
        <div>
          <strong>{tx(site.title)}</strong>
          <span>{fill(t.intro.author, { name: tx(profile.name) })}</span>
        </div>
      </div>
      {running && (
        <button
          type="button"
          className="text-btn intro-skip"
          onClick={() => {
            audio.play('click')
            finishIntro()
          }}
        >
          {t.hud.skip}
        </button>
      )}
    </div>
  )
}
