import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { PLACES } from '../../config/worldConfig.ts'
import { closeCastle, nextPlace, visitPlace } from '../../game/commands.ts'
import { useGameStore } from '../../store/gameStore.ts'
import { useI18n } from '../../i18n/useI18n.ts'
import { Icon } from '../Icons.tsx'

const FOCUSABLE = 'a[href], button:not(:disabled), input, [tabindex="0"]'

interface ModalFrameProps {
  title: string
  subtitle?: string
  className?: string
  /** Кнопка «Скопировать ссылку» и переход к следующему месту. */
  place?: boolean
  onClose?: () => void
  children: ReactNode
}

export function ModalFrame({ title, subtitle = title, className = '', place = true, onClose = closeCastle, children }: ModalFrameProps) {
  const { t } = useI18n()
  const frame = useRef<HTMLElement>(null)

  // Пока окно открыто, фокус остаётся внутри, а после закрытия возвращается туда, где был.
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null
    frame.current?.focus()
    return () => before?.focus?.()
  }, [])

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key !== 'Tab' || !frame.current) return
    const items = [...frame.current.querySelectorAll<HTMLElement>(FOCUSABLE)]
    if (items.length === 0) return
    const first = items[0]
    const last = items[items.length - 1]
    const active = document.activeElement
    if (event.shiftKey && (active === first || active === frame.current)) {
      event.preventDefault()
      last.focus()
    } else if (!event.shiftKey && active === last) {
      event.preventDefault()
      first.focus()
    }
  }

  return (
    <section ref={frame} className={`modal frame ${className}`} role="dialog" aria-modal="true" aria-label={title} tabIndex={-1} onKeyDown={onKeyDown}>
      <header className="modal-head">
        <div>
          {subtitle !== title && <p>{subtitle}</p>}
          <h2>{title}</h2>
        </div>
        <div className="modal-tools">
          {place && <CopyLink />}
          <button type="button" className="game-btn icon-btn" aria-label={t.hud.close} title={t.hud.close} onClick={onClose}>
            <Icon name="close" />
          </button>
        </div>
      </header>
      <div className="modal-body">{children}</div>
      {place && <NextStop />}
    </section>
  )
}

function CopyLink() {
  const { t } = useI18n()
  const [copied, setCopied] = useState(false)
  useEffect(() => {
    if (!copied) return
    const timer = window.setTimeout(() => setCopied(false), 2000)
    return () => window.clearTimeout(timer)
  }, [copied])
  // На http-адресе в локальной сети буфер обмена недоступен.
  if (!navigator.clipboard) return null
  const label = copied ? t.modal.copied : t.modal.copyLink
  return (
    <>
      <span className="copied" role="status">{copied && t.modal.copied}</span>
      <button type="button" className="game-btn icon-btn" aria-label={label} title={label} onClick={() => navigator.clipboard.writeText(window.location.href).then(() => setCopied(true), () => {})}>
        <Icon name={copied ? 'check' : 'link'} />
      </button>
    </>
  )
}

/** Подсказывает, куда ехать дальше. Всадник отправляется сразу после закрытия окна. */
function NextStop() {
  const { t, place, fill } = useI18n()
  const visited = useGameStore((state) => state.journey.visited)
  const next = useMemo(() => nextPlace(visited), [visited])
  return (
    <footer className="modal-foot">
      <span className="muted">{fill(t.chronicle.progress, { done: String(visited.length), total: String(PLACES.length) })}</span>
      {next && (
        <button
          type="button"
          className="game-btn"
          onClick={() => {
            closeCastle()
            visitPlace(next)
          }}
        >
          {fill(t.modal.next, { name: place(next.id, next.title) })}
          <Icon name="next" />
        </button>
      )}
    </footer>
  )
}

export function TechList({ items }: { items: string[] }) {
  const { t } = useI18n()
  if (items.length === 0) return import.meta.env.DEV && <p className="muted">{t.modal.addItems}</p>
  return (
    <ul className="stack">
      {items.map((item) => (
        <li key={item}>{item}</li>
      ))}
    </ul>
  )
}

/** Пустая ссылка видна только при разработке, чтобы не забыть её заполнить. */
export function OutLink({ href, label }: { href: string; label: string }) {
  if (!href.trim()) {
    if (!import.meta.env.DEV) return null
    return (
      <button type="button" className="game-btn" disabled>
        {label}
      </button>
    )
  }
  return (
    <a className="game-btn" href={href} target="_blank" rel="noreferrer">
      {label}
    </a>
  )
}
