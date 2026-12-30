import { CanvasTexture, Color, DoubleSide, MeshPhysicalMaterial, SRGBColorSpace, Vector2 } from 'three'
import { polish } from '../materials.ts'
import { once } from '../math.ts'
import { relief, underSky } from './craft.ts'
import { RELIEF_GLSL } from '../relief.ts'

/** Геральдические цвета героя: одни и те же на ткани, доспехах и сбруе. */
export const HERALDRY = {
  cloth: '#b01c31',
  gold: '#e3b548',
  ivory: '#f4ead2',
  steel: '#b9c2cc',
  darkSteel: '#7d8894',
  leather: '#4a2c1a',
  wood: '#6d4526',
}

const GOLD_SHADE = '#b9862c'

type Draw = (ctx: CanvasRenderingContext2D, width: number, height: number) => void

interface Weaving {
  /** Размер полотнища в метрах: по нему считается толщина нити. */
  span: [number, number]
  /** Во сколько раз холст подробнее рисунка. */
  density: number
  /** Цвет подкладки. Без неё изнанка повторяет лицо. */
  lining?: string
  /** Край вырезан по рисунку. */
  cut?: boolean
}

/** Вышитая ткань: нити видны вблизи, золотое шитьё приподнято и блестит. */
function embroidered(width: number, height: number, { span, density, lining, cut = false }: Weaving, draw: Draw): MeshPhysicalMaterial {
  const canvas = document.createElement('canvas')
  canvas.width = width * density
  canvas.height = height * density
  const ctx = canvas.getContext('2d')
  if (ctx) {
    ctx.scale(density, density)
    draw(ctx, width, height)
  }
  const map = new CanvasTexture(canvas)
  map.colorSpace = SRGBColorSpace
  map.anisotropy = 16
  const material = new MeshPhysicalMaterial({ map, alphaTest: cut ? 0.5 : 0, roughness: 0.82, side: DoubleSide, sheen: 0.35, sheenRoughness: 0.4, sheenColor: '#ffd9c8' })
  polish(material, 0.62)
  material.onBeforeCompile = (shader) => {
    underSky(shader)
    shader.uniforms.uWeave = { value: relief.weave() }
    shader.uniforms.uSpan = { value: new Vector2(...span) }
    shader.uniforms.uLining = { value: new Color(lining ?? '#ffffff') }
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform sampler2D uWeave;
        uniform vec2 uSpan;
        uniform vec3 uLining;`,
      )
      .replace(
        '#include <normal_pars_fragment>',
        `#include <normal_pars_fragment>
        ${RELIEF_GLSL}
        float goldAt(vec2 p) { vec3 c = texture2D(map, p).rgb; return smoothstep(0.2, 0.34, c.g - c.b); }`,
      )
      .replace(
        '#include <map_fragment>',
        `#include <map_fragment>
        float thread = goldAt(vMapUv);
        vec3 weft = texture2D(uWeave, vMapUv * uSpan / 0.13).rgb;
        ${lining ? 'if (!gl_FrontFacing) { diffuseColor.rgb = uLining; thread = 0.0; }' : ''}
        diffuseColor.rgb *= mix(0.6 + weft.b * 0.7, 0.82 + weft.b * 0.4, thread);`,
      )
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.36, thread);')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor = thread * 0.78;')
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
        vec2 stepX = dFdx(vMapUv);
        vec2 stepY = dFdy(vMapUv);
        vec2 rise = vec2(goldAt(vMapUv + stepX) - goldAt(vMapUv), goldAt(vMapUv + stepY) - goldAt(vMapUv)) * 0.005;
        vec2 nap = (weft.rg - 0.5) * 1.1;
        rise += vec2(dot(nap, stepX * uSpan), dot(nap, stepY * uSpan));
        normal = leaned(normal, rise);`,
      )
  }
  material.customProgramCacheKey = () => `embroidered-${lining ? 'lined' : 'plain'}`
  return material
}

