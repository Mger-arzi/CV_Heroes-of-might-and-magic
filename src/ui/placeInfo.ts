import { portfolioData } from '../config/portfolioData.ts'
import type { PlaceConfig } from '../config/worldConfig.ts'

/** Название проекта, который живёт в замке. У остальных построек его нет. */
export function projectTitle(place: PlaceConfig): string | null {
  if (!('projectId' in place)) return null
  return portfolioData.projects.find((project) => project.id === place.projectId)?.title ?? null
}
