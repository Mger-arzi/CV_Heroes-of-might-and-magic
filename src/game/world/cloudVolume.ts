import { Data3DTexture, LinearFilter, RedFormat, RepeatWrapping, ShaderMaterial, UniformsLib, UniformsUtils, Vector3 } from 'three'
import { LIGHT_GLSL, lightUniforms } from '../lighting/sceneLight.ts'
import { mulberry32, once, smoothstep } from '../math.ts'

/** Клубы облака: [x, y, z, радиус]. Крупные в середине, мелкие по краям. */
const PUFFS: [number, number, number, number][] = [
  [0, 0.16, 0, 0.98], [0.88, -0.02, 0.12, 0.76], [-0.86, 0, 0.06, 0.8], [0.4, 0.42, -0.3, 0.68], [-0.42, 0.46, -0.16, 0.64],
  [1.42, -0.2, 0, 0.5], [-1.42, -0.2, -0.08, 0.52], [0.3, -0.06, 0.6, 0.64], [-0.44, -0.1, 0.58, 0.58],
]
/** Коробка, внутри которой плывёт облако. */
export const CLOUD_HALF = new Vector3(2.05, 0.9, 1.35)
const MIDDLE = new Vector3(0, 0.36, 0.08)
const [WIDE, TALL, DEEP] = [64, 28, 44]
const GRAIN = 32

/** Плотность облака: ближе к середине клубов гуще, снизу ровный срез. */
const body = once(() => {
  const data = new Uint8Array(WIDE * TALL * DEEP)
  for (let k = 0, at = 0; k < DEEP; k += 1) {
    const z = MIDDLE.z + (((k + 0.5) / DEEP) * 2 - 1) * CLOUD_HALF.z
    for (let j = 0; j < TALL; j += 1) {
      const y = MIDDLE.y + (((j + 0.5) / TALL) * 2 - 1) * CLOUD_HALF.y
      const base = smoothstep(-0.5, -0.24, y)
      for (let i = 0; i < WIDE; i += 1, at += 1) {
        const x = MIDDLE.x + (((i + 0.5) / WIDE) * 2 - 1) * CLOUD_HALF.x
        let sum = 0
        for (const [px, py, pz, radius] of PUFFS) sum += Math.max(0, 1 - Math.hypot(x - px, y - py, z - pz) / radius) ** 4
        data[at] = 255 * Math.min(1, sum ** 0.25 * 1.15) * base
      }
    }
  }
  const texture = new Data3DTexture(data, WIDE, TALL, DEEP)
  texture.format = RedFormat
  texture.magFilter = LinearFilter
  texture.minFilter = LinearFilter
  texture.needsUpdate = true
  return texture
})

/** Мелкие клубы без шва: расстояние до ближайшей точки в трёх масштабах. */
const billow = once(() => {
  const total = new Float32Array(GRAIN ** 3)
  for (const [cells, weight, seed] of [[3, 0.56, 7], [6, 0.29, 8], [12, 0.15, 9]]) {
    const rand = mulberry32(seed)
    const points = Float32Array.from({ length: cells ** 3 * 3 }, rand)
    const cell = GRAIN / cells
    for (let k = 0, at = 0; k < GRAIN; k += 1) {
      for (let j = 0; j < GRAIN; j += 1) {
        for (let i = 0; i < GRAIN; i += 1, at += 1) {
          const [x, y, z] = [i / cell, j / cell, k / cell]
          const [cx, cy, cz] = [Math.floor(x), Math.floor(y), Math.floor(z)]
          let near = 1
          for (let n = 0; n < 27; n += 1) {
            const [ax, ay, az] = [cx + (n % 3) - 1, cy + (Math.floor(n / 3) % 3) - 1, cz + Math.floor(n / 9) - 1]
            const id = (((az + cells) % cells) * cells * cells + ((ay + cells) % cells) * cells + ((ax + cells) % cells)) * 3
            const [dx, dy, dz] = [ax + points[id] - x, ay + points[id + 1] - y, az + points[id + 2] - z]
            near = Math.min(near, dx * dx + dy * dy + dz * dz)
          }
          total[at] += Math.sqrt(near) * weight
        }
      }
    }
  }
  const texture = new Data3DTexture(Uint8Array.from(total, (value) => Math.min(255, value * 255)), GRAIN, GRAIN, GRAIN)
  texture.format = RedFormat
  texture.magFilter = LinearFilter
  texture.minFilter = LinearFilter
  texture.wrapS = RepeatWrapping
  texture.wrapT = RepeatWrapping
  texture.wrapR = RepeatWrapping
  texture.needsUpdate = true
  return texture
})

