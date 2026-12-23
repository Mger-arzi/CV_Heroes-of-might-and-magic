import { BoxGeometry, ExtrudeGeometry, Shape, ShapeGeometry } from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { mat, windowMaterial } from '../materials.ts'
import { Instances } from '../world/Instances.tsx'
import type { InstanceItem } from '../world/scatter.ts'

function arch(width: number, height: number): Shape {
  const shape = new Shape()
  shape.moveTo(-width, -height)
  shape.lineTo(width, -height)
  shape.lineTo(width, height - width)
  shape.absarc(0, height - width, width, 0, Math.PI, false)
  return shape
}

const glass = new ShapeGeometry(arch(0.12, 0.26), 6)
const surround = arch(0.18, 0.32)
surround.holes.push(arch(0.12, 0.26))
const frame = mergeGeometries([
  new ExtrudeGeometry(surround, { depth: 0.07, bevelEnabled: false, curveSegments: 6 }),
  new BoxGeometry(0.46, 0.07, 0.14).toNonIndexed().translate(0, -0.35, 0.04),
])
const frameMaterial = mat('#8b8273', 0.9, 0)

/** Арочные окна. Днём тёмные, вечером и ночью светятся. */
export function Windows({ items }: { items: InstanceItem[] }) {
  return (
    <>
      <Instances items={items} geometry={glass} material={windowMaterial} />
      <Instances items={items} geometry={frame} material={frameMaterial} />
    </>
  )
}
