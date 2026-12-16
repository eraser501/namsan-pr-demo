import * as THREE from 'three';

let cached3StepGradient: THREE.DataTexture | null = null;
let cached4StepGradient: THREE.DataTexture | null = null;

/**
 * Crisp 3-step cel-shading DataTexture (NearestFilter) for authentic anime/cartoon light cuts.
 */
export function getToonGradientMap(steps: 3 | 4 = 3): THREE.DataTexture {
  if (steps === 3 && cached3StepGradient) return cached3StepGradient;
  if (steps === 4 && cached4StepGradient) return cached4StepGradient;

  const tones = steps === 3 ? [108, 194, 255] : [86, 152, 212, 255];
  const data = new Uint8Array(tones.length * 4);
  for (let i = 0; i < tones.length; i++) {
    const v = tones[i];
    data[i * 4] = v;
    data[i * 4 + 1] = v;
    data[i * 4 + 2] = v;
    data[i * 4 + 3] = 255;
  }

  const tex = new THREE.DataTexture(data, tones.length, 1, THREE.RGBAFormat);
  tex.minFilter = THREE.NearestFilter;
  tex.magFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.colorSpace = THREE.NoColorSpace;
  tex.needsUpdate = true;

  if (steps === 3) cached3StepGradient = tex;
  else cached4StepGradient = tex;
  return tex;
}

/**
 * Patches any MeshToonMaterial with a warm golden sunlight rim-light (역광 림 라이트)
 * in view-space so characters, bikes, foliage, and stone walls pop with anime depth.
 */
export function applyWarmRimLight(
  material: THREE.MeshToonMaterial,
  options?: {
    rimColor?: string;
    rimStrength?: number;
    rimPower?: number;
  }
): THREE.MeshToonMaterial {
  const rimColor = new THREE.Color(options?.rimColor ?? '#ffdfb0');
  const rimStrength = options?.rimStrength ?? 0.42;
  const rimPower = options?.rimPower ?? 2.6;

  material.onBeforeCompile = (shader) => {
    shader.uniforms.uRimColor = { value: rimColor };
    shader.uniforms.uRimStrength = { value: rimStrength };
    shader.uniforms.uRimPower = { value: rimPower };

    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <common>',
      `#include <common>
      uniform vec3 uRimColor;
      uniform float uRimStrength;
      uniform float uRimPower;`
    );

    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <dithering_fragment>',
      `
      vec3 rimViewDir = normalize(vViewPosition);
      float rimFresnel = 1.0 - max(dot(normalize(normal), rimViewDir), 0.0);
      float rimCut = smoothstep(0.48, 0.72, pow(rimFresnel, uRimPower));
      gl_FragColor.rgb += uRimColor * rimCut * uRimStrength;
      #include <dithering_fragment>
      `
    );
  };

  material.customProgramCacheKey = () =>
    `warm-rim-toon-${rimColor.getHexString()}-${rimStrength.toFixed(2)}-${rimPower.toFixed(2)}`;

  material.needsUpdate = true;
  return material;
}

export function createCelToonMaterial(
  params: THREE.MeshToonMaterialParameters & {
    steps?: 3 | 4;
    rimColor?: string;
    rimStrength?: number;
    rimPower?: number;
  }
): THREE.MeshToonMaterial {
  const { steps = 3, rimColor, rimStrength, rimPower, ...matParams } = params;
  const mat = new THREE.MeshToonMaterial({
    gradientMap: getToonGradientMap(steps),
    ...matParams,
  });
  return applyWarmRimLight(mat, { rimColor, rimStrength, rimPower });
}
