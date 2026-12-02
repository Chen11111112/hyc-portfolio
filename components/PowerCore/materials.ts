// Web-side material look for power_core.glb.
//
// The Blender values read fine in Cycles but look like plastic in a real-time PBR renderer:
// gunmetal / blackened had base colours of ~0.01–0.04, and for a metal the base colour *is*
// its reflectance (real steel ≈ 0.5), so they rendered as dead black; chrome at roughness 0.06
// is a perfect mirror that only shows harsh white streaks. These overrides keep the colours'
// character but use physically plausible values, and add subtle surface variation.

import * as THREE from "three";

type Look = {
  color?: string;
  metalness?: number;
  roughness?: number;
  grain?: number;
  emissive?: string;
  emissiveIntensity?: number;
};

/** Keyed by glTF material name. `grain` = strength of the roughness variation (0 = none). */
const LOOKS: Record<string, Look> = {
  chrome: { color: "#d9dde2", metalness: 1, roughness: 0.14, grain: 0.05 },
  aluminum: { color: "#bcc2c9", metalness: 1, roughness: 0.32, grain: 0.12 },
  gunmetal: { color: "#7a8089", metalness: 1, roughness: 0.4, grain: 0.11 },
  blackened: { color: "#353b46", metalness: 0.92, roughness: 0.38, grain: 0.12 },
  brass: { color: "#d2a253", metalness: 1, roughness: 0.3, grain: 0.1 },
  copper: { color: "#c47a52", metalness: 1, roughness: 0.34, grain: 0.1 },
  rubber: { roughness: 0.8, grain: 0.06 },
  dial: { roughness: 0.55 },
};

const NOISE = /* glsl */ `
float pcHash(vec3 p) {
  p = fract(p * 0.3183099 + 0.1);
  p *= 17.0;
  return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
}
float pcNoise(vec3 x) {
  vec3 i = floor(x);
  vec3 f = fract(x);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(mix(pcHash(i), pcHash(i + vec3(1, 0, 0)), f.x), mix(pcHash(i + vec3(0, 1, 0)), pcHash(i + vec3(1, 1, 0)), f.x), f.y),
    mix(mix(pcHash(i + vec3(0, 0, 1)), pcHash(i + vec3(1, 0, 1)), f.x), mix(pcHash(i + vec3(0, 1, 1)), pcHash(i + vec3(1, 1, 1)), f.x), f.y),
    f.z);
}
`;

/**
 * Roughness variation in object space (so it sticks to spinning parts): soft blotches like
 * handling marks, plus fine grain like casting / machining texture. No UVs needed.
 */
function addGrain(mat: THREE.MeshStandardMaterial, amount: number) {
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.pcGrain = { value: amount };
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vPcPos;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvPcPos = position;");
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", `#include <common>\nvarying vec3 vPcPos;\nuniform float pcGrain;\n${NOISE}`)
      .replace(
        "#include <roughnessmap_fragment>",
        `#include <roughnessmap_fragment>
        float pcBlotch = pcNoise(vPcPos * 3.0) * 0.6 + pcNoise(vPcPos * 9.0) * 0.4;
        float pcFine = pcNoise(vPcPos * 140.0);
        roughnessFactor = clamp(roughnessFactor + (pcBlotch - 0.5) * pcGrain * 1.1 + (pcFine - 0.5) * pcGrain, 0.04, 1.0);`,
      );
  };
  mat.customProgramCacheKey = () => `pc-grain-${amount}`;
}

/**
 * Per-mesh overrides (keyed by mesh name), layered on top of the material look. These meshes get
 * their own material copy.
 * - base_plate: was the same light gunmetal as the machine and pulled the eye down; now dark.
 * - nameplate: faces the floor's reflection, so it read almost black; a faint warm glow keeps the
 *   engraved text legible.
 * - gauge_dial: a bright flat white disc clashed with the dark metals; aged ivory instead.
 */
const MESH_LOOKS: Record<string, Look> = {
  // Coated (not bare) metal: a fully metallic plate has no diffuse response, so shadows of the
  // parts barely showed on it. Partly dielectric, it takes the key light and the shadows read.
  base_plate: { color: "#2f333a", metalness: 0.3, roughness: 0.5, grain: 0.1 },
  nameplate: { color: "#e2b866", roughness: 0.26, emissive: "#8a5a1c", emissiveIntensity: 0.55 },
  gauge_dial: { color: "#a39780", roughness: 0.65 },
  // Turbine blades face the top softbox head-on and blew out to white; satin them down.
  "blade_*": { color: "#a3a9b0", roughness: 0.46 },
};

/** Key of the mesh override that applies (`name_*` matches `name_0`, `name_1`, …), or null. */
export function meshLookKey(meshName: string): string | null {
  if (meshName in MESH_LOOKS) return meshName;
  const wildcard = meshName.replace(/_\d+$/, "_*");
  return wildcard in MESH_LOOKS ? wildcard : null;
}

function apply(std: THREE.MeshStandardMaterial, look: Look) {
  if (look.color) std.color.set(look.color);
  if (look.metalness !== undefined) std.metalness = look.metalness;
  if (look.roughness !== undefined) std.roughness = look.roughness;
  if (look.emissive) {
    std.emissive.set(look.emissive);
    std.emissiveIntensity = look.emissiveIntensity ?? 1;
  }
}

/** Apply the web look to a (cloned) material, in place; `meshName` adds that mesh's override. */
export function applyLook(mat: THREE.Material, meshName?: string) {
  const std = mat as THREE.MeshStandardMaterial;
  if (!std.isMeshStandardMaterial) return;
  const base = LOOKS[mat.name] ?? {};
  const key = meshName ? meshLookKey(meshName) : null;
  const mesh = (key && MESH_LOOKS[key]) || {};
  apply(std, base);
  apply(std, mesh);
  const grain = mesh.grain ?? base.grain;
  if (grain) addGrain(std, grain);
}
