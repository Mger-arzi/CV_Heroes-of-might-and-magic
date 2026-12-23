import { portfolioData } from '../config/portfolioData.ts'
import { useI18n } from '../i18n/useI18n.ts'
import { useGameStore } from '../store/gameStore.ts'

/** Имя всадника: гость или безымянный путник. */
export function useGuestName(): string {
  const name = useGameStore((state) => state.guestName).trim()
  const { tx } = useI18n()
  return name || tx(portfolioData.site.heroName)
}
