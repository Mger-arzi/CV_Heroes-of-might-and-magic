/**
 * Собирает игровые модели из исходных CC0-наборов. Нужен, только если меняются сами модели.
 *
 *   node scripts/build-models.mjs knight <папка FBX> public/models/knight.glb
 *   node scripts/build-models.mjs kit    <папка gltf> public/models/medieval-kit.glb
 *
 * knight: LowPoly Animated Knight, Quaternius, CC0 — https://opengameart.org/content/lowpoly-animated-knight
 * kit:    KayKit Medieval Hexagon Pack, Kay Lousberg, CC0 — https://github.com/KayKit-Game-Assets/KayKit-Medieval-Hexagon-Pack-1.0
 */
import fs from 'node:fs'
import path from 'node:path'

const [mode, source, target] = process.argv.slice(2)
if (mode === 'knight') await buildKnight(source, target)
else if (mode === 'kit') buildKit(source, target)
else throw new Error('Укажите режим: knight или kit')

console.log(target, (fs.statSync(target).size / 1024).toFixed(0), 'КБ')

async function buildKnight(dir, out) {
  const { FBXLoader } = await import('three/addons/loaders/FBXLoader.js')
  const { GLTFExporter } = await import('three/addons/exporters/GLTFExporter.js')
  const { mergeVertices } = await import('three/addons/utils/BufferGeometryUtils.js')
  const { BufferAttribute, BufferGeometry, Group, MeshStandardMaterial } = await import('three')

  // GLTFExporter рассчитан на браузер. Из FileReader ему нужен только этот метод.
  globalThis.FileReader ??= class {
    readAsArrayBuffer(blob) {
      void blob.arrayBuffer().then((buffer) => {
        this.result = buffer
        this.onloadend?.()
      })
    }
  }

  const load = (name) => {
    const bytes = fs.readFileSync(path.join(dir, `${name}.fbx`))
    return new FBXLoader().parse(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length), '')
  }
  const standard = (material) => new MeshStandardMaterial({ name: material.name, color: material.color })
  // FBX режет сетку на десятки групп. Оставляем одну часть на материал и только её вершины.
  const tidy = (root) => {
    const meshes = []
    root.traverse((obj) => obj.isMesh && meshes.push(obj))
    for (const mesh of meshes) {
      const materials = [mesh.material].flat()
      const source = mesh.geometry
      const groups = source.groups.length ? source.groups : [{ start: 0, count: source.attributes.position.count, materialIndex: 0 }]
      const parts = materials.map((material, index) => {
        const picked = groups
          .filter((group) => (group.materialIndex ?? 0) === index)
          .flatMap((group) => Array.from({ length: group.count }, (_, i) => group.start + i))
        const geometry = new BufferGeometry()
        for (const [name, attribute] of Object.entries(source.attributes)) {
          if (name === 'uv') continue
          const { array, itemSize } = attribute
          const values = new array.constructor(picked.length * itemSize)
          picked.forEach((from, to) => values.set(array.subarray(from * itemSize, (from + 1) * itemSize), to * itemSize))
          geometry.setAttribute(name, new BufferAttribute(values, itemSize))
        }
        const part = mesh.clone()
        part.name = `${mesh.name}_${material.name}`
        part.geometry = mergeVertices(geometry)
        part.material = standard(material)
        if (mesh.isSkinnedMesh) part.bind(mesh.skeleton, mesh.bindMatrix)
        return part
      })
      mesh.parent.add(...parts)
      mesh.removeFromParent()
    }
  }

  const knight = load('KnightCharacter')
  const root = new Group()
  root.name = 'Knight'
  tidy(knight)
  root.add(...knight.children)
  for (const [file, name] of [['Helmet3', 'Helmet'], ['ShoulderPads', 'ShoulderPads'], ['Sword', 'Sword']]) {
    const part = load(file)
    tidy(part)
    const holder = new Group()
    holder.name = name
    holder.add(...part.children)
    root.add(holder)
  }
  const glb = await new GLTFExporter().parseAsync(root, { binary: true })
  fs.writeFileSync(out, Buffer.from(glb))
}

