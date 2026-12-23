import { BufferGeometry, Float32BufferAttribute } from 'three'
import { HALF } from '../../config/worldConfig.ts'
import { once } from '../math.ts'
import { groundClick } from '../commands.ts'
import { groundMaterial } from './groundMaterials.ts'
import { heightAt } from './height.ts'

const OUTER = 280
const SHOULDER = 100

function linspace(from: number, to: number, segments: number): number[] {
  return Array.from({ length: segments }, (_, i) => from + ((to - from) * i) / segments)
}

/** Сетка густая там, где ездит всадник, и редкая у горизонта. */
function axis(): number[] {
  return [
    ...linspace(-OUTER, -SHOULDER, 18),
    ...linspace(-SHOULDER, -HALF, 34),
    ...linspace(-HALF, HALF, 132),
    ...linspace(HALF, SHOULDER, 34),
    ...linspace(SHOULDER, OUTER, 18),
    OUTER,
  ]
}

const terrainGeometry = once((): BufferGeometry => {
  const line = axis()
  const stride = line.length
  const positions: number[] = []
  const indices: number[] = []
  for (const z of line) for (const x of line) positions.push(x, heightAt(x, z), z)
  for (let iz = 0; iz < stride - 1; iz += 1) {
    for (let ix = 0; ix < stride - 1; ix += 1) {
      const a = iz * stride + ix
      indices.push(a, a + stride, a + 1, a + 1, a + stride, a + stride + 1)
    }
  }
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()
  return geometry
})

export function Terrain() {
  return <mesh geometry={terrainGeometry()} material={groundMaterial} receiveShadow onClick={groundClick} />
}
