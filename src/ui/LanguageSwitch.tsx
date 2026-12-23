import { audio } from '../game/audio/AudioManager.ts'
import { useI18n } from '../i18n/useI18n.ts'
import type { Locale } from '../i18n/l10n.ts'
import { useGameStore } from '../store/gameStore.ts'

const OPTIONS: Locale[] = ['ru', 'en']

export function LanguageSwitch() {
  const language = useGameStore((state) => state.language)
  const { t } = useI18n()

  return (
    <div className="lang-switch" role="group" aria-label={t.lang.label}>
      {OPTIONS.map((code) => (
        <button
          key={code}
          type="button"
          aria-pressed={language === code}
          onClick={() => {
            if (language === code) return
            audio.play('click')
            useGameStore.getState().setLanguage(code)
          }}
        >
          {code === 'ru' ? 'RU' : 'EN'}
        </button>
      ))}
    </div>
  )
}

export function LanguageCorner() {
  return (
    <div className="loading-lang">
      <LanguageSwitch />
    </div>
  )
}
