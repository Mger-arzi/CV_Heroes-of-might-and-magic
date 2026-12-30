import type { Point } from '../../types/game.ts'
import { smoothstep } from '../math.ts'
import { isWalkable } from './RoadGraph.ts'

/** Расстояние между опорными точками, пока линия выпрямляется, и между точками готовой линии. */
const STEP = 0.5
const FINE = 0.25
const ROUNDS = 16
/** С этого шага линия проверяется: первые шаги почти не отходят от оси дороги. */
const CHECKED = 7
const PASSES = 45
/** На сколько конь может сойти с оси дороги, срезая поворот. */
const ROOM = 1.35
/** То же на остром перекрёстке: там нужна широкая дуга. */
const WIDE = 2.15
/** Сколько первых точек лежит по направлению, куда конь уже смотрит. */
const HELD = 2

/** Точки через равные промежутки, концы остаются на месте. */
function resample(points: Point[], step: number): Point[] {
  const result: Point[] = [points[0]]
  let carry = 0
  for (let i = 1; i < points.length; i += 1) {
    const a = points[i - 1]
    const b = points[i]
    const length = Math.hypot(b.x - a.x, b.z - a.z)
    if (length < 1e-6) continue
    let at = step - carry
    while (at < length) {
      const t = at / length
      result.push({ x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t })
      at += step
    }
    carry = length - (at - step)
  }
  const last = points[points.length - 1]
  const tail = result[result.length - 1]
  if (result.length > 1 && Math.hypot(tail.x - last.x, tail.z - last.z) < step * 0.4) result.pop()
  result.push(last)
  return result
}

function clearBetween(a: Point, b: Point): boolean {
  const count = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 0.4)
  for (let i = 1; i < count; i += 1) if (!isWalkable(a.x + ((b.x - a.x) * i) / count, a.z + ((b.z - a.z) * i) / count)) return false
  return true
}

/** Если конь стоит сбоку от оси, он выезжает на неё наискосок, а не поперёк дороги. */
function joinRoad(from: Point, path: Point[]): Point[] {
  const aside = Math.hypot(path[0].x - from.x, path[0].z - from.z)
  let first = 0
  let gone = 0
  while (first < path.length - 1 && gone < aside * 2.2) {
    gone += Math.hypot(path[first + 1].x - path[first].x, path[first + 1].z - path[first].z)
    if (!clearBetween(from, path[first + 1])) break
    first += 1
  }
  return [from, ...path.slice(aside > 0.05 ? first : 1)]
}

/** Свободен ли круг вокруг точки. */
function clearAround({ x, z }: Point, radius: number): boolean {
  for (let i = 0; i < 8; i += 1) if (!isWalkable(x + Math.cos(i * 0.785) * radius, z + Math.sin(i * 0.785) * radius)) return false
  return true
}

/** Сколько места вокруг точки дороги: на мосту и у воды меньше. */
function roomAt(point: Point, most: number): number {
  if (clearAround(point, most)) return most
  let room = 0.1
  while (room + 0.3 < most && clearAround(point, room + 0.35)) room += 0.3
  return room
}

/** Насколько круто дорога поворачивает возле точки, в радианах. */
function bendAt(road: Point[], i: number): number {
  const [a, b, c] = [road[Math.max(0, i - 3)], road[i], road[Math.min(road.length - 1, i + 3)]]
  const [ax, az, bx, bz] = [b.x - a.x, b.z - a.z, c.x - b.x, c.z - b.z]
  return Math.abs(Math.atan2(ax * bz - az * bx, ax * bx + az * bz))
}

/**
 * Превращает ломаную по дорогам в линию, по которой скачет конь.
 * Линия гнётся как упругая рейка внутри дороги: повороты становятся самыми широкими дугами, какие помещаются.
 * `heading` — куда конь уже смотрит: линия выходит из него в эту сторону.
 */
