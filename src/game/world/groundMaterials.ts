import { Color, MeshLambertMaterial, MeshStandardMaterial } from 'three'
import { LIGHT_GLSL, lightUniforms, mirrorUniforms } from '../lighting/sceneLight.ts'
import { FIELD_HALF, groundField } from './groundField.ts'
import { createCobbles } from './groundTextures.ts'
import { WATER_LEVEL } from './height.ts'

export const cobbles = createCobbles()

/** Общие для земли и воды. Цвета воды меняет DayNightCycle. */
export const groundUniforms = {
  ...lightUniforms,
  ...mirrorUniforms,
  uField: { value: groundField() },
  uCobbles: { value: cobbles },
  /** Утренний туман: стелется по низинам. */
  uMist: { value: 0 },
  uMistColor: { value: new Color('#dfe8e4') },
  uShallow: { value: new Color('#5aa3b8') },
  uDeep: { value: new Color('#164a9c') },
}

const HEAD = `
${LIGHT_GLSL}
uniform sampler2D uField;
uniform sampler2D uCobbles;
uniform float uMist;
uniform vec3 uMistColor;
uniform vec3 uShallow;
uniform vec3 uDeep;
varying vec3 vWorld;
varying float vUp;
vec3 misty(vec3 color, vec2 p, float height) {
  float veil = texture2D(uNoise, p * 0.009 + uTime * uWind * 0.12).r;
  return mix(color, uMistColor, uMist * smoothstep(0.38, 0.7, veil) * smoothstep(3.0, 0.0, height));
}
vec4 fieldAt(vec2 p) { return texture2D(uField, p / ${(FIELD_HALF * 2).toFixed(1)} + 0.5); }
uniform sampler2D uMirror;
uniform mat4 uMirrorMatrix;
uniform float uMirrorOn;
`

const paint = (hex: string) => {
  const color = new Color(hex)
  return `vec3(${color.r.toFixed(4)}, ${color.g.toFixed(4)}, ${color.b.toFixed(4)})`
}

function onWorld(material: MeshLambertMaterial | MeshStandardMaterial, key: string, color: string, normal: string, glow = '') {
  // Фонари — это готовая карта света, а не десятки источников: на скорость они не влияют.
  const lamps = `#include <emissivemap_fragment>
  totalEmissiveRadiance += (diffuseColor.rgb + 0.02) * vec3(1.0, 0.52, 0.2) * lampsAt(vWorld.xz).r * uNight * 1.9;
${glow}`
  material.customProgramCacheKey = () => key
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, groundUniforms)
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWorld;\nvarying float vUp;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvWorld = (modelMatrix * vec4(position, 1.0)).xyz;\nvUp = normal.y;')
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${HEAD}`)
      .replace('#include <color_fragment>', color)
      .replace('#include <emissivemap_fragment>', lamps)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${normal}`)
  }
  return material
}

export const groundMaterial = onWorld(
  new MeshLambertMaterial(),
  'kingdom-ground',
  `
  vec2 p = vWorld.xz;
  vec4 field = fieldAt(p);
  float large = texture2D(uNoise, p * 0.0105).r;
  float middle = texture2D(uNoise, p * 0.034).g;
  float fine = texture2D(uNoise, p * 0.11).b;
  float ragged = middle - 0.5;

  vec3 ground = mix(${paint('#4b6b34')}, ${paint('#64863e')}, smoothstep(0.36, 0.56, large));
  ground = mix(ground, ${paint('#8a9c4c')}, smoothstep(0.5, 0.72, large * 0.55 + middle * 0.45));
  ground *= 0.8 + fine * 0.42;
  // Травинки вблизи и волны ветра по лугу.
  float blade = texture2D(uNoise, p * vec2(0.41, 0.33)).b;
  ground *= 0.84 + blade * 0.32;
  float gust = texture2D(uNoise, p * 0.016 + uTime * uWind * 1.5).g;
  ground *= 1.0 + smoothstep(0.5, 0.68, gust) * 0.16;
  float bump = fine * 0.045 + blade * 0.022;

  float rocky = smoothstep(0.8, 0.66, vUp + ragged * 0.2);
  rocky = max(rocky, smoothstep(5.5, 7.5, vWorld.y + ragged * 5.0));
  ground = mix(ground, mix(${paint('#6b6458')}, ${paint('#97907f')}, fine), rocky);

  float sand = smoothstep(2.3, 1.1, field.r + ragged * 3.0);
  vec3 beach = mix(${paint('#b89c68')}, ${paint('#dcc794')}, fine * 0.6 + middle * 0.4);
  beach *= mix(0.62, 1.0, smoothstep(${(WATER_LEVEL - 0.02).toFixed(2)}, ${(WATER_LEVEL + 0.2).toFixed(2)}, vWorld.y));
  ground = mix(ground, beach, sand * (1.0 - rocky * 0.6));

  vec3 earth = mix(${paint('#7a5c38')}, ${paint('#a5855a')}, fine);
  vec3 stone = texture2D(uCobbles, p * 0.21).rgb * mix(0.62, 0.82, middle);
  float yard = field.b + ragged * 1.8;
  ground = mix(ground, earth, smoothstep(0.5, -0.5, yard) * 0.9);
  ground = mix(ground, stone, smoothstep(-1.3, -2.1, yard + (fine - 0.5) * 1.2) * 0.85);
  ground = mix(ground, earth * 0.82, smoothstep(0.5, 0.05, field.g + ragged * 0.55) * 0.85);
  float road = field.g + (fine - 0.5) * 0.16;
  ground = mix(ground, stone * smoothstep(0.02, -0.16, road), smoothstep(0.05, -0.02, road));
  float paved = max(smoothstep(0.05, -0.02, road), smoothstep(-1.3, -2.1, yard + (fine - 0.5) * 1.2) * 0.85);
  bump = mix(bump * (1.0 - sand * 0.6), dot(stone, vec3(0.33)) * 0.11, paved);
  ground *= 1.0 - lampsAt(p).g * 0.66;

  diffuseColor.rgb = misty(ground * cloudAt(p), p, vWorld.y);
`,
  `
  {
    // Рельеф камней и травы: наклон нормали по перепаду высоты между соседними пикселями.
    vec3 stepX = dFdx(-vViewPosition);
    vec3 stepY = dFdy(-vViewPosition);
    vec3 acrossX = cross(stepY, normal);
    vec3 acrossY = cross(normal, stepX);
    float area = dot(stepX, acrossX);
    vec3 slope = sign(area) * (dFdx(bump) * acrossX + dFdy(bump) * acrossY);
    normal = normalize(abs(area) * normal - slope);
  }
`,
)

