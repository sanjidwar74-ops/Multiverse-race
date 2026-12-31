import * as THREE from 'three';

export interface GerstnerWaveParams {
  dirX: number;
  dirZ: number;
  steepness: number;
  wavelength: number;
  speed: number;
}

/**
 * Shared 4-wave directional Gerstner spectrum used identically on GPU (vertex shader)
 * and CPU (boat/buoy buoyancy & pitch/roll sampling).
 */
export const GERSTNER_WAVES: readonly GerstnerWaveParams[] = [
  { dirX: 0.86, dirZ: 0.51, steepness: 0.19, wavelength: 38.0, speed: 1.05 },
  { dirX: -0.45, dirZ: 0.89, steepness: 0.15, wavelength: 24.0, speed: 1.25 },
  { dirX: 0.31, dirZ: -0.95, steepness: 0.12, wavelength: 15.0, speed: 1.5 },
  { dirX: -0.92, dirZ: -0.39, steepness: 0.09, wavelength: 9.5, speed: 1.85 },
];

export function sampleGerstnerWaveHeight(x: number, z: number, time: number): number {
  let y = 0;
  for (let i = 0; i < GERSTNER_WAVES.length; i++) {
    const w = GERSTNER_WAVES[i];
    const k = (Math.PI * 2) / w.wavelength;
    const c = Math.sqrt(9.8 / k) * w.speed;
    const a = w.steepness / k;
    const f = k * (w.dirX * x + w.dirZ * z - c * time);
    y += a * Math.sin(f);
  }
  return y;
}

export function sampleGerstnerWaveSurface(
  x: number,
  z: number,
  time: number,
  out: { height: number; slopeX: number; slopeZ: number },
): void {
  let y = 0;
  let sx = 0;
  let sz = 0;
  for (let i = 0; i < GERSTNER_WAVES.length; i++) {
    const w = GERSTNER_WAVES[i];
    const k = (Math.PI * 2) / w.wavelength;
    const c = Math.sqrt(9.8 / k) * w.speed;
    const a = w.steepness / k;
    const f = k * (w.dirX * x + w.dirZ * z - c * time);
    const sf = Math.sin(f);
    const cf = Math.cos(f);
    y += a * sf;
    const d = w.steepness * cf;
    sx += w.dirX * d;
    sz += w.dirZ * d;
  }
  out.height = y;
  out.slopeX = sx;
  out.slopeZ = sz;
}

export interface WaterShaderMaps {
  normalMap?: THREE.Texture;
  roughnessMap?: THREE.Texture;
  foamMap?: THREE.Texture;
}

/**
 * Custom GLSL Gerstner Ocean Water Shader featuring:
 * - True 4-wave directional Gerstner trochoidal displacement (world-space locked)
 * - Dual-scroll PBR capillary normal maps & wind-slick roughness variation
 * - Beer-Lambert depth absorption (>= 1.4m submerged roadbed clarity -> deep ocean blue)
 * - Physical Schlick Fresnel sky/sun reflection + optional real-time planar WebGLRenderTarget reflection
 * - Backlit turquoise subsurface scattering through wave crests
 * - Cellular sea-foam lace on sharp wave crests & boat wake
 */
