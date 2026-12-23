import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { BoxGeometry, ConeGeometry, CylinderGeometry, ExtrudeGeometry, IcosahedronGeometry, Shape, type BufferGeometry, type Group } from 'three'
import { HOUSES, LANDMARKS } from '../../config/worldConfig.ts'
import { lanternMaterial } from '../materials.ts'
import { surfaceY } from './height.ts'
import { Instances } from './Instances.tsx'
import { useKit, type Kit } from './kit.ts'
import { roadLanterns } from './lanterns.ts'
import type { InstanceItem } from './scatter.ts'
import { facetMaterial, joined, tinted } from './shapes.ts'
import { Tavern } from './Tavern.tsx'

const HOUSE = { home: 'building_home_A_red', manor: 'building_home_B_red' } as const
const HOUSE_SIZE = 2.5
const MILL_SIZE = 3.7
const WATERMILL_SIZE = 2.7

const ground = (x: number, z: number, rot = 0, scale = 1): InstanceItem => ({ x, y: surfaceY(x, z) - 0.05, z, rot, scale })
const facing = (from: { x: number; z: number }, to: { x: number; z: number }) => Math.atan2(to.x - from.x, to.z - from.z)

export function Environment() {
  const kit = useKit()
  const lanterns = useMemo(() => roadLanterns(), [])
  const shapes = useMemo(() => ({ post: lanternPost(), light: lanternLight() }), [])
  const homes = useMemo(
    () =>
      (['home', 'manor'] as const).map((kind) => ({
        kind,
        items: HOUSES.filter((house) => house.kind === kind).map((house) => ground(house.x, house.z, facing(house, house.face))),
      })),
    [],
  )
  const props = useMemo(() => yardProps(), [])

  return (
    <group>
      <Instances items={lanterns} geometry={shapes.post} material={facetMaterial} castShadow />
      <Instances items={lanterns} geometry={shapes.light} material={lanternMaterial} />
      {homes.map(({ kind, items }) => (
        <Instances key={kind} items={items} geometry={kit.geometry(HOUSE[kind])} material={kit.material} size={HOUSE_SIZE} castShadow receiveShadow />
      ))}
      {props.map(({ name, items }) => (
        <Instances key={name} items={items} geometry={kit.geometry(name)} material={kit.material} size={HOUSE_SIZE} castShadow receiveShadow />
      ))}
      {HOUSES.filter((house) => house.kind === 'watermill').map((house) => (
        <Turning
          key={house.x}
          kit={kit}
          item={ground(house.x, house.z, facing(house, house.face))}
          name="building_watermill_red"
          part="building_watermill_wheel_red"
          at={[0, 0.25, -0.05]}
          size={WATERMILL_SIZE}
          speed={-0.55}
        />
      ))}
      {HOUSES.filter((house) => house.kind === 'tavern').map((house) => (
        <Tavern key={house.x} item={ground(house.x, house.z, facing(house, house.face))} />
      ))}
      {LANDMARKS.map((item) => {
        const spot = ground(item.x, item.z, facing(item, { x: 0, z: 8 }))
        if (item.kind === 'mill') {
          return (
            <Turning
              key={item.kind}
              kit={kit}
              item={spot}
              name="building_windmill_red"
              part="building_windmill_top_fan_red"
              at={[0, 0.96, 0.33]}
              size={MILL_SIZE}
              speed={0.5}
            />
          )
        }
        if (item.kind === 'well') return <KitModel key={item.kind} kit={kit} item={spot} name="building_well_red" size={2.1} />
        if (item.kind === 'ruins') return <KitModel key={item.kind} kit={kit} item={spot} name="building_destroyed" size={3.4} />
        return <Built key={item.kind} kind={item.kind} item={spot} />
      })}
    </group>
  )
}

function KitModel({ kit, item, name, size }: { kit: Kit; item: InstanceItem; name: string; size: number }) {
  return (
    <mesh
      geometry={kit.geometry(name)}
      material={kit.material}
      position={[item.x, item.y, item.z]}
      rotation={[0, item.rot, 0]}
      scale={size}
      castShadow
      receiveShadow
      raycast={() => null}
    />
  )
}

/** Мельница: корпус одним куском, крылья или колесо крутятся отдельно. */
function Turning({
  kit,
  item,
  name,
  part,
  at,
  size,
  speed,
}: {
  kit: Kit
  item: InstanceItem
  name: string
  part: string
  at: [number, number, number]
  size: number
  speed: number
}) {
  const wheel = useRef<Group>(null)
  useFrame((_, delta) => {
    if (wheel.current) wheel.current.rotation.z += Math.min(delta, 0.05) * speed
  })
  return (
    <group position={[item.x, item.y, item.z]} rotation={[0, item.rot, 0]} scale={size}>
      <mesh geometry={kit.geometry(name, part)} material={kit.material} castShadow receiveShadow raycast={() => null} />
      <group ref={wheel} position={at}>
        <mesh geometry={kit.geometry(part)} material={kit.material} castShadow raycast={() => null} />
      </group>
    </group>
  )
}

