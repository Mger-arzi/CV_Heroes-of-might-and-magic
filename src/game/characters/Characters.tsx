import { Component, Suspense, useLayoutEffect, useMemo, useRef, type ReactNode } from 'react'
import { useFrame } from '@react-three/fiber'
import { useAnimations, useGLTF } from '@react-three/drei'
import { Box3, LoopRepeat, Mesh, Vector3, type AnimationClip, type Group, type Material, type Object3D, type SkinnedMesh } from 'three'
import { clone } from 'three/addons/utils/SkeletonUtils.js'
import { LANDMARKS, ROAD_NODES } from '../../config/worldConfig.ts'
import type { Point } from '../../types/game.ts'
import { surfaceY } from '../world/height.ts'
import { getNature, type FigureSpot } from '../world/scatter.ts'

const TARGET_HEIGHT = 1.75
const foot = new Vector3()
const CENTER: Point = { x: 0, z: 0 }

const soldier = offset(ROAD_NODES.west, 1.7, 1.15)
const officer = offset(mark('well'), -1.7, -1.45)
const king = offset(mark('ruins'), 2.05, 1.15)

const FIGURE_URL: Record<FigureSpot['kind'], string> = {
  soldier: '/models/characters/soldier.glb',
  officer: '/models/characters/officer.glb',
  king: '/models/characters/king.glb',
}

const CHARACTERS = [
  { url: '/models/characters/soldier.glb', ...soldier, face: ROAD_NODES.west },
  { url: '/models/characters/officer.glb', ...officer, face: mark('well') },
  { url: '/models/characters/king.glb', ...king, face: mark('ruins') },
]

const WALKERS = [
  { url: '/models/characters/soldier.glb', route: [ROAD_NODES.spawn, ROAD_NODES.north, ROAD_NODES.expMid], along: 0.2 },
  { url: '/models/characters/officer.glb', route: [ROAD_NODES.east, ROAD_NODES.p2], along: 0.55 },
  { url: '/models/characters/king.glb', route: [ROAD_NODES.south, ROAD_NODES.se, ROAD_NODES.east], along: 0.35 },
  { url: '/models/characters/soldier.glb', route: [ROAD_NODES.west, ROAD_NODES.nw, ROAD_NODES.p1], along: 0.7 },
  { url: '/models/characters/officer.glb', route: [ROAD_NODES.east, ROAD_NODES.expMid, ROAD_NODES.north], along: 0.4 },
  { url: '/models/characters/king.glb', route: [ROAD_NODES.south, ROAD_NODES.p4mid, ROAD_NODES.p4], along: 0.15 },
  { url: '/models/characters/soldier.glb', route: [ROAD_NODES.bridgeA, ROAD_NODES.bridgeB, ROAD_NODES.sw], along: 0.6 },
  { url: '/models/characters/officer.glb', route: [ROAD_NODES.spawn, ROAD_NODES.east, ROAD_NODES.se], along: 0.8 },
]

for (const url of new Set([...CHARACTERS, ...WALKERS].map((item) => item.url))) useGLTF.preload(url)

export function Characters() {
  return (
    <group>
      {CHARACTERS.map((item) => (
        <Actor key={item.url}>
          <Standing {...item} />
        </Actor>
      ))}
      {WALKERS.map((item, index) => (
        <Actor key={`${item.url}-${index}`}>
          <Walker url={item.url} route={item.route} along={item.along} />
        </Actor>
      ))}
      {getNature().figures.map((figure) => (
        <Actor key={`${figure.kind}-${figure.x.toFixed(2)}-${figure.z.toFixed(2)}`}>
          <Standing url={FIGURE_URL[figure.kind]} x={figure.x} z={figure.z} face={CENTER} />
        </Actor>
      ))}
    </group>
  )
}

function Actor({ children }: { children: ReactNode }) {
  return (
    <Suspense fallback={null}>
      <CharacterError>{children}</CharacterError>
    </Suspense>
  )
}

