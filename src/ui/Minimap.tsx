import { useEffect, useRef, useState, type MouseEvent } from 'react'
import { PLACES, SPAWN } from '../config/worldConfig.ts'
import { audio } from '../game/audio/AudioManager.ts'
import { commandMoveTo, returnHome, visitPlace } from '../game/commands.ts'
import { motion } from '../game/motion.ts'
import { POLY_EDGES } from '../game/navigation/RoadGraph.ts'
import { useI18n } from '../i18n/useI18n.ts'
import { useGameStore } from '../store/gameStore.ts'
import { Icon } from './Icons.tsx'
import { MinimapPlace } from './MinimapPlace.tsx'
import { paintMap } from './minimapArt.ts'
import { MAP_RADIUS } from './minimapRelief.ts'

/** Ширина кольца с компасом в единицах карты. */
const RING = 8
const FULL = MAP_RADIUS + RING
const VIEW = `${-FULL} ${-FULL} ${FULL * 2} ${FULL * 2}`
const DISC = `M${-MAP_RADIUS} 0a${MAP_RADIUS} ${MAP_RADIUS} 0 1 0 ${MAP_RADIUS * 2} 0a${MAP_RADIUS} ${MAP_RADIUS} 0 1 0 ${-MAP_RADIUS * 2} 0z`
const TICKS = Array.from({ length: 48 }, (_, i) => i).filter((i) => i % 12)
/** Дороги рисуются поверх полупрозрачной земли, иначе они теряются на фоне игры. */
const ROADS = POLY_EDGES.map((edge) => `M${edge.points.map((point) => `${point.x.toFixed(1)} ${point.z.toFixed(1)}`).join('L')}`).join('')
/** Угол, под которым камера смотрит на карту в начале игры. */
const BASE_SPIN = Math.PI / 4

