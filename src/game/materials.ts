import { MeshStandardMaterial, type Material, type Texture } from 'three'
import { LIGHT_GLSL, lightUniforms } from './lighting/sceneLight.ts'

const cache = new Map<string, MeshStandardMaterial>()

export function mat(color: string, roughness = 0.86, metalness = 0.04): MeshStandardMaterial {
  const key = `${color}-${roughness}-${metalness}`
  const saved = cache.get(key)
  if (saved) return saved
  const material = new MeshStandardMaterial({ color, roughness, metalness })
  if (metalness > 0.3) polish(material, 0.9)
  cache.set(key, material)
  return material
}

export const windowMaterial = new MeshStandardMaterial({
  color: '#33291f',
  emissive: '#ffa040',
  emissiveIntensity: 0,
  roughness: 0.4,
})

export const lanternMaterial = new MeshStandardMaterial({
  color: '#ffd39a',
  emissive: '#ff9a2e',
  emissiveIntensity: 0.4,
  roughness: 0.35,
})

interface SceneLook {
  /** Сила ветра. Качание растёт с высотой, соседние экземпляры качаются вразнобой. */
  wind?: number
  /** Своя правка цвета до освещения. */
  color?: string
  /** Листва: просвечивает против солнца, а снизу темнее. */
  leafy?: boolean
}

/** Вписывает материал в сцену: по нему идут тени облаков, а у земли его греют фонари. */
export function blend(material: Material, { wind = 0, color = '', leafy = false }: SceneLook = {}) {
  material.customProgramCacheKey = () => `scene-${wind}-${color.length}-${leafy}`
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, lightUniforms)
    const sway = `
      float windPhase = 0.0;
      #ifdef USE_INSTANCING
        windPhase = instanceMatrix[3].x * 0.35 + instanceMatrix[3].z * 0.27;
      #endif
      float bend = position.y * ${wind.toFixed(3)};
      transformed.x += sin(uTime * 1.3 + windPhase) * bend;
      transformed.z += cos(uTime * 0.9 + windPhase * 1.4) * bend * 0.6;`
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uTime;\nvarying vec3 vPlace;\nvarying float vFacing;')
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
      ${wind ? sway : ''}
      vec4 placed = vec4(transformed, 1.0);
      #ifdef USE_INSTANCING
        placed = instanceMatrix * placed;
      #endif
      vPlace = (modelMatrix * placed).xyz;
      vFacing = normal.y;`,
      )
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${LIGHT_GLSL}\nvarying vec3 vPlace;\nvarying float vFacing;`)
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        ${color}
        diffuseColor.rgb *= cloudAt(vPlace.xz);
        ${leafy ? 'diffuseColor.rgb *= mix(0.66, 1.14, vFacing * 0.5 + 0.5);' : ''}`,
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        totalEmissiveRadiance += (diffuseColor.rgb + 0.01) * vec3(1.0, 0.52, 0.2) * lampsAt(vPlace.xz).r * uNight * 1.3 * smoothstep(4.5, 0.0, vPlace.y);
        ${leafy ? 'float through = max(dot(normalize(vPlace - cameraPosition), uSunDir), 0.0);\ntotalEmissiveRadiance += diffuseColor.rgb * uSunColor * (0.05 + through * through * 0.7);' : ''}`,
      )
  }
}

const polished: { material: MeshStandardMaterial; shine: number }[] = []

/** Сталь и золото отражают небо сильнее остальной сцены. */
export function polish(material: MeshStandardMaterial, shine = 1) {
  polished.push({ material, shine })
}

/** Подаёт полированным материалам карту неба. Ночью отражения почти гаснут. */
export function syncShine(sky: Texture | null, night: number) {
  for (const item of polished) {
    if (item.material.envMap !== sky) {
      item.material.envMap = sky
      item.material.needsUpdate = true
    }
    item.material.envMapIntensity = item.shine * (1 - night * 0.72)
  }
}

export function syncGlow(night: number) {
  windowMaterial.emissiveIntensity = Math.max(0, night - 0.12) * 3.4
  lanternMaterial.emissiveIntensity = 0.2 + night * 4.2
}
