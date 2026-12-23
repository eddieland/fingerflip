// A place's light. One directional light casts the shadows; `lit` patches a
// standard material so that light is also cut by a procedural "cookie" (in the
// bedroom: three tall windows, their slats, and leaves moving outside). It is
// worked out in the shader from where a surface's ray to the sun meets the
// floor, so it lands on the board and the ramps as well as on the boards. The
// same patch can make a surface holographic foil (`foil`).
//
// Each place has a `Light` of its own. Only one is lit at a time (`setLight`),
// and a material is compiled for the one that is lit when it is first drawn, so
// what outlives a change of place (the board, the fingers) goes through `relight`.

import * as THREE from 'three'

export type Light = {
  /** Names the shader compiled for it. */
  id: string
  /** From a surface toward the light, one unit long. */
  sun: THREE.Vector3
  color: string
  power: number
  /** Light from everywhere: from above, from below, how much of it, and how much the room's reflections add. */
  sky: string
  ground: string
  fill: number
  env: number
  /** What is seen past the edge of everything. */
  back: string
  /**
   * GLSL for the body of `float skCookie(vec3 p)`: how much of the light reaches the world position p, 0 to 1. It is
   * handed `L` (the light's direction, as `sun`), `f` (where p's ray to the light meets the floor, in x and z) and
   * `t` (seconds). It runs for every lit pixel on a phone: a few sines and smoothsteps, no loops.
   */
  cookie: string
  /** The motes hanging in the beams: their colour (added to the picture as it is, not converted from sRGB), and how much of it. None if it is 0. */
  dust: { color: string; amount: number }
}

export const lightUniforms = {
  uSkTime: { value: 0 },
}

const v3 = (v: THREE.Vector3) => `vec3(${v.x.toFixed(5)}, ${v.y.toFixed(5)}, ${v.z.toFixed(5)})`

let current: Light | null = null

/** The light everything drawn from now on is compiled for. */
export function setLight(l: Light) {
  current = l
}

const lighted = () => {
  if (!current) throw new Error('sk8: no light is set')
  return current
}

/** GLSL: how much of the light reaches a world position, 0 to 1. */
export const cookieGlsl = (l: Light = lighted()) => /* glsl */ `
uniform float uSkTime;
float skCookie(vec3 p) {
  const vec3 L = ${v3(l.sun)};
  vec2 f = p.xz - L.xz * (p.y / L.y);
  float t = uSkTime;
${l.cookie}
}
`

/** Compile everything under `root` again, for the light that is set now. */
export function relight(root: THREE.Object3D) {
  root.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return
    for (const m of Array.isArray(o.material) ? o.material : [o.material]) (m as THREE.Material).needsUpdate = true
  })
}

const DIR_CALL = 'getDirectionalLightInfo( directionalLight, directLight );'

export type Foil = 'sheet' | 'disc'

/** Patch a lit material for the cookie (and, optionally, foil). Returns the same material. */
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
      .replace('#include <common>', `#include <common>\nvarying vec3 vSkW;\n${cookieGlsl()}`)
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
  m.customProgramCacheKey = () => `sk8-${lighted().id}-${foil ?? 'lit'}`
  return m
}