/** Постройки, которых нет в наборе: лагерь, монумент и арка. */
function Built({ kind, item }: { kind: 'camp' | 'statue' | 'arch'; item: InstanceItem }) {
  const geometry = useMemo(() => (kind === 'camp' ? campShape() : kind === 'statue' ? monumentShape() : archShape()), [kind])
  const fire = useRef<Group>(null)
  useFrame((state) => {
    if (!fire.current) return
    const t = state.clock.elapsedTime
    fire.current.scale.set(1 + Math.sin(t * 9) * 0.1, 1 + Math.sin(t * 13 + 1) * 0.2, 1 + Math.cos(t * 11) * 0.1)
  })
  return (
    <group position={[item.x, item.y, item.z]} rotation={[0, item.rot, 0]}>
      <mesh geometry={geometry} material={facetMaterial} castShadow receiveShadow raycast={() => null} />
      {kind === 'camp' && (
        <group ref={fire} position={[0, 0.15, 0.2]}>
          <mesh position={[0, 0.32, 0]} material={lanternMaterial} raycast={() => null}>
            <coneGeometry args={[0.2, 0.66, 5]} />
          </mesh>
        </group>
      )}
    </group>
  )
}

/** Бочки, ящики и тачки у домов, лагеря и мельницы. */
function yardProps(): { name: string; items: InstanceItem[] }[] {
  const lists: Record<string, InstanceItem[]> = { barrel: [], crate_A_small: [], sack: [], wheelbarrow: [], weaponrack: [] }
  const beside = (center: { x: number; z: number }, yaw: number, side: number, front: number, name: string, scale: number, rot = 0) => {
    const x = center.x + Math.cos(yaw) * side + Math.sin(yaw) * front
    const z = center.z - Math.sin(yaw) * side + Math.cos(yaw) * front
    lists[name].push(ground(x, z, yaw + rot, scale))
  }
  HOUSES.forEach((house, index) => {
    // У таверны свой двор, у водяной мельницы вместо него берег.
    if (house.kind === 'watermill' || house.kind === 'tavern') return
    const yaw = facing(house, house.face)
    beside(house, yaw, 1.35, 0.7, 'barrel', 1.25)
    if (index % 2) beside(house, yaw, 1.5, 0.2, 'barrel', 1.1, 1)
    if (index % 3 === 0) beside(house, yaw, -1.6, 0.9, 'wheelbarrow', 1.4, 0.7)
    else beside(house, yaw, -1.4, 0.6, 'crate_A_small', 1.7, 0.4)
  })
  for (const item of LANDMARKS) {
    const yaw = facing(item, { x: 0, z: 8 })
    if (item.kind === 'camp') {
      beside(item, yaw, 2.2, 0.8, 'weaponrack', 2)
      beside(item, yaw, 2.3, -0.2, 'crate_A_small', 2, 0.5)
      beside(item, yaw, -2.2, 0.9, 'barrel', 1.3)
    }
    if (item.kind === 'mill') {
      beside(item, yaw, -2.7, 0.8, 'sack', 2.4)
      beside(item, yaw, -2.5, 1.3, 'sack', 2.2, 1)
      beside(item, yaw, 2.6, 1.2, 'wheelbarrow', 1.5, -0.6)
    }
    if (item.kind === 'well') beside(item, yaw, 1.4, 0.5, 'barrel', 1.2)
  }
  return Object.entries(lists).map(([name, items]) => ({ name, items }))
}

function lanternPost(): BufferGeometry {
  return joined([
    tinted(new CylinderGeometry(0.13, 0.17, 0.16, 6).translate(0, 0.08, 0), '#8d8577', '#6d665a'),
    tinted(new CylinderGeometry(0.045, 0.06, 1.5, 6).translate(0, 0.85, 0), '#4a3727', '#38291d'),
    tinted(new BoxGeometry(0.06, 0.06, 0.4).translate(0, 1.56, 0.17), '#4a3727'),
    tinted(new ConeGeometry(0.15, 0.13, 4).rotateY(Math.PI / 4).translate(0, 1.5, 0.33), '#3a3431'),
    tinted(new BoxGeometry(0.17, 0.03, 0.17).translate(0, 1.21, 0.33), '#3a3431'),
  ])
}

function lanternLight(): BufferGeometry {
  return new BoxGeometry(0.13, 0.2, 0.13).translate(0, 1.33, 0.33)
}

