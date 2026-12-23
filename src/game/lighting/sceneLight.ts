import { Color, Matrix4, Vector2, Vector3, type Texture } from 'three'
import { visual } from '../motion.ts'
import { FIELD_HALF, lightField } from '../world/groundField.ts'
import { createNoise } from '../world/groundTextures.ts'

/** Свет и погода, общие для земли, воды, неба, леса и построек. Значения каждый кадр пишет DayNightCycle. */
export const lightUniforms = {
  uTime: visual.time,
  uNoise: { value: createNoise() },
  /** R — свет фонарей и окон, G — затенение у стволов и стен. */
  uLights: { value: lightField() },
  uNight: { value: 0 },
  uClouds: { value: 0.3 },
  uWind: { value: new Vector2(0.011, 0.006) },
  uSunDir: { value: new Vector3(0.3, 0.9, 0.2) },
  uSunColor: { value: new Color('#fff4dc') },
  uHorizon: { value: new Color('#c5dff0') },
  uZenith: { value: new Color('#3f8fdc') },
  /** Сила солнечных лучей между деревьями. */
  uRays: { value: 0 },
}

/** Отражение берегов в воде. Включается только на максимальной графике. */
export const mirrorUniforms = {
  uMirror: { value: null as Texture | null },
  uMirrorMatrix: { value: new Matrix4() },
  uMirrorOn: { value: 0 },
}

export const LIGHT_GLSL = `
uniform float uTime;
uniform sampler2D uNoise;
uniform sampler2D uLights;
uniform float uNight;
uniform float uClouds;
uniform vec2 uWind;
uniform vec3 uSunDir;
uniform vec3 uSunColor;
uniform vec3 uHorizon;
uniform vec3 uZenith;
float cloudAt(vec2 p) {
  float cover = texture2D(uNoise, p * 0.0042 + uTime * uWind * 0.35).r;
  return 1.0 - uClouds * smoothstep(0.5, 0.66, cover);
}
vec2 lampsAt(vec2 p) { return texture2D(uLights, p / ${(FIELD_HALF * 2).toFixed(1)} + 0.5).rg; }
`
