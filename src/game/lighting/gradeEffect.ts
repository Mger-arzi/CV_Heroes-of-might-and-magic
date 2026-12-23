import { Effect } from 'postprocessing'
import { SRGBColorSpace, Uniform, Vector3 } from 'three'
import { visual } from '../motion.ts'

/**
 * Цветокоррекция под время суток: холодные тени, тёплые света, живее бледные цвета.
 * В конце шум в половину ступени яркости: без него на небе видны полосы.
 */
export class GradeEffect extends Effect {
  constructor() {
    super(
      'Grade',
      `
      uniform vec3 uShadow;
      uniform vec3 uLight;
      void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) {
        vec3 color = inputColor.rgb;
        float luma = dot(color, vec3(0.2126, 0.7152, 0.0722));
        color *= mix(uShadow, uLight, smoothstep(0.12, 0.78, luma));
        float rich = max(color.r, max(color.g, color.b)) - min(color.r, min(color.g, color.b));
        color = mix(vec3(luma), color, 1.0 + 0.14 * (1.0 - rich));
        color = mix(color, smoothstep(0.0, 1.0, color), 0.2) + 0.012;
        float grain = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) - 0.5;
        outputColor = vec4(color + grain / 255.0, inputColor.a);
      }`,
      { uniforms: new Map([['uShadow', new Uniform(new Vector3(1, 1, 1))], ['uLight', new Uniform(new Vector3(1, 1, 1))]]) },
    )
    this.inputColorSpace = SRGBColorSpace
  }

  override update() {
    this.uniforms.get('uShadow')?.value.copy(visual.gradeShadow)
    this.uniforms.get('uLight')?.value.copy(visual.gradeLight)
  }
}
