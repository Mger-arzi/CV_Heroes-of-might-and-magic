import { leaveResume } from '../../app/route.ts'
import { portfolioData } from '../../config/portfolioData.ts'
import { useI18n } from '../../i18n/useI18n.ts'
import { contactLinks } from '../contactLinks.ts'
import { LanguageSwitch } from '../LanguageSwitch.tsx'
import { ProjectStory } from '../ProjectStory.tsx'
import './resume.css'

/** Всё портфолио одной страницей: для спешащих, для телефона, для экранного диктора и для печати. */
export function ResumePage() {
  const { t, tx } = useI18n()
  const { profile, projects, experience, skills } = portfolioData
  const links = contactLinks(t.modal.email).filter((item) => item.href)

  return (
    <div className="resume-view">
      <nav className="resume-bar">
        <button type="button" className="game-btn" onClick={leaveResume}>
          {t.resume.toGame}
        </button>
        <span className="resume-tools">
          <button type="button" className="game-btn" onClick={() => window.print()}>
            {t.resume.print}
          </button>
          <LanguageSwitch />
        </span>
      </nav>

      <main className="resume">
        <header>
          <h1>{tx(profile.name)}</h1>
          <p className="resume-role">{tx(profile.role)}</p>
          <p className="resume-lead">{tx(profile.description)}</p>
          {links.length > 0 ? (
            <ul className="resume-links">
              {links.map((item) => (
                <li key={item.label}>
                  {item.label}: <a href={item.href}>{item.text.replace(/^https?:\/\//, '')}</a>
                </li>
              ))}
            </ul>
          ) : (
            <p className="resume-meta">{import.meta.env.DEV ? t.modal.contactsHint : t.resume.noLinks}</p>
          )}
        </header>

        <section aria-labelledby="resume-projects">
          <h2 id="resume-projects">{t.resume.projects}</h2>
          <div className="resume-projects">
            {projects.map((project) => (
              <article key={project.id}>
                {project.image && <img src={project.image} alt="" loading="lazy" />}
                <h3>{project.title}</h3>
                <p>{tx(project.description)}</p>
                <ProjectStory project={project} />
                <p className="resume-meta">{project.technologies.join(' · ')}</p>
                {(project.url || project.repo) && (
                  <p className="resume-project-links">
                    {project.url && <a href={project.url}>{t.modal.openProject}</a>}
                    {project.repo && <a href={project.repo}>{t.modal.code}</a>}
                  </p>
                )}
              </article>
            ))}
          </div>
        </section>

        <section aria-labelledby="resume-experience">
          <h2 id="resume-experience">{t.modal.experience}</h2>
          {experience.map((job) => (
            <article key={job.id} className="resume-job">
              <p className="resume-meta">{tx(job.period)}</p>
              <div>
                <h3>{tx(job.role)}</h3>
                <p className="resume-company">{tx(job.company)}</p>
                <p>{tx(job.description)}</p>
                <ul>
                  {job.achievements.map((item) => (
                    <li key={item.en}>{tx(item)}</li>
                  ))}
                </ul>
              </div>
            </article>
          ))}
        </section>

        <section aria-labelledby="resume-skills">
          <h2 id="resume-skills">{t.modal.skills}</h2>
          <dl className="resume-skills">
            {skills
              .filter((group) => group.items.length > 0)
              .map((group) => (
                <div key={group.id}>
                  <dt>{tx(group.title)}</dt>
                  <dd>{group.items.join(', ')}</dd>
                </div>
              ))}
          </dl>
        </section>
      </main>
    </div>
  )
}