/** Тканый фон: ромбы чуть темнее поля, в каждом цветок. */
function brocade(ctx: CanvasRenderingContext2D, width: number, height: number, step: number, field = HERALDRY.cloth, thread = 'rgba(70, 4, 16, 0.42)') {
  ctx.fillStyle = field
  ctx.fillRect(0, 0, width, height)
  ctx.strokeStyle = thread
  ctx.lineWidth = step * 0.06
  ctx.beginPath()
  for (let x = -Math.ceil(height / step) * step; x < width + height; x += step) {
    ctx.moveTo(x, 0)
    ctx.lineTo(x + height, height)
    ctx.moveTo(x + height, 0)
    ctx.lineTo(x, height)
  }
  ctx.stroke()
  ctx.fillStyle = thread
  const shift = (((height / 2) % (step / 2)) + step / 2) % (step / 2)
  for (let row = 0; row * (step / 2) < height + step; row += 1) {
    for (let k = -1; k * step < width + step; k += 1) {
      const [x, y] = [k * step + (row % 2 ? step / 2 : 0) + shift, row * (step / 2)]
      for (let petal = 0; petal < 4; petal += 1) {
        const angle = (petal * Math.PI) / 2
        ctx.beginPath()
        ctx.ellipse(x + Math.cos(angle) * step * 0.11, y + Math.sin(angle) * step * 0.11, step * 0.1, step * 0.05, angle, 0, Math.PI * 2)
        ctx.fill()
      }
    }
  }
}

/** Плетёная тесьма: золотой шнур с жемчугом. */
function braid(ctx: CanvasRenderingContext2D, x: number, y: number, long: number, size: number, down = false) {
  const count = Math.round(long / (size * 1.5))
  for (let i = 0; i < count; i += 1) {
    const at = ((i + 0.5) / count) * long
    const [px, py] = down ? [x, y + at] : [x + at, y]
    ctx.fillStyle = i % 2 ? HERALDRY.ivory : '#c22338'
    ctx.beginPath()
    ctx.arc(px, py, size * (i % 2 ? 0.26 : 0.34), 0, Math.PI * 2)
    ctx.fill()
  }
}

/** Крест с расширенными концами. */
function cross(ctx: CanvasRenderingContext2D, x: number, y: number, size: number, color: string, tall = 1) {
  ctx.save()
  ctx.translate(x, y)
  ctx.fillStyle = color
  for (let i = 0; i < 4; i += 1) {
    const long = i === 2 ? size * tall : size
    ctx.save()
    ctx.rotate((i * Math.PI) / 2)
    ctx.beginPath()
    ctx.moveTo(-size * 0.14, 0)
    ctx.lineTo(-size * 0.36, -long)
    ctx.quadraticCurveTo(0, -long * 0.86, size * 0.36, -long)
    ctx.lineTo(size * 0.14, 0)
    ctx.fill()
    ctx.restore()
  }
  ctx.restore()
}

function badge(ctx: CanvasRenderingContext2D, x: number, y: number, size: number) {
  const outline = (scale: number) => {
    const s = size * scale
    ctx.beginPath()
    ctx.moveTo(x - s * 0.78, y - s)
    ctx.lineTo(x + s * 0.78, y - s)
    ctx.quadraticCurveTo(x + s * 0.86, y + s * 0.35, x, y + s * 1.12)
    ctx.quadraticCurveTo(x - s * 0.86, y + s * 0.35, x - s * 0.78, y - s)
    ctx.fill()
  }
  ctx.fillStyle = HERALDRY.gold
  outline(1)
  ctx.fillStyle = HERALDRY.ivory
  outline(0.84)
  cross(ctx, x, y - size * 0.06, size * 0.56, HERALDRY.cloth, 1.25)
}

/** Геральдическая лилия. */
function lily(ctx: CanvasRenderingContext2D, x: number, y: number, size: number) {
  ctx.fillStyle = HERALDRY.gold
  ctx.beginPath()
  ctx.moveTo(x, y - size)
  ctx.quadraticCurveTo(x + size * 0.42, y - size * 0.3, x, y + size * 0.3)
  ctx.quadraticCurveTo(x - size * 0.42, y - size * 0.3, x, y - size)
  ctx.fill()
  for (const side of [-1, 1]) {
    ctx.beginPath()
    ctx.moveTo(x + side * size * 0.1, y + size * 0.3)
    ctx.quadraticCurveTo(x + side * size * 0.3, y - size * 0.75, x + side * size * 0.78, y - size * 0.3)
    ctx.quadraticCurveTo(x + side * size * 0.8, y + size * 0.05, x + side * size * 0.5, y - size * 0.02)
    ctx.quadraticCurveTo(x + side * size * 0.4, y + size * 0.12, x + side * size * 0.1, y + size * 0.3)
    ctx.fill()
  }
  ctx.fillRect(x - size * 0.42, y + size * 0.26, size * 0.84, size * 0.16)
  ctx.beginPath()
  ctx.moveTo(x - size * 0.26, y + size * 0.42)
  ctx.lineTo(x + size * 0.26, y + size * 0.42)
  ctx.lineTo(x, y + size * 0.92)
  ctx.fill()
}

