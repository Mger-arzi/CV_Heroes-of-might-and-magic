import { Html } from '@react-three/drei'
import { PLACES, type PlaceConfig } from '../config/worldConfig.ts'
import { useI18n } from '../i18n/useI18n.ts'
import { useGameStore } from '../store/gameStore.ts'
import { Icon } from './Icons.tsx'
import { projectTitle } from './placeInfo.ts'

/** Ниже HUD (z-index 5), чтобы подписи не вылезали поверх панелей и окон. */
const LAYER: [number, number] = [4, 0]

/** Подпись над постройкой: имя, проект внутри и отметка, если здесь уже были. */
export function MapLabel({ place, height }: { place: PlaceConfig; height: number }) {
  const { place: placeName } = useI18n()
  const playing = useGameStore((state) => state.phase === 'playing')
  const visited = useGameStore((state) => state.journey.visited.includes(place.id))
  if (!playing) return null
  const project = projectTitle(place)
  return (
    <Html position={[0, height, 0]} center zIndexRange={LAYER} style={{ pointerEvents: 'none' }}>
      <div className={place.section === 'project' ? 'map-label' : 'map-label is-section'} style={{ animationDelay: `${0.15 + PLACES.indexOf(place) * 0.12}s` }}>
        <strong>
          {placeName(place.id, place.title)}
          {visited && <Icon name="check" />}
        </strong>
        {project && <span>{project}</span>}
      </div>
    </Html>
  )
}
