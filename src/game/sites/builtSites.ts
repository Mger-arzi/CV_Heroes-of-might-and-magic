import type { SiteConfig } from '../../config/worldConfig.ts'
import type { CastlePlan } from '../castles/masonry.ts'
import { contactTower } from './contactTower.ts'
import { experienceTower } from './experienceTower.ts'
import { skillsTemple } from './skillsTemple.ts'

/** Постройки разделов, собранные кодом, и цвет их флагов. */
export const BUILT_SITES: Record<SiteConfig['section'], { plan: () => CastlePlan; accent: string }> = {
  experience: { plan: experienceTower, accent: '#2f8a96' },
  skills: { plan: skillsTemple, accent: '#6a4aa3' },
  contact: { plan: contactTower, accent: '#c96f22' },
}