export const TABS = 9

/** Нижний край попоны: доля высоты на расстоянии `u` от груди. По нему кроится и рисунок, и сама ткань. */
export function hemAt(u: number): number {
  const across = (((u * TABS) % 1) + 1) % 1 * 2 - 1
  return 0.79 + 0.21 * (1 - across * across) ** 0.7
}

/** Полотнище попоны: щиты и лилии, внизу фестоны с золотой каймой. */
export const housingFabric = once(() =>
  embroidered(1536, 448, { span: [2.75, 0.8], density: 1.6 }, (ctx, width, height) => {
    const tab = width / TABS
    // Край, отступивший внутрь на одинаковое расстояние даже в узких местах между фестонами.
    const inside = (inset: number) => {
      ctx.beginPath()
      ctx.moveTo(inset, 0)
      for (let x = inset; x <= width - inset; x += 2) {
        let y = height
        for (let dx = -inset; dx <= inset; dx += 2) y = Math.min(y, hemAt((x + dx) / width) * height - Math.sqrt(inset * inset - dx * dx))
        ctx.lineTo(x, y)
      }
      ctx.lineTo(width - inset, 0)
      ctx.closePath()
    }
    ctx.fillStyle = HERALDRY.gold
    ctx.fillRect(0, 0, width, height)
    for (const [inset, color] of [[9, GOLD_SHADE], [12, HERALDRY.gold], [27, GOLD_SHADE], [30, HERALDRY.cloth]] as const) {
      inside(inset)
      ctx.fillStyle = color
      ctx.fill()
    }
    ctx.save()
    inside(30)
    ctx.clip()
    brocade(ctx, width, height, 46)
    ctx.restore()
    inside(38)
    ctx.strokeStyle = HERALDRY.gold
    ctx.lineWidth = 2.4
    ctx.stroke()
    ctx.fillStyle = HERALDRY.gold
    ctx.fillRect(0, 0, width, 24)
    ctx.fillStyle = GOLD_SHADE
    ctx.fillRect(0, 24, width, 4)
    braid(ctx, 0, 12, width, 14)
    for (let i = 0; i < TABS; i += 1) {
      const x = (i + 0.5) * tab
      if (i % 2) badge(ctx, x, height * 0.42, 66)
      else lily(ctx, x, height * 0.44, 62)
      cross(ctx, x, height * 0.83, 17, HERALDRY.gold)
      if (i) lily(ctx, i * tab, height * 0.2, 17)
    }
  }),
)