export const waterMaterial = onWorld(
  new MeshStandardMaterial({ roughness: 0.34, metalness: 0, transparent: true, depthWrite: false }),
  'kingdom-water',
  `
  vec2 p = vWorld.xz;
  vec3 ripple = vec3(0.0, 1.0, 0.0);
  float depth = ${WATER_LEVEL.toFixed(2)} - fieldAt(p).a;
  float swell = texture2D(uNoise, p * 0.05 + uTime * vec2(0.006, 0.009)).g;
  float drift = texture2D(uNoise, p * 0.028 - uTime * vec2(0.005, 0.003)).r;
  float deep = smoothstep(0.02, 0.55, depth + (drift - 0.5) * 0.25);
  float foam = smoothstep(0.1, 0.03, depth + (swell - 0.5) * 0.12);
  float wave = sin(depth * 30.0 + uTime * 1.1 + drift * 9.0);
  foam *= 0.3 + 0.7 * smoothstep(0.36, 0.56, texture2D(uNoise, p * 0.13 + uTime * vec2(0.004, -0.003)).b);
  foam = max(foam, smoothstep(0.86, 1.0, wave) * smoothstep(0.34, 0.08, depth) * smoothstep(0.42, 0.6, swell) * 0.6);
  vec3 water = mix(uShallow, uDeep, deep);
  water *= 0.88 + swell * 0.26;
  // Солнечная сетка на мелководье.
  float netA = texture2D(uNoise, p * 0.1 + uTime * vec2(0.009, 0.006)).g;
  float netB = texture2D(uNoise, p * 0.085 - uTime * vec2(0.007, 0.01)).g;
  float net = pow(1.0 - min(abs(netA - netB) * 5.0, 1.0), 5.0);
  water += uSunColor * net * (1.0 - deep * 0.92) * 0.12 * cloudAt(p);
  // Круги от рыбы: в редких клетках, каждый раз в свой срок.
  vec2 cell = floor(p / 2.4);
  float chance = fract(sin(dot(cell, vec2(12.9898, 78.233))) * 43758.5453);
  float life = fract(uTime * 0.19 + chance * 7.0);
  vec2 splash = p - (cell + 0.35 + 0.3 * vec2(fract(chance * 13.0), fract(chance * 29.0))) * 2.4;
  float reach = length(splash);
  float ring = sin((reach - life * 0.8) * 34.0) * smoothstep(0.17, 0.0, abs(reach - life * 0.72)) * (1.0 - life) * step(0.8, chance);
  water += max(ring, 0.0) * 0.16;
  water = mix(water, vec3(0.86, 0.93, 0.95), foam * 0.85);
  diffuseColor.rgb = misty(water * cloudAt(p), p, 0.0);
  diffuseColor.a = max(mix(0.45, 0.9, deep), foam * 0.9);
`,
  `
  {
    vec2 a = texture2D(uNoise, vWorld.xz * 0.085 + uTime * vec2(0.013, 0.008)).gb;
    vec2 b = texture2D(uNoise, vWorld.xz * 0.06 - uTime * vec2(0.009, 0.012)).bg;
    vec2 tilt = (a + b - 1.0) * 0.42 + splash / max(reach, 0.01) * ring * 0.4;
    ripple = normalize(vec3(tilt.x, 1.0, tilt.y));
    normal = normalize((viewMatrix * vec4(ripple, 0.0)).xyz);
  }
`,
  `
  {
    // Чем положе взгляд, тем больше в воде неба и меньше дна.
    vec3 toEye = normalize(cameraPosition - vWorld);
    float glancing = pow(1.0 - max(dot(toEye, ripple), 0.0), 3.0);
    vec3 sky = mix(uHorizon, uZenith, smoothstep(-0.25, 0.6, reflect(-toEye, ripple).y));
    float share = 0.07 + 0.46 * glancing;
    if (uMirrorOn > 0.5) {
      vec4 spot = uMirrorMatrix * vec4(vWorld, 1.0);
      sky = texture2D(uMirror, clamp(spot.xy / spot.w + ripple.xz * 0.05, 0.002, 0.998)).rgb * vec3(0.72, 0.86, 1.0);
      share = 0.13 + 0.6 * glancing;
    }
    share *= 1.0 - foam;
    diffuseColor.rgb *= 1.0 - share;
    totalEmissiveRadiance += sky * share;
    // Искры солнца на гребнях ряби.
    float glint = pow(max(dot(ripple, normalize(toEye + uSunDir)), 0.0), 900.0);
    totalEmissiveRadiance += uSunColor * glint * mix(1.8, 0.45, uNight) * cloudAt(vWorld.xz) * (1.0 - foam);
  }
`,
)