export function createCausticWaterMaterial(maps?: WaterShaderMaps): THREE.ShaderMaterial {
  const dummyTex = new THREE.DataTexture(new Uint8Array([128, 128, 255, 255]), 1, 1);
  dummyTex.needsUpdate = true;
  const dummyWhite = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);
  dummyWhite.needsUpdate = true;

  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uSunDir: { value: new THREE.Vector3(0.4, 0.48, -0.78).normalize() },
      uSunColor: { value: new THREE.Color('#ffe8bc') },
      uDeepColor: { value: new THREE.Color('#04263f') },
      uShallowColor: { value: new THREE.Color('#0b9ab8') },
      uSkyColor: { value: new THREE.Color('#6db4e0') },
      uHorizonColor: { value: new THREE.Color('#9fd5f0') },
      uFogDensity: { value: 0.0022 },
      uWaterDepth: { value: 1.45 },
      uNormalMap: { value: maps?.normalMap ?? dummyTex },
      uRoughnessMap: { value: maps?.roughnessMap ?? dummyWhite },
      uFoamMap: { value: maps?.foamMap ?? dummyWhite },
      uHasMaps: { value: maps?.normalMap ? 1.0 : 0.0 },
      uReflectionMap: { value: dummyTex },
      uHasReflection: { value: 0.0 },
      uBoatPos: { value: new THREE.Vector3() },
      uBoatFwd: { value: new THREE.Vector2(0, -1) },
      uBoatSpeed: { value: 0.0 },
    },
    vertexShader: `
      uniform float uTime;
      varying vec3 vWorldPos;
      varying vec3 vWaveNormal;
      varying float vWaveHeight;
      varying float vCrest;
      varying vec4 vScreenPos;

      vec3 gerstnerWave(vec4 wave, vec3 p, inout vec3 tangent, inout vec3 binormal) {
        float steepness = wave.z;
        float wavelength = wave.w;
        float k = 6.2831853 / wavelength;
        float c = sqrt(9.8 / k) * (length(wave.xy) > 0.0 ? 1.0 : 1.0);
        vec2 d = normalize(wave.xy);
        float speedScale = wavelength > 30.0 ? 1.05 : (wavelength > 20.0 ? 1.25 : (wavelength > 12.0 ? 1.5 : 1.85));
        float f = k * (dot(d, p.xz) - c * speedScale * uTime);
        float a = steepness / k;
        float sf = sin(f);
        float cf = cos(f);

        tangent += vec3(
          -d.x * d.x * (steepness * sf),
          d.x * (steepness * cf),
          -d.x * d.y * (steepness * sf)
        );
        binormal += vec3(
          -d.x * d.y * (steepness * sf),
          d.y * (steepness * cf),
          -d.y * d.y * (steepness * sf)
        );

        return vec3(d.x * (a * cf), a * sf, d.y * (a * cf));
      }

      void main() {
        vec4 worldBase = modelMatrix * vec4(position, 1.0);
        // Smooth radial falloff toward horizon so far edges never clip
        float dist = length(worldBase.xz - cameraPosition.xz);
        float waveAtten = smoothstep(260.0, 75.0, dist);

        vec3 p = worldBase.xyz;
        vec3 tangent = vec3(1.0, 0.0, 0.0);
        vec3 binormal = vec3(0.0, 0.0, 1.0);
        vec3 offset = vec3(0.0);
        offset += gerstnerWave(vec4(0.86, 0.51, 0.19, 38.0), p, tangent, binormal);
        offset += gerstnerWave(vec4(-0.45, 0.89, 0.15, 24.0), p, tangent, binormal);
        offset += gerstnerWave(vec4(0.31, -0.95, 0.12, 15.0), p, tangent, binormal);
        offset += gerstnerWave(vec4(-0.92, -0.39, 0.09, 9.5), p, tangent, binormal);

        vec3 displaced = p + offset * waveAtten;
        vec3 n = normalize(cross(binormal, tangent));
        vWaveNormal = normalize(mix(vec3(0.0, 1.0, 0.0), n, waveAtten));
        vWorldPos = displaced;
        vWaveHeight = offset.y * waveAtten;
        vCrest = clamp((offset.y + 0.55) / 2.25, 0.0, 1.0) * waveAtten;

        vec4 clipPos = projectionMatrix * viewMatrix * vec4(displaced, 1.0);
        vScreenPos = clipPos;
        gl_Position = clipPos;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform vec3 uSunDir;
      uniform vec3 uSunColor;
      uniform vec3 uDeepColor;
      uniform vec3 uShallowColor;
      uniform vec3 uSkyColor;
      uniform vec3 uHorizonColor;
      uniform float uFogDensity;
      uniform float uWaterDepth;
      uniform sampler2D uNormalMap;
      uniform sampler2D uRoughnessMap;
      uniform sampler2D uFoamMap;
      uniform float uHasMaps;
      uniform sampler2D uReflectionMap;
      uniform float uHasReflection;
      uniform vec3 uBoatPos;
      uniform vec2 uBoatFwd;
      uniform float uBoatSpeed;

      varying vec3 vWorldPos;
      varying vec3 vWaveNormal;
      varying float vWaveHeight;
      varying float vCrest;
      varying vec4 vScreenPos;

      float causticPattern(vec2 p, float t) {
        float c = 0.0;
        c += sin(p.x * 1.7 + t * 1.4 + sin(p.y * 1.3 - t));
        c += sin(p.y * 2.1 - t * 1.2 + cos(p.x * 1.5 + t * 0.8));
        c += cos((p.x + p.y) * 1.4 + t * 1.6);
        return pow(clamp(1.0 - abs(c * 0.33), 0.0, 1.0), 3.0);
      }

      void main() {
        vec2 wp = vWorldPos.xz;
        vec3 n = normalize(vWaveNormal);
        float rough = 0.14;

        // Dual-layer scrolling PBR capillary normal maps & wind-slick roughness variation
        if (uHasMaps > 0.5) {
          vec2 uvA = wp * 0.042 + vec2(uTime * 0.032, uTime * 0.018);
          vec2 uvB = wp * 0.095 + vec2(-uTime * 0.046, uTime * 0.029);
          vec3 nA = texture2D(uNormalMap, uvA).rgb * 2.0 - 1.0;
          vec3 nB = texture2D(uNormalMap, uvB).rgb * 2.0 - 1.0;
          vec2 micro = (nA.xy * 0.65 + nB.xy * 0.5) * 0.38;
          n = normalize(vec3(n.x + micro.x, n.y, n.z + micro.y));
          rough = mix(0.05, 0.34, texture2D(uRoughnessMap, uvA * 0.7).r);
        }

        vec3 viewDir = normalize(cameraPosition - vWorldPos);
        vec3 sunDir = normalize(uSunDir);

        // Beer-Lambert optical absorption (shows >= 1.4m deep turquoise channel over submerged track)
        float distFromBoat = length(wp - uBoatPos.xz);
        float localDepth = uWaterDepth + smoothstep(14.0, 95.0, distFromBoat) * 5.8 + max(0.0, vWaveHeight * 0.85);
        float transmit = exp(-localDepth * 0.28);

        // Dual caustics projected onto the submerged seabed/track floor
        vec2 caustUv = (wp - n.xz * localDepth * 0.55) * 0.14;
        float caust = causticPattern(caustUv, uTime) * 0.68 + causticPattern(caustUv * 1.85 + 3.7, -uTime * 1.15) * 0.42;

        // Water body color: bright cyan-emerald shallow -> rich sapphire deep
        vec3 bodyColor = mix(uDeepColor, uShallowColor, clamp(transmit * 0.92 + 0.14, 0.0, 1.0));
        bodyColor += vec3(0.28, 0.92, 1.0) * caust * transmit * 0.68;

        // Subsurface scattering glow when backlit waves rise toward the sun
        float sssPower = pow(clamp(dot(viewDir, -sunDir + n * 0.45), 0.0, 1.0), 3.6);
        bodyColor += mix(uShallowColor, vec3(0.22, 0.96, 0.92), 0.6) * sssPower * (0.28 + vCrest * 0.95);

        // Physical Schlick Fresnel (F0 = 0.02 for water)
        float ndv = max(dot(viewDir, n), 0.0);
        float fresnel = 0.02 + 0.98 * pow(1.0 - ndv, 4.2);

        // Sky dome reflection (horizon -> zenith + sun halo)
        vec3 refl = reflect(-viewDir, n);
        float reflH = clamp(refl.y, 0.0, 1.0);
        vec3 skyRefl = mix(uHorizonColor, uSkyColor, smoothstep(0.0, 0.42, reflH));
        float sunReflAmt = max(dot(refl, sunDir), 0.0);
        skyRefl += uSunColor * pow(sunReflAmt, 12.0) * 0.45;

        // Optional real-time planar mirror WebGLRenderTarget reflection blended over sky reflection
        vec3 finalRefl = skyRefl;
        if (uHasReflection > 0.5) {
          vec2 screenUv = (vScreenPos.xy / max(0.0001, vScreenPos.w)) * 0.5 + 0.5;
          vec2 reflUv = vec2(screenUv.x, 1.0 - screenUv.y) + n.xz * 0.045;
          reflUv = clamp(reflUv, 0.004, 0.996);
          vec3 planarCol = texture2D(uReflectionMap, reflUv).rgb;
          finalRefl = mix(skyRefl, planarCol, 0.68);
        }

        vec3 col = mix(bodyColor, finalRefl, clamp(fresnel * 0.92 + 0.06, 0.0, 0.96));

        // Dual-exponent GGX-style solar glint streak (crisp sun sparkles modulated by PBR roughness)
        float specTight = pow(sunReflAmt, mix(240.0, 72.0, rough));
        float specBroad = pow(sunReflAmt, mix(48.0, 18.0, rough));
        col += uSunColor * (specTight * 2.4 + specBroad * 0.42);

        // Cellular sea-foam lace on sharp Gerstner wave crests
        float foamTex = uHasMaps > 0.5
          ? texture2D(uFoamMap, wp * 0.085 + vec2(uTime * 0.05, -uTime * 0.03)).r
          : 0.7;
        float crestFoam = smoothstep(0.56, 0.92, vCrest + foamTex * 0.36);

        // V-shaped hydro-boat Kelvin wake foam behind player pontoons!
        vec2 rel = wp - uBoatPos.xz;
        float along = -dot(rel, uBoatFwd);
        vec2 boatRight = vec2(-uBoatFwd.y, uBoatFwd.x);
        float across = abs(dot(rel, boatRight));
        float wakeLine = exp(-pow((across - (1.4 + along * 0.24)) * 0.9, 2.0));
        float wakeFade = smoothstep(-0.5, 2.0, along) * smoothstep(26.0, 3.0, along) * clamp(uBoatSpeed / 18.0, 0.0, 1.0);
        float wakeFoam = wakeLine * wakeFade * (0.55 + foamTex * 0.65);

        float totalFoam = clamp(crestFoam * 0.62 + wakeFoam * 0.85, 0.0, 1.0);
        col = mix(col, mix(vec3(0.84, 0.96, 1.0), uSunColor, 0.2), totalFoam);

        // Smooth distance fog fade into horizon sky color
        float camDist = length(cameraPosition - vWorldPos);
        float fogAmt = 1.0 - exp(-pow(camDist * uFogDensity, 2.0));
        col = mix(col, uHorizonColor, clamp(fogAmt * 0.92, 0.0, 1.0));

        // Semi-transparent over submerged shallow roadbed so depth >= 1.4m is visibly clear!
        float alpha = mix(0.76, 0.97, clamp((1.0 - transmit) * 0.75 + fresnel * 0.65 + totalFoam * 0.55, 0.0, 1.0));
        gl_FragColor = vec4(col, alpha);
      }
    `,
    transparent: true,
    side: THREE.DoubleSide,
  });
}

