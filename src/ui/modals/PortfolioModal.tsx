import { portfolioData } from '../../config/portfolioData.ts'
import { useI18n } from '../../i18n/useI18n.ts'
import { castleById } from '../../store/gameStore.ts'
import { ContactModal, ExperienceModal, ProjectModal, SkillsModal } from './PortfolioSections.tsx'

export function PortfolioModal({ castleId }: { castleId: string }) {
  const { place } = useI18n()
  const castle = castleById(castleId)
  if (!castle) return null
  const castleTitle = place(castle.id, castle.title)

  if (castle.section === 'project') {
    const project = portfolioData.projects.find((item) => item.id === castle.projectId)
    if (!project) return null
    return <ProjectModal project={project} castleTitle={castleTitle} />
  }
  if (castle.section === 'experience') return <ExperienceModal castleTitle={castleTitle} />
  if (castle.section === 'skills') return <SkillsModal castleTitle={castleTitle} />
  return <ContactModal castleTitle={castleTitle} />
}
