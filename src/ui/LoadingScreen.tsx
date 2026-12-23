import { useProgress } from '@react-three/drei'
import { useRef, useState, type FormEvent } from 'react'
import { audio } from '../game/audio/AudioManager.ts'
import { startIntro } from '../game/intro.ts'
import { useI18n } from '../i18n/useI18n.ts'
import { GUEST_NAME_LIMIT, useGameStore } from '../store/gameStore.ts'
import { LanguageCorner } from './LanguageSwitch.tsx'
import { isTouch } from './media.ts'
import { LoadingBar, StartCard } from './StartCard.tsx'

export function LoadingScreen() {
  const worldReady = useGameStore((state) => state.worldReady)
  const guestName = useGameStore((state) => state.guestName)
  const progress = useProgress((state) => state.progress)
  const [missing, setMissing] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)
  const { t } = useI18n()

  const start = (event: FormEvent) => {
    event.preventDefault()
    if (!guestName.trim()) {
      setMissing(true)
      inputRef.current?.focus()
      return
    }
    // Имя можно ввести, пока мир ещё грузится. Путь начнётся по кнопке.
    if (!worldReady) return
    audio.unlock()
    audio.play('click')
    startIntro()
  }

  return (
    <div className={worldReady ? 'loading is-ready' : 'loading'}>
      <LanguageCorner />
      <StartCard>
        <form className="guest-form" noValidate onSubmit={start}>
          <label htmlFor="guest-name">{t.loading.name}</label>
          <input
            ref={inputRef}
            id="guest-name"
            className="text-field"
            type="text"
            value={guestName}
            maxLength={GUEST_NAME_LIMIT}
            placeholder={t.loading.namePlaceholder}
            autoComplete="given-name"
            autoFocus={!isTouch}
            spellCheck={false}
            enterKeyHint="go"
            aria-invalid={missing}
            aria-describedby={missing ? 'guest-name-error' : undefined}
            onChange={(event) => {
              setMissing(false)
              useGameStore.getState().setGuestName(event.target.value)
            }}
          />
          {missing && (
            <p id="guest-name-error" className="field-error" role="alert">
              {t.loading.nameMissing}
            </p>
          )}
          {worldReady ? (
            <button type="submit" className="game-btn gold">
              {t.loading.begin}
            </button>
          ) : (
            <LoadingBar progress={progress} />
          )}
        </form>
      </StartCard>
    </div>
  )
}
