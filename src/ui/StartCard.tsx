import type { ReactNode } from 'react'
import { showResume } from '../app/route.ts'
import { portfolioData } from '../config/portfolioData.ts'
import { useI18n } from '../i18n/useI18n.ts'

/** Титул портфолио. Одинаков, пока грузится мир и когда он готов. */
export function StartCard({ children, link = true }: { children: ReactNode; link?: boolean }) {
  const { t, tx } = useI18n()
  const { site, profile } = portfolioData
  return (
    <div className="loading-card frame">
      <CastleMark />
      <p className="eyebrow">{tx(profile.role)}</p>
      <h1>{tx(site.title)}</h1>
      <p className="slogan">{tx(site.slogan)}</p>
      <p className="profile-name">{tx(profile.name)}</p>
      <p className="profile-copy">{tx(profile.description)}</p>
      <ul className="stack">
        {profile.stack.map((item) => (
          <li key={item}>{item}</li>
        ))}
      </ul>
      {children}
      {link && (
        <button type="button" className="text-btn" onClick={showResume}>
          {t.loading.resume}
        </button>
      )}
    </div>
  )
}

export function LoadingBar({ progress }: { progress: number }) {
  const { tx } = useI18n()
  return (
    <div className="loading-status" role="status">
      <span>{tx(portfolioData.site.loadingText)}</span>
      <span className="loading-bar" aria-hidden="true">
        <span style={{ transform: `scaleX(${Math.max(0.04, progress / 100)})` }} />
      </span>
    </div>
  )
}

function CastleMark() {
  return (
    <svg className="castle-mark" viewBox="0 0 120 80" aria-hidden="true">
      <path d="M10 70 V34 H24 V22 H34 V34 H46 V16 H58 V34 H74 V22 H84 V34 H98 V70 Z" />
      <path d="M46 70 V48 H62 V70" />
    </svg>
  )
}
