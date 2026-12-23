import { portfolioData } from '../../config/portfolioData.ts'
import { useI18n } from '../../i18n/useI18n.ts'
import type { ProjectItem } from '../../types/portfolio.ts'
import { contactLinks } from '../contactLinks.ts'
import { ModalFrame, OutLink, TechList } from './ModalFrame.tsx'
import { ProjectStory } from '../ProjectStory.tsx'

export function ProjectModal({ project, castleTitle }: { project: ProjectItem; castleTitle: string }) {
  const { t, tx } = useI18n()
  return (
    <ModalFrame title={project.title} subtitle={castleTitle}>
      {project.image && <img className="shot" src={project.image} alt={project.title} />}
      <p>{tx(project.description)}</p>
      <ProjectStory project={project} />
      <h3>{t.modal.technologies}</h3>
      <TechList items={project.technologies} />
      <div className="link-row">
        <OutLink href={project.url} label={project.url ? t.modal.openProject : t.modal.addUrl} />
        {project.repo && <OutLink href={project.repo} label={t.modal.code} />}
      </div>
    </ModalFrame>
  )
}

export function ExperienceModal({ castleTitle }: { castleTitle: string }) {
  const { t, tx } = useI18n()
  return (
    <ModalFrame title={t.modal.experience} subtitle={castleTitle}>
      {portfolioData.experience.map((job) => (
        <article key={job.id} className="job">
          <h3>{tx(job.role)}</h3>
          <p className="muted">
            {tx(job.company)} · {tx(job.period)}
          </p>
          <p>{tx(job.description)}</p>
          <ul>
            {job.achievements.map((item) => (
              <li key={item.en}>{tx(item)}</li>
            ))}
          </ul>
        </article>
      ))}
    </ModalFrame>
  )
}

export function SkillsModal({ castleTitle }: { castleTitle: string }) {
  const { t, tx } = useI18n()
  return (
    <ModalFrame title={t.modal.skills} subtitle={castleTitle}>
      <div className="skill-grid">
        {portfolioData.skills.filter((group) => import.meta.env.DEV || group.items.length > 0).map((group) => (
          <article key={group.id}>
            <h3>{tx(group.title)}</h3>
            <TechList items={group.items} />
          </article>
        ))}
      </div>
    </ModalFrame>
  )
}

export function ContactModal({ castleTitle }: { castleTitle: string }) {
  const { t } = useI18n()
  const links = contactLinks(t.modal.email)
  const empty = links.every((item) => !item.href)
  return (
    <ModalFrame title={t.modal.contact} subtitle={castleTitle}>
      {empty && <p>{import.meta.env.DEV ? t.modal.contactsHint : t.resume.noLinks}</p>}
      <div className="contact-list">
        {links.map((item) => (
          <OutLink key={item.label} href={item.href} label={item.label} />
        ))}
      </div>
    </ModalFrame>
  )
}
