import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import type { BufferGeometry, Group } from 'three'
import { HOUSES, LANDMARKS } from '../../config/worldConfig.ts'
import type { CastlePlan } from '../castles/masonry.ts'
import { goldMaterial, lanternMaterial, windowMaterial } from '../materials.ts'
import { surfaceY } from './height.ts'
import { Instances } from './Instances.tsx'
import { archShape, campShape, monumentShape, roadLantern } from './landmarkShapes.ts'
import { roadLanterns } from './lanterns.ts'
import type { InstanceItem } from './scatter.ts'
import { facetMaterial } from './shapes.ts'
import { Tavern } from './Tavern.tsx'
import { ruins, SAIL_HUB, villageHouses, WATER_WHEEL, watermill, waterWheel, well, windmill, windmillSails, yardShapes, type YardProp } from './villageShapes.ts'

const ground = (x: number, z: number, rot = 0, scale = 1): InstanceItem => ({ x, y: surfaceY(x, z) - 0.05, z, rot, scale })
const facing = (from: { x: number; z: number }, to: { x: number; z: number }) => Math.atan2(to.x - from.x, to.z - from.z)

export function Environment() {
  const lanterns = useMemo(() => roadLanterns(), [])
  const homes = useMemo(() => {
    const plans = [...new Set(villageHouses().map((house) => house.plan))]
    return plans.map((plan) => ({ plan, items: villageHouses().filter((house) => house.plan === plan).map((house) => house.item) }))
  }, [])
  const props = useMemo(() => yardProps(), [])

  return (
    <group>
      <Planned plan={roadLantern()} items={lanterns} />
      {homes.map(({ plan, items }) => (
        <Planned key={plan.body.uuid} plan={plan} items={items} />
      ))}
      {props.map(({ name, items }) => (
        <Instances key={name} items={items} geometry={yardShapes()[name]} material={facetMaterial} castShadow receiveShadow />
      ))}
      {HOUSES.filter((house) => house.kind === 'watermill').map((house) => (
        <Turning key={house.x} item={ground(house.x, house.z, facing(house, house.face))} plan={watermill()} part={waterWheel()} at={WATER_WHEEL} speed={-0.55} />
      ))}
      {HOUSES.filter((house) => house.kind === 'tavern').map((house) => (
        <Tavern key={house.x} item={ground(house.x, house.z, facing(house, house.face))} />
      ))}
      {LANDMARKS.map((item) => {
        const spot = ground(item.x, item.z, facing(item, { x: 0, z: 8 }))
        if (item.kind === 'mill') return <Turning key={item.kind} item={spot} plan={windmill()} part={windmillSails()} at={SAIL_HUB} speed={0.5} />
        if (item.kind === 'well') return <Planned key={item.kind} items={[spot]} plan={well()} />
        if (item.kind === 'ruins') return <Planned key={item.kind} items={[spot]} plan={ruins()} />
        if (item.kind === 'camp') return <Camp key={item.kind} item={spot} />
        return <Planned key={item.kind} items={[spot]} plan={item.kind === 'statue' ? monumentShape() : archShape()} />
      })}
    </group>
  )
}

/** Одинаковые постройки из кода: стены, а также стёкла и фонари, которые светятся ночью. */
function Planned({ plan, items }: { plan: CastlePlan; items: InstanceItem[] }) {
  return (
    <>
      <Instances items={items} geometry={plan.body} material={facetMaterial} castShadow receiveShadow />
      {plan.glass && <Instances items={items} geometry={plan.glass} material={windowMaterial} />}
      {plan.lamps && <Instances items={items} geometry={plan.lamps} material={lanternMaterial} />}
      {plan.gold && <Instances items={items} geometry={plan.gold} material={goldMaterial} castShadow />}
    </>
  )
}

