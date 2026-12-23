import type { L10n } from '../i18n/l10n.ts'

export interface Profile {
  name: L10n
  role: L10n
  description: L10n
  stack: string[]
}

export interface ProjectItem {
  id: string
  /** Название проекта остаётся как есть: это имя, а не фраза интерфейса. */
  title: string
  description: L10n
  technologies: string[]
  /** Оставьте пустым, пока нет настоящей ссылки. */
  url: string
  /** Необязательные поля. Заполненные появятся в окне замка и в резюме. */
  repo?: string
  /** Снимок экрана из папки public, например '/projects/crm.webp'. */
  image?: string
  task?: L10n
  solution?: L10n
  result?: L10n
}

export interface ExperienceItem {
  id: string
  company: L10n
  role: L10n
  period: L10n
  description: L10n
  achievements: L10n[]
}

export interface SkillGroup {
  id: string
  title: L10n
  items: string[]
}

export interface Contacts {
  email: string
  github: string
  telegram: string
  linkedin: string
  other: { label: string; url: string }[]
}

export interface SiteCopy {
  title: L10n
  slogan: L10n
  loadingText: L10n
  /** Как звать всадника, пока гость не представился. Например, если он пришёл по прямой ссылке. */
  heroName: L10n
  meta: L10n
}

export interface PortfolioData {
  site: SiteCopy
  profile: Profile
  projects: ProjectItem[]
  experience: ExperienceItem[]
  skills: SkillGroup[]
  contacts: Contacts
}
