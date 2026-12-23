import {
  BoxGeometry,
  BufferGeometry,
  ConeGeometry,
  CylinderGeometry,
  DoubleSide,
  ExtrudeGeometry,
  Group,
  Mesh,
  MeshStandardMaterial,
  PlaneGeometry,
  Shape,
  SphereGeometry,
  TorusGeometry,
} from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { flagFigure, paint } from './skinned.ts'
import { polish } from '../materials.ts'

export const HERALDRY = {
  cloth: '#a3182b',
  gold: '#e3b548',
  steel: '#b9c2cc',
  darkSteel: '#7d8894',
  leather: '#4a2c1a',
  wood: '#6d4526',
}

const metal = new MeshStandardMaterial({ vertexColors: true, roughness: 0.3, metalness: 0.72 })
polish(metal, 1)
const matte = new MeshStandardMaterial({ vertexColors: true, roughness: 0.82, metalness: 0.02 })
const fabric = new MeshStandardMaterial({ color: HERALDRY.cloth, roughness: 0.88, side: DoubleSide })

function fuse(parts: BufferGeometry[], material: MeshStandardMaterial): Mesh {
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
  const shaft = paint(new CylinderGeometry(5, 7, 620, 7), HERALDRY.wood)
  shaft.translate(0, 150, 0)
  const guard = paint(new ConeGeometry(25, 34, 10, 1, true), HERALDRY.steel)
  guard.rotateX(Math.PI)
  guard.translate(0, 32, 0)
  const collar = paint(new CylinderGeometry(10, 10, 14, 8), HERALDRY.gold)
  collar.translate(0, 452, 0)
  const tip = paint(new ConeGeometry(12, 62, 6), HERALDRY.steel)
  tip.translate(0, 490, 0)
  lance.add(fuse([shaft, guard, collar, tip], metal))

  const pennant = createPennant()
  pennant.mesh.position.set(0, 400, 0)
  lance.add(pennant.mesh)
  return { lance, wavePennant: pennant.wave }
}

function createPennant() {
  const geometry = new PlaneGeometry(150, 78, 7, 1)
  geometry.translate(75, 0, 0)
  const position = geometry.attributes.position
  // Плоскость сужается к хвосту, получается вымпел.
  for (let i = 0; i < position.count; i += 1) position.setY(i, position.getY(i) * (1 - position.getX(i) / 165))
  geometry.rotateY(Math.PI / 2)
  const mesh = flagFigure(new Mesh(geometry, fabric))
  const wave = (time: number, wind: number) => {
    for (let i = 0; i < position.count; i += 1) {
      const along = Math.abs(position.getZ(i)) / 150
      position.setX(i, Math.sin(time * (5 + wind * 3) - along * 5) * along * (12 + wind * 8))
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
  const shield = fuse([rim, field, post, bar], metal)
  shield.geometry.rotateY(Math.PI / 2)
  return shield
}

/** Плюмаж: перья дугой от лба к затылку. */
export function createPlume(): Mesh {
  const feathers = [0, 1, 2, 3, 4, 5].map((index) => {
    const t = index / 5
    const feather = paint(new SphereGeometry(1, 6, 5), index % 2 ? '#c42a3c' : HERALDRY.cloth)
    feather.scale(13 - t * 3, 27 - t * 5, 24)
    feather.rotateX(-0.35 - t * 1.25)
    feather.translate(0, 26 + Math.sin(t * Math.PI * 0.75) * 34 - t * 44, 26 - t * 112)
    return feather
  })
  return fuse(feathers, matte)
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

/** Плащ закреплён на плечах, низ развевается сильнее. */
export function createCape() {
  const width = 118
  const length = 235
  const geometry = new PlaneGeometry(width, length, 6, 8)
  geometry.translate(0, -length / 2, 0)
  const position = geometry.attributes.position
  const rest = Float32Array.from(position.array)
  const mesh = flagFigure(new Mesh(geometry, fabric))
  const wave = (time: number, wind: number) => {
    for (let i = 0; i < position.count; i += 1) {
      const x = rest[i * 3]
      const drop = -rest[i * 3 + 1] / length
      const side = x / (width / 2)
      const lift = drop * (24 + wind * 105)
      const ripple = Math.sin(time * (2.2 + wind * 6) - drop * 5 + side * 1.4) * drop * (5 + wind * 15)
      position.setXYZ(
        i,
        x * (1 + drop * 0.45),
        rest[i * 3 + 1] * (1 - wind * 0.16),
        -drop * 16 - lift - ripple + side * side * 16,
      )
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
  return fuse([seat, pommel, cantle, trim], matte)
}
