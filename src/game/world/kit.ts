import { useGLTF } from '@react-three/drei'
import { MeshLambertMaterial, type MeshStandardMaterial, type BufferGeometry, type Material, type Mesh, type Object3D } from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { assetFiles } from '../../config/assets.ts'
import { blend } from '../materials.ts'

useGLTF.preload(assetFiles.kit)

export interface Kit {
  /** Модель одним куском. `skip` — подвижные части, их рисуют отдельно. */
  geometry: (name: string, skip?: string) => BufferGeometry
  /** Один материал и одна текстура на весь набор. */
  material: Material
  /** Тот же материал, но крона качается от ветра. */
  leaves: Material
}

/** Краски набора слишком открытые рядом с замками: приглушаем их, не трогая текстуру. */
const MUTED = 'diffuseColor.rgb = mix(vec3(dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11))), diffuseColor.rgb, 0.66);'

const kits = new WeakMap<Object3D, Kit>()

export function useKit(): Kit {
  const { scene } = useGLTF(assetFiles.kit)
  let kit = kits.get(scene)
  if (!kit) {
    kit = openKit(scene)
    kits.set(scene, kit)
  }
  return kit
}

function openKit(scene: Object3D): Kit {
  scene.updateMatrixWorld(true)
  const cache = new Map<string, BufferGeometry>()
  let material: MeshStandardMaterial | null = null
  scene.traverse((item) => {
    if ((item as Mesh).isMesh) material ??= (item as Mesh).material as MeshStandardMaterial
  })
  if (!material) throw new Error('В наборе моделей нет материала')
  // Матовая палитра без бликов: дешевле для видеокарты и ближе к рисованной карте.
  const base = new MeshLambertMaterial({ map: (material as MeshStandardMaterial).map, color: '#d8cfc0' })
  blend(base, { color: MUTED })
  const leaves = base.clone()
  blend(leaves, { wind: 0.05, color: MUTED, leafy: true })

  const geometry = (name: string, skip?: string) => {
    const key = `${name}|${skip ?? ''}`
    const saved = cache.get(key)
    if (saved) return saved
    const root = scene.getObjectByName(name)
    if (!root) throw new Error(`В наборе нет модели ${name}`)
    const inverse = root.matrixWorld.clone().invert()
    const parts: BufferGeometry[] = []
    const collect = (item: Object3D) => {
      if (skip && item.name === skip) return
      const mesh = item as Mesh
      if (mesh.isMesh) parts.push(mesh.geometry.clone().applyMatrix4(inverse.clone().multiply(item.matrixWorld)))
      item.children.forEach(collect)
    }
    collect(root)
    const merged = (parts.length === 1 ? parts[0] : mergeGeometries(parts)) as BufferGeometry
    cache.set(key, merged)
    return merged
  }
  return { geometry, material: base, leaves }
}
