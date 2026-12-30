import { MeshStandardMaterial, type DataArrayTexture } from 'three'
import { blend } from '../materials.ts'
import { SPAN } from './erosion.ts'
import { MEADOW_GLSL, mistUniforms, paint } from './meadow.ts'
import { SKIN_GLSL, Skin, skinUniforms } from './skins.ts'

/**
 * Порода без развёртки: рисунок ложится с трёх сторон и сходится на рёбрах.
 * `lean` — наклон поверхности, который даёт рисунок, в мировых осях.
 */
const STONE_GLSL = `
vec4 stoneAt(vec3 at, vec3 n, out vec3 lean) {
  vec3 share = pow(abs(n), vec3(5.0)) + 1e-4;
  share /= share.x + share.y + share.z;
  vec4 a = texture(uSkins, vec3(at.zy, ${Skin.rock}.0));
  vec4 b = texture(uSkins, vec3(at.xz, ${Skin.rock}.0));
  vec4 c = texture(uSkins, vec3(at.xy, ${Skin.rock}.0));
  lean = share.x * vec3(0.0, a.g * 2.0 - 1.0, a.r * 2.0 - 1.0) + share.y * vec3(b.r * 2.0 - 1.0, 0.0, b.g * 2.0 - 1.0) + share.z * vec3(c.rg * 2.0 - 1.0, 0.0);
  return a * share.x + b * share.y + c * share.z;
}
vec3 tilted(vec3 n, vec3 lean) { return normalize(n - (lean - n * dot(lean, n))); }
vec3 strata(vec3 at, float tone) {
  // Слои породы: одна высота — один цвет, но слои помяты.
  float bend = texture2D(uNoise, at.xz * 0.011).r;
  float layer = texture2D(uNoise, vec2(at.y * 0.052 + bend * 0.5, bend * 0.21)).g;
  vec3 rock = mix(${paint('#56595d')}, ${paint('#8d887f')}, smoothstep(0.34, 0.62, layer));
  rock = mix(rock, ${paint('#bab2a3')}, smoothstep(0.56, 0.72, layer) * 0.7);
  return rock * (0.42 + tone * 1.05);
}
`

const HEAD = `${SKIN_GLSL}\n${MEADOW_GLSL}\n${STONE_GLSL}`

/** Камни и утёсы у земли: порода, мох сверху, сырость внизу. */
export const stoneMaterial = new MeshStandardMaterial({ vertexColors: true, roughness: 0.94, metalness: 0 })
blend(stoneMaterial)
{
  const scene = stoneMaterial.onBeforeCompile
  stoneMaterial.onBeforeCompile = (shader, renderer) => {
    scene.call(stoneMaterial, shader, renderer)
    Object.assign(shader.uniforms, skinUniforms(), mistUniforms)
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float moss;\nvarying float vMoss;\nvarying float vHigh;\nvarying vec3 vStand;')
      .replace(
        '#include <fog_vertex>',
        `#include <fog_vertex>
        vMoss = moss;
        vHigh = position.y;
        vStand = normal;
        #ifdef USE_INSTANCING
          vStand = mat3(instanceMatrix) * vStand;
        #endif
        vStand = mat3(modelMatrix) * vStand;`,
      )
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying float vMoss;\nvarying float vHigh;\nvarying vec3 vStand;`)
      .replace('#include <normal_pars_fragment>', `#include <normal_pars_fragment>\n${HEAD}`)
      .replace(
        '#include <color_fragment>',
        `vec3 stand = normalize(vStand);
        vec3 leanBig;
        vec3 leanFine;
        vec4 big = stoneAt(vPlace * 0.3, stand, leanBig);
        vec4 grit = stoneAt(vPlace * 1.35 + 0.37, stand, leanFine);
        stand = tilted(stand, leanBig * 0.8 + leanFine * 0.4);
        diffuseColor.rgb *= vColor.rgb * strata(vPlace * 4.0, big.z * 0.62 + grit.z * 0.38) * 1.5;
        diffuseColor.rgb *= 1.0 - max(big.w * 0.6, grit.w * 0.4);
        float patchy = texture2D(uNoise, vPlace.xz * 0.12 + vPlace.y * 0.05).g;
        float green = smoothstep(0.5, 0.86, stand.y + (patchy - 0.5) * 1.5 + (vMoss - 0.5) * 0.7 - 0.12) * step(0.01, vMoss);
        green = max(green, smoothstep(0.22, -0.08, vHigh + (patchy - 0.5) * 0.5) * 0.6);
        if (green > 0.002) diffuseColor.rgb = mix(diffuseColor.rgb, meadowAt(vPlace.xz, grainAt(vPlace.xz)) * (0.5 + patchy * 0.5 + grit.z * 0.44), green * 0.85);
        diffuseColor.rgb *= mix(0.55, 1.0, smoothstep(-0.15, 0.45, vHigh));
        diffuseColor.rgb = misty(diffuseColor.rgb, vPlace.xz, vPlace.y);`,
      )
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = normalize((viewMatrix * vec4(stand, 0.0)).xyz);')
  }
  stoneMaterial.customProgramCacheKey = () => 'stone'
}

