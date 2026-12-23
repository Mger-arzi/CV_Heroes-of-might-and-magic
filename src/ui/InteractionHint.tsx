import { openCastle } from '../game/commands.ts'
import { useI18n } from '../i18n/useI18n.ts'
import { castleById, useGameStore } from '../store/gameStore.ts'
import { isTouch } from './media.ts'

export function InteractionHint() {
  const nearbyId = useGameStore((state) => state.nearbyCastleId)
  const busy = useGameStore((state) => Boolean(state.openCastleId ?? state.panel) || state.finale)
  const { t, place } = useI18n()
  const castle = castleById(nearbyId)
  if (!castle || busy) return null

  return (
    <button type="button" className="hint frame" onClick={() => openCastle(castle.id)}>
      <strong>{place(castle.id, castle.title)}</strong>
      <span>{isTouch ? t.hud.touchEnter : t.hud.enter}</span>
    </button>
  )
}
