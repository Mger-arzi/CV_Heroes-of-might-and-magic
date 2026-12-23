import { useGameStore } from '../store/gameStore.ts'
import { fill, type L10n } from './l10n.ts'
import { placeName, ui } from './messages.ts'

export function useI18n() {
  const language = useGameStore((state) => state.language)
  return {
    language,
    t: ui[language],
    tx: (value: L10n) => value[language],
    place: (id: string, fallback: string) => placeName(language, id, fallback),
    fill,
  }
}
