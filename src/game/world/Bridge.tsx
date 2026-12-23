import { BoxGeometry, BufferGeometry, ExtrudeGeometry, MeshStandardMaterial, Path, Shape, type BufferAttribute } from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { ROAD_HALF_WIDTH } from '../../config/worldConfig.ts'
import { once } from '../math.ts'
import { mat } from '../materials.ts'
import { bridgeHit } from '../navigation/RoadGraph.ts'
import { cobbles } from './groundMaterials.ts'
import { surfaceY, WATER_LEVEL } from './height.ts'
import { buildRibbon } from './ribbon.ts'

const HALF_WIDTH = ROAD_HALF_WIDTH.bridge + 0.12
const WALL = 0.26
const PARAPET = 0.42
const ARCH = 1.7

const wallMaterial = mat('#a39c8d', 0.95, 0)
const copingMaterial = mat('#c9c2b1', 0.9, 0)
const deckMaterial = new MeshStandardMaterial({ map: cobbles, roughness: 0.94 })

/** Каменный мост: боковые стены с аркой, парапет, настил и тумбы по углам. */
export function Bridge() {
  const parts = bridgeParts()
  return (
    <group raycast={() => null}>
      <mesh geometry={parts.deck} material={deckMaterial} receiveShadow raycast={() => null} />
      <mesh geometry={parts.walls} material={wallMaterial} castShadow receiveShadow raycast={() => null} />
      <mesh geometry={parts.coping} material={copingMaterial} castShadow receiveShadow raycast={() => null} />
    </group>
  )
}

const bridgeParts = once(() => {
  const { a, b } = bridgeHit(0, 0)
  const length = Math.hypot(b.x - a.x, b.z - a.z)
  const dirX = (b.x - a.x) / length
  const dirZ = (b.z - a.z) / length
  const steps = 28
  const line = Array.from({ length: steps + 1 }, (_, i) => ({ x: a.x + dirX * length * (i / steps), z: a.z + dirZ * length * (i / steps) }))
  const tops = line.map((point) => surfaceY(point.x, point.z))
  const deck = buildRibbon([line], HALF_WIDTH + 0.02, (x, z) => surfaceY(x, z) + 0.02)
  const uv = deck.getAttribute('uv') as BufferAttribute
  for (let i = 0; i < uv.count; i += 1) uv.setXY(i, uv.getX(i) * 0.24, uv.getY(i) * 0.24)

  const side = new Shape()
  side.moveTo(0, -1.2)
  tops.forEach((y, i) => side.lineTo((length * i) / steps, y + PARAPET))
  side.lineTo(length, -1.2)
  const hole = new Path()
  const middle = length / 2
  const spring = WATER_LEVEL - 0.3
  const crown = tops[steps / 2] - 0.3
  hole.moveTo(middle - ARCH, -1.1)
  hole.lineTo(middle - ARCH, spring)
  for (let i = 1; i < 14; i += 1) {
    const angle = Math.PI - (Math.PI * i) / 14
    hole.lineTo(middle + Math.cos(angle) * ARCH, spring + Math.sin(angle) * (crown - spring))
  }
  hole.lineTo(middle + ARCH, spring)
  hole.lineTo(middle + ARCH, -1.1)
  side.holes.push(hole)

  const walls: BufferGeometry[] = []
  const coping: BufferGeometry[] = []
  for (const flank of [-1, 1]) {
    const offset = flank < 0 ? -HALF_WIDTH - WALL : HALF_WIDTH
    walls.push(new ExtrudeGeometry(side, { depth: WALL, bevelEnabled: false }).translate(0, 0, offset))
    for (let i = 0; i < steps; i += 1) {
      const rise = tops[i + 1] - tops[i]
      const run = length / steps
      const slab = new BoxGeometry(Math.hypot(run, rise) * 1.02, 0.09, WALL + 0.12)
      slab.rotateZ(Math.atan2(rise, run))
      slab.translate(run * (i + 0.5), (tops[i] + tops[i + 1]) / 2 + PARAPET + 0.03, offset + WALL / 2)
      coping.push(slab)
    }
    // Клинчатые камни над аркой.
    for (let i = 0; i <= 10; i += 1) {
      const angle = Math.PI - (Math.PI * i) / 10
      const stone = new BoxGeometry(0.2, 0.36, WALL + 0.1)
      stone.rotateZ(angle - Math.PI / 2)
      stone.translate(middle + Math.cos(angle) * (ARCH + 0.12), spring + Math.sin(angle) * (crown - spring + 0.12), offset + WALL / 2)
      coping.push(stone)
    }
    for (const end of [0, length]) {
      const y = tops[end === 0 ? 0 : steps]
      walls.push(prepared(new BoxGeometry(0.62, 1.7, 0.62).translate(end, y - 0.1, offset + WALL / 2)))
      coping.push(new BoxGeometry(0.78, 0.14, 0.78).translate(end, y + 0.8, offset + WALL / 2))
    }
  }
  const place = (items: BufferGeometry[]) => {
    const merged = mergeGeometries(items.map(prepared)) as BufferGeometry
    items.forEach((item) => item.dispose())
    // Местная ось X идёт от начала моста к концу.
    merged.rotateY(Math.atan2(-dirZ, dirX))
    merged.translate(a.x, 0, a.z)
    return merged
  }
  return { deck, walls: place(walls), coping: place(coping) }
})

/** Коробки и выдавленные стены приводятся к одному виду, иначе их не склеить. */
function prepared(geometry: BufferGeometry): BufferGeometry {
  return geometry.index ? geometry.toNonIndexed() : geometry
}
