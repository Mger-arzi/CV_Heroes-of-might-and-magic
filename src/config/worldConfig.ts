import type { CastleConfig, Point, RoadKind } from '../types/game.ts'

/**
 * S умножает координаты дорог, рек и замков. Сами замки не уменьшаются.
 * Карта заполняет экран: по краям кадра остаётся узкая полоса травы.
 */
const S = 0.58

function place(x: number, z: number): Point {
  return { x: x * S, z: z * S }
}

export const MAP_SCALE = S
export const HALF = 40
export const WORLD_SIZE = HALF * 2

export const INTERACT_RADIUS = 7.6
export const PLAZA_RADIUS = 5.2
export const CASTLE_BLOCK_RADIUS = 3.3

export const SPAWN: Point = place(2, 10)

export const ROAD_NODES: Record<string, Point> = {
  spawn: place(2, 10),
  north: place(0, -14),
  west: place(-22, 6),
  nw: place(-36, -16),
  p1: place(-48, -36),
  east: place(24, 2),
  p2: place(46, -8),
  expMid: place(28, -20),
  south: place(4, 28),
  bridgeA: place(-6, 20),
  bridgeB: place(-18, 32),
  sw: place(-36, 40),
  p3: place(-48, 50),
  p4mid: place(16, 42),
  p4: place(18, 54),
  se: place(30, 30),
  experience: place(36, -36),
  skills: place(0, -37.5),
  contact: place(39, 34),
}

export interface RoadEdgeConfig {
  a: string
  b: string
  kind: RoadKind
  /** Насколько дорога выгибается в сторону. 0 = прямая. */
  bend: number
}

export const ROAD_EDGES: RoadEdgeConfig[] = [
  { a: 'spawn', b: 'north', kind: 'dirt', bend: 5 * S },
  { a: 'spawn', b: 'west', kind: 'dirt', bend: -3 * S },
  { a: 'west', b: 'nw', kind: 'path', bend: -6 * S },
  { a: 'nw', b: 'p1', kind: 'stone', bend: 4 * S },
  { a: 'spawn', b: 'east', kind: 'dirt', bend: 4 * S },
  { a: 'east', b: 'p2', kind: 'stone', bend: -3 * S },
  { a: 'east', b: 'expMid', kind: 'dirt', bend: 6 * S },
  { a: 'north', b: 'expMid', kind: 'path', bend: 5 * S },
  { a: 'spawn', b: 'south', kind: 'dirt', bend: -4 * S },
  { a: 'south', b: 'bridgeA', kind: 'dirt', bend: 2 * S },
  { a: 'bridgeA', b: 'bridgeB', kind: 'bridge', bend: 0 },
  { a: 'bridgeB', b: 'sw', kind: 'path', bend: -7 * S },
  { a: 'sw', b: 'p3', kind: 'dirt', bend: -3 * S },
  { a: 'south', b: 'p4mid', kind: 'dirt', bend: 4 * S },
  { a: 'p4mid', b: 'p4', kind: 'stone', bend: 2 * S },
  { a: 'south', b: 'se', kind: 'dirt', bend: -5 * S },
  { a: 'east', b: 'se', kind: 'path', bend: 6 * S },
  { a: 'west', b: 'bridgeA', kind: 'path', bend: -4 * S },
  { a: 'north', b: 'skills', kind: 'dirt', bend: 3 * S },
  { a: 'expMid', b: 'experience', kind: 'dirt', bend: -2 * S },
  { a: 'se', b: 'contact', kind: 'dirt', bend: 1 * S },
]

export const WALK_RADIUS: Record<RoadKind, number> = {
  dirt: 4.3 * S,
  stone: 4 * S,
  path: 3.55 * S,
  bridge: 1.05,
}

export const ROAD_HALF_WIDTH: Record<RoadKind, number> = {
  dirt: 1.45 * S,
  stone: 1.62 * S,
  path: 0.92 * S,
  bridge: 1.5 * S,
}

/** Плавная линия через опорные точки (Catmull — Rom), без изломов русла. */
function curve(points: Point[], steps: number): Point[] {
  const line: Point[] = []
  for (let i = 0; i < points.length - 1; i += 1) {
    const before = points[Math.max(0, i - 1)]
    const from = points[i]
    const to = points[i + 1]
    const after = points[Math.min(points.length - 1, i + 2)]
    const blend = (a: number, b: number, c: number, d: number, t: number) =>
      0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t)
    for (let step = 0; step < steps; step += 1) {
      const t = step / steps
      line.push({ x: blend(before.x, from.x, to.x, after.x, t), z: blend(before.z, from.z, to.z, after.z, t) })
    }
  }
  line.push(points[points.length - 1])
  return line
}

/** Река приходит из-за гор и уходит за горизонт, поэтому её концов не видно. */
export const RIVER: Point[] = curve([
  place(-96, -330),
  place(-52, -210),
  place(-78, -130),
  place(-64, -74),
  place(-66, -28),
  place(-50, -2),
  place(-28, 14),
  place(-12, 26),
  place(2, 38),
  place(6, 58),
  place(-4, 78),
  place(22, 130),
  place(-14, 210),
  place(20, 330),
], 8)

export const RIVER_HALF = 2.15 * S

export const LAKES = [
  { x: -70 * S, z: 0, rx: 13 * S, rz: 9 * S },
  { x: 66 * S, z: 16 * S, rx: 6.5 * S, rz: 4.5 * S },
]

