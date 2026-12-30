import { Color } from 'three'

/** Цвет из палитры для вставки в шейдер. */
export const paint = (hex: string) => `vec3(${new Color(hex).toArray().map((value) => value.toFixed(4)).join(', ')})`

/** Утренний туман: стелется по низинам. Силу и цвет меняет DayNightCycle. */
export const mistUniforms = {
  uMist: { value: 0 },
  uMistColor: { value: new Color('#dfe8e4') },
}

/**
 * Трава луга. Одна и та же у земли, у подножия гор и у мха на камнях, поэтому стыков не видно.
 * `grain` — пятна от крупных к мелким и сами травинки. Нужен `LIGHT_GLSL`.
 */
export const MEADOW_GLSL = `
uniform float uMist;
uniform vec3 uMistColor;
vec3 misty(vec3 color, vec2 p, float height) {
  float veil = texture2D(uNoise, p * 0.009 + uTime * uWind * 0.12).r;
  return mix(color, uMistColor, uMist * smoothstep(0.38, 0.7, veil) * smoothstep(3.0, 0.0, height));
}
vec4 grainAt(vec2 p) {
  return vec4(
    texture2D(uNoise, p * 0.0105).r,
    texture2D(uNoise, p * 0.034).g,
    texture2D(uNoise, p * 0.11).b,
    texture2D(uNoise, p * vec2(0.41, 0.33)).b
  );
}
vec3 meadowAt(vec2 p, vec4 grain) {
  vec3 grass = mix(${paint('#4b6b34')}, ${paint('#64863e')}, smoothstep(0.36, 0.56, grain.x));
  grass = mix(grass, ${paint('#8a9c4c')}, smoothstep(0.5, 0.72, grain.x * 0.55 + grain.y * 0.45));
  grass *= 0.8 + grain.z * 0.42;
  // Травинки вблизи и волны ветра по лугу.
  grass *= 0.84 + grain.w * 0.32;
  float gust = texture2D(uNoise, p * 0.016 + uTime * uWind * 1.5).g;
  return grass * (1.0 + smoothstep(0.5, 0.68, gust) * 0.16);
}
`
