/**
 * Собирает рыцаря из исходного CC0-набора. Нужен, только если меняется сама модель.
 *
 *   node scripts/build-models.mjs <папка FBX> public/models/knight.glb
 *
 * LowPoly Animated Knight, Quaternius, CC0 — https://opengameart.org/content/lowpoly-animated-knight
 */
import fs from 'node:fs'
import path from 'node:path'

const [source, target] = process.argv.slice(2)
if (!source || !target) throw new Error('Укажите папку FBX и файл результата')
await buildKnight(source, target)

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
