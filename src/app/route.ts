import { PLACES, type PlaceConfig } from '../config/worldConfig.ts'

export const RESUME_HASH = '#resume'

/** Адрес раздела: #project-01, #experience, #skills, #contact. */
export function placeHash(place: PlaceConfig): string {
  return `#${('projectId' in place && place.projectId) || place.section}`
}

export function placeFromHash(hash: string): PlaceConfig | undefined {
  return PLACES.find((place) => placeHash(place) === hash)
}

export function showResume() {
  window.location.hash = RESUME_HASH
}

export function leaveResume() {
  window.location.hash = ''
}

/** Меняет адрес без новой записи в истории: «Назад» не заставляет проходить все открытые окна. */
export function showHash(hash: string) {
  if (window.location.hash === hash) return
  window.history.replaceState(null, '', hash || window.location.pathname + window.location.search)
}
