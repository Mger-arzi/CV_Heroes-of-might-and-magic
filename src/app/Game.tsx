import { useEffect } from 'react'
import { GameCanvas } from '../game/GameCanvas.tsx'
import { closeCastle, closeFinale, openCastle, startAtPlace } from '../game/commands.ts'
import { useI18n } from '../i18n/useI18n.ts'
import { useGameStore } from '../store/gameStore.ts'
import { GameHUD } from '../ui/GameHUD.tsx'
import { IntroOverlay } from '../ui/IntroOverlay.tsx'
import { LoadingScreen } from '../ui/LoadingScreen.tsx'
import { Finale } from '../ui/modals/Finale.tsx'
import { PortfolioModal } from '../ui/modals/PortfolioModal.tsx'
import { reliefImage } from '../ui/minimapRelief.ts'
import { placeFromHash } from './route.ts'

export function Game() {
  const phase = useGameStore((state) => state.phase)
  const worldReady = useGameStore((state) => state.worldReady)
  const openCastleId = useGameStore((state) => state.openCastleId)
  const finale = useGameStore((state) => state.finale)
  const { t } = useI18n()

  // Землю для мини-карты считаем, пока открыт стартовый экран: во время игры это была бы заминка.
  useEffect(() => {
    if (!worldReady) return
    const timer = window.setTimeout(reliefImage, 500)
    return () => window.clearTimeout(timer)
  }, [worldReady])

  // Ссылка на раздел: при загрузке ведёт прямо к воротам, во время игры открывает окно.
  useEffect(() => {
    if (!worldReady) return
    const follow = () => {
      const place = placeFromHash(window.location.hash)
      const state = useGameStore.getState()
      if (!place || state.openCastleId === place.id) return
      if (state.phase !== 'playing') {
        startAtPlace(place)
        return
      }
      closeCastle()
      closeFinale()
      openCastle(place.id)
    }
    follow()
    window.addEventListener('hashchange', follow)
    return () => window.removeEventListener('hashchange', follow)
  }, [worldReady])

  return (
    <div className="game-root">
      <GameCanvas />
      <GameHUD />
      <IntroOverlay />
      {(phase === 'loading' || phase === 'ready') && <LoadingScreen />}
      {openCastleId && <button type="button" className="dim" aria-label={t.hud.close} tabIndex={-1} onClick={closeCastle} />}
      {/* key: при переходе между местами окно открывается заново, с прокруткой в начале. */}
      {openCastleId && <PortfolioModal key={openCastleId} castleId={openCastleId} />}
      {finale && <Finale />}
    </div>
  )
}
