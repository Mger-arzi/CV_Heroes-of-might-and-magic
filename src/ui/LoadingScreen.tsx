import { useProgress } from '@react-three/drei'
import { audio } from '../game/audio/AudioManager.ts'
import { startIntro } from '../game/intro.ts'
import { useI18n } from '../i18n/useI18n.ts'
import { useGameStore } from '../store/gameStore.ts'
import { LanguageCorner } from './LanguageSwitch.tsx'
import { LoadingBar, StartCard } from './StartCard.tsx'

export function LoadingScreen() {
  const worldReady = useGameStore((state) => state.worldReady)
  const progress = useProgress((state) => state.progress)
  const { t } = useI18n()

  const start = () => {
    audio.unlock()
    audio.play('click')
    startIntro()
  }

  return (
    <div className={worldReady ? 'loading is-ready' : 'loading'}>
      <LanguageCorner />
      <StartCard>
        {worldReady ? (
          <button type="button" className="game-btn gold" onClick={start}>
            {t.loading.begin}
          </button>
        ) : (
          <LoadingBar progress={progress} />
        )}
      </StartCard>
    </div>
  )
}