/** Круглая карта. Она повёрнута так же, как вид на экране: что сверху там, то сверху и здесь. */
export function Minimap() {
  const { t, place: placeName } = useI18n()
  const visited = useGameStore((state) => state.journey.visited)
  const destination = useGameStore((state) => state.destination)
  const timeOfDay = useGameStore((state) => state.timeOfDay)
  const [hovered, setHovered] = useState<string | null>(null)
  const rootRef = useRef<HTMLDivElement>(null)
  const landRef = useRef<HTMLCanvasElement>(null)
  const lightsRef = useRef<HTMLCanvasElement>(null)
  const viewRef = useRef<SVGPathElement>(null)
  const routeRef = useRef<SVGPolylineElement>(null)
  const heroRef = useRef<SVGGElement>(null)

  // Всадник, маршрут и рамка обзора меняются каждый кадр, поэтому обновляются мимо React.
  useEffect(() => {
    let request = 0
    let painted = Number.NaN
    let size = 0
    const update = () => {
      const root = rootRef.current
      const land = landRef.current
      const lights = lightsRef.current
      if (root && land && lights) {
        const spin = BASE_SPIN + motion.orbit
        const pixels = Math.round(land.clientWidth * Math.min(Math.max(window.devicePixelRatio, 1.5), 2))
        if (pixels > 0 && (pixels !== size || !(Math.abs(spin - painted) < 0.004))) {
          if (pixels !== size) {
            for (const canvas of [land, lights]) {
              canvas.width = pixels
              canvas.height = pixels
            }
          }
          size = pixels
          painted = spin
          paintMap(land, lights, spin)
          root.style.setProperty('--turn', `${(spin * 180) / Math.PI}deg`)
        }
      }
      const corners = motion.viewCorners
      let frame = ''
      for (let i = 0; i < 8; i += 2) frame += `${i ? 'L' : 'M'}${corners[i].toFixed(1)} ${corners[i + 1].toFixed(1)}`
      viewRef.current?.setAttribute('d', `${DISC}${frame}z`)
      heroRef.current?.setAttribute('transform', `translate(${motion.x.toFixed(2)} ${motion.z.toFixed(2)}) rotate(${((motion.yaw * 180) / Math.PI).toFixed(1)})`)
      const rest = motion.path.slice(motion.pathIndex + 1)
      routeRef.current?.setAttribute('points', rest.length ? [motion, ...rest].map((point) => `${point.x.toFixed(1)},${point.z.toFixed(1)}`).join(' ') : '')
      request = requestAnimationFrame(update)
    }
    update()
    return () => cancelAnimationFrame(request)
  }, [])

  const onClick = (event: MouseEvent<SVGSVGElement>) => {
    const rect = event.currentTarget.getBoundingClientRect()
    const x = ((event.clientX - rect.left) / rect.width) * FULL * 2 - FULL
    const y = ((event.clientY - rect.top) / rect.height) * FULL * 2 - FULL
    if (Math.hypot(x, y) > MAP_RADIUS) return
    const spin = BASE_SPIN + motion.orbit
    audio.play('click')
    commandMoveTo(x * Math.cos(spin) + y * Math.sin(spin), y * Math.cos(spin) - x * Math.sin(spin))
  }

  return (
    <div className="minimap">
      <div ref={rootRef} className="map-disc" data-time={timeOfDay}>
        <canvas ref={landRef} aria-hidden="true" />
        <div className="map-clouds" aria-hidden="true" />
        <canvas ref={lightsRef} className="map-lights" aria-hidden="true" />
        <svg viewBox={VIEW} onClick={onClick} role="img" aria-label={t.hud.map}>
          <defs>
            <clipPath id="map-clip">
              <circle r={MAP_RADIUS} />
            </clipPath>
            <radialGradient id="map-depth">
              <stop offset="0.8" stopColor="#2a1a08" stopOpacity="0" />
              <stop offset="1" stopColor="#2a1a08" stopOpacity="0.5" />
            </radialGradient>
            <linearGradient id="map-gold" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0" stopColor="#fff0b8" />
              <stop offset="0.35" stopColor="#d9a93f" />
              <stop offset="0.62" stopColor="#8a5c1c" />
              <stop offset="1" stopColor="#efc868" />
            </linearGradient>
            <linearGradient id="map-wood" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#4a3119" />
              <stop offset="1" stopColor="#1d1209" />
            </linearGradient>
          </defs>

          <g clipPath="url(#map-clip)">
            <circle className="map-depth" r={MAP_RADIUS} fill="url(#map-depth)" pointerEvents="none" />
            <g className="map-turn">
              <path ref={viewRef} className="map-view" fillRule="evenodd" />
              <path className="map-road is-edge" d={ROADS} />
              <path className="map-road" d={ROADS} />
              <polyline ref={routeRef} className="map-route" />
              <circle className="map-home" cx={SPAWN.x} cy={SPAWN.z} r={1.5} />
              {PLACES.map((place) => (
                <MinimapPlace key={place.id} place={place} name={placeName(place.id, place.title)} visited={visited.includes(place.id)} onHover={setHovered} onVisit={() => visitPlace(place)} />
              ))}
              {destination && (
                <g transform={`translate(${destination.x} ${destination.z})`}>
                  <g className="map-upright map-goal">
                    <ellipse rx={2.4} ry={1} />
                    <path d="M-.4 0v-8.6h.8V0z" />
                    <path className="map-goal-flag" d="M.4-8.5 5.6-6.7.4-4.7z" />
                  </g>
                </g>
              )}
              <g ref={heroRef} className="map-hero">
                <circle className="map-hero-pulse" r={5} />
                <path d="M0-5.4 3.7 4.2 0 2.2-3.7 4.2z" />
              </g>
            </g>
          </g>

          <g className="map-ring" pointerEvents="none">
            <circle r={MAP_RADIUS + RING / 2} fill="none" stroke="url(#map-wood)" strokeWidth={RING - 1} />
            <circle r={MAP_RADIUS + 0.6} fill="none" stroke="url(#map-gold)" strokeWidth={1.5} />
            <circle r={FULL - 0.9} fill="none" stroke="url(#map-gold)" strokeWidth={1.8} />
            <g className="map-turn">
              {TICKS.map((i) => (
                <path key={i} className="map-tick" d={i % 6 ? `M0 ${-MAP_RADIUS - 3}v-2` : `M0 ${-MAP_RADIUS - 2}l1.1 2-1.1 2-1.1-2z`} transform={`rotate(${i * 7.5})`} />
              ))}
              {t.hud.compass.map((letter, i) => (
                <g key={letter} transform={`rotate(${i * 90}) translate(0 ${-MAP_RADIUS - RING / 2}) rotate(${-i * 90})`}>
                  <g className="map-upright">
                    <circle className={i ? 'map-point' : 'map-point is-north'} r={4.6} />
                    <text className="map-letter" textAnchor="middle" dominantBaseline="central">
                      {letter}
                    </text>
                  </g>
                </g>
              ))}
            </g>
          </g>
        </svg>
        {hovered && <span className="map-name">{hovered}</span>}
      </div>
      <button
        type="button"
        className="game-btn tiny"
        onClick={() => {
          audio.play('click')
          returnHome()
        }}
      >
        <Icon name="home" />
        {t.hud.returnHome}
      </button>
    </div>
  )
}