/** Мельница: корпус стоит, крылья или колесо крутятся. */
function Turning({ item, plan, part, at, speed }: { item: InstanceItem; plan: CastlePlan; part: BufferGeometry; at: [number, number, number]; speed: number }) {
  const wheel = useRef<Group>(null)
  const items = useMemo(() => [{ x: 0, y: 0, z: 0, rot: 0, scale: 1 }], [])
  useFrame((_, delta) => {
    if (wheel.current) wheel.current.rotation.z += Math.min(delta, 0.05) * speed
  })
  return (
    <group position={[item.x, item.y, item.z]} rotation={[0, item.rot, 0]}>
      <Planned plan={plan} items={items} />
      <group ref={wheel} position={at}>
        <mesh geometry={part} material={facetMaterial} castShadow raycast={() => null} />
      </group>
    </group>
  )
}

/** Лагерь с живым костром. */
function Camp({ item }: { item: InstanceItem }) {
  const fire = useRef<Group>(null)
  useFrame((state) => {
    if (!fire.current) return
    const t = state.clock.elapsedTime
    fire.current.scale.set(1 + Math.sin(t * 9) * 0.1, 1 + Math.sin(t * 13 + 1) * 0.2, 1 + Math.cos(t * 11) * 0.1)
  })
  return (
    <group position={[item.x, item.y, item.z]} rotation={[0, item.rot, 0]}>
      <mesh geometry={campShape()} material={facetMaterial} castShadow receiveShadow raycast={() => null} />
      <group ref={fire} position={[0, 0.12, 0.2]}>
        <mesh position={[0, 0.2, 0]} material={lanternMaterial} raycast={() => null}>
          <coneGeometry args={[0.15, 0.4, 9]} />
        </mesh>
      </group>
    </group>
  )
}

/** Бочки, ящики и тачки у домов, лагеря и мельницы. */
function yardProps(): { name: YardProp; items: InstanceItem[] }[] {
  const lists: Record<YardProp, InstanceItem[]> = { barrel: [], crate: [], sack: [], wheelbarrow: [], rack: [] }
  const beside = (center: { x: number; z: number }, yaw: number, side: number, front: number, name: YardProp, scale: number, rot = 0) => {
    const x = center.x + Math.cos(yaw) * side + Math.sin(yaw) * front
    const z = center.z - Math.sin(yaw) * side + Math.cos(yaw) * front
    lists[name].push(ground(x, z, yaw + rot, scale))
  }
  HOUSES.forEach((house, index) => {
    // У таверны свой двор, у водяной мельницы вместо него берег.
    if (house.kind === 'watermill' || house.kind === 'tavern') return
    const yaw = facing(house, house.face)
    beside(house, yaw, 1.5, 0.9, 'barrel', 1)
    if (index % 2) beside(house, yaw, 1.62, 0.42, 'barrel', 0.9, 1)
    if (index % 3 === 0) beside(house, yaw, -1.7, 1.1, 'wheelbarrow', 1, 0.7)
    else beside(house, yaw, -1.6, 0.9, 'crate', 1, 0.4)
  })
  for (const item of LANDMARKS) {
    const yaw = facing(item, { x: 0, z: 8 })
    if (item.kind === 'camp') {
      beside(item, yaw, 2.2, 0.8, 'rack', 1)
      beside(item, yaw, 2.3, -0.2, 'crate', 1.15, 0.5)
      beside(item, yaw, -2.2, 0.9, 'barrel', 1.05)
    }
    if (item.kind === 'mill') {
      beside(item, yaw, -2.7, 0.8, 'sack', 1)
      beside(item, yaw, -2.5, 1.3, 'sack', 0.9, 1)
      beside(item, yaw, 2.6, 1.2, 'wheelbarrow', 1.05, -0.6)
    }
    if (item.kind === 'well') beside(item, yaw, 1.4, 0.5, 'barrel', 0.95)
  }
  return (Object.keys(lists) as YardProp[]).map((name) => ({ name, items: lists[name] }))
}
