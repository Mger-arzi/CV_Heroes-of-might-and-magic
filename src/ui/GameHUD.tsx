import { audio } from '../game/audio/AudioManager.ts'
import { startIntro } from '../game/intro.ts'
import { timeFromClock } from '../game/lighting/timeOfDay.ts'
import { useI18n } from '../i18n/useI18n.ts'
import { castleById, GUEST_NAME_LIMIT, useGameStore } from '../store/gameStore.ts'
import type { GraphicsLevel, HudPanel, TimeOfDay } from '../types/game.ts'
import { PLACES } from '../config/worldConfig.ts'
import { showResume } from '../app/route.ts'
import { Chronicle } from './Chronicle.tsx'
import { HorseIcon } from './HorseIcon.tsx'
import { Icon, type IconName } from './Icons.tsx'
import { InteractionHint } from './InteractionHint.tsx'
import { LanguageSwitch } from './LanguageSwitch.tsx'
import { isTouch } from './media.ts'
import { Minimap } from './Minimap.tsx'
import { useGuestName } from './useGuestName.ts'

const GRAPHICS: (GraphicsLevel | 'auto')[] = ['auto', 'ultra', 'high', 'medium', 'low']
const TIMES: TimeOfDay[] = ['morning', 'day', 'evening', 'night']
const TIME_ICONS: Record<TimeOfDay, IconName> = { morning: 'sunrise', day: 'sun', evening: 'sunset', night: 'moon' }

