import { showResume } from '../../app/route.ts'
import { SITES } from '../../config/worldConfig.ts'
import { closeFinale, openCastle } from '../../game/commands.ts'
import { useI18n } from '../../i18n/useI18n.ts'
import { useGuestName } from '../useGuestName.ts'
import { ModalFrame } from './ModalFrame.tsx'

/** Последняя страница летописи: гость видел всё, самое время предложить знакомство. */
export function Finale() {
  const { t, fill } = useI18n()
  const name = useGuestName()
  const contact = SITES.find((site) => site.section === 'contact')
  return (
    <ModalFrame title={fill(t.finale.title, { name })} className="is-finale" place={false} onClose={closeFinale}>
      <p>{t.finale.body}</p>
      <div className="link-row">
        {contact && (
          <button
            type="button"
            className="game-btn gold"
            onClick={() => {
              closeFinale()
              openCastle(contact.id)
            }}
          >
            {t.finale.contact}
          </button>
        )}
        <button
          type="button"
          className="game-btn"
          onClick={() => {
            closeFinale()
            showResume()
          }}
        >
          {t.loading.resume}
        </button>
        <button type="button" className="game-btn" onClick={closeFinale}>
          {t.finale.stay}
        </button>
      </div>
    </ModalFrame>
  )
}
