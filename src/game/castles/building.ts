import { Box3, Color, Mesh, MeshStandardMaterial, Raycaster, Vector3, type Material, type Object3D } from 'three'
import { clone } from 'three/addons/utils/SkeletonUtils.js'
import { blend, polish } from '../materials.ts'
import { mulberry32 } from '../math.ts'
import type { InstanceItem } from '../world/scatter.ts'

export interface Building {
  model: Object3D
  /** Размеры после масштабирования. */
  width: number
  depth: number
  height: number
  /** Места для окон на ровных участках стен. */
  windows: InstanceItem[]
}

const ready = new WeakMap<Object3D, Map<string, Building>>()

/**
 * Копия модели нужного размера, поставленная на землю по центру.
 * `footprint` — размер по основанию, иначе по самой длинной стороне.
 * `accent` — геральдический цвет крыш и флагов (материал «Main»).
 */
export function prepareBuilding(scene: Object3D, size: number, footprint: boolean, accent?: string): Building {
  const key = `${size}|${footprint}|${accent ?? ''}`
  const known = ready.get(scene) ?? new Map<string, Building>()
  ready.set(scene, known)
  const saved = known.get(key)
  if (saved) return saved

  const model = clone(scene)
  model.position.set(0, 0, 0)
  model.rotation.set(0, 0, 0)
  model.scale.set(1, 1, 1)
  const painted = new Map<Material, Material>()
  model.traverse((item) => {
    const mesh = item as Mesh
    if (!mesh.isMesh) return
    mesh.castShadow = true
    mesh.receiveShadow = true
    const swap = (source: Material) => {
      const saved = painted.get(source)
      if (saved) return saved
      const material = source.clone()
      if (material instanceof MeshStandardMaterial) {
        const bell = source.name === 'Bell'
        material.metalness = bell ? 0.9 : 0.05
        material.roughness = bell ? 0.3 : Math.max(material.roughness, 0.78)
        if (bell) polish(material)
        blend(material)
        if (accent && source.name === 'Main') material.color = new Color(accent)
        else if (source.name.startsWith('Stone')) material.color.multiply(new Color('#fff1dc'))
      }
      painted.set(source, material)
      return material
    }
    mesh.material = Array.isArray(mesh.material) ? mesh.material.map(swap) : swap(mesh.material)
  })
  model.updateMatrixWorld(true)
  const box = new Box3().setFromObject(model)
  const bounds = box.getSize(new Vector3())
  const center = box.getCenter(new Vector3())
  const longest = footprint ? Math.max(bounds.x, bounds.z) : Math.max(bounds.x, bounds.y, bounds.z)
  const scale = size / Math.max(longest, 0.01)
  model.scale.setScalar(scale)
  model.position.set(-center.x * scale, -box.min.y * scale, -center.z * scale)
  model.updateMatrixWorld(true)
  bounds.multiplyScalar(scale)
  const building = { model, width: bounds.x, depth: bounds.z, height: bounds.y, windows: findWindows(model, bounds) }
  known.set(key, building)
  return building
}

const FRAME = 0.2
const SILL = 0.32

/** Лучи снаружи внутрь: окно ставится там, где стена вертикальная и ровная по всем четырём углам. */
function findWindows(model: Object3D, bounds: Vector3): InstanceItem[] {
  const rand = mulberry32(Math.round(bounds.x * 100 + bounds.y * 10))
  const ray = new Raycaster()
  const windows: InstanceItem[] = []
  const reach = Math.hypot(bounds.x, bounds.z)
  const origin = new Vector3()
  const direction = new Vector3()
  const side = new Vector3()
  const normal = new Vector3()
  for (const level of [0.24, 0.36, 0.48, 0.6, 0.72]) {
    for (let i = 0; i < 14; i += 1) {
      const angle = (Math.floor(i / 3.5) * Math.PI) / 2
      const shift = (((i % 3.5) / 3.5) * 1.7 - 0.85 + (rand() - 0.5) * 0.12) * bounds.x * 0.5
      direction.set(-Math.sin(angle), 0, -Math.cos(angle))
      side.set(Math.cos(angle), 0, -Math.sin(angle))
      origin.copy(direction).multiplyScalar(-reach).addScaledVector(side, shift)
      origin.y = bounds.y * level
      ray.set(origin, direction)
      const hit = ray.intersectObject(model, true)[0]
      if (!hit?.face) continue
      normal.copy(hit.face.normal).transformDirection(hit.object.matrixWorld)
      if (Math.abs(normal.y) > 0.12 || normal.dot(direction) > -0.96) continue
      if (windows.some((item) => Math.hypot(item.x - hit.point.x, item.y - hit.point.y, item.z - hit.point.z) < 0.9)) continue
      const flat = [-1, 1].every((dx) =>
        [-1, 1].every((dy) => {
          ray.ray.origin.copy(origin).addScaledVector(side, dx * FRAME)
          ray.ray.origin.y += dy * SILL
          const corner = ray.intersectObject(model, true)[0]
          return corner !== undefined && Math.abs(corner.distance - hit.distance) < 0.06
        }),
      )
      if (!flat) continue
      windows.push({ x: hit.point.x + normal.x * 0.03, y: hit.point.y, z: hit.point.z + normal.z * 0.03, rot: Math.atan2(normal.x, normal.z), scale: 1 })
    }
  }
  return windows
}
