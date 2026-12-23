import { Component, type ReactNode } from 'react'
import { useI18n } from '../i18n/useI18n.ts'
import { LanguageCorner } from '../ui/LanguageSwitch.tsx'
import { showResume } from './route.ts'

interface BoundaryState {
  message: string | null
}

export class ErrorBoundary extends Component<{ children: ReactNode }, BoundaryState> {
  state: BoundaryState = { message: null }

  static getDerivedStateFromError(error: Error): BoundaryState {
    return { message: error.message }
  }

  componentDidCatch(error: Error) {
    console.error('[kingdom] Не удалось показать игровой мир.', error)
  }

  render() {
    if (!this.state.message) return this.props.children
    return <LoadError />
  }
}

function LoadError() {
  const { t } = useI18n()
  return (
    <div className="loading">
      <LanguageCorner />
      <div className="loading-card frame">
        <h1>{t.error.title}</h1>
        <p>{t.error.body}</p>
        <button type="button" className="game-btn gold" onClick={showResume}>
          {t.loading.resume}
        </button>
      </div>
    </div>
  )
}