/** Копия фигуры со своим скелетом, поставленная ступнями на ноль. */
function useActor(url: string): Group {
  const gltf = useGLTF(url)
  const actor = useMemo(() => {
    lockRoot(gltf.scene, gltf.animations)
    const figure = clone(gltf.scene) as Group
    prepareActor(figure)
    return figure
  }, [gltf])
  const { actions, mixer } = useAnimations(gltf.animations, actor)

  useLayoutEffect(() => {
    const clip = actions.retarget ?? Object.values(actions)[0]
    clip?.reset().setLoop(LoopRepeat, Infinity).play()
    mixer.update(0.001)
    actor.position.y = 0
    actor.updateMatrixWorld(true)
    const base = actor.parent?.getWorldPosition(new Vector3()).y ?? 0
    let lowest = Infinity
    actor.traverse((obj) => {
      const mesh = obj as SkinnedMesh
      if (!mesh.isSkinnedMesh) return
      for (const bone of mesh.skeleton.bones) {
        if (/toe|foot/i.test(bone.name)) lowest = Math.min(lowest, bone.getWorldPosition(foot).y)
      }
    })
    if (Number.isFinite(lowest)) actor.position.y = base - lowest
  }, [actions, actor, mixer])

  return actor
}

function Standing({ url, x, z, face }: { url: string; x: number; z: number; face: Point }) {
  const actor = useActor(url)
  const yaw = Math.PI - Math.atan2(face.x - x, -(face.z - z))
  return (
    <group position={[x, surfaceY(x, z), z]} rotation={[0, yaw, 0]}>
      <primitive object={actor} />
    </group>
  )
}

function Walker({ url, route, along }: { url: string; route: Point[]; along: number }) {
  const actor = useActor(url)
  const group = useRef<Group>(null)
  const trip = useRef(startAlong(route, along))

  useFrame((_, delta) => {
    const root = group.current
    if (!root) return
    const state = trip.current
    if (state.pause > 0) {
      state.pause -= delta
    } else {
      const target = route[state.index]
      const dx = target.x - state.x
      const dz = target.z - state.z
      const distance = Math.hypot(dx, dz)
      if (distance < 0.45) {
        state.index = (state.index + 1) % route.length
        state.pause = 0.7
      } else {
        const step = Math.min(1.55 * delta, distance)
        state.x += (dx / distance) * step
        state.z += (dz / distance) * step
        const turn = Math.PI - Math.atan2(dx, -dz) - root.rotation.y
        root.rotation.y += Math.atan2(Math.sin(turn), Math.cos(turn)) * (1 - Math.exp(-6 * delta))
      }
    }
    root.position.set(state.x, surfaceY(state.x, state.z), state.z)
  })

  return (
    <group ref={group}>
      <primitive object={actor} />
    </group>
  )
}

function startAlong(route: Point[], along: number) {
  const next = 1 % route.length
  return {
    index: next,
    pause: 0,
    x: route[0].x + (route[next].x - route[0].x) * along,
    z: route[0].z + (route[next].z - route[0].z) * along,
  }
}

function lockRoot(scene: Object3D, clips: AnimationClip[]) {
  if (scene.userData.rootLocked) return
  // Клип сдвигает таз. Без этого персонаж уходит с места.
  for (const clip of clips) clip.tracks = clip.tracks.filter((track) => !track.name.startsWith('Hip.position'))
  scene.userData.rootLocked = true
}

function prepareActor(scene: Group) {
  scene.updateMatrixWorld(true)
  scene.traverse((obj) => {
    const mesh = obj as Mesh
    if (!mesh.isMesh) return
    mesh.castShadow = true
    mesh.receiveShadow = true
    const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material]
    for (const material of materials) toneMaterial(material)
  })
  const size = new Box3().setFromObject(scene).getSize(new Vector3())
  if (size.y > 0.05) scene.scale.setScalar(TARGET_HEIGHT / size.y)
}

function toneMaterial(material: Material) {
  if (!('metalness' in material)) return
  const shaded = material as Material & {
    map: unknown
    color: { set: (hex: string) => void }
    metalness: number
    roughness: number
  }
  if (!shaded.map) shaded.color.set('#7f9a45')
  shaded.metalness = shaded.map ? 0.12 : 0
  shaded.roughness = shaded.map ? Math.max(shaded.roughness, 0.62) : 0.84
}

function mark(kind: (typeof LANDMARKS)[number]['kind']): Point {
  const found = LANDMARKS.find((item) => item.kind === kind)
  if (!found) throw new Error(`Нет ориентира ${kind}`)
  return found
}

function offset(point: Point, dx: number, dz: number) {
  return { x: point.x + dx, z: point.z + dz }
}

class CharacterError extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  componentDidCatch(error: Error) {
    console.warn('[characters] Модель не загрузилась.', error.message)
  }

  render() {
    if (this.state.failed) return null
    return this.props.children
  }
}
