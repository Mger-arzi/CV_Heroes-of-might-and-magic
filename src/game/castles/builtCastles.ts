import type { CastleStyle } from '../../types/game.ts'
import { azureCastle } from './azureCastle.ts'
import { ivoryCastle } from './ivoryCastle.ts'
import type { CastlePlan } from './masonry.ts'
import { sandCastle } from './sandCastle.ts'
import { wingedCastle } from './wingedCastle.ts'

export interface BuiltCastleConfig {
  plan: () => CastlePlan
  /** Геральдический цвет: флаги и знамёна. */
  accent: string
  /** Где стоят знамёна у дороги: в обе стороны от оси и вперёд. */
  banner: { x: number; z: number }
  /** Высота подписи, если замок выше обычной. */
  label?: number
}

/** Замки, собранные кодом. */
export const BUILT: Record<CastleStyle, BuiltCastleConfig> = {
  azure: { plan: azureCastle, accent: '#2c5fa3', banner: { x: 2.15, z: 7.1 } },
  winged: { plan: wingedCastle, accent: '#2a409c', banner: { x: 2.3, z: 5.9 }, label: 15.4 },
  sand: { plan: sandCastle, accent: '#c08a2b', banner: { x: 2.3, z: 5.6 } },
  ivory: { plan: ivoryCastle, accent: '#a3282f', banner: { x: 2.2, z: 5.2 }, label: 10.4 },
}
