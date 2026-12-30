import { Vector3 } from 'three'
import { SPAWN } from '../config/worldConfig.ts'
import type { HeroAnim, Point } from '../types/game.ts'

/**
 * Позиция героя живёт здесь, а не в React state.
 * Так камера и анимация не перерисовывают всё приложение каждый кадр.
 */
export const motion = {
  x: SPAWN.x,
  z: SPAWN.z,
  y: 0,
  yaw: 0,
  speed: 0,
  anim: 'idle' as HeroAnim,
  /** Скорость поворота корпуса, рад/с. */
  turn: 0,
  /** Насколько конь поднялся на задние ноги, от 0 до 1. */
  rear: 0,
  /** Куда конь поворачивает голову относительно корпуса, в радианах. */
  look: 0,
  /** Конь пятится. */
  reverse: false,
  /** Конь едет по маршруту или с клавиатуры. */
  riding: false,
  path: [] as Point[],
  pathIndex: 0,
  dest: null as Point | null,
  focus: null as Point | null,
  /** Место, где окно уже открывали. Пока конь не отъедет, само оно не откроется снова. */
  greeted: null as string | null,
  zoom: 0.8,
  /** Куда камера смотрит сейчас и какой у неё масштаб. Пишет GameCamera. */
  lookX: 0,
  lookZ: 0,
  viewZoom: 0.8,
  /** Углы видимой части карты: x, z по часовой стрелке. Нужны мини-карте. */
  viewCorners: [0, 0, 0, 0, 0, 0, 0, 0],
  /** Камера держится за всадника. Перетаскивание и колесо отпускают её, новая поездка возвращает. */
  follow: true,
  orbit: 0,
  dragging: false,
  suppressClick: false,
  snapCamera: false,
  intro: 0,
}

export const visual = {
  night: 0,
  mist: 0.15,
  time: { value: 0 },
  /** Оттенок теней и светов в цветокоррекции. */
  gradeShadow: new Vector3(1, 1, 1),
  gradeLight: new Vector3(1, 1, 1),
}