/**
 * Colossal Tsunami Flood Wall Shader — swirling Gerstner curl, backlit SSS turquoise,
 * cellular sea-foam crest lip, and atmospheric sun glints!
 */
export function createTsunamiWallMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uSunDir: { value: new THREE.Vector3(0.35, 0.35, -0.86).normalize() },
      uSunColor: { value: new THREE.Color('#ffdca3') },
    },
    vertexShader: `
      uniform float uTime;
      varying vec2 vUv;
      varying vec3 vWorldPos;
      varying vec3 vNormal;
      void main() {
        vUv = uv;
        vec3 pos = position;
        float curl = pow(uv.y, 1.85) * 16.5;
        float swell = sin(pos.x * 0.11 + uTime * 3.6) * 2.6 + cos(pos.x * 0.21 - uTime * 4.4) * 1.1;
        pos.z += curl + swell * (0.4 + 0.6 * uv.y);
        pos.y += sin(pos.x * 0.24 - uTime * 4.9) * 1.4 * uv.y;
        vec3 n = normalize(vec3(-cos(pos.x * 0.11 + uTime * 3.6) * 0.25, 0.45 + uv.y * 0.55, 1.0));
        vNormal = normalize(mat3(modelMatrix) * n);
        vec4 wp = modelMatrix * vec4(pos, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform vec3 uSunDir;
      uniform vec3 uSunColor;
      varying vec2 vUv;
      varying vec3 vWorldPos;
      varying vec3 vNormal;
      void main() {
        float bands = sin(vUv.x * 28.0 + uTime * 4.8 + vUv.y * 9.0) * 0.5 + 0.5;
        float streak = sin(vUv.y * 22.0 - uTime * 8.2 + sin(vUv.x * 14.0)) * 0.5 + 0.5;
        vec3 deep = vec3(0.02, 0.16, 0.31);
        vec3 mid = vec3(0.07, 0.46, 0.68);
        vec3 sss = vec3(0.18, 0.88, 0.86);

        vec3 n = normalize(vNormal);
        vec3 vDir = normalize(cameraPosition - vWorldPos);
        float fres = pow(1.0 - max(dot(vDir, n), 0.0), 3.0);
        float sunWrap = max(dot(n, normalize(uSunDir)) * 0.5 + 0.5, 0.0);

        vec3 col = mix(deep, mid, bands * 0.5 + streak * 0.4);
        col += sss * pow(vUv.y, 1.6) * sunWrap * 0.62;
        col += uSunColor * fres * 0.35;

        float foam = smoothstep(0.62, 0.96, vUv.y + bands * 0.15 + streak * 0.08);
        col = mix(col, mix(vec3(0.92, 0.98, 1.0), uSunColor, 0.15), foam * 0.95);
        gl_FragColor = vec4(col, 0.95);
      }
    `,
    transparent: true,
    side: THREE.DoubleSide,
  });
}