/** Горы: форма и русла берутся из посчитанного рельефа, порода, осыпи, трава и снег рисуются на месте. */
export function mountainMaterial(map: DataArrayTexture): MeshStandardMaterial {
  const material = new MeshStandardMaterial({ roughness: 0.96, metalness: 0 })
  blend(material)
  const scene = material.onBeforeCompile
  material.onBeforeCompile = (shader, renderer) => {
    scene.call(material, shader, renderer)
    Object.assign(shader.uniforms, skinUniforms(), mistUniforms, { uPeaks: { value: map } })
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec2 kind;\nvarying vec2 vKind;\nvarying vec3 vSpot;\nvarying vec2 vTurn;')
      .replace(
        '#include <fog_vertex>',
        `#include <fog_vertex>
        vKind = kind;
        vSpot = position;
        vTurn = vec2(1.0, 0.0);
        #ifdef USE_INSTANCING
          vTurn = normalize(instanceMatrix[0].xz);
        #endif`,
      )
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nuniform highp sampler2DArray uPeaks;\nvarying vec2 vKind;\nvarying vec3 vSpot;\nvarying vec2 vTurn;`)
      .replace('#include <normal_pars_fragment>', `#include <normal_pars_fragment>\n${HEAD}`)
      .replace(
        '#include <color_fragment>',
        `vec4 land = texture(uPeaks, vec3(vSpot.xz / ${(SPAN * 2).toFixed(2)} + 0.5, vKind.x));
        vec2 side = land.rg * 2.0 - 1.0;
        float up = sqrt(max(1.0 - dot(side, side), 0.02));
        vec3 slope = normalize(vec3(vTurn.x * side.x - vTurn.y * side.y, up, vTurn.y * side.x + vTurn.x * side.y));
        vec3 leanBig;
        vec3 leanFine;
        vec4 big = stoneAt(vPlace * 0.055, slope, leanBig);
        vec4 grit = stoneAt(vPlace * 0.21, slope, leanFine);
        vec3 stand = tilted(slope, leanBig * 0.75 + leanFine * 0.4);
        float tone = big.z * 0.6 + grit.z * 0.4;
        vec3 stone = strata(vPlace, tone) * (1.0 - max(big.w * 0.55, grit.w * 0.32));

        // Осыпи лежат веером под руслами, трава держится у подножия и на полках.
        float ragged = texture2D(uNoise, vPlace.xz * 0.05).g - 0.5;
        float scree = smoothstep(0.3, 0.75, land.b + ragged * 0.6) * smoothstep(0.5, 0.72, slope.y);
        stone = mix(stone, ${paint('#a2978a')} * (0.5 + grit.z * 0.9), scree * 0.75);
        // Самый низ — уже луг: тот же цвет и тот же свет, поэтому края горы не видно.
        float rim = smoothstep(0.13, 0.02, vSpot.y + ragged * 0.16);
        float grass = max(rim, smoothstep(0.2, 0.05, vSpot.y + ragged * 0.24 - (stand.y - 0.75) * 0.34));
        float shade = 0.44 + land.a * 0.82;
        stone *= shade;
        if (grass > 0.002) {
          vec3 lawn = meadowAt(vPlace.xz, grainAt(vPlace.xz)) * (1.0 - lampsAt(vPlace.xz).g * 0.66);
          stone = mix(stone, lawn * mix(shade, 1.0, rim), grass);
        }

        // Снег ложится на пологое и в русла, по отвесным граням видна порода.
        float cover = vSpot.y - vKind.y + (stand.y - 0.58) * 0.5 + land.b * 0.05 + ragged * 0.2;
        float snow = smoothstep(-0.01, 0.045, cover);
        vec3 white = mix(${paint('#a9bdd6')}, ${paint('#f7f9fc')}, smoothstep(0.2, 0.75, land.a)) * (0.94 + grit.z * 0.1);
        diffuseColor.rgb = misty(mix(stone, white, snow), vPlace.xz, vPlace.y);
        stand = normalize(mix(stand, tilted(slope, leanBig * 0.22), snow * 0.9));
        stand = normalize(mix(stand, vec3(0.0, 1.0, 0.0), rim));`,
      )
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(0.95, 0.66, snow);')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = normalize((viewMatrix * vec4(stand, 0.0)).xyz);')
  }
  material.customProgramCacheKey = () => 'mountain'
  return material
}
