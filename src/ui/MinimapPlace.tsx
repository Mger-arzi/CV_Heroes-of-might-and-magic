import type { PlaceConfig } from '../config/worldConfig.ts'

/** Крыши на карте того же цвета, что и у замка. У построек свои цвета. */
const ROOFS: Record<string, string> = {
  azure: '#3569b0',
  winged: '#3a50b8',
  sand: '#d09a34',
  ivory: '#b5343a',
  experience: '#2f8a96',
  skills: '#7a55b8',
  contact: '#d9812f',
}

/** Значок места: рисунок, отметка о посещении и пульсирующий круг, если здесь ещё не были. */
export function MinimapPlace({ place, name, visited, onHover, onVisit }: { place: PlaceConfig; name: string; visited: boolean; onHover: (name: string | null) => void; onVisit: () => void }) {
  const castle = 'style' in place
  const roof = ROOFS[castle ? place.style : place.section]
  return (
    <g transform={`translate(${place.position.x} ${place.position.z})`}>
      <g className="map-upright">
        <g
          className={visited ? 'map-place is-visited' : 'map-place'}
          onPointerEnter={() => onHover(name)}
          onPointerLeave={() => onHover(null)}
          onClick={(event) => {
            event.stopPropagation()
            onVisit()
          }}
        >
          <circle className="map-hit" cy={-2.4} r={7} />
          {!visited && <circle className="map-pulse" cy={-1.6} r={6.2} />}
          <ellipse className="map-shade" cx={1} cy={2.7} rx={6} ry={1.7} />
          {castle ? <CastleDrawing roof={roof} /> : place.section === 'experience' ? <TowerDrawing roof={roof} /> : place.section === 'skills' ? <SpiresDrawing roof={roof} /> : <KeepDrawing flag={roof} />}
          {visited && (
            <g transform="translate(4.6 -7.6)">
              <circle className="map-seal" r={2.5} />
              <path className="map-check" d="M-1.2 0.1-.3 1 1.3-.9" />
            </g>
          )}
        </g>
      </g>
    </g>
  )
}

function CastleDrawing({ roof }: { roof: string }) {
  return (
    <g className="map-ink">
      <path fill="#d8cbb0" d="M-3.4 2.8V-2.6h1.1v.9h1.2v-.9h2.2v.9h1.2v-.9h1.1v5.4z" />
      <path fill="#efe4cb" d="M-5.4 2.8V-3.6h2.7v6.4zM2.7 2.8V-3.6h2.7v6.4z" />
      <path fill={roof} d="M-5.9-3.5-4.05-7.4-2.2-3.5zM2.2-3.5 4.05-7.4 5.9-3.5z" />
      <path fill="#efe4cb" d="M-1.3-2.4v-2.8h2.6v2.8z" />
      <path fill={roof} d="M-1.8-5.1 0-8.6 1.8-5.1z" />
      <path fill="#f0c860" d="M0-8.5v-2.4l2.1.8L0-9.4z" />
      <path fill="#4a2f18" d="M-1.1 2.8V.8a1.1 1.1 0 0 1 2.2 0v2z" />
      <path className="map-window" d="M-4.4-1.8h.8v1.2h-.8zM3.6-1.8h.8v1.2h-.8z" />
    </g>
  )
}

function TowerDrawing({ roof }: { roof: string }) {
  return (
    <g className="map-ink">
      <path fill="#a9835a" d="M-2.2 2.8-1.7-4.6h3.4l.5 7.4z" />
      <path fill="#e6d3a8" d="M-2.2-4.2v-2h4.4v2z" />
      <path fill={roof} d="M-2.9-6.1 0-9.8 2.9-6.1z" />
      <circle fill="#f0c860" cy={-2} r={1.1} />
      <path fill="#4a2f18" d="M-.7 2.8V1h1.4v1.8z" />
    </g>
  )
}

function SpiresDrawing({ roof }: { roof: string }) {
  return (
    <g className="map-ink">
      <path fill="#d9d2c4" d="M-3.9 2.8v-4.2h2.2v4.2zM1.7 2.8v-4.2h2.2v4.2z" />
      <path fill={roof} d="M-4.4-1.3-2.8-5.6-1.2-1.3zM1.2-1.3 2.8-5.6 4.4-1.3z" />
      <path fill="#efe9dc" d="M-1.7 2.8v-6h3.4v6z" />
      <path fill={roof} d="M-2.2-3 0-9.6 2.2-3z" />
      <path fill="#4a2f18" d="M-.7 2.8V1.2h1.4v1.6z" />
      <path className="map-window" d="M-.5-1.7h1v1.4h-1z" />
    </g>
  )
}

function KeepDrawing({ flag }: { flag: string }) {
  return (
    <g className="map-ink">
      <path fill="#d5cbb6" d="M-2.9 2.8v-6.4h5.8v6.4z" />
      <path fill="#e9e0cc" d="M-3.6-3.4v-2.8h1.5v1h1.3v-1H.8v1h1.3v-1h1.5v2.8z" />
      <path fill={flag} d="M0-5.4v-4l2.9 1.1L0-7.2z" />
      <path fill="#4a2f18" d="M-1 2.8V1a1 1 0 0 1 2 0v1.8z" />
      <path className="map-window" d="M-1.9-1.8h.9v1.3h-.9zM1-1.8h.9v1.3H1z" />
    </g>
  )
}