/** Все модели набора делят одну текстуру-палитру. Складываем их в один файл с одним материалом. */
function buildKit(dir, out) {
  const kit = {
    asset: { version: '2.0', generator: 'build-models.mjs', copyright: 'Kay Lousberg, CC0' },
    scene: 0,
    scenes: [{ nodes: [] }],
    nodes: [],
    meshes: [],
    accessors: [],
    bufferViews: [],
    materials: [{ name: 'kit', pbrMetallicRoughness: { baseColorTexture: { index: 0 }, metallicFactor: 0, roughnessFactor: 0.9 } }],
    textures: [{ source: 0, sampler: 0 }],
    samplers: [{ magFilter: 9729, minFilter: 9987 }],
    images: [],
    buffers: [],
  }
  const chunks = []
  let size = 0
  const push = (bytes) => {
    const offset = size
    const pad = (4 - (bytes.length % 4)) % 4
    chunks.push(bytes, Buffer.alloc(pad))
    size += bytes.length + pad
    return offset
  }

  for (const file of fs.readdirSync(dir).filter((name) => name.endsWith('.gltf')).sort()) {
    const model = JSON.parse(fs.readFileSync(path.join(dir, file), 'utf8'))
    const bytes = fs.readFileSync(path.join(dir, file.replace('.gltf', '.bin')))
    const accessorMap = new Map()
    const take = (index) => {
      if (accessorMap.has(index)) return accessorMap.get(index)
      const accessor = model.accessors[index]
      const view = model.bufferViews[accessor.bufferView]
      const start = view.byteOffset ?? 0
      kit.bufferViews.push({
        buffer: 0,
        byteOffset: push(bytes.subarray(start, start + view.byteLength)),
        byteLength: view.byteLength,
        ...(view.byteStride ? { byteStride: view.byteStride } : {}),
        ...(view.target ? { target: view.target } : {}),
      })
      kit.accessors.push({ ...accessor, bufferView: kit.bufferViews.length - 1 })
      accessorMap.set(index, kit.accessors.length - 1)
      return kit.accessors.length - 1
    }
    const meshes = model.meshes.map((mesh) => {
      kit.meshes.push({
        name: mesh.name,
        primitives: mesh.primitives.map((item) => ({
          attributes: {
            POSITION: take(item.attributes.POSITION),
            NORMAL: take(item.attributes.NORMAL),
            TEXCOORD_0: take(item.attributes.TEXCOORD_0),
          },
          indices: take(item.indices),
          material: 0,
        })),
      })
      return kit.meshes.length - 1
    })
    const base = kit.nodes.length
    for (const node of model.nodes) {
      kit.nodes.push({
        ...node,
        ...(node.mesh === undefined ? {} : { mesh: meshes[node.mesh] }),
        ...(node.children ? { children: node.children.map((child) => child + base) } : {}),
      })
    }
    for (const node of model.scenes[model.scene ?? 0].nodes) kit.scenes[0].nodes.push(node + base)
  }

  const image = fs.readFileSync(path.join(dir, 'hexagons_medieval.png'))
  kit.bufferViews.push({ buffer: 0, byteOffset: push(image), byteLength: image.length })
  kit.images.push({ mimeType: 'image/png', bufferView: kit.bufferViews.length - 1 })
  kit.buffers.push({ byteLength: size })

  let json = Buffer.from(JSON.stringify(kit))
  json = Buffer.concat([json, Buffer.alloc((4 - (json.length % 4)) % 4, 0x20)])
  const head = Buffer.alloc(20)
  head.writeUInt32LE(0x46546c67, 0)
  head.writeUInt32LE(2, 4)
  head.writeUInt32LE(28 + json.length + size, 8)
  head.writeUInt32LE(json.length, 12)
  head.writeUInt32LE(0x4e4f534a, 16)
  const binHead = Buffer.alloc(8)
  binHead.writeUInt32LE(size, 0)
  binHead.writeUInt32LE(0x004e4942, 4)
  fs.writeFileSync(out, Buffer.concat([head, json, binHead, ...chunks]))
}
