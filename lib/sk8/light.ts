// The afternoon sun through the bedroom's blinds. One directional light casts
// the shadows; `lit` patches a standard material so that light is also cut by a
// procedural "cookie": three tall windows, their slats, and leaves moving
// outside. It is worked out in the shader from where a surface's ray to the
// sun meets the floor, so it lands on the board and the ramps as well as on
// the boards. The same patch can make a surface holographic foil (`foil`).

import * as THREE from 'three'

/** From a surface toward the sun. The windows are in the north wall (the top of the screen). */
export const SUN = new THREE.Vector3(-0.36, 0.56, -0.74).normalize()

export const lightUniforms = {
  uSkTime: { value: 0 },
}

const v3 = (v: THREE.Vector3) => `vec3(${v.x.toFixed(5)}, ${v.y.toFixed(5)}, ${v.z.toFixed(5)})`

/** GLSL: how much sun reaches a world position, 0 to 1. */
export const COOKIE_GLSL = /* glsl */ `
uniform float uSkTime;
float skCookie(vec3 p) {
  const vec3 L = ${v3(SUN)};
  vec2 f = p.xz - L.xz * (p.y / L.y);
  float v = f.y + 13.0;
  float u = f.x - (L.x / L.z) * v;
  float soft = 0.05 + v * 0.012;
  float cu = abs(mod(u + 6.0, 12.0) - 6.0);
  float win = 1.0 - smoothstep(4.5 - soft, 4.5 + soft, cu);
  float sv = fract(v / 1.25);
  float e = 0.03 + v * 0.004;
  float slat = smoothstep(0.0, e * 2.0, sv) * (1.0 - smoothstep(0.7 - e, 0.7 + e, sv));
  float ext = smoothstep(1.0, 2.0, v) * (1.0 - smoothstep(24.5, 26.5, v));
  float t = uSkTime;
  float leaf = sin(f.x * 0.9 + t * 0.5 + sin(f.y * 0.7 + t * 0.33) * 1.7) * sin(f.y * 1.1 - t * 0.41 + sin(f.x * 0.8 - t * 0.2) * 1.3);
  float dapple = mix(0.45, 1.0, smoothstep(-0.55, 0.1, leaf));
  return win * mix(0.06, 1.0, slat) * ext * dapple;
}
`

const DIR_CALL = 'getDirectionalLightInfo( directionalLight, directLight );'

export type Foil = 'sheet' | 'disc'

/** Patch a lit material for the blinds (and, optionally, foil). Returns the same material. */
export function lit<T extends THREE.MeshStandardMaterial>(m: T, foil?: Foil): T {
  const chunk = THREE.ShaderChunk.lights_fragment_begin
  if (!chunk.includes(DIR_CALL)) throw new Error('sk8: three.js changed its light loop; update lib/sk8/light.ts')
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uSkTime = lightUniforms.uSkTime
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vSkW;')
      .replace(
        '#include <project_vertex>',
        `#include <project_vertex>
        vec4 skW = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          skW = instanceMatrix * skW;
        #endif
        vSkW = (modelMatrix * skW).xyz;`,
      )
    let frag = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vSkW;\n${COOKIE_GLSL}`)
      .replace('#include <lights_fragment_begin>', chunk.replace(DIR_CALL, `${DIR_CALL}\n directLight.color *= skCookie(vSkW);`))
    if (foil) {
      frag = frag.replace(
        '#include <map_fragment>',
        `#include <map_fragment>
        {
          vec3 skV = normalize(vViewPosition);
          float skNV = dot(normalize(vNormal), skV);
          ${
            foil === 'disc'
              ? `vec2 skC = vMapUv - 0.5;
                 float skR = length(skC);
                 float skA = atan(skC.y, skC.x) + skV.x * 5.0 + skV.y * 4.0 + vSkW.x * 0.5 + vSkW.z * 0.3;
                 float skPh = skA * 0.32 + skR * 1.6;
                 // Two bright fans of colour across the disc, plain silver between them.
                 float skM = smoothstep(0.14, 0.17, skR) * (0.12 + 0.8 * pow(abs(cos(skA)), 6.0));`
              : `float skPh = skNV * 3.0 + vMapUv.x * 2.5 + vMapUv.y * 1.5 + vSkW.x * 0.5 + vSkW.z * 0.4;
                 float skM = 0.8;`
          }
          vec3 skRb = 0.5 + 0.5 * cos(6.28318 * (skPh + vec3(0.0, 0.33, 0.67)));
          diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * skRb * 1.7 + skRb * 0.12, skM);
        }`,
      )
    }
    shader.fragmentShader = frag
  }
  m.customProgramCacheKey = () => `sk8-${foil ?? 'lit'}`
  return m
}
