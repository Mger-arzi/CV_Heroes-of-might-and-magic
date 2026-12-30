import { BoxGeometry, CylinderGeometry, ExtrudeGeometry, MeshStandardMaterial, Path, Shape, type BufferAttribute } from 'three'
import { ROAD_HALF_WIDTH } from '../../config/worldConfig.ts'
import { GREY_STONE, Mason, painted, voussoirs } from '../castles/masonry.ts'
import { once } from '../math.ts'
import { lanternMaterial } from '../materials.ts'
import { bridgeHit } from '../navigation/RoadGraph.ts'
import { cobbles } from './groundMaterials.ts'
import { surfaceY, WATER_LEVEL } from './height.ts'
import { buildRibbon } from './ribbon.ts'
import { facetMaterial } from './shapes.ts'
import { Skin } from './skins.ts'

const HALF_WIDTH = ROAD_HALF_WIDTH.bridge + 0.12
const WALL = 0.26
const PARAPET = 0.42
const ARCH = 1.7
const STONES = ['#aea696', '#a29a8a', '#b9b1a0', '#968e7f']

const deckMaterial = new MeshStandardMaterial({ map: cobbles, roughness: 0.94 })

/** Каменный мост: свод из клинчатых камней, парапет с плитами, волнорезы и фонари на тумбах. */
export function Bridge() {
  const { deck, stone, lamps } = bridgeParts()
  return (
    <group raycast={() => null}>
      <mesh geometry={deck} material={deckMaterial} receiveShadow raycast={() => null} />
      <mesh geometry={stone} material={facetMaterial} castShadow receiveShadow raycast={() => null} />
      {lamps && <mesh geometry={lamps} material={lanternMaterial} raycast={() => null} />}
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

  const middle = length / 2
  const spring = WATER_LEVEL - 0.3
  const crown = tops[steps / 2] - 0.42
  const squash = (crown - spring) / ARCH
  const outline = (base: number, rise: number) => {
    const shape = new Shape()
    shape.moveTo(0, base)
    tops.forEach((y, i) => shape.lineTo((length * i) / steps, y + rise))
    shape.lineTo(length, base)
    return shape
  }
  // Тело моста на всю ширину: под аркой виден настоящий свод.
  const body = outline(-1.2, -0.04)
  const hole = new Path()
  hole.moveTo(middle - ARCH, -1.1)
  hole.lineTo(middle - ARCH, spring)
  for (let i = 1; i < 24; i += 1) {
    const angle = Math.PI - (Math.PI * i) / 24
    hole.lineTo(middle + Math.cos(angle) * ARCH, spring + Math.sin(angle) * (crown - spring))
  }
  hole.lineTo(middle + ARCH, spring)
  hole.lineTo(middle + ARCH, -1.1)
  body.holes.push(hole)

  const trim = GREY_STONE.trim
  const mason = new Mason({ ...GREY_STONE, stones: STONES, roofs: STONES }, 71)
  // Местная ось X идёт от начала моста к концу.
  mason.place(a.x, a.z, Math.atan2(-dirZ, dirX), () => {
    const stoneWork = (shape: Shape, depth: number, z: number) => mason.push(painted(new ExtrudeGeometry(shape, { depth, bevelEnabled: false }).translate(0, 0, z), STONES, 0, Skin.masonry))
    stoneWork(body, (HALF_WIDTH + WALL) * 2, -HALF_WIDTH - WALL)
    for (const flank of [-1, 1]) {
      const wall = flank * (HALF_WIDTH + WALL / 2)
      const face = flank * (HALF_WIDTH + WALL)
      stoneWork(rail(tops, length, steps), WALL, wall - WALL / 2)
      for (let i = 0; i < steps; i += 1) {
        const rise = tops[i + 1] - tops[i]
        const run = length / steps
        const at = (y: number, z: number, size: [number, number, number], top: string, bottom: string) => mason.add(new BoxGeometry(...size).rotateZ(Math.atan2(rise, run)).translate(run * (i + 0.5), (tops[i] + tops[i + 1]) / 2 + y, z), top, bottom, Skin.dressed)
        const slab = Math.hypot(run, rise)
        // Плиты парапета и поясок вдоль настила.
        at(PARAPET + 0.04, wall, [slab - 0.012, 0.1, WALL + 0.14], i % 2 ? trim[0] : '#c4baa6', trim[1])
        at(-0.02, face, [slab, 0.09, 0.12], '#c0b7a4', '#958c7c')
      }
      voussoirs(ARCH - 0.01, 0.34, 0.22, 17, squash).forEach((stone, i) => mason.add(stone.translate(middle, spring, face), i % 2 ? '#c6bda9' : '#afa695', '#8d8474', Skin.dressed))
      // Волнорезы у опор режут течение.
      for (const side of [-1, 1]) {
        const x = middle + side * (ARCH + 0.62)
        mason.add(new CylinderGeometry(0.52, 0.58, 1.6, 3).rotateY(flank > 0 ? 0 : Math.PI).translate(x, WATER_LEVEL - 0.42, face + flank * 0.12), '#a39a89', '#6f675a', Skin.masonry)
        mason.add(new CylinderGeometry(0.05, 0.58, 0.34, 3).rotateY(flank > 0 ? 0 : Math.PI).translate(x, WATER_LEVEL + 0.55, face + flank * 0.12), trim[0], trim[1], Skin.dressed)
      }
      for (const end of [0, length]) {
        const y = tops[end === 0 ? 0 : steps]
        mason.add(new BoxGeometry(0.62, 1.8, 0.62).translate(end, y - 0.12, wall), '#b2a998', '#8a8171', Skin.masonry)
        mason.box([0.72, 0.12, 0.72], [end, y + 0.06, wall], ...GREY_STONE.mid)
        mason.box([0.78, 0.12, 0.78], [end, y + 0.83, wall], ...trim)
        mason.add(new CylinderGeometry(0.16, 0.5, 0.18, 4).rotateY(Math.PI / 4).translate(end, y + 0.97, wall), ...trim)
        // Фонарь на коротком столбике.
        mason.add(new CylinderGeometry(0.04, 0.06, 0.22, 8).translate(end, y + 1.14, wall), '#3b3734')
        mason.cage(end, y + 1.42, wall, 0.17, 0.24)
      }
    }
  })
  const plan = mason.finish()
  return { deck, stone: plan.body, lamps: plan.lamps }
})

/** Парапет: полоса постоянной высоты над настилом. */
function rail(tops: number[], length: number, steps: number): Shape {
  const shape = new Shape()
  const x = (i: number) => (length * i) / steps
  shape.moveTo(0, tops[0] - 0.05)
  tops.forEach((y, i) => shape.lineTo(x(i), y + PARAPET))
  for (let i = steps; i > 0; i -= 1) shape.lineTo(x(i), tops[i] - 0.05)
  return shape
}