/** Светлый плащ с большим алым крестом: на красной попоне он хорошо виден издалека. */
export const capeFabric = once(() =>
  embroidered(512, 768, { span: [0.7, 1.16], density: 2, lining: '#8d1424' }, (ctx, width, height) => {
    ctx.fillStyle = HERALDRY.gold
    ctx.fillRect(0, 0, width, height)
    ctx.fillStyle = GOLD_SHADE
    ctx.fillRect(12, 0, width - 24, height - 14)
    ctx.fillStyle = HERALDRY.gold
    ctx.fillRect(16, 0, width - 32, height - 18)
    braid(ctx, 24, 100, height - 130, 12, true)
    braid(ctx, width - 24, 100, height - 130, 12, true)
    braid(ctx, 34, height - 27, width - 68, 12)
    ctx.fillStyle = GOLD_SHADE
    ctx.fillRect(34, 0, width - 68, height - 38)
    ctx.save()
    ctx.beginPath()
    ctx.rect(37, 0, width - 74, height - 41)
    ctx.clip()
    brocade(ctx, width, height, 54, HERALDRY.ivory, 'rgba(176, 132, 70, 0.3)')
    ctx.restore()
    ctx.strokeStyle = HERALDRY.gold
    ctx.lineWidth = 2
    ctx.strokeRect(46, 60, width - 92, height - 110)
    cross(ctx, width / 2, height * 0.48, 158, HERALDRY.gold, 1.4)
    cross(ctx, width / 2, height * 0.48, 148, GOLD_SHADE, 1.41)
    cross(ctx, width / 2, height * 0.48, 143, HERALDRY.gold, 1.415)
    cross(ctx, width / 2, height * 0.48, 134, HERALDRY.cloth, 1.42)
    lily(ctx, width / 2, height * 0.48, 34)
    for (const x of [92, width - 92]) for (const y of [0.32, 0.88]) lily(ctx, x, height * y, 36)
    // Алый воротник с золотым краем.
    brocade(ctx, width, 92, 30)
    ctx.fillStyle = HERALDRY.gold
    ctx.fillRect(0, 92, width, 14)
    braid(ctx, 0, 99, width, 10)
  }),
)

/** Вымпел «ласточкин хвост» на копье. */
export const pennantFabric = once(() =>
  embroidered(512, 224, { span: [0.78, 0.35], density: 2, cut: true }, (ctx, width, height) => {
    const tail = (inset: number) => {
      ctx.beginPath()
      ctx.moveTo(0, inset)
      ctx.lineTo(width - inset * 3.2, height * 0.16 + inset * 0.7)
      ctx.lineTo(width * 0.7 - inset, height / 2)
      ctx.lineTo(width - inset * 3.2, height * 0.84 - inset * 0.7)
      ctx.lineTo(0, height - inset)
      ctx.closePath()
    }
    tail(0)
    ctx.fillStyle = HERALDRY.gold
    ctx.fill()
    tail(6)
    ctx.strokeStyle = GOLD_SHADE
    ctx.lineWidth = 1.6
    ctx.stroke()
    ctx.save()
    tail(15)
    ctx.clip()
    brocade(ctx, width, height, 40)
    ctx.restore()
    cross(ctx, width * 0.24, height / 2, 66, HERALDRY.gold)
    cross(ctx, width * 0.24, height / 2, 52, HERALDRY.ivory)
    lily(ctx, width * 0.52, height / 2, 32)
  }),
)

/** Сюрко на груди: алое поле с большим золотым крестом. */
export const tabardFabric = once(() =>
  embroidered(384, 640, { span: [0.36, 0.66], density: 2 }, (ctx, width, height) => {
    ctx.fillStyle = HERALDRY.gold
    ctx.fillRect(0, 0, width, height)
    ctx.fillStyle = GOLD_SHADE
    ctx.fillRect(10, 0, width - 20, height - 10)
    ctx.fillStyle = HERALDRY.gold
    ctx.fillRect(13, 0, width - 26, height - 13)
    braid(ctx, 20, 0, height, 11, true)
    braid(ctx, width - 20, 0, height, 11, true)
    ctx.save()
    ctx.beginPath()
    ctx.rect(30, 0, width - 60, height - 30)
    ctx.clip()
    brocade(ctx, width, height, 44)
    ctx.restore()
    cross(ctx, width / 2, height * 0.5, 128, HERALDRY.gold, 1.5)
    cross(ctx, width / 2, height * 0.5, 114, HERALDRY.ivory, 1.52)
    cross(ctx, width / 2, height * 0.5, 98, HERALDRY.gold, 1.55)
  }),
)

/** Поле щита под лаком: тёмный узор и тонкая золотая линия по краю. */
export const shieldFace = once(() => {
  const material = embroidered(512, 704, { span: [0.5, 0.7], density: 2 }, (ctx, width, height) => {
    brocade(ctx, width, height, 58, '#a81a2e', 'rgba(64, 2, 14, 0.5)')
    for (const x of [0.24, 0.76]) for (const y of [0.17, 0.52]) lily(ctx, width * x, height * y, 40)
  })
  material.sheen = 0
  material.roughness = 0.3
  material.clearcoat = 0.9
  material.clearcoatRoughness = 0.08
  return material
})
