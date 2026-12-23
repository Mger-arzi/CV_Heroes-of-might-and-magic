export type Locale = 'ru' | 'en'

export interface L10n {
  ru: string
  en: string
}

export function L(ru: string, en: string): L10n {
  return { ru, en }
}

export function fill(template: string, vars: Record<string, string>) {
  return template.replace(/\{(\w+)\}/g, (_, key: string) => vars[key] ?? '')
}

export const PLACE_IDS = [
  'castle-projects-1',
  'castle-projects-2',
  'castle-projects-3',
  'castle-projects-4',
  'site-experience',
  'site-skills',
  'site-contact',
] as const

export type PlaceId = (typeof PLACE_IDS)[number]

export function isPlaceId(id: string): id is PlaceId {
  return (PLACE_IDS as readonly string[]).includes(id)
}