function campShape(): BufferGeometry {
  const tent = (x: number, z: number, turn: number, top: string, bottom: string) => {
    const cover = new Shape()
    cover.moveTo(-0.85, 0)
    cover.lineTo(0, 1.25)
    cover.lineTo(0.85, 0)
    cover.lineTo(0.28, 0)
    cover.lineTo(0, 0.85)
    cover.lineTo(-0.28, 0)
    const place = (part: BufferGeometry) => part.rotateY(turn).translate(x, 0, z)
    return [
      tinted(place(new ExtrudeGeometry(cover, { depth: 1.7, bevelEnabled: false }).translate(0, 0, -0.85)), top, bottom),
      tinted(place(new CylinderGeometry(0.035, 0.035, 1.9, 5).rotateX(Math.PI / 2).translate(0, 1.26, 0)), '#5c4028'),
      tinted(place(new CylinderGeometry(0.03, 0.03, 1.3, 5).translate(0, 0.65, 0.88)), '#5c4028'),
    ]
  }
  const stones = Array.from({ length: 8 }, (_, i) => {
    const angle = (i / 8) * Math.PI * 2
    return tinted(new IcosahedronGeometry(0.13, 0).translate(Math.cos(angle) * 0.42, 0.07, 0.2 + Math.sin(angle) * 0.42), '#8d8577', '#625b50')
  })
  const logs = [0.5, 2.1, 3.7].map((turn) =>
    tinted(new CylinderGeometry(0.06, 0.07, 0.62, 5).rotateZ(Math.PI / 2).rotateY(turn).translate(0, 0.11, 0.2), '#6b4a2f', '#4a321f'),
  )
  return joined([
    ...tent(-1.3, -1, 0.5, '#cdb88a', '#9a8258'),
    ...tent(1.1, -1.3, -0.4, '#a83a32', '#6e2320'),
    ...stones,
    ...logs,
    tinted(new CylinderGeometry(0.13, 0.13, 1.1, 6).rotateZ(Math.PI / 2).translate(0, 0.13, 1.2), '#7a5535', '#573a22'),
  ])
}

function monumentShape(): BufferGeometry {
  return joined([
    tinted(new CylinderGeometry(1.15, 1.3, 0.24, 8).translate(0, 0.12, 0), '#b0a897', '#8d8575'),
    tinted(new CylinderGeometry(0.85, 0.95, 0.24, 8).translate(0, 0.36, 0), '#bab2a0', '#968e7e'),
    tinted(new BoxGeometry(0.9, 0.6, 0.9).translate(0, 0.78, 0), '#c4bcaa', '#a0988a'),
    tinted(new BoxGeometry(1.06, 0.12, 1.06).translate(0, 1.13, 0), '#cfc7b4'),
    tinted(new CylinderGeometry(0.2, 0.42, 2.1, 4).rotateY(Math.PI / 4).translate(0, 2.24, 0), '#d2cab8', '#a9a192'),
    tinted(new ConeGeometry(0.21, 0.36, 4).rotateY(Math.PI / 4).translate(0, 3.47, 0), '#e6bb4a', '#b98a28'),
    tinted(new BoxGeometry(0.44, 0.4, 0.05).translate(0, 0.78, 0.47), '#d9ab3e', '#a67a22'),
  ])
}

function archShape(): BufferGeometry {
  const gate = new Shape()
  gate.moveTo(-1.35, 0)
  gate.lineTo(-1.35, 2.75)
  gate.lineTo(1.35, 2.75)
  gate.lineTo(1.35, 0)
  gate.lineTo(0.82, 0)
  gate.lineTo(0.82, 1.4)
  gate.absarc(0, 1.4, 0.82, 0, Math.PI, false)
  gate.lineTo(-0.82, 0)
  const parts = [
    tinted(new ExtrudeGeometry(gate, { depth: 0.6, bevelEnabled: false, curveSegments: 9 }).translate(0, 0, -0.3), '#b5ad9c', '#837b6c'),
    tinted(new BoxGeometry(3, 0.2, 0.84).translate(0, 2.84, 0), '#c9c1af'),
    tinted(new BoxGeometry(0.72, 0.26, 0.84).translate(-1.08, 0.13, 0), '#9a9282'),
    tinted(new BoxGeometry(0.72, 0.26, 0.84).translate(1.08, 0.13, 0), '#9a9282'),
  ]
  for (const x of [-1.15, -0.4, 0.4, 1.15]) parts.push(tinted(new BoxGeometry(0.4, 0.3, 0.7).translate(x, 3.09, 0), '#c0b8a6'))
  for (let i = 0; i <= 8; i += 1) {
    const angle = (i / 8) * Math.PI
    const stone = new BoxGeometry(0.22, 0.32, 0.72).rotateZ(angle - Math.PI / 2)
    parts.push(tinted(stone.translate(Math.cos(angle) * 0.92, 1.4 + Math.sin(angle) * 0.92, 0), '#d0c8b6', '#b7af9e'))
  }
  return joined(parts)
}
