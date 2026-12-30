import { BufferAttribute, Color, DataTexture, DoubleSide, LinearFilter, LinearMipmapLinearFilter, Mesh, MeshStandardMaterial, RepeatWrapping, type BufferGeometry, type Texture, type WebGLProgramParametersWithUniforms } from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { LIGHT_GLSL, lightUniforms } from '../lighting/sceneLight.ts'
import { polish, shineTint } from '../materials.ts'
import { mulberry32, once } from '../math.ts'
import { draw, noise, packed, pebbles, RELIEF_GLSL, type Field } from '../relief.ts'
import { flagFigure } from './skinned.ts'

/** Из чего сделана деталь. Всё снаряжение одного материала рисуется одним вызовом, отделка хранится в вершинах. */
export interface Finish {
  color: string
  metal: number
  rough: number
  /** Сила мелкого рельефа: вмятины и царапины на стали, зерно на коже. */
  grain: number
}

const KEEP = ['position', 'normal', 'color', 'finish']

/** Красит деталь и записывает её отделку. Затенение, посчитанное заранее, сохраняется. */
export function dress(geometry: BufferGeometry, { color, metal, rough, grain }: Finish): BufferGeometry {
  const tint = new Color(color)
  const count = geometry.attributes.position.count
  const shade = geometry.attributes.color as BufferAttribute | undefined
  const colors = new Float32Array(count * 3)
  const finish = new Float32Array(count * 3)
  for (let i = 0; i < count; i += 1) {
    colors[i * 3] = tint.r * (shade ? shade.getX(i) : 1)
    colors[i * 3 + 1] = tint.g * (shade ? shade.getY(i) : 1)
    colors[i * 3 + 2] = tint.b * (shade ? shade.getZ(i) : 1)
    finish.set([metal, rough, grain], i * 3)
  }
  geometry.setAttribute('color', new BufferAttribute(colors, 3))
  geometry.setAttribute('finish', new BufferAttribute(finish, 3))
  return geometry
}

/** Склеивает отделанные части в одну геометрию. */
export function weld(parts: BufferGeometry[]): BufferGeometry {
  for (const part of parts) {
    for (const name of Object.keys(part.attributes)) if (!KEEP.includes(name)) part.deleteAttribute(name)
    if (!part.index) part.setIndex(Array.from({ length: part.attributes.position.count }, (_, i) => i))
  }
  const geometry = mergeGeometries(parts)
  if (!geometry) throw new Error('Снаряжение не склеилось')
  geometry.userData.rigid = true
  return geometry
}

export function fuse(parts: BufferGeometry[], material: MeshStandardMaterial): Mesh {
  return flagFigure(new Mesh(weld(parts), material))
}

const shelf = new Map<string, BufferGeometry>()

/** То же, но сетка считается один раз: фигура нужна дважды, на карте и в портрете. */
export function stocked(key: string, parts: () => BufferGeometry[], material: MeshStandardMaterial): Mesh {
  let geometry = shelf.get(key)
  if (!geometry) {
    geometry = weld(parts())
    shelf.set(key, geometry)
  }
  return flagFigure(new Mesh(geometry, material))
}

/** Рельеф для шейдера: в красном и зелёном наклон поверхности, в синем тон. */
function reliefMap(size: number, heights: Field, tones: Field, slope: number): DataTexture {
  const texture = new DataTexture(packed(size, heights, tones, slope), size, size)
  texture.wrapS = RepeatWrapping
  texture.wrapT = RepeatWrapping
  texture.magFilter = LinearFilter
  texture.minFilter = LinearMipmapLinearFilter
  texture.generateMipmaps = true
  texture.anisotropy = 8
  texture.needsUpdate = true
  return texture
}

/** Кованая сталь: мягкие следы молота, тонкая полировка и редкие боевые царапины. */
const steelMap = once(() => {
  const size = 512
  const scars = new Float32Array(size * size)
  const random = mulberry32(71)
  for (let k = 0; k < 90; k += 1) {
    const [x, y, angle, length, depth] = [random() * size, random() * size, random() * Math.PI, 14 + random() * 90, 0.25 + random() * 0.75]
    for (let step = 0; step < length; step += 0.5) {
      const px = Math.floor(x + Math.cos(angle) * step + size) % size
      const py = Math.floor(y + Math.sin(angle) * step + size) % size
      scars[py * size + px] = Math.max(scars[py * size + px], depth * Math.sin((step / length) * Math.PI))
    }
  }
  const [dents, waves, brushed, smudge] = [noise(size, 9, 9, 1), noise(size, 21, 21, 2), noise(size, 10, 256, 3), noise(size, 7, 7, 4)]
  return reliefMap(
    size,
    draw(size, (at) => dents[at] * 1.4 + waves[at] * 0.45 + brushed[at] * 0.016 - scars[at] * 0.05),
    draw(size, (at) => 0.5 + (smudge[at] - 0.5) * 0.7 + (brushed[at] - 0.5) * 0.35 + scars[at] * 0.3),
    5,
  )
})