export const CASTLES: CastleConfig[] = [
  {
    id: 'castle-projects-1',
    title: 'Castle of Projects I',
    section: 'project',
    projectId: 'project-01',
    style: 'azure',
    approach: ROAD_NODES.p1,
    position: place(-54.2, -42.2),
    size: 16,
  },
  {
    id: 'castle-projects-2',
    title: 'Castle of Projects II',
    section: 'project',
    projectId: 'project-02',
    style: 'winged',
    approach: ROAD_NODES.p2,
    position: place(53.2, -12.6),
    size: 16,
  },
  {
    id: 'castle-projects-3',
    title: 'Castle of Projects III',
    section: 'project',
    projectId: 'project-03',
    style: 'sand',
    approach: ROAD_NODES.p3,
    position: place(-55.2, 54.6),
    size: 16,
  },
  {
    id: 'castle-projects-4',
    title: 'Castle of Projects IV',
    section: 'project',
    projectId: 'project-04',
    style: 'ivory',
    approach: ROAD_NODES.p4,
    position: place(18, 62),
  },
]

export interface SiteConfig {
  id: string
  title: string
  section: 'experience' | 'skills' | 'contact'
  /** Место у входа, куда приезжает всадник. */
  approach: Point
  position: Point
  /** Высота постройки в мировых единицах. От неё считаются площадка и подпись. */
  size: number
}

export const SITES: SiteConfig[] = [
  {
    id: 'site-experience',
    title: 'Experience',
    section: 'experience',
    approach: ROAD_NODES.experience,
    position: place(40, -46),
    size: 8.4,
  },
  {
    id: 'site-skills',
    title: 'Skills',
    section: 'skills',
    approach: ROAD_NODES.skills,
    position: place(0, -48),
    size: 9.2,
  },
  {
    id: 'site-contact',
    title: 'Contact',
    section: 'contact',
    approach: ROAD_NODES.contact,
    position: place(50, 38),
    size: 12,
  },
]

export type PlaceConfig = CastleConfig | SiteConfig

/** Всё, куда можно приехать: четыре замка и три постройки. */
export const PLACES: PlaceConfig[] = [...CASTLES, ...SITES]

export const LANDMARKS = [
  { kind: 'ruins' as const, ...place(18, -34) },
  { kind: 'camp' as const, ...place(-39, 23) },
  { kind: 'mill' as const, ...place(40, 56) },
  { kind: 'well' as const, ...place(14, 16) },
  { kind: 'statue' as const, ...place(-12, -4) },
  { kind: 'arch' as const, ...place(12, 30) },
]

export interface HouseConfig extends Point {
  kind: 'home' | 'manor' | 'watermill' | 'tavern'
  /** Куда смотрит фасад. */
  face: Point
}

/** Деревни стоят в стороне от дорог: ни один дом не мешает проехать. */
export const HOUSES: HouseConfig[] = [
  { kind: 'manor', x: 28, z: 28.5, face: place(40, 56) },
  { kind: 'home', x: 30, z: 33.5, face: place(40, 56) },
  { kind: 'home', x: 26.5, z: 37, face: place(40, 56) },
  { kind: 'home', x: -10.5, z: -21, face: { x: -10, z: -16 } },
  { kind: 'manor', x: -14.5, z: -23.5, face: { x: -10, z: -18 } },
  { kind: 'home', x: -6, z: -24, face: { x: -10, z: -18 } },
  { kind: 'home', x: 29, z: 11.5, face: { x: 32, z: 7 } },
  { kind: 'manor', x: 33, z: 14, face: { x: 33, z: 8 } },
  { kind: 'home', x: -17, z: 32, face: { x: -13, z: 34 } },
  { kind: 'manor', x: -19.5, z: 36, face: { x: -13, z: 34 } },
  { kind: 'watermill', x: -25.2, z: 8.4, face: { x: -22, z: 4 } },
  { kind: 'tavern', x: -11.6, z: -3.6, face: ROAD_NODES.west },
]

export interface FieldConfig extends Point {
  width: number
  depth: number
  turn: number
  /** Где стоит работник: сдвиг от середины поля. */
  reaper: Point
}

/** Пшеничные поля: одно у деревни под Лазурным замком, другое за ветряной мельницей. */
export const FIELDS: FieldConfig[] = [
  { x: -12.6, z: -12.6, width: 8.4, depth: 5, turn: 0.2, reaper: { x: 2.9, z: 1.2 } },
  { x: 37.6, z: 29.2, width: 6.6, depth: 5.6, turn: -0.3, reaper: { x: -2, z: 1.6 } },
]

/** Луг, где пасутся овцы. Стог, поилку и пастуха они обходят: `size` — сколько места те занимают. */
export const PASTURE = {
  x: -36.5,
  z: 14.6,
  radius: 4.6,
  stack: { x: -39.3, z: 12, size: 1 },
  trough: { x: -33.6, z: 12.7, size: 0.75 },
  shepherd: { x: -33.9, z: 16.8, size: 0.4 },
}

/** Водопад стекает с горы в озеро: место падения струи и сторона, куда она смотрит. */
export const WATERFALL = { x: -44.3, z: -2.4, turn: 0.99 }

export const PEAKS = [
  { ...place(-76, -72), radius: 20 * S, height: 13 },
  { ...place(22, -80), radius: 14 * S, height: 7 },
  { ...place(76, -64), radius: 18 * S, height: 11 },
  { ...place(78, 70), radius: 20 * S, height: 13 },
  { ...place(-78, 64), radius: 16 * S, height: 9 },
  { ...place(-82, -8), radius: 14 * S, height: 7 },
]
