import { DataArrayTexture, LinearFilter, LinearMipmapLinearFilter, RepeatWrapping } from 'three'
import { once } from '../math.ts'
import { REACH, SIZE } from './skinSketches.ts'

/** Из чего сделана деталь. Номер хранится в вершинах и выбирает рисунок поверхности. */
export const Skin = { plain: 0, masonry: 1, dressed: 2, tiles: 3, wood: 4, planks: 5, plaster: 6, thatch: 7, rock: 8, bark: 9, leaf: 10, gilt: 11, iron: 12, cloth: 13, fleece: 14 } as const
export type SkinId = (typeof Skin)[keyof typeof Skin]

/** Насколько рисунок меняет цвет, насколько темнеют щели, шероховатость, доля металла. */
const TONE = [0.12, 0.5, 0.34, 0.6, 0.62, 0.62, 0.22, 0.6, 0.5, 0.6, 0.7, 0.3, 0.4, 0.4, 0.26]
const HOLLOW = [0, 0.62, 0.4, 0.66, 0.5, 0.75, 0.35, 0.4, 0.55, 0.62, 0.7, 0.2, 0.3, 0.35, 0.24]
const ROUGH = [0.78, 0.92, 0.88, 0.72, 0.8, 0.82, 0.95, 0.96, 0.93, 0.95, 0.85, 0.34, 0.55, 0.92, 0.97]
const METAL = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0.55, 0.45, 0, 0]
/** Какая картинка у поверхности: металл кован и слегка помят, как тёсаный камень. */
const LAYER = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 0, 2, 11, 10]

/** Все поверхности мира одной многослойной картинкой: материал один, переключать нечего. До готовности она ровная. */
const skins = once(() => {
  const blank = new Uint8Array(SIZE * SIZE * 4 * REACH.length)
  for (let i = 0; i < blank.length; i += 4) blank.set([128, 128, 134, 0], i)
  const texture = new DataArrayTexture(blank, SIZE, SIZE, REACH.length)
  texture.wrapS = RepeatWrapping
  texture.wrapT = RepeatWrapping
  texture.magFilter = LinearFilter
  texture.minFilter = LinearMipmapLinearFilter
  texture.generateMipmaps = true
  texture.anisotropy = 4
  texture.needsUpdate = true
  const painter = new Worker(new URL('./skins.worker.ts', import.meta.url), { type: 'module' })
  painter.onmessage = ({ data }: MessageEvent<Uint8Array<ArrayBuffer>>) => {
    texture.image.data = data
    texture.needsUpdate = true
    painter.terminate()
  }
  return texture
})

export const skinUniforms = () => ({ uSkins: { value: skins() } })

const list = (values: number[]) => `float[${values.length}](${values.map((value) => value.toFixed(3)).join(', ')})`

/** `skinAt` читает рисунок. В xy — наклон поверхности, в z — тон, в w — углубления. */
export const SKIN_GLSL = `
uniform highp sampler2DArray uSkins;
const float SKIN_REACH[${LAYER.length}] = ${list(LAYER.map((layer) => REACH[layer]))};
const float SKIN_LAYER[${LAYER.length}] = ${list(LAYER)};
const float SKIN_METAL[${METAL.length}] = ${list(METAL)};
const float SKIN_TONE[${TONE.length}] = ${list(TONE)};
const float SKIN_HOLLOW[${HOLLOW.length}] = ${list(HOLLOW)};
const float SKIN_ROUGH[${ROUGH.length}] = ${list(ROUGH)};
vec4 skinAt(vec2 at, int kind) {
  vec4 skin = texture(uSkins, vec3(at / SKIN_REACH[kind], SKIN_LAYER[kind]));
  return vec4(skin.rg * 2.0 - 1.0, skin.ba);
}`
