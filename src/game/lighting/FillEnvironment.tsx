import { Environment } from '@react-three/drei'

/**
 * CC0, Poly Haven: «Kloofendal 48d Partly Cloudy (Pure Sky)», 1k.
 * Только заполняющий свет и отражения. Солнце, туман и небо задаёт DayNightCycle.
 */
export function FillEnvironment() {
  return <Environment files="/hdri/kloofendal_48d_partly_cloudy_puresky_1k.hdr" background={false} environmentIntensity={0.34} />
}
