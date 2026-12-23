import {
  BoxGeometry,
  BufferGeometry,
  Color,
  ConeGeometry,
  CylinderGeometry,
  ExtrudeGeometry,
  Group,
  Mesh,
  MeshStandardMaterial,
  PlaneGeometry,
  Shape,
  SphereGeometry,
  TorusGeometry,
  Vector3,
} from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { HERALDRY, capeFabric, pennantFabric } from './heraldicCloth.ts'
import { flagFigure, paint } from './skinned.ts'
import { polish } from '../materials.ts'

export const metal = new MeshStandardMaterial({ vertexColors: true, roughness: 0.3, metalness: 0.72 })
polish(metal, 1)
export const matte = new MeshStandardMaterial({ vertexColors: true, roughness: 0.82, metalness: 0.02 })

/** Склеивает раскрашенные части в одну деталь снаряжения. */
export function fuse(parts: BufferGeometry[], material: MeshStandardMaterial): Mesh {
  const plain = parts.map((part) => {
    const geometry = part.index ? part.toNonIndexed() : part
    geometry.deleteAttribute('uv')
    return geometry
  })
  const geometry = mergeGeometries(plain)
  if (!geometry) throw new Error('Снаряжение не склеилось')
  return flagFigure(new Mesh(geometry, material))
}

/** Копьё стоит вертикально: ноль в точке хвата. Размеры в единицах модели рыцаря. */
export function createLance() {
  const lance = new Group()
  const shaft = twisted(new CylinderGeometry(5.5, 7.5, 620, 8, 40), HERALDRY.cloth, HERALDRY.ivory)
  shaft.translate(0, 150, 0)
  const guard = paint(new ConeGeometry(31, 44, 12, 1, true), HERALDRY.steel)
  guard.rotateX(Math.PI)
  guard.translate(0, 36, 0)
  const rim = paint(new TorusGeometry(31, 3.4, 5, 14).rotateX(Math.PI / 2).translate(0, 58, 0), HERALDRY.gold)
  const rings = [-152, 452, 300].map((y) => paint(new CylinderGeometry(10, 10, 12, 8).translate(0, y, 0), HERALDRY.gold))
  const tip = paint(new ConeGeometry(13, 72, 6), HERALDRY.steel)
  tip.translate(0, 494, 0)
  const wings = paint(new ConeGeometry(20, 26, 4).scale(1, 1, 0.3).translate(0, 468, 0), HERALDRY.steel)
  lance.add(fuse([shaft, guard, rim, ...rings, tip, wings], metal))

  const pennant = createPennant()
  pennant.mesh.position.set(0, 392, 0)
  lance.add(pennant.mesh)
  return { lance, wavePennant: pennant.wave }
}

/** Две краски спиралью вокруг древка. */
function twisted(source: CylinderGeometry, first: string, second: string): BufferGeometry {
  const geometry = paint(source.toNonIndexed(), first)
  const position = geometry.attributes.position
  const color = geometry.attributes.color
  const other = new Color(second)
  for (let i = 0; i < position.count; i += 3) {
    let x = 0
    let y = 0
    let z = 0
    for (let k = i; k < i + 3; k += 1) {
      x += position.getX(k)
      y += position.getY(k) / 3
      z += position.getZ(k)
    }
    const turns = Math.atan2(x, z) / (Math.PI * 2) + y / 130
    if (turns - Math.floor(turns) < 0.42) for (let k = i; k < i + 3; k += 1) color.setXYZ(k, other.r, other.g, other.b)
  }
  return geometry
}

function createPennant() {
  const length = 205
  const geometry = new PlaneGeometry(length, 92, 9, 2)
  geometry.translate(length / 2, 0, 0)
  geometry.rotateY(Math.PI / 2)
  const position = geometry.attributes.position
  const rest = Float32Array.from(position.array)
  const mesh = flagFigure(new Mesh(geometry, pennantFabric()))
  const wave = (time: number, wind: number) => {
    for (let i = 0; i < position.count; i += 1) {
      const along = Math.abs(rest[i * 3 + 2]) / length
      position.setX(i, Math.sin(time * (5 + wind * 3) - along * 6) * along * (15 + wind * 9))
      // Без ветра конец вымпела провисает.
      position.setY(i, rest[i * 3 + 1] - along * along * 46 * (1 - wind))
    }
    position.needsUpdate = true
    geometry.computeVertexNormals()
  }
  return { mesh, wave }
}

