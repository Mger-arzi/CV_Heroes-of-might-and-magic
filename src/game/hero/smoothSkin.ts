import { BufferAttribute, BufferGeometry } from 'three'

/** Из каких старых вершин и с какими долями складывается каждая новая. */
type Recipe = [source: number, share: number][]

interface Mesh {
  faces: Uint32Array
  recipes: Recipe[]
}

/** Один шаг сглаживания по Лупу: каждый треугольник делится на четыре, углы скругляются. */
function split(faces: Uint32Array, count: number): Mesh {
  const edges = new Map<number, { id: number; a: number; b: number; wings: number[] }>()
  const around: Set<number>[] = Array.from({ length: count }, () => new Set())
  const edgeOf = (a: number, b: number, wing: number) => {
    const [low, high] = a < b ? [a, b] : [b, a]
    const key = low * count + high
    let edge = edges.get(key)
    if (!edge) {
      edge = { id: count + edges.size, a: low, b: high, wings: [] }
      edges.set(key, edge)
      around[a].add(b)
      around[b].add(a)
    }
    edge.wings.push(wing)
    return edge.id
  }
  const next = new Uint32Array(faces.length * 4)
  for (let f = 0; f < faces.length; f += 3) {
    const [a, b, c] = [faces[f], faces[f + 1], faces[f + 2]]
    const [ab, bc, ca] = [edgeOf(a, b, c), edgeOf(b, c, a), edgeOf(c, a, b)]
    next.set([a, ab, ca, ab, b, bc, ca, bc, c, ab, bc, ca], f * 4)
  }
  const rims: number[][] = Array.from({ length: count }, () => [])
  const recipes: Recipe[] = new Array(count + edges.size)
  for (const { id, a, b, wings } of edges.values()) {
    if (wings.length === 2) recipes[id] = [[a, 0.375], [b, 0.375], [wings[0], 0.125], [wings[1], 0.125]]
    else {
      recipes[id] = [[a, 0.5], [b, 0.5]]
      rims[a].push(b)
      rims[b].push(a)
    }
  }
  for (let v = 0; v < count; v += 1) {
    if (rims[v].length === 2) recipes[v] = [[v, 0.75], [rims[v][0], 0.125], [rims[v][1], 0.125]]
    else if (rims[v].length || around[v].size === 0) recipes[v] = [[v, 1]]
    else {
      const n = around[v].size
      const share = (0.625 - (0.375 + Math.cos((Math.PI * 2) / n) / 4) ** 2) / n
      recipes[v] = [[v, 1 - n * share], ...[...around[v]].map((other): [number, number] => [other, share])]
    }
  }
  return { faces: next, recipes }
}

function cook(recipes: Recipe[], source: Float32Array, width: number): Float32Array {
  const result = new Float32Array(recipes.length * width)
  recipes.forEach((recipe, at) => {
    for (const [from, share] of recipe) for (let k = 0; k < width; k += 1) result[at * width + k] += source[from * width + k] * share
  })
  return result
}

/**
 * Скругляет гранёную фигуру со скелетом. Силуэт остаётся прежним: опорные вершины заранее
 * отодвигаются на столько, на сколько их стянет сглаживание.
 */
export function smoothSkin(source: BufferGeometry, rounds: number): BufferGeometry {
  const { position, color, skinIndex, skinWeight } = source.attributes
  const seen = new Map<string, number>()
  const first: number[] = []
  const same = Array.from({ length: position.count }, (_, i) => {
    const key = `${position.getX(i).toFixed(6)} ${position.getY(i).toFixed(6)} ${position.getZ(i).toFixed(6)}`
    const known = seen.get(key)
    if (known !== undefined) return known
    seen.set(key, first.length)
    first.push(i)
    return first.length - 1
  })
  const corners = source.index ? Array.from(source.index.array) : Array.from({ length: position.count }, (_, i) => i)
  const kept: number[] = []
  const tints: number[] = []
  for (let f = 0; f < corners.length; f += 3) {
    const [a, b, c] = [same[corners[f]], same[corners[f + 1]], same[corners[f + 2]]]
    if (a === b || b === c || c === a) continue
    kept.push(a, b, c)
    tints.push(corners[f])
  }

  let bones = 0
  for (let i = 0; i < skinIndex.array.length; i += 1) bones = Math.max(bones, skinIndex.array[i] + 1)
  let count = first.length
  const base = new Float32Array(count * 3)
  let weights = new Float32Array(count * bones)
  first.forEach((from, to) => {
    base.set([position.getX(from), position.getY(from), position.getZ(from)], to * 3)
    for (let k = 0; k < 4; k += 1) weights[to * bones + skinIndex.getComponent(from, k)] += skinWeight.getComponent(from, k)
  })

  let faces: Uint32Array = Uint32Array.from(kept)
  const steps: Recipe[][] = []
  for (let round = 0; round < rounds; round += 1) {
    const step = split(faces, count)
    faces = step.faces
    count = step.recipes.length
    steps.push(step.recipes)
  }
  const shape = (points: Float32Array) => steps.reduce((now, recipes) => cook(recipes, now, 3), points)
  const cage = base.slice()
  for (let pass = 0; pass < 2; pass += 1) {
    const rounded = shape(cage)
    for (let k = 0; k < cage.length; k += 1) cage[k] += (base[k] - rounded[k]) * 0.75
  }
  const points = shape(cage)
  for (const recipes of steps) weights = cook(recipes, weights, bones) as Float32Array<ArrayBuffer>

  // Цвет у каждого треугольника свой, в вершине он усредняется: граница мастей мягкая, шириной в одну грань.
  const colors = new Float32Array(count * 3)
  const shares = new Float32Array(count)
  const per = 4 ** rounds
  for (let f = 0; f < faces.length / 3; f += 1) {
    const from = tints[Math.floor(f / per)]
    for (let k = 0; k < 3; k += 1) {
      const at = faces[f * 3 + k]
      colors[at * 3] += color.getX(from)
      colors[at * 3 + 1] += color.getY(from)
      colors[at * 3 + 2] += color.getZ(from)
      shares[at] += 1
    }
  }
  for (let i = 0; i < count; i += 1) for (let k = 0; k < 3; k += 1) colors[i * 3 + k] /= shares[i] || 1

  const indices = new Uint16Array(count * 4)
  const strengths = new Float32Array(count * 4)
  for (let i = 0; i < count; i += 1) {
    const best: [number, number][] = []
    for (let bone = 0; bone < bones; bone += 1) {
      const weight = weights[i * bones + bone]
      if (weight > 0.001) best.push([bone, weight])
    }
    best.sort((a, b) => b[1] - a[1]).splice(4)
    const total = best.reduce((sum, [, weight]) => sum + weight, 0) || 1
    best.forEach(([bone, weight], k) => {
      indices[i * 4 + k] = bone
      strengths[i * 4 + k] = weight / total
    })
  }
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new BufferAttribute(points, 3))
  geometry.setAttribute('color', new BufferAttribute(colors, 3))
  geometry.setAttribute('skinIndex', new BufferAttribute(indices, 4))
  geometry.setAttribute('skinWeight', new BufferAttribute(strengths, 4))
  geometry.setIndex(new BufferAttribute(faces, 1))
  geometry.computeVertexNormals()
  return geometry
}
