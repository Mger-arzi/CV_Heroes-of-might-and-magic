import { BackSide, IcosahedronGeometry, ShaderMaterial } from 'three'
import { LIGHT_GLSL, lightUniforms } from './sceneLight.ts'

const dome = new IcosahedronGeometry(1, 4)

/** Небосвод: градиент, солнце или луна, облака и звёзды. Рисуется только там, где его не закрыла земля. */
const skyMaterial = new ShaderMaterial({
  side: BackSide,
  depthWrite: false,
  uniforms: lightUniforms,
  vertexShader: `
    varying vec3 vDir;
    void main() {
      vDir = position;
      gl_Position = projectionMatrix * vec4(mat3(viewMatrix) * position * 300.0, 1.0);
      gl_Position.z = gl_Position.w * 0.99999;
    }`,
  fragmentShader: `
    ${LIGHT_GLSL}
    varying vec3 vDir;
    float hash(vec3 p) { return fract(sin(dot(p, vec3(12.99, 78.23, 37.72))) * 43758.55); }
    void main() {
      vec3 dir = normalize(vDir);
      float up = max(dir.y, 0.0);
      vec3 color = mix(uHorizon, uZenith, pow(smoothstep(-0.01, 0.34, up), 0.7));
      float sun = max(dot(dir, uSunDir), 0.0);
      color += uSunColor * (pow(sun, 5.0) * 0.07 + pow(sun, 70.0) * 0.22);

      vec3 cell = floor(dir * 130.0);
      float star = step(0.9965, hash(cell)) * smoothstep(0.55, 0.1, length(fract(dir * 130.0) - 0.5));
      star *= 0.55 + 0.45 * sin(uTime * 2.0 + hash(cell + 3.0) * 40.0);
      color += vec3(0.85, 0.92, 1.0) * star * smoothstep(0.5, 1.0, uNight) * smoothstep(0.03, 0.25, up) * 1.6;
      color += uSunColor * smoothstep(0.9984, 0.9991, sun) * 5.0;

      vec2 roof = dir.xz / (up + 0.16);
      float puff = texture2D(uNoise, roof * 0.032 + uTime * uWind * 0.09).r * 0.62;
      puff += texture2D(uNoise, roof * 0.075 + uTime * uWind * 0.14).g * 0.38;
      float cover = smoothstep(0.48, 0.6, puff) * smoothstep(0.01, 0.09, up);
      float thick = smoothstep(0.52, 0.76, puff);
      vec3 lit = uHorizon * 0.62 + uSunColor * 0.26;
      color = mix(color, mix(lit, lit * 0.8 + uZenith * 0.06, thick), cover * 0.86);

      gl_FragColor = vec4(color, 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
})

export function Sky() {
  return <mesh geometry={dome} material={skyMaterial} renderOrder={5} frustumCulled={false} raycast={() => null} />
}