const STEPS = 22

/** Облако как объём: луч идёт сквозь него и по дороге собирает свет солнца и неба. */
export function cloudMaterial(): ShaderMaterial {
  return new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    fog: true,
    uniforms: {
      ...UniformsUtils.clone(UniformsLib.fog),
      ...lightUniforms,
      uBody: { value: body() },
      uBillow: { value: billow() },
      uHalf: { value: CLOUD_HALF },
      uShown: { value: 1 },
    },
    vertexShader: `
      uniform vec3 uSunDir;
      varying vec3 vAt;
      flat varying vec3 vFrom;
      flat varying vec3 vSun;
      flat varying float vSeed;
      #include <fog_pars_vertex>
      void main() {
        mat4 inside = inverse(instanceMatrix);
        vAt = position;
        vFrom = (inside * vec4(cameraPosition, 1.0)).xyz;
        vSun = normalize(mat3(inside) * uSunDir);
        vSeed = float(gl_InstanceID) * 0.37;
        vec4 mvPosition = viewMatrix * instanceMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: `
      ${LIGHT_GLSL}
      uniform highp sampler3D uBody;
      uniform highp sampler3D uBillow;
      uniform vec3 uHalf;
      uniform float uShown;
      varying vec3 vAt;
      flat varying vec3 vFrom;
      flat varying vec3 vSun;
      flat varying float vSeed;
      #include <fog_pars_fragment>
      float thickAt(vec3 p) {
        float whole = texture(uBody, p / uHalf * 0.5 + 0.5).r;
        if (whole < 0.02) return 0.0;
        float torn = texture(uBillow, p * 0.46 + vSeed + vec3(uTime * 0.006, uTime * -0.004, 0.0)).r;
        return smoothstep(0.0, 0.34, whole - torn * 0.62);
      }
      void main() {
        vec3 ray = normalize(vAt - vFrom);
        vec3 a = (-uHalf - vFrom) / ray;
        vec3 b = (uHalf - vFrom) / ray;
        vec3 last = max(a, b);
        float enter = max(0.0, distance(vAt, vFrom));
        float leave = min(last.x, min(last.y, last.z));
        float pace = (leave - enter) / ${STEPS}.0;
        // Начало луча чуть сдвинуто от точки к точке: слоёв не видно.
        float shift = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
        float clear = 1.0;
        vec3 glow = vec3(0.0);
        float facing = dot(ray, vSun);
        // Край облака против солнца светится.
        vec3 sun = uSunColor * (0.3 + 0.5 * pow(max(facing, 0.0), 6.0));
        for (int i = 0; i < ${STEPS}; i += 1) {
          vec3 p = vFrom + ray * (enter + pace * (float(i) + shift));
          float thick = thickAt(p);
          if (thick < 0.01) continue;
          float shade = thickAt(p + vSun * 0.16) * 0.16 + thickAt(p + vSun * 0.42) * 0.3;
          float height = smoothstep(-uHalf.y, uHalf.y * 0.8, p.y);
          vec3 light = sun * (exp(-shade * 4.6) * 0.86 + exp(-shade * 1.3) * 0.2);
          light += mix(uHorizon * 0.34, mix(uHorizon, uZenith, 0.35) * 0.62, height) * (1.0 - uNight * 0.6);
          float gone = exp(-thick * pace * 7.5);
          glow += clear * (1.0 - gone) * light;
          clear *= gone;
          if (clear < 0.02) break;
        }
        float cover = 1.0 - clear;
        if (cover < 0.004) discard;
        gl_FragColor = vec4(glow / cover, cover * uShown);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
  })
}