/**
 * Combined Single-Pass Volumetric Sun Shafts (crepuscular god-rays) +
 * Cinematic Color Grading Shader for Flood & Boat Levels.
 */
export function createVolumetricGradeShader() {
  return {
    uniforms: {
      tDiffuse: { value: null as THREE.Texture | null },
      uTime: { value: 0 },
      uSunScreenPos: { value: new THREE.Vector2(0.5, 0.72) },
      uSunColor: { value: new THREE.Color('#ffe0ad') },
      uSunRayIntensity: { value: 0.0 },
      uGradeBlend: { value: 0.0 },
      uIsBoatMode: { value: 0.0 },
    },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform sampler2D tDiffuse;
      uniform float uTime;
      uniform vec2 uSunScreenPos;
      uniform vec3 uSunColor;
      uniform float uSunRayIntensity;
      uniform float uGradeBlend;
      uniform float uIsBoatMode;
      varying vec2 vUv;

      void main() {
        vec4 base = texture2D(tDiffuse, vUv);
        vec3 col = base.rgb;

        // Fast 10-tap radial crepuscular volumetric sun shafts
        if (uSunRayIntensity > 0.005) {
          vec2 delta = (uSunScreenPos - vUv) * (1.0 / 10.0) * 0.88;
          vec2 coord = vUv;
          float illum = 0.0;
          float decay = 1.0;
          for (int i = 0; i < 10; i++) {
            coord += delta;
            vec3 s = texture2D(tDiffuse, clamp(coord, 0.002, 0.998)).rgb;
            float l = dot(s, vec3(0.2126, 0.7152, 0.0722));
            illum += smoothstep(0.58, 1.15, l) * decay;
            decay *= 0.88;
          }
          float rayDist = length(vUv - uSunScreenPos);
          float falloff = smoothstep(1.25, 0.05, rayDist);
          float shimmer = 0.92 + 0.08 * sin(atan(vUv.y - uSunScreenPos.y, vUv.x - uSunScreenPos.x) * 14.0 + uTime * 0.6);
          col += uSunColor * illum * 0.085 * uSunRayIntensity * falloff * shimmer;
        }

        // Cinematic lift / gamma / gain color grading for Flood & Boat levels
        if (uGradeBlend > 0.005) {
          float lum = dot(col, vec3(0.2126, 0.7152, 0.0722));
          // Flood grade: storm teal-cyan shadows, warm amber backlit sun highlights
          vec3 floodShadow = vec3(0.84, 0.98, 1.08);
          vec3 floodHighlight = vec3(1.10, 1.00, 0.88);
          // Boat grade: deep sapphire shadows, crisp emerald-aqua midtones, golden sunlit highlights
          vec3 boatShadow = vec3(0.82, 0.95, 1.12);
          vec3 boatHighlight = vec3(1.06, 1.05, 0.96);

          vec3 shadowTint = mix(floodShadow, boatShadow, uIsBoatMode);
          vec3 highlightTint = mix(floodHighlight, boatHighlight, uIsBoatMode);
          vec3 graded = col * mix(shadowTint, highlightTint, smoothstep(0.18, 0.82, lum));

          // S-curve contrast & saturation polish
          graded = mix(vec3(dot(graded, vec3(0.2126, 0.7152, 0.0722))), graded, mix(1.06, 1.18, uIsBoatMode));
          graded = clamp((graded - 0.5) * mix(1.09, 1.07, uIsBoatMode) + 0.5, 0.0, 1.4);

          // Subtle cinematic edge vignette
          float vig = smoothstep(0.95, 0.34, length(vUv - 0.5));
          graded *= mix(0.84, 1.0, vig);

          col = mix(col, graded, uGradeBlend);
        }

        gl_FragColor = vec4(col, base.a);
      }
    `,
  };
}

/**
 * Adds crisp Fresnel Rim Light & subtle Subsurface Scattering feel to MeshPhysicalMaterial / MeshStandardMaterial
 */
export function applyFresnelRim(
  material: THREE.MeshStandardMaterial | THREE.MeshPhysicalMaterial,
  rimColorHex: string,
  power = 3.0,
  intensity = 0.65,
) {
  const rimCol = new THREE.Color(rimColorHex);
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uRimColor = { value: rimCol };
    shader.uniforms.uRimPower = { value: power };
    shader.uniforms.uRimIntensity = { value: intensity };
    shader.fragmentShader =
      `uniform vec3 uRimColor;\nuniform float uRimPower;\nuniform float uRimIntensity;\n` +
      shader.fragmentShader.replace(
        '#include <dithering_fragment>',
        `
        vec3 vDir = normalize(vViewPosition);
        float fres = pow(1.0 - max(dot(vDir, normalize(normal)), 0.0), uRimPower);
        gl_FragColor.rgb += uRimColor * fres * uRimIntensity;
        #include <dithering_fragment>
        `,
      );
  };
  material.customProgramCacheKey = () => `fresnel_${rimColorHex}_${power}_${intensity}`;
}

/**
 * GTA VI-Inspired Procedural Atmospheric Sky Dome Shader:
 * Smooth Rayleigh-style zenith/horizon gradient, glowing sun disc & Mie scattering halo,
 * drifting volumetric cirrus cloud bands, and upper-hemisphere stars for night/space!
 */
export function createAtmosphereSkyDomeMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uTopColor: { value: new THREE.Color('#0c1f3f') },
      uMidColor: { value: new THREE.Color('#285185') },
      uHorizonColor: { value: new THREE.Color('#f5b076') },
      uSunDir: { value: new THREE.Vector3(0.35, 0.22, -0.91).normalize() },
      uSunColor: { value: new THREE.Color('#ffe2b0') },
      uCloudOpacity: { value: 0.36 },
      uStarOpacity: { value: 0.0 },
    },
    vertexShader: `
      varying vec3 vDir;
      void main() {
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        vDir = normalize(position);
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform vec3 uTopColor;
      uniform vec3 uMidColor;
      uniform vec3 uHorizonColor;
      uniform vec3 uSunDir;
      uniform vec3 uSunColor;
      uniform float uCloudOpacity;
      uniform float uStarOpacity;
      varying vec3 vDir;

      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
      }

      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash(i + vec2(0.0, 0.0)), hash(i + vec2(1.0, 0.0)), u.x),
          mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
          u.y
        );
      }

      float fbm(vec2 p) {
        float v = 0.0;
        float a = 0.5;
        for (int i = 0; i < 4; i++) {
          v += a * noise(p);
          p *= 2.06;
          a *= 0.5;
        }
        return v;
      }

      void main() {
        vec3 d = normalize(vDir);
        float h = clamp(d.y, 0.0, 1.0);

        // Smooth 3-stop atmospheric scattering gradient
        vec3 col = mix(uHorizonColor, uMidColor, smoothstep(0.0, 0.28, h));
        col = mix(col, uTopColor, smoothstep(0.22, 0.85, h));

        // Mie horizon sun scatter & crisp sun disc
        float sunAmt = max(dot(d, normalize(uSunDir)), 0.0);
        col += uSunColor * pow(sunAmt, 10.0) * 0.48;
        col += uSunColor * pow(sunAmt, 128.0) * 1.15;
        float sunDisc = smoothstep(0.9985, 0.9994, sunAmt);
        col += uSunColor * sunDisc * 2.2;

        // Soft drifting volumetric cirrus clouds above horizon
        if (d.y > 0.03 && uCloudOpacity > 0.01) {
          vec2 uv = d.xz / (d.y + 0.16) * 1.65 + vec2(uTime * 0.009, uTime * 0.004);
          float cl = fbm(uv);
          float mask = smoothstep(0.46, 0.82, cl) * smoothstep(0.03, 0.22, d.y) * smoothstep(0.98, 0.55, d.y);
          vec3 cloudCol = mix(uMidColor * 1.15, uSunColor, 0.35 + pow(sunAmt, 4.0) * 0.55);
          col = mix(col, cloudCol, mask * uCloudOpacity);
        }

        // Crisp twinkling starfield for night, arctic aurora & deep space
        if (uStarOpacity > 0.01 && d.y > 0.02) {
          vec2 sp = floor(d.xz / (d.y + 0.35) * 190.0);
          float st = hash(sp);
          if (st > 0.9945) {
            float twinkle = 0.65 + 0.35 * sin(uTime * 3.0 + st * 900.0);
            col += vec3(0.85, 0.93, 1.0) * twinkle * uStarOpacity * smoothstep(0.02, 0.25, d.y);
          }
        }

        // Subtle warm horizon ground bounce below y=0
        if (d.y < 0.0) {
          col = mix(uHorizonColor * 0.65, uTopColor * 0.25, smoothstep(0.0, -0.35, d.y));
        }

        gl_FragColor = vec4(col, 1.0);
      }
    `,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
  });
}
