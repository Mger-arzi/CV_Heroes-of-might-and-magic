import { MeshStandardMaterial } from 'three'
import { blend } from '../materials.ts'
import { RELIEF_GLSL } from '../relief.ts'
import { SKIN_GLSL, skinUniforms } from './skins.ts'

/** Общий материал построек и утвари: у каждой детали своя поверхность, краска хранится в вершинах. */
export function surfaceMaterial(): MeshStandardMaterial {
  const material = new MeshStandardMaterial({ vertexColors: true, roughness: 0.88, metalness: 0 })
  blend(material)
  const scene = material.onBeforeCompile
  material.onBeforeCompile = (shader, renderer) => {
    scene.call(material, shader, renderer)
    Object.assign(shader.uniforms, skinUniforms())
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float skin;\nattribute vec4 rim;\nvarying float vSkin;\nvarying vec4 vRim;\nvarying vec2 vSkinUv;\nvarying float vLow;')
      .replace('#include <fog_vertex>', '#include <fog_vertex>\nvSkin = skin;\nvRim = rim * 0.001;\nvSkinUv = uv;\nvLow = position.y;')
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying float vSkin;\nvarying vec4 vRim;\nvarying vec2 vSkinUv;\nvarying float vLow;\n${SKIN_GLSL}`)
      .replace('#include <normal_pars_fragment>', `#include <normal_pars_fragment>\n${RELIEF_GLSL}`)
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        int kind = int(vSkin + 0.5);
        vec4 skinTone = skinAt(vSkinUv, kind);
        vec2 rise = vec2(dot(skinTone.xy, dFdx(vSkinUv)), dot(skinTone.xy, dFdy(vSkinUv)));
        diffuseColor.rgb *= mix(1.0, 0.44 + skinTone.z * 1.1, SKIN_TONE[kind]) * (1.0 - skinTone.w * SKIN_HOLLOW[kind]);

        // Стёртая фаска: ребро ловит свет, и коробка перестаёт быть коробкой.
        vec2 inside = vRim.zw - abs(vRim.xy);
        float edge = min(inside.x, inside.y);
        float wide = min(0.034, 0.3 * min(vRim.z, vRim.w)) + 1e-5;
        float bevel = clamp(1.0 - edge / wide, 0.0, 1.0);
        float seen = step(1e-4, vRim.z) * clamp(1.3 * wide / max(fwidth(edge), 1e-5) - 0.35, 0.0, 1.0);
        float drop = -0.34 * wide * bevel * bevel;
        rise += vec2(dFdx(drop), dFdy(drop)) * seen;
        diffuseColor.rgb *= 1.0 + bevel * seen * (0.1 + skinTone.z * 0.2);

        // Погода: потёки, у земли сырость и мох.
        float stain = texture2D(uNoise, vec2(vPlace.x + vPlace.z, vPlace.y * 0.55) * 0.05).g;
        float stony = kind == 1 || kind == 2 ? 1.0 : kind == 3 || kind == 7 ? 0.6 : kind > 10 ? 0.0 : 0.25;
        diffuseColor.rgb *= 1.0 + (stain - 0.5) * 0.42 * stony;
        float damp = smoothstep(1.4, -0.2, vLow) * smoothstep(0.44, 0.62, stain) * step(0.9, stony);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.115, 0.15, 0.05) * (0.5 + skinTone.z), damp * 0.5);`,
      )
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = clamp(SKIN_ROUGH[kind] + (0.5 - skinTone.z) * 0.24, 0.3, 1.0);')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor = SKIN_METAL[kind];')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = leaned(normal, rise);')
  }
  material.customProgramCacheKey = () => 'surface'
  return material
}
