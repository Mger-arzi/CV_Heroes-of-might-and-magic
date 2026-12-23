import { PLACES } from '../config/worldConfig.ts'
import { visitPlace } from '../game/commands.ts'
import { useI18n } from '../i18n/useI18n.ts'
import { useGameStore } from '../store/gameStore.ts'
import { Icon } from './Icons.tsx'
import { projectTitle } from './placeInfo.ts'

/** Список всех мест: где уже были и куда ещё можно отправить всадника. */
export function Chronicle() {
  const visited = useGameStore((state) => state.journey.visited)
  const { t, place, fill } = useI18n()

  return (
    <section className="panel frame side-panel" aria-label={t.chronicle.title}>
      <h2>{t.chronicle.title}</h2>
      <p className="muted">{fill(t.chronicle.progress, { done: String(visited.length), total: String(PLACES.length) })}</p>
      <ul className="chronicle">
        {PLACES.map((item) => {
          const seen = visited.includes(item.id)
          const project = projectTitle(item)
          return (
            <li key={item.id}>
              <button
                type="button"
                className="game-btn tiny"
                onClick={() => {
                  useGameStore.getState().togglePanel('chronicle')
                  visitPlace(item)
                }}
              >
                <span className={seen ? 'seal is-seen' : 'seal'}>{seen && <Icon name="check" />}</span>
                <span className="chronicle-name">
                  {project ?? place(item.id, item.title)}
                  {project && <small>{place(item.id, item.title)}</small>}
                </span>
                {seen && <span className="sr-only">{t.chronicle.seen}</span>}
              </button>
            </li>
          )
        })}
      </ul>
      <p className="muted">{t.chronicle.hint}</p>
    </section>
  )
}