/** Кольчуга: ряды колец наклонены навстречу друг другу. Считается одно звено, остальные такие же. */
const mailMap = once(() => {
  const [size, cell] = [256, 32]
  const [height, lit] = [new Float32Array(cell * cell * 2), new Float32Array(cell * cell * 2)]
  for (let y = 0; y < cell * 2; y += 1) {
    for (let x = 0; x < cell; x += 1) {
      const at = y * cell + x
      height[at] = -0.3
      for (let row = -1; row <= 2; row += 1) {
        const dy = ((y + 0.5) / cell - row - 0.5) * 1.12
        for (let k = -2; k <= 1; k += 1) {
          const dx = (x + 0.5) / cell - k - 0.5 - (row & 1) * 0.5
          const gap = Math.abs(Math.hypot(dx, dy) - 0.5)
          if (gap > 0.17) continue
          const rise = Math.sqrt(0.0289 - gap * gap) + dx * (row & 1 ? 0.22 : -0.22) + 0.1
          if (rise > height[at]) [height[at], lit[at]] = [rise, Math.sqrt(1 - gap / 0.17)]
        }
      }
    }
  }
  const from = (x: number, y: number) => (y % (cell * 2)) * cell + (x % cell)
  return reliefMap(size, draw(size, (_, x, y) => height[from(x, y)]), draw(size, (_, x, y) => 0.12 + lit[from(x, y)] * 0.88), 0.8)
})

/** Плотная ткань: нити утка и основы. */
const weaveMap = once(() => {
  const [size, thread] = [256, 8]
  const [slub, tone] = [noise(size, 32, 6, 11), noise(size, 5, 5, 12)]
  const wave = Array.from({ length: thread }, (_, i) => Math.cos(((i + 0.5) / thread - 0.5) * Math.PI))
  const height = draw(size, (_, x, y) => {
    const over = (Math.floor(x / thread) + Math.floor(y / thread)) % 4 < 2
    const [s, t] = [wave[x % thread], wave[y % thread]]
    return over ? s * 0.8 + t * 0.2 : t * 0.8 + s * 0.2
  })
  return reliefMap(size, height, draw(size, (at) => 0.3 + height[at] * 0.4 + slub[at] * 0.2 + tone[at] * 0.1), 0.34)
})

/** Волосы и шерсть: тонкие пряди вдоль одной оси, чуть волнистые. */
const hairMap = once(() => {
  const size = 512
  const [locks, hairs, fluff] = [noise(size, 40, 3, 21), noise(size, 180, 5, 22), noise(size, 6, 4, 23)]
  const height = draw(size, (at, x, y) => {
    const from = y * size + ((x + Math.floor(fluff[at] * 26)) % size)
    return locks[from] * 0.6 + hairs[from] * 0.4
  })
  return reliefMap(size, height, draw(size, (at) => 0.15 + height[at] * 0.7), 2.4)
})

/** Кожа: мелкое зерно и мягкие заломы. */
const hideMap = once(() => {
  const size = 256
  const { first, second } = pebbles(size, 22, 31)
  const [creases, stain] = [noise(size, 6, 14, 32), noise(size, 5, 5, 33)]
  const pebble = draw(size, (at) => Math.min(1, (second[at] - first[at]) * 2.4))
  return reliefMap(size, draw(size, (at) => pebble[at] * 0.6 + creases[at] * 0.8), draw(size, (at) => 0.35 + pebble[at] * 0.35 + stain[at] * 0.3), 0.9)
})

export const relief = { steel: steelMap, mail: mailMap, weave: weaveMap, hair: hairMap, hide: hideMap }

/** Герой живёт в той же погоде, что и карта: по нему идут тени облаков, а ночью его греют фонари. */
const WEATHER_GLSL = `
${LIGHT_GLSL}
vec3 heroPlace() { return cameraPosition - vViewPosition * mat3(viewMatrix); }`

export function underSky(shader: WebGLProgramParametersWithUniforms) {
  Object.assign(shader.uniforms, lightUniforms)
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <normal_pars_fragment>', `#include <normal_pars_fragment>\n${WEATHER_GLSL}`)
    .replace(
      '#include <emissivemap_fragment>',
      `#include <emissivemap_fragment>
      vec3 heldAt = heroPlace();
      diffuseColor.rgb *= cloudAt(heldAt.xz);
      totalEmissiveRadiance += diffuseColor.rgb * vec3(1.0, 0.52, 0.2) * min(lampsAt(heldAt.xz).r, 0.6) * uNight * 0.7 * smoothstep(4.5, 0.0, heldAt.y);`,
    )
}