export function GameHUD() {
  const phase = useGameStore((state) => state.phase)
  const hero = useGameStore((state) => state.hero)
  const nearbyId = useGameStore((state) => state.nearbyCastleId)
  const panel = useGameStore((state) => state.panel)
  const visited = useGameStore((state) => state.journey.visited.length)
  const graphics = useGameStore((state) => state.graphics)
  const finale = useGameStore((state) => state.finale)
  const musicOn = useGameStore((state) => state.musicOn)
  const sfxOn = useGameStore((state) => state.sfxOn)
  const timeOfDay = useGameStore((state) => state.timeOfDay)
  const timeMode = useGameStore((state) => state.timeMode)
  const musicVolume = useGameStore((state) => state.musicVolume)
  const sfxVolume = useGameStore((state) => state.sfxVolume)
  const guestName = useGameStore((state) => state.guestName)
  const riderName = useGuestName()
  const { t, place, fill } = useI18n()
  const nearby = castleById(nearbyId)

  if (phase !== 'playing') return null

  const toggle = (name: HudPanel) => () => useGameStore.getState().togglePanel(name)

  return (
    <div className="hud">
      {!finale && (
        <>
          <section className="panel frame hero-card">
            <HorseIcon />
            <div>
              <strong>{riderName}</strong>
              <p aria-live="polite">{nearby ? fill(t.hud.atGates, { name: place(nearby.id, nearby.title) }) : t.status[hero.anim]}</p>
            </div>
          </section>

          <section className="panel frame top-actions">
            <Tool icon="book" label={`${t.chronicle.title}: ${fill(t.chronicle.progress, { done: String(visited), total: String(PLACES.length) })}`} open={panel === 'chronicle'} onClick={toggle('chronicle')} count={`${visited}/${PLACES.length}`} />
            <Tool icon={TIME_ICONS[timeOfDay]} label={`${t.hud.timeOfDay}: ${timeMode === 'auto' ? t.hud.auto : t.time[timeOfDay]}`} open={panel === 'time'} onClick={toggle('time')} />
            <Tool icon={sfxOn ? 'sound' : 'soundOff'} label={sfxOn ? t.hud.soundOn : t.hud.soundOff} muted={!sfxOn} onClick={() => useGameStore.getState().setSfxOn(!sfxOn)} />
            <Tool icon={musicOn ? 'music' : 'musicOff'} label={musicOn ? t.hud.musicOn : t.hud.musicOff} muted={!musicOn} onClick={toggleMusic} />
            <Tool icon="gear" label={t.hud.settings} open={panel === 'settings'} onClick={toggle('settings')} />
            <Tool icon="help" label={t.hud.help} open={panel === 'help'} onClick={toggle('help')} />
            <LanguageSwitch />
          </section>

          {panel === 'chronicle' && <Chronicle />}

          {panel === 'time' && (
            <section className="panel frame side-panel" aria-label={t.hud.timeOfDay}>
              <h2>{t.hud.timeOfDay}</h2>
              <button type="button" className="game-btn tiny" aria-pressed={timeMode === 'auto'} onClick={() => pickTime('auto')}>
                {t.hud.auto}
              </button>
              {TIMES.map((time) => (
                <button key={time} type="button" className="game-btn tiny" aria-pressed={timeMode === 'manual' && timeOfDay === time} onClick={() => pickTime(time)}>
                  <Icon name={TIME_ICONS[time]} />
                  {t.time[time]}
                </button>
              ))}
            </section>
          )}

          {panel === 'help' && (
            <section className="panel frame side-panel" aria-label={t.hud.help}>
              <h2>{t.hud.help}</h2>
              <dl className="help-list">
                {(isTouch ? t.hud.touchHelpList : t.hud.helpList).map(([key, action]) => (
                  <div key={key}>
                    <dt>{key}</dt>
                    <dd>{action}</dd>
                  </div>
                ))}
              </dl>
            </section>
          )}

          {panel === 'settings' && (
            <section className="panel frame side-panel settings" aria-label={t.hud.settings}>
              <h2>{t.hud.settings}</h2>
              <label>
                {t.hud.guestName}
                <input
                  type="text"
                  className="text-field"
                  value={guestName}
                  maxLength={GUEST_NAME_LIMIT}
                  placeholder={riderName}
                  autoComplete="given-name"
                  spellCheck={false}
                  onChange={(event) => useGameStore.getState().setGuestName(event.target.value)}
                />
              </label>
              <label>
                {t.hud.music}
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={musicVolume}
                  onChange={(event) => useGameStore.getState().setMusicVolume(Number(event.target.value))}
                />
              </label>
              <label>
                {t.hud.sound}
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={sfxVolume}
                  onChange={(event) => useGameStore.getState().setSfxVolume(Number(event.target.value))}
                />
              </label>
              <label>
                {t.graphics.label}
                <select value={graphics} onChange={(event) => useGameStore.getState().setGraphics(event.target.value as GraphicsLevel | 'auto')}>
                  {GRAPHICS.map((level) => (
                    <option key={level} value={level}>
                      {t.graphics[level]}
                    </option>
                  ))}
                </select>
              </label>
              <button type="button" className="game-btn tiny" onClick={showResume}>
                {t.loading.resume}
              </button>
              <button type="button" className="game-btn tiny" onClick={startIntro}>
                {t.hud.replay}
              </button>
              <button type="button" className="game-btn tiny" disabled={visited === 0} onClick={() => useGameStore.getState().resetJourney()}>
                {t.chronicle.restart}
              </button>
              {import.meta.env.DEV && <p className="muted">{t.hud.musicFile}</p>}
            </section>
          )}

          <Minimap />
          <InteractionHint />
          {!nearby && <p className="controls">{isTouch ? t.hud.touchControls : t.hud.controls}</p>}
        </>
      )}
    </div>
  )
}

/** Кнопка со значком. Подпись видна при наведении и читается вслух. */
function Tool({ icon, label, open, muted, count, onClick }: { icon: IconName; label: string; open?: boolean; muted?: boolean; count?: string; onClick: () => void }) {
  return (
    <button
      type="button"
      className={`game-btn icon-btn${muted ? ' is-muted' : ''}${count ? ' has-count' : ''}`}
      aria-label={label}
      aria-expanded={open}
      title={label}
      onClick={() => {
        audio.play('click')
        onClick()
      }}
    >
      <Icon name={icon} />
      {count}
    </button>
  )
}

function toggleMusic() {
  const next = !useGameStore.getState().musicOn
  useGameStore.getState().setMusicOn(next)
  if (next) audio.unlock()
  else audio.stopMusic()
}

function pickTime(value: 'auto' | TimeOfDay) {
  audio.play('click')
  const store = useGameStore.getState()
  if (value === 'auto') {
    store.setTimeMode('auto')
    store.setTimeOfDay(timeFromClock())
  } else {
    store.setTimeMode('manual')
    store.setTimeOfDay(value)
  }
  store.togglePanel('time')
}