/** Щит смотрит гербом в сторону +X. */
export function createShield(): Mesh {
  const outline = (scale: number) => {
    const shape = new Shape()
    shape.moveTo(-62 * scale, 78 * scale)
    shape.quadraticCurveTo(0, 96 * scale, 62 * scale, 78 * scale)
    shape.quadraticCurveTo(66 * scale, -28 * scale, 0, -98 * scale)
    shape.quadraticCurveTo(-66 * scale, -28 * scale, -62 * scale, 78 * scale)
    return shape
  }
  const rim = paint(new ExtrudeGeometry(outline(1), { depth: 9, bevelEnabled: true, bevelSize: 3, bevelThickness: 3, bevelSegments: 1, curveSegments: 6 }), HERALDRY.gold)
  const field = paint(new ExtrudeGeometry(outline(0.87), { depth: 15, bevelEnabled: false, curveSegments: 6 }), HERALDRY.cloth)
  const post = paint(new BoxGeometry(17, 138, 5), HERALDRY.gold)
  post.translate(0, 2, 16)
  const bar = paint(new BoxGeometry(92, 17, 5), HERALDRY.gold)
  bar.translate(0, 26, 16)
  // Заклёпки по кайме и умбон в середине креста.
  const studs = [[-52, 74], [0, 84], [52, 74], [-58, 28], [58, 28], [-46, -22], [46, -22], [-22, -64], [22, -64]].map(([x, y]) => paint(new SphereGeometry(5, 6, 4).translate(x, y, 13), HERALDRY.ivory))
  const boss = paint(new SphereGeometry(16, 10, 6).scale(1, 1, 0.7).translate(0, 26, 18), HERALDRY.steel)
  const shield = fuse([rim, field, post, bar, boss, ...studs], metal)
  shield.geometry.rotateY(Math.PI / 2)
  return shield
}

/** Плюмаж: перья дугой от лба к затылку, последние свисают на спину. */
export function createPlume(): Mesh {
  const socket = paint(new CylinderGeometry(9, 13, 20, 8).translate(0, 10, 18), HERALDRY.gold)
  const feathers = [0, 1, 2, 3, 4, 5, 6, 7].map((index) => {
    const t = index / 7
    const feather = paint(new SphereGeometry(1, 7, 6), index % 3 === 1 ? HERALDRY.ivory : index % 2 ? '#c42a3c' : HERALDRY.cloth)
    feather.scale(16 - t * 4, 34 - t * 6, 27)
    feather.rotateX(-0.3 - t * 1.5)
    feather.translate(0, 34 + Math.sin(t * Math.PI * 0.72) * 40 - t * t * 92, 26 - t * 128)
    return feather
  })
  return fuse([socket, ...feathers], matte)
}

/** Золотой венец вокруг шлема. */
export function createCoronet(): Mesh {
  const parts = [paint(new CylinderGeometry(60, 60, 13, 16, 1, true), HERALDRY.gold), paint(new CylinderGeometry(57, 57, 13, 16, 1, true).scale(-1, 1, 1), '#b9862c')]
  for (let i = 0; i < 8; i += 1) {
    const angle = (i / 8) * Math.PI * 2
    parts.push(paint(new ConeGeometry(8, 24, 4).scale(1, 1, 0.5).translate(0, 16, 59).rotateY(angle), HERALDRY.gold))
    parts.push(paint(new SphereGeometry(4.5, 6, 4).translate(0, 0, 61).rotateY(angle + Math.PI / 8), i % 2 ? HERALDRY.ivory : '#c42a3c'))
  }
  return fuse(parts, metal)
}

/** Латное кольцо вокруг руки или ноги: от `from` к `to` на доле пути `t`, с золотым краем. */
export function createLame(from: Vector3, to: Vector3, t: number, radius: number, height: number, flare = 1.12): Mesh {
  const plate = paint(new CylinderGeometry(radius, radius * flare, height, 10, 1, true), HERALDRY.steel)
  const inside = paint(new CylinderGeometry(radius - 1.5, radius * flare - 1.5, height, 10, 1, true).scale(-1, 1, 1), HERALDRY.darkSteel)
  const edge = paint(new TorusGeometry(radius * flare, 2.6, 4, 12).rotateX(Math.PI / 2).translate(0, -height / 2, 0), HERALDRY.gold)
  const lame = fuse([plate, inside, edge], metal)
  lame.position.lerpVectors(from, to, t)
  lame.quaternion.setFromUnitVectors(new Vector3(0, -1, 0), new Vector3().subVectors(to, from).normalize())
  return lame
}

/** Чашка на колено или локоть с золотой розеткой, лицом к +Z. */
export function createCop(radius: number): Mesh {
  const cup = paint(new SphereGeometry(radius, 10, 7).scale(1, 1.1, 0.95), HERALDRY.steel)
  const rose = paint(new CylinderGeometry(radius * 0.46, radius * 0.6, 6, 8).rotateX(Math.PI / 2).translate(0, 0, radius * 0.93), HERALDRY.gold)
  const jewel = paint(new SphereGeometry(radius * 0.2, 6, 4).translate(0, 0, radius * 1.06), '#c42a3c')
  return fuse([cup, rose, jewel], metal)
}