interface Grain {
  map: Texture
  /** Ширина рисунка в метрах. */
  size: number
  depth: number
  /** Насколько тон меняет шероховатость и цвет. */
  rough: number
  stain: number
  /** Шерсть: ворс на туловище идёт вдоль, на ногах вниз. */
  coat?: boolean
}

/** Мелкий рельеф по трём осям, без развёртки. Масштаб один и тот же на латах, сбруе и коне. */
export function craft<T extends MeshStandardMaterial>(material: T, { map, size, depth, rough, stain, coat = false }: Grain): T {
  const inner = material.onBeforeCompile
  const key = material.customProgramCacheKey
  const own = Object.prototype.hasOwnProperty.call(material, 'customProgramCacheKey')
  const float = (value: number) => value.toFixed(5)
  material.onBeforeCompile = (shader, renderer) => {
    if (own) inner.call(material, shader, renderer)
    shader.uniforms.uGrain = { value: map }
    shader.uniforms.uShineTint = shineTint
    underSky(shader)
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vSpot;\nvarying vec3 vSpotNormal;\n#ifdef FINISH\nattribute vec3 finish;\nvarying vec3 vFinish;\n#endif')
      .replace('#include <fog_vertex>', '#include <fog_vertex>\nvSpot = position * length(modelMatrix[0].xyz);\nvSpotNormal = normal;\n#ifdef FINISH\nvFinish = finish;\n#endif')
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vSpot;\nvarying vec3 vSpotNormal;\nuniform sampler2D uGrain;\nuniform vec3 uShineTint;\n#ifdef FINISH\nvarying vec3 vFinish;\n#endif`)
      .replace('#include <normal_pars_fragment>', `#include <normal_pars_fragment>\n${RELIEF_GLSL}`)
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        vec3 side = pow(abs(vSpotNormal), vec3(4.0)) + 1e-6;
        side /= side.x + side.y + side.z;
        vec3 grainAt = vSpot / ${float(size)};
        ${
          coat
            ? `float leg = 1.0 - smoothstep(1.05, 1.35, vSpot.z);
        vec3 gx = mix(texture2D(uGrain, grainAt.zy).rgb, texture2D(uGrain, grainAt.yz).grb, leg);`
            : 'vec3 gx = texture2D(uGrain, grainAt.zy).rgb;'
        }
        vec3 gy = texture2D(uGrain, grainAt.xz).rgb;
        vec3 gz = texture2D(uGrain, grainAt.xy).rgb;
        float grainTone = gx.b * side.x + gy.b * side.y + gz.b * side.z;
        vec3 slope = side.x * vec3(0.0, gx.g - 0.5, gx.r - 0.5);
        slope += side.y * vec3(gy.r - 0.5, 0.0, gy.g - 0.5) + side.z * vec3(gz.rg - 0.5, 0.0);
        float grainPower = 1.0;
        #ifdef FINISH
          grainPower = vFinish.z;
        #endif
        diffuseColor.rgb *= mix(1.0, 0.35 + grainTone * 1.3, ${float(stain)} * min(grainPower, 1.0));`,
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
        #ifdef FINISH
          roughnessFactor = vFinish.y;
        #endif
        roughnessFactor = clamp(roughnessFactor + (grainTone - 0.5) * ${float(rough)} * grainPower, 0.03, 1.0);`,
      )
      .replace('#include <lights_fragment_maps>', '#include <lights_fragment_maps>\nradiance *= uShineTint;')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\n#ifdef FINISH\nmetalnessFactor = vFinish.x;\n#endif')
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
        slope *= ${float(depth)} * grainPower;
        normal = leaned(normal, vec2(dot(slope, dFdx(vSpot)), dot(slope, dFdy(vSpot))));`,
      )
  }
  material.customProgramCacheKey = () => `craft-${size}-${depth}-${rough}-${stain}-${coat}-${own ? key.call(material) : ''}`
  return material
}

/** Отделка берётся из вершин, поэтому сталь, золото, эмаль и камни живут в одном материале. */
function varied(material: MeshStandardMaterial, shine: number): MeshStandardMaterial {
  material.defines = { ...material.defines, FINISH: '' }
  polish(material, shine)
  return material
}

export const metal = varied(craft(new MeshStandardMaterial({ vertexColors: true }), { map: steelMap(), size: 0.62, depth: 0.12, rough: 0.3, stain: 0.16 }), 1)
export const matte = varied(craft(new MeshStandardMaterial({ vertexColors: true }), { map: hideMap(), size: 0.16, depth: 0.7, rough: 0.35, stain: 0.55 }), 0.5)
/** Перья, кисти и пряди: видны с обеих сторон. */
export const downy = varied(craft(new MeshStandardMaterial({ vertexColors: true, side: DoubleSide }), { map: hairMap(), size: 0.3, depth: 0.25, rough: 0.2, stain: 0.35 }), 0.5)
