import { useI18n } from '../i18n/useI18n.ts'
import type { ProjectItem } from '../types/portfolio.ts'

/** Задача, решение и результат. Показываются только заполненные. */
export function ProjectStory({ project }: { project: ProjectItem }) {
  const { t, tx } = useI18n()
  const parts = [
    { title: t.modal.task, text: project.task },
    { title: t.modal.solution, text: project.solution },
    { title: t.modal.result, text: project.result },
  ]
  return parts.map(
    ({ title, text }) =>
      text && (
        <section key={title}>
          <h3>{title}</h3>
          <p>{tx(text)}</p>
        </section>
      ),
  )
}
