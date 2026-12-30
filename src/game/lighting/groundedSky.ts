import { DataTexture, DataUtils, EquirectangularReflectionMapping, HalfFloatType, LinearFilter, LinearSRGBColorSpace, RGBAFormat, type Texture } from 'three'
import { clamp, lerp, smoothstep } from '../math.ts'

type Tone = [number, number, number]
const GRASS: Tone = [0.15, 0.156, 0.115]
const STONE: Tone = [0.3, 0.28, 0.245]
const FIELD: Tone = [0.25, 0.26, 0.21]
const FOREST: Tone = [0.055, 0.075, 0.045]
const HILLS: Tone = [0.26, 0.3, 0.33]

/**
 * Небо для отражений с землёй под ним. В чистом небе металл весь голубой, а здесь в нём
 * видны трава, камень дороги, тёмный лес и дальние горы.
 */
export function groundedSky(sky: Texture): Texture {
  const image = sky.image as { data?: Uint16Array; width: number; height: number }
  if (!(image.data instanceof Uint16Array)) return sky
  const { data, width, height } = image
  const stride = data.length / (width * height)
  const result = new Uint16Array(width * height * 4)
  const one = DataUtils.toHalfFloat(1)
  for (let x = 0; x < width; x += 1) {
    const around = (x / width) * Math.PI * 2
    const trees = 0.05 + 0.03 * Math.sin(around * 5 + 1) + 0.018 * Math.sin(around * 23) + 0.012 * Math.sin(around * 61 + 2)
    const peaks = 0.13 + 0.06 * Math.sin(around * 3) + 0.045 * Math.abs(Math.sin(around * 11 + 0.6)) + 0.02 * Math.sin(around * 29)
    for (let y = 0; y < height; y += 1) {
      const at = (y * width + x) * stride
      const rise = 0.5 - (y + 0.5) / height
      let tone: Tone
      if (rise > peaks * 0.5) {
        const [r, g, b] = [DataUtils.fromHalfFloat(data[at]), DataUtils.fromHalfFloat(data[at + 1]), DataUtils.fromHalfFloat(data[at + 2])]
        const grey = r * 0.3 + g * 0.55 + b * 0.15
        // Синева приглушена, облака светлее: сталь остаётся серебряной.
        const lift = 1.15 + smoothstep(0.45, 1.1, grey) * 0.6
        tone = [lerp(r, grey, 0.62) * lift * 1.05, lerp(g, grey, 0.62) * lift, lerp(b, grey, 0.62) * lift]
      } else if (rise > trees * 0.5) tone = HILLS
      else if (rise > 0) tone = FOREST
      else {
        const near = clamp(-rise * 2, 0, 1)
        const road = smoothstep(0.35, 0.8, near + 0.12 * Math.sin(around * 4))
        tone = FIELD.map((value, k) => lerp(lerp(value, GRASS[k], smoothstep(0, 0.35, near)), STONE[k], road)) as Tone
      }
      const to = (y * width + x) * 4
      for (let k = 0; k < 3; k += 1) result[to + k] = DataUtils.toHalfFloat(Math.min(tone[k], 60))
      result[to + 3] = one
    }
  }
  const texture = new DataTexture(result, width, height, RGBAFormat, HalfFloatType)
  texture.mapping = EquirectangularReflectionMapping
  texture.colorSpace = LinearSRGBColorSpace
  texture.minFilter = LinearFilter
  texture.magFilter = LinearFilter
  texture.flipY = sky.flipY
  texture.needsUpdate = true
  return texture
}