export function smoothRoute(from: Point, path: Point[], heading?: number): Point[] {
  if (path.length === 0) return []
  const road = resample(joinRoad({ x: from.x, z: from.z }, path), STEP)
  const last = road.length - 1
  if (last < 2) return road

  // На острых перекрёстках рейке разрешено выгнуться шире: там утоптана вся площадка.
  const sharp = road.map((_, i) => smoothstep(0.7, 1.5, bendAt(road, i)))
  const room = road.map((point, i) => roomAt(point, ROOM + (WIDE - ROOM) * Math.max(...sharp.slice(Math.max(0, i - 6), i + 7))))

  // Линия принимается, только пока вся лежит на проходимом месте.
  let line = road
  let ride = resample(spline(road), FINE)
  for (let round = 0; round < ROUNDS; round += 1) {
    line = relax(line, road, room, heading)
    if (round < CHECKED) continue
    const next = resample(spline(line), FINE)
    if (!next.every((point) => isWalkable(point.x, point.z))) break
    ride = next
  }
  return ride
}

/** Координаты линии с двумя запасными точками за каждым концом: они продолжают её прямо, поэтому концы не гнутся. */
function padded(line: Point[]): { x: Float64Array; z: Float64Array; extend: () => void } {
  const last = line.length - 1
  const [x, z] = [new Float64Array(last + 5), new Float64Array(last + 5)]
  line.forEach((point, i) => {
    x[i + 2] = point.x
    z[i + 2] = point.z
  })
  const extend = () => {
    for (const axis of [x, z]) {
      axis[1] = axis[2] * 2 - axis[3]
      axis[0] = axis[2] * 2 - axis[4]
      axis[last + 3] = axis[last + 2] * 2 - axis[last + 1]
      axis[last + 4] = axis[last + 2] * 2 - axis[last]
    }
  }
  extend()
  return { x, z, extend }
}

/** Выпрямляет рейку. В конце точки снова встают через равные промежутки, иначе на острых поворотах они сбились бы в кучу. */
function relax(line: Point[], road: Point[], room: number[], heading?: number): Point[] {
  const last = line.length - 1
  if (last < 3) return line
  const { x, z, extend } = padded(line)
  let held = 0
  if (heading !== undefined) {
    for (let i = 1; i <= HELD && i < last - 1; i += 1) {
      const spot = { x: line[0].x + Math.sin(heading) * STEP * i, z: line[0].z - Math.cos(heading) * STEP * i }
      if (!isWalkable(spot.x, spot.z)) break
      x[i + 2] = spot.x
      z[i + 2] = spot.z
      held = i
    }
  }
  const scale = (road.length - 1) / last
  for (let pass = 0; pass < PASSES; pass += 1) {
    extend()
    for (let n = held + 1; n < last; n += 1) {
      // Проходы идут по очереди с двух концов, иначе линию перекосило бы в одну сторону.
      const at = pass % 2 ? last - n + held : n
      const i = at + 2
      // Изгиб стремится к нулю.
      let px = ((x[i - 1] + x[i + 1]) * 4 - x[i - 2] - x[i + 2]) / 6
      let pz = ((z[i - 1] + z[i + 1]) * 4 - z[i - 2] - z[i + 2]) / 6
      const middle = Math.round(at * scale)
      let close = middle
      let best = Infinity
      for (let k = Math.max(0, middle - 9); k <= Math.min(road.length - 1, middle + 9); k += 1) {
        const away = (road[k].x - px) ** 2 + (road[k].z - pz) ** 2
        if (away < best) {
          best = away
          close = k
        }
      }
      if (best > room[close] ** 2) {
        const pull = room[close] / Math.sqrt(best)
        px = road[close].x + (px - road[close].x) * pull
        pz = road[close].z + (pz - road[close].z) * pull
      }
      x[i] = px
      z[i] = pz
    }
  }
  return resample(line.map((_, i) => ({ x: x[i + 2], z: z[i + 2] })), STEP)
}

/** Кубический сплайн по опорным точкам: у готовой линии нет изломов ни в направлении, ни в кривизне. */
function spline(line: Point[]): Point[] {
  const { x, z } = padded(line)
  const fine: Point[] = []
  for (let i = 2; i < line.length + 1; i += 1) {
    for (let t = 0; t < 1; t += 0.25) {
      const [a, b, c, d] = [(1 - t) ** 3, 3 * t ** 3 - 6 * t ** 2 + 4, -3 * t ** 3 + 3 * t ** 2 + 3 * t + 1, t ** 3]
      fine.push({ x: (x[i - 1] * a + x[i] * b + x[i + 1] * c + x[i + 2] * d) / 6, z: (z[i - 1] * a + z[i] * b + z[i + 1] * c + z[i + 2] * d) / 6 })
    }
  }
  fine.push(line[line.length - 1])
  return fine
}