/** Горжет и золотая цепь с медальоном на груди. */
export function createGorget(): Mesh {
  const ring = paint(new CylinderGeometry(40, 55, 26, 14, 1, true).scale(1, 1, 0.92), HERALDRY.steel)
  const edge = paint(new TorusGeometry(40, 3.4, 5, 16).rotateX(Math.PI / 2).scale(1, 1, 0.92).translate(0, 13, 0), HERALDRY.gold)
  const parts = [ring, edge]
  for (let i = -5; i <= 5; i += 1) {
    const angle = i * 0.2
    parts.push(paint(new SphereGeometry(4.6, 6, 4).translate(Math.sin(angle) * 52, -18 - Math.cos(angle * 1.45) * 22, 41 + Math.cos(angle) * 6), HERALDRY.gold))
  }
  parts.push(paint(new CylinderGeometry(12, 12, 6, 10).rotateX(Math.PI / 2).translate(0, -54, 48), HERALDRY.gold))
  return fuse(parts, metal)
}

/** Пояс с пряжкой. */
export function createBelt(): Mesh {
  const belt = paint(new TorusGeometry(47, 6, 5, 16), HERALDRY.leather)
  belt.rotateX(Math.PI / 2)
  belt.scale(1, 1.4, 0.78)
  const buckle = paint(new BoxGeometry(18, 18, 8), HERALDRY.gold)
  buckle.translate(0, 0, 40)
  return fuse([belt, buckle], matte)
}

const CAPE_ROWS = 10

/** Плащ закреплён на плечах и ложится на круп. На скаку его поднимает ветер. */
export function createCape() {
  const width = 132
  const length = 305
  const columns = 8
  const geometry = new PlaneGeometry(width, length, columns, CAPE_ROWS)
  const position = geometry.attributes.position
  const mesh = flagFigure(new Mesh(geometry, capeFabric()))
  const step = length / CAPE_ROWS
  const wave = (time: number, wind: number) => {
    let y = 0
    let z = 0
    for (let row = 0; row <= CAPE_ROWS; row += 1) {
      const d = row / CAPE_ROWS
      if (row > 0) {
        // Угол от отвеса: сначала вниз по спине, у крупа ткань отгибается назад.
        const fold = Math.min(1, Math.max(0, (d - 0.14) / 0.22))
        const rest = 0.16 + fold * fold * (3 - 2 * fold) * 1.14 - Math.max(0, d - 0.45) * 0.34
        const angle = rest + (1.42 - rest) * wind * 0.75 + Math.sin(time * (2 + wind * 6) - d * 6) * (0.03 + wind * 0.2) * d
        y -= Math.cos(angle) * step
        z -= Math.sin(angle) * step
      }
      const flat = d * (1 - wind * 0.5)
      for (let i = 0; i <= columns; i += 1) {
        const side = (i / columns) * 2 - 1
        const fold = Math.cos(side * Math.PI * 3) * 5 * d
        const ripple = Math.sin(time * (2.2 + wind * 5) - d * 5 + side * 1.6) * d * (2 + wind * 11)
        // Края спадают по бокам крупа.
        position.setXYZ(row * (columns + 1) + i, side * (width / 2) * (1 + d * 0.75), y - side * side * flat * 62 + fold + ripple, z + side * side * (1 - d) * 26)
      }
    }
    position.needsUpdate = true
    geometry.computeVertexNormals()
  }
  wave(0, 0)
  return { mesh, wave }
}

/** Седло в мировых единицах, ноль на спине коня, +Z к голове. */
export function createSaddle(): Mesh {
  const seat = paint(new SphereGeometry(1, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), HERALDRY.leather)
  seat.scale(0.26, 0.12, 0.36)
  const pommel = paint(new BoxGeometry(0.2, 0.2, 0.07), HERALDRY.leather)
  pommel.rotateX(0.25)
  pommel.translate(0, 0.13, 0.33)
  const cantle = paint(new BoxGeometry(0.38, 0.26, 0.07), HERALDRY.leather)
  cantle.rotateX(-0.25)
  cantle.translate(0, 0.14, -0.33)
  const trim = paint(new BoxGeometry(0.4, 0.04, 0.09), HERALDRY.gold)
  trim.translate(0, 0.28, -0.365)
  const studs = [-0.13, 0, 0.13].map((x) => paint(new SphereGeometry(0.022, 6, 4).translate(x, 0.2, -0.375), HERALDRY.gold))
  const horn = paint(new SphereGeometry(0.05, 8, 6).translate(0, 0.25, 0.36), HERALDRY.gold)
  // Ремни стремян.
  const straps = [-1, 1].map((side) => paint(new BoxGeometry(0.02, 0.46, 0.05).rotateZ(side * 0.2).translate(side * 0.32, -0.16, 0.06), '#33190e'))
  return fuse([seat, pommel, cantle, trim, horn, ...studs, ...straps], matte)
}
