import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { createRealisticHumanoid, type HumanSkeletonRig } from './humanoid';
import { applyFresnelRim } from './shaders';
import type { TextureLibrary } from './textures';
import type { RacerConfig } from './types';

export interface WheelAssembly {
  steerPivot: THREE.Group;
  spinPivot: THREE.Group;
  isFront: boolean;
  baseY: number;
  baseX: number;
}

export interface CarRig {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  wheels: WheelAssembly[];
  steeringWheel: THREE.Group;
  cockpitWheel: THREE.Group;
  driverRig: HumanSkeletonRig;
  boostFlames: THREE.Mesh[];
  firePlumes: THREE.Sprite[];
  gunMuzzleLeft: THREE.Object3D;
  gunMuzzleRight: THREE.Object3D;
  powerAura: THREE.Mesh;
  shieldDome: THREE.Mesh;
  brakeLights: THREE.MeshStandardMaterial;
  headlightGlow: THREE.MeshStandardMaterial;
  headlightBeamMat: THREE.MeshBasicMaterial;
  setHeadlightState: (ambientOpacity: number, flashBoost: number, time: number, hullPct: number) => void;
  // Animated Transformation Parts
  leftJetWing: THREE.Group;
  rightJetWing: THREE.Group;
  tailFin: THREE.Mesh;
  hoverRings: THREE.Mesh[];
  leftPontoon: THREE.Group;
  rightPontoon: THREE.Group;
  // Sketchfab / Custom .GLB Model Support
  attachCustomGlb: (modelScene: THREE.Group, flip180: boolean, applyHeroPaint?: boolean) => void;
  setCustomGlbFlip: (flip180: boolean) => void;
  clearCustomGlb: () => void;
  setCockpitView: (active: boolean) => void;
  applyTransform: (flyBlend: number, waterBlend: number, time: number) => void;
  applyDamage: (hullPct: number, time: number) => void;
}

export type ArenaFighterRig = HumanSkeletonRig;

export const WHEEL_RADIUS = 0.41;

const dracoLoader = new DRACOLoader();
dracoLoader.setDecoderPath('/draco/');

const sharedGltfLoader = new GLTFLoader();
sharedGltfLoader.setDRACOLoader(dracoLoader);
sharedGltfLoader.setMeshoptDecoder(MeshoptDecoder);



/**
 * Loads a Sketchfab / custom .glb or .gltf model from a direct CORS URL.
 */
export function loadCustomGlbModel(
  sourceUrl: string,
  onProgress?: (loaded: number, total: number) => void,
): Promise<THREE.Group> {
  return new Promise((resolve, reject) => {
    sharedGltfLoader.load(
      sourceUrl,
      (gltf) => {
        if (!gltf?.scene) {
          reject(new Error('No 3D scene found in model file.'));
          return;
        }
        resolve(gltf.scene);
      },
      onProgress
        ? (evt) => {
            onProgress(evt.loaded, evt.total || 0);
          }
        : undefined,
      (err) => {
        reject(err instanceof Error ? err : new Error('Failed to load GLB/GLTF model.'));
      },
    );
  });
}

/**
 * Parses a local Sketchfab .glb/.gltf file directly from ArrayBuffer
 * (avoids blob URL / iframe CSP / CORS issues on every browser).
 */
export function parseCustomGlbBuffer(buffer: ArrayBuffer): Promise<THREE.Group> {
  return new Promise((resolve, reject) => {
    sharedGltfLoader.parse(
      buffer,
      '',
      (gltf) => {
        if (!gltf?.scene) {
          reject(new Error('No 3D scene found in model file.'));
          return;
        }
        resolve(gltf.scene);
      },
      (err) => {
        reject(err instanceof Error ? err : new Error('Failed to parse GLB/GLTF model.'));
      },
    );
  });
}

export function createSupercarWithDriver(config: RacerConfig, textures: TextureLibrary): CarRig {
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  // Container for Aventador SVJ / custom .GLB model
  const customModelHolder = new THREE.Group();
  customModelHolder.visible = false;
  bodyGroup.add(customModelHolder);

  // Rich metallic automotive clearcoat paint (McLaren MSO lacquer look)
  const primaryPaint = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(config.primaryColor),
    metalness: 0.72,
    roughness: 0.16,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
    reflectivity: 1.0,
    envMapIntensity: 1.35,
  });
  applyFresnelRim(primaryPaint, config.accentColor, 3.4, 0.32);

  const secondaryPaint = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(config.secondaryColor),
    metalness: 0.65,
    roughness: 0.2,
    clearcoat: 0.96,
    clearcoatRoughness: 0.06,
    envMapIntensity: 1.25,
  });

  const carbonMat = new THREE.MeshPhysicalMaterial({
    color: '#11141c',
    roughness: 0.28,
    metalness: 0.52,
    clearcoat: 0.7,
    clearcoatRoughness: 0.16,
  });

  const titaniumMat = new THREE.MeshStandardMaterial({
    color: '#7f8ea6',
    roughness: 0.22,
    metalness: 0.94,
  });

  const chromeMat = new THREE.MeshStandardMaterial({
    color: config.rimColor,
    roughness: 0.1,
    metalness: 0.96,
  });

  const accentMat = new THREE.MeshStandardMaterial({
    color: config.accentColor,
    emissive: new THREE.Color(config.accentColor),
    emissiveIntensity: 0.22,
    roughness: 0.2,
    metalness: 0.68,
  });

  const headlightGlow = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    emissive: new THREE.Color('#eef7ff'),
    emissiveIntensity: 1.35,
    roughness: 0.06,
  });

  const brakeLights = new THREE.MeshStandardMaterial({
    color: '#ff1f30',
    emissive: new THREE.Color('#ff182a'),
    emissiveIntensity: 1.1,
    roughness: 0.1,
  });

  const glassMat = new THREE.MeshPhysicalMaterial({
    color: '#0e1726',
    metalness: 0.08,
    roughness: 0.04,
    clearcoat: 1.0,
    clearcoatRoughness: 0.02,
    transparent: true,
    opacity: 0.52,
    depthWrite: false,
    envMapIntensity: 1.5,
  });

  // Ground contact shadow plane (shared by Aventador SVJ & custom GLB cars)
  const shadowPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(3.35, 6.1),
    new THREE.MeshBasicMaterial({
      map: textures.contactShadow,
      transparent: true,
      opacity: 0.78,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    }),
  );
  shadowPlane.rotation.x = -Math.PI / 2;
  shadowPlane.position.y = 0.025;
  root.add(shadowPlane);

  // Compatibility material reference (actual headlight projection uses real per-pixel SpotLights in engine.ts)
  const headlightBeamMat = new THREE.MeshBasicMaterial({
    color: '#dff2ff',
    transparent: true,
    opacity: 0.055,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    fog: false,
    side: THREE.DoubleSide,
  });

  // Afterburner Flames
  const boostFlames: THREE.Mesh[] = [];
  for (const side of [-0.18, 0.18]) {
    const flame = new THREE.Mesh(
      new THREE.ConeGeometry(0.12, 1.45, 14),
      new THREE.MeshBasicMaterial({
        color: new THREE.Color(config.powerColor),
        transparent: true,
        opacity: 0.92,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    flame.rotation.x = Math.PI / 2;
    flame.position.set(side, 0.6, 3.12);
    flame.scale.set(0.01, 0.01, 0.01);
    bodyGroup.add(flame);
    boostFlames.push(flame);
  }

  // Twin Hood Plasma Gun Muzzle Markers
  const gunMuzzleLeft = new THREE.Object3D();
  const gunMuzzleRight = new THREE.Object3D();
  for (const side of [-1, 1]) {
    const muzzle = side === -1 ? gunMuzzleLeft : gunMuzzleRight;
    muzzle.position.set(side * 0.86, 0.69, -2.14);
    bodyGroup.add(muzzle);
  }

  // Compatibility steering wheel & driver rig references (GLB model provides its own exterior shell)
  const steeringWheel = new THREE.Group();
  const driverRig = createRealisticHumanoid(config, textures, { upperBodyOnly: true });

  const tireMat = new THREE.MeshStandardMaterial({ color: '#14171d', roughness: 0.88, metalness: 0.08 });
  const caliperMat = new THREE.MeshPhysicalMaterial({
    color: config.accentColor,
    roughness: 0.22,
    metalness: 0.52,
    clearcoat: 0.9,
  });

  const wheelCoords: { x: number; z: number; front: boolean }[] = [
    { x: -1.03, z: -1.39, front: true },
    { x: 1.03, z: -1.39, front: true },
    { x: -1.06, z: 1.39, front: false },
    { x: 1.06, z: 1.39, front: false },
  ];
  const wheels: WheelAssembly[] = [];

  // 5. Transformable Flying Car Jet-Wings & Hover Thrusters
  const makeWing = (side: -1 | 1) => {
    const g = new THREE.Group();
    g.position.set(side * 1.05, 0.66, 0.35);
    const blade = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.09, 1.05), secondaryPaint);
    blade.position.set(side * 1.3, 0, 0.18);
    blade.rotation.y = side * -0.22;
    const tip = new THREE.Mesh(
      new THREE.BoxGeometry(0.45, 0.1, 0.65),
      new THREE.MeshBasicMaterial({ color: '#38e8ff' }),
    );
    tip.position.set(side * 2.65, 0.05, 0.42);
    g.add(blade, tip);
    g.scale.set(0.01, 0.01, 0.01);
    bodyGroup.add(g);
    return g;
  };
  const leftJetWing = makeWing(-1);
  const rightJetWing = makeWing(1);

  const tailFin = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.15, 0.95), secondaryPaint);
  tailFin.position.set(0, 1.48, 2.05);
  tailFin.rotation.x = -0.35;
  tailFin.scale.set(0.01, 0.01, 0.01);
  bodyGroup.add(tailFin);

  const hoverRings: THREE.Mesh[] = [];
  for (const wc of wheelCoords) {
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(0.46, 0.06, 12, 24),
      new THREE.MeshBasicMaterial({
        color: '#38e8ff',
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    ring.rotation.x = Math.PI / 2;
    ring.position.set(wc.x, 0.28, wc.z);
    bodyGroup.add(ring);
    hoverRings.push(ring);
  }

  // 6. Transformable Hydro-Boat Pontoons for Water Level
  const makePontoon = (side: -1 | 1) => {
    const g = new THREE.Group();
    g.position.set(side * 1.32, 0.26, 0);
    const hull = new THREE.Mesh(
      new THREE.CylinderGeometry(0.28, 0.34, 4.9, 14),
      new THREE.MeshPhysicalMaterial({ color: '#0ea5e9', metalness: 0.35, roughness: 0.22, clearcoat: 1.0 }),
    );
    hull.rotation.x = Math.PI / 2;
    const prow = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.9, 14), chromeMat);
    prow.rotation.x = -Math.PI / 2;
    prow.position.z = -2.85;
    const glowStrip = new THREE.Mesh(
      new THREE.BoxGeometry(0.1, 0.08, 4.4),
      new THREE.MeshBasicMaterial({ color: '#67e8f9' }),
    );
    glowStrip.position.set(side * 0.28, 0.12, 0);
    g.add(hull, prow, glowStrip);
    g.scale.set(0.01, 0.01, 0.01);
    bodyGroup.add(g);
    return g;
  };
  const leftPontoon = makePontoon(-1);
  const rightPontoon = makePontoon(1);

  // Damage Flames + Dark Smoke Plumes
  const firePlumes: THREE.Sprite[] = [];
  const smokePlumes: THREE.Sprite[] = [];
  for (let i = 0; i < 4; i++) {
    const sp = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: textures.fireSprite,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    sp.position.set(i % 2 === 0 ? -0.45 : 0.45, 1.05, i < 2 ? -1.1 : 1.35);
    sp.scale.set(1.6, 1.8, 1);
    bodyGroup.add(sp);
    firePlumes.push(sp);

    const sm = new THREE.Sprite(
      new THREE.SpriteMaterial({
        color: '#202226',
        map: textures.fogPuff,
        transparent: true,
        opacity: 0,
        depthWrite: false,
      }),
    );
    sm.position.set(i % 2 === 0 ? -0.35 : 0.35, 1.55, i < 2 ? -1.2 : 1.2);
    sm.scale.set(1.8, 1.8, 1);
    bodyGroup.add(sm);
    smokePlumes.push(sm);
  }

  // ==============================================================
  // 7. DEDICATED FIRST-PERSON COCKPIT INTERIOR (Steering + Glass)
  // ==============================================================
  const cockpitRig = new THREE.Group();
  cockpitRig.visible = false;
  bodyGroup.add(cockpitRig);

  const alcantaraMat = new THREE.MeshStandardMaterial({
    color: '#171920',
    roughness: 0.9,
    metalness: 0.08,
  });

  // Visible sculpted front hood & twin fender crests through lower windshield
  const cockpitHood = new THREE.Mesh(new THREE.BoxGeometry(1.78, 0.08, 1.55), primaryPaint);
  cockpitHood.position.set(0, 0.62, -1.6);
  cockpitHood.rotation.x = 0.08;
  cockpitRig.add(cockpitHood);
  for (const side of [-1, 1]) {
    const crest = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.14, 1.48), primaryPaint);
    crest.position.set(side * 0.86, 0.67, -1.55);
    crest.rotation.x = 0.07;
    crest.rotation.z = side * -0.14;
    cockpitRig.add(crest);
  }

  // Sculpted Alcantara/carbon dashboard & instrument binnacle
  const cDash = new THREE.Mesh(new THREE.BoxGeometry(2.08, 0.24, 0.54), alcantaraMat);
  cDash.position.set(0, 0.74, -0.62);
  cockpitRig.add(cDash);
  const cDashTrim = new THREE.Mesh(new THREE.BoxGeometry(2.06, 0.025, 0.06), accentMat);
  cDashTrim.position.set(0, 0.84, -0.36);
  cockpitRig.add(cDashTrim);
  const cBinnacle = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.11, 0.24), carbonMat);
  cBinnacle.position.set(0, 0.89, -0.5);
  cockpitRig.add(cBinnacle);
  const cDashScreen = new THREE.Mesh(
    new THREE.PlaneGeometry(0.46, 0.14),
    new THREE.MeshBasicMaterial({ map: textures.dashGauge }),
  );
  cDashScreen.position.set(0, 0.84, -0.4);
  cDashScreen.rotation.x = -0.2;
  cockpitRig.add(cDashScreen);

  // Rotating flat-bottom Lamborghini SVJ steering wheel with paddle shifters & 12-o'clock marker
  const cockpitWheel = new THREE.Group();
  cockpitWheel.position.set(0, 0.8, -0.24);
  cockpitWheel.rotation.x = -0.26;
  cockpitRig.add(cockpitWheel);

  const cRim = new THREE.Mesh(new THREE.TorusGeometry(0.165, 0.02, 14, 36), alcantaraMat);
  cockpitWheel.add(cRim);
  const cTopMarker = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.044, 0.046), accentMat);
  cTopMarker.position.set(0, 0.165, 0);
  cockpitWheel.add(cTopMarker);
  const cSpokeH = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.036, 0.024), carbonMat);
  cSpokeH.position.set(0, -0.015, 0);
  cockpitWheel.add(cSpokeH);
  const cSpokeV = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.15, 0.024), carbonMat);
  cSpokeV.position.set(0, -0.08, 0);
  cockpitWheel.add(cSpokeV);
  const cHub = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.058, 0.04, 16), carbonMat);
  cHub.rotation.x = Math.PI / 2;
  cockpitWheel.add(cHub);
  const cCrest = new THREE.Mesh(new THREE.CircleGeometry(0.022, 12), accentMat);
  cCrest.position.z = 0.022;
  cockpitWheel.add(cCrest);
  for (const side of [-1, 1]) {
    const paddle = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.12, 0.012), titaniumMat);
    paddle.position.set(side * 0.115, 0.02, -0.032);
    paddle.rotation.z = side * -0.14;
    cockpitWheel.add(paddle);
  }

  // Side door sills & carbon inner trim panels
  for (const side of [-1, 1]) {
    const sill = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.34, 1.4), alcantaraMat);
    sill.position.set(side * 0.96, 0.68, -0.12);
    cockpitRig.add(sill);

    // Tapered carbon A-pillars framing the front windshield glass
    const aPillar = new THREE.Mesh(new THREE.BoxGeometry(0.072, 0.88, 0.095), carbonMat);
    aPillar.position.set(side * 0.88, 1.07, -0.62);
    aPillar.rotation.x = 0.82;
    aPillar.rotation.z = side * 0.22;
    cockpitRig.add(aPillar);
  }

  // Roof brow header + rear-view mirror
  const roofBrow = new THREE.Mesh(new THREE.BoxGeometry(1.78, 0.085, 0.28), alcantaraMat);
  roofBrow.position.set(0, 1.37, -0.34);
  cockpitRig.add(roofBrow);

  const rvmStem = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.075, 0.02), carbonMat);
  rvmStem.position.set(0, 1.31, -0.4);
  cockpitRig.add(rvmStem);
  const rvmBody = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.068, 0.032), carbonMat);
  rvmBody.position.set(0, 1.27, -0.41);
  cockpitRig.add(rvmBody);
  const rvmGlass = new THREE.Mesh(
    new THREE.PlaneGeometry(0.21, 0.05),
    new THREE.MeshStandardMaterial({ color: '#3b4f69', metalness: 0.95, roughness: 0.08 }),
  );
  rvmGlass.position.set(0, 1.27, -0.392);
  cockpitRig.add(rvmGlass);

  // Subtle curved translucent front windshield glass + dark top sun-strip visor
  const windshieldGlassMat = new THREE.MeshPhysicalMaterial({
    color: '#c8e4ff',
    transparent: true,
    opacity: 0.14,
    roughness: 0.05,
    metalness: 0.08,
    clearcoat: 1.0,
    clearcoatRoughness: 0.03,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const cWindshield = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 0.82), windshieldGlassMat);
  cWindshield.position.set(0, 1.07, -0.62);
  cWindshield.rotation.x = 0.75;
  cWindshield.renderOrder = 4;
  cockpitRig.add(cWindshield);

  const sunStrip = new THREE.Mesh(
    new THREE.PlaneGeometry(1.74, 0.12),
    new THREE.MeshBasicMaterial({ color: '#05080f', transparent: true, opacity: 0.5, depthWrite: false, side: THREE.DoubleSide }),
  );
  sunStrip.position.set(0, 1.32, -0.39);
  sunStrip.rotation.x = 0.75;
  sunStrip.renderOrder = 5;
  cockpitRig.add(sunStrip);

  const setCockpitView = (active: boolean) => {
    cockpitRig.visible = active;
    customModelHolder.visible = !active && customActive;
  };

  let customActive = false;
  let customBaseRotY = 0;
  let customHeadlightMats: THREE.MeshStandardMaterial[] = [];

  const setCustomGlbFlip = (flip180: boolean) => {
    if (!customActive) return;
    customModelHolder.rotation.y = customBaseRotY + (flip180 ? Math.PI : 0);
  };

  const attachCustomGlb = (modelScene: THREE.Group, flip180: boolean, applyHeroPaint = false) => {
    customModelHolder.clear();
    customHeadlightMats = [];
    const cloned = modelScene.clone(true);

    cloned.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const m = obj as THREE.Mesh;
        const nameLower = (m.name || '').toLowerCase();
        const isMinorPart =
          nameLower.includes('interior') ||
          nameLower.includes('seat') ||
          nameLower.includes('dash') ||
          nameLower.includes('cockpit') ||
          nameLower.includes('bottom') ||
          nameLower.includes('engine') ||
          nameLower.includes('screw') ||
          nameLower.includes('stitch');
        m.castShadow = !isMinorPart;
        m.receiveShadow = true;
        m.frustumCulled = true;
        if (m.geometry && !m.geometry.boundingSphere) {
          m.geometry.computeBoundingSphere();
        }
        // Apply high anisotropic filtering to every map on custom/GLB cars for 4K grazing-angle crispness
        const anisoMats = Array.isArray(m.material) ? m.material : [m.material];
        for (const rawMat of anisoMats) {
          const mat = rawMat as THREE.MeshStandardMaterial;
          if (!mat) continue;
          const texList = [mat.map, mat.normalMap, mat.roughnessMap, mat.metalnessMap, mat.emissiveMap, mat.aoMap];
          for (const tex of texList) {
            if (tex && tex.anisotropy < 16) {
              tex.anisotropy = 16;
              tex.needsUpdate = true;
            }
          }
        }

        if (applyHeroPaint) {
          if (nameLower.includes('carpaint')) {
            m.material = primaryPaint;
            return;
          }
          if (nameLower.includes('caliper')) {
            m.material = caliperMat;
            return;
          }
          if (nameLower.includes('rims') || nameLower.includes('chrome')) {
            m.material = chromeMat;
            return;
          }
          if (nameLower.includes('tyre') || nameLower.includes('tire')) {
            m.material = tireMat;
            return;
          }
          if (nameLower.includes('carbon') || nameLower.includes('plastic') || nameLower.includes('bottom')) {
            m.material = carbonMat;
            return;
          }
          if (nameLower.includes('glass_window') || nameLower.includes('glass_light')) {
            m.castShadow = false;
            m.receiveShadow = false;
            m.material = glassMat;
            return;
          }
          if (nameLower.includes('lights_brakes') || nameLower.includes('position_back')) {
            m.castShadow = false;
            m.receiveShadow = false;
            const orig = (Array.isArray(m.material) ? m.material[0] : m.material) as THREE.MeshStandardMaterial | undefined;
            if (orig && orig.map) {
              m.material = new THREE.MeshStandardMaterial({
                color: '#000000',
                emissive: new THREE.Color('#ff2438'),
                emissiveMap: orig.map,
                emissiveIntensity: 1.45,
                roughness: 0.1,
                transparent: true,
                blending: THREE.AdditiveBlending,
                depthWrite: false,
                side: THREE.DoubleSide,
              });
            } else {
              m.material = brakeLights;
            }
            return;
          }
          if (nameLower.includes('lights_position_front') || nameLower.includes('lights_reverse')) {
            m.castShadow = false;
            m.receiveShadow = false;
            const orig = (Array.isArray(m.material) ? m.material[0] : m.material) as THREE.MeshStandardMaterial | undefined;
            if (orig && orig.map) {
              const texturedLight = new THREE.MeshStandardMaterial({
                color: '#000000',
                emissive: new THREE.Color('#f4f9ff'),
                emissiveMap: orig.map,
                emissiveIntensity: 1.55,
                roughness: 0.08,
                transparent: true,
                blending: THREE.AdditiveBlending,
                depthWrite: false,
                side: THREE.DoubleSide,
              });
              customHeadlightMats.push(texturedLight);
              m.material = texturedLight;
            } else {
              m.material = headlightGlow;
            }
            return;
          }
        }

        const mats = Array.isArray(m.material) ? m.material : [m.material];
        const clonedMats = mats.map((mat) => {
          if (!mat) return mat;
          const mc = mat.clone();
          mc.side = THREE.DoubleSide;
          if ('envMapIntensity' in mc) {
            (mc as THREE.MeshStandardMaterial).envMapIntensity = 1.35;
          }
          if (mc.transparent && mc.opacity <= 0.01) {
            mc.opacity = 0.35;
          }
          mc.needsUpdate = true;
          return mc;
        });
        m.material = Array.isArray(m.material) ? clonedMats : clonedMats[0];
      }
    });

    // Compute bounds strictly from actual mesh geometry so lights/cameras never distort scale
    cloned.updateMatrixWorld(true);
    const rawBox = new THREE.Box3();
    let frontPos: THREE.Vector3 | null = null;
    let rearPos: THREE.Vector3 | null = null;

    cloned.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        rawBox.expandByObject(obj);
      }
      const n = obj.name || '';
      if (!frontPos && /WheelFL_pivot$/i.test(n)) {
        frontPos = new THREE.Vector3();
        obj.getWorldPosition(frontPos);
      }
      if (!rearPos && /WheelBL_pivot$/i.test(n)) {
        rearPos = new THREE.Vector3();
        obj.getWorldPosition(rearPos);
      }
    });
    if (rawBox.isEmpty()) {
      rawBox.setFromObject(cloned);
    }
    const rawSize = new THREE.Vector3();
    rawBox.getSize(rawSize);

    // Mathematically align front nose to -Z (game forward axis)
    if (frontPos && rearPos) {
      const fwd = new THREE.Vector3().subVectors(frontPos, rearPos);
      if (Math.abs(fwd.z) >= Math.abs(fwd.x)) {
        customBaseRotY = fwd.z > 0 ? Math.PI : 0;
      } else {
        customBaseRotY = fwd.x > 0 ? Math.PI / 2 : -Math.PI / 2;
      }
    } else {
      customBaseRotY = rawSize.x > rawSize.z ? Math.PI / 2 : 0;
    }

    const maxHoriz = Math.max(0.001, rawSize.x, rawSize.z);
    const scale = 4.92 / maxHoriz;
    cloned.scale.setScalar(scale);

    // Center X/Z and place tires cleanly on ground (y = 0.02)
    cloned.updateMatrixWorld(true);
    const scaledBox = new THREE.Box3();
    cloned.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        scaledBox.expandByObject(obj);
      }
    });
    if (scaledBox.isEmpty()) {
      scaledBox.setFromObject(cloned);
    }
    const center = new THREE.Vector3();
    scaledBox.getCenter(center);
    cloned.position.set(-center.x, -scaledBox.min.y + 0.02, -center.z);

    customModelHolder.add(cloned);
    customModelHolder.rotation.y = customBaseRotY + (flip180 ? Math.PI : 0);
    customModelHolder.visible = !cockpitRig.visible;
    customActive = true;
  };

  const clearCustomGlb = () => {
    customModelHolder.clear();
    customHeadlightMats = [];
    customModelHolder.visible = false;
    customActive = false;
  };

  const applyDamage = (hullPct: number, time: number) => {
    const dmg = THREE.MathUtils.clamp((100 - hullPct) / 100, 0, 1);

    // Organic multi-frequency xenon ballast flicker when heavily damaged (instead of harsh square-wave blink)
    if (dmg > 0.45) {
      const w1 = Math.sin(time * 23.7);
      const w2 = Math.sin(time * 47.3 + 1.1);
      const w3 = Math.sin(time * 9.2 + 0.4);
      const fault = w1 * 0.5 + w2 * 0.35 + w3 * 0.15;
      const intensity = fault > -0.25 ? 1.25 + fault * 0.45 : 0.22 + (fault + 1.0) * 0.32;
      headlightGlow.emissiveIntensity = intensity;
      for (const hm of customHeadlightMats) hm.emissiveIntensity = intensity;
    } else {
      headlightGlow.emissiveIntensity = 1.45;
      for (const hm of customHeadlightMats) hm.emissiveIntensity = 1.45;
    }

    const smokeAmt = dmg > 0.22 ? Math.min(1, (dmg - 0.22) * 1.6) : 0;
    smokePlumes.forEach((sm, i) => {
      const cycle = (time * 1.8 + i * 0.37) % 1;
      sm.position.y = 1.15 + cycle * 2.1;
      sm.scale.setScalar(0.9 + cycle * 1.9);
      sm.material.opacity = smokeAmt * (1 - cycle) * 0.65;
    });

    const burnRatio = hullPct < 65 ? (65 - hullPct) / 65 : 0;
    firePlumes.forEach((sp, i) => {
      const flicker = 0.78 + Math.sin(time * 18 + i * 2.1) * 0.32;
      sp.material.opacity = burnRatio * 0.92;
      sp.scale.set(1.2 * flicker, (1.1 + burnRatio * 1.4) * flicker, 1);
    });
  };

  // Power Aura & Shield Dome
  const powerAura = new THREE.Mesh(
    new THREE.RingGeometry(1.6, 2.55, 32),
    new THREE.MeshBasicMaterial({
      color: new THREE.Color(config.powerColor),
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  powerAura.rotation.x = -Math.PI / 2;
  powerAura.position.y = 0.08;
  root.add(powerAura);

  const shieldDome = new THREE.Mesh(
    new THREE.SphereGeometry(2.95, 24, 18),
    new THREE.MeshBasicMaterial({
      color: new THREE.Color(config.powerColor),
      transparent: true,
      opacity: 0,
      wireframe: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  shieldDome.scale.set(0.85, 0.56, 1.15);
  shieldDome.position.y = 0.85;
  bodyGroup.add(shieldDome);

  const applyTransform = (flyBlend: number, waterBlend: number, time: number) => {
    const fb = THREE.MathUtils.clamp(flyBlend, 0, 1);
    const wb = THREE.MathUtils.clamp(waterBlend, 0, 1);

    const ws = Math.max(0.01, fb);
    leftJetWing.scale.set(ws, ws, ws);
    rightJetWing.scale.set(ws, ws, ws);
    tailFin.scale.set(ws, ws, ws);
    for (const ring of hoverRings) {
      (ring.material as THREE.MeshBasicMaterial).opacity = fb * (0.72 + Math.sin(time * 24) * 0.2);
    }

    const ps = Math.max(0.01, wb);
    leftPontoon.scale.set(ps, ps, ps);
    rightPontoon.scale.set(ps, ps, ps);

    const tilt = Math.max(fb, wb * 0.7);
    for (const w of wheels) {
      w.steerPivot.rotation.z = Math.sign(w.baseX) * tilt * (Math.PI / 2.2);
      w.steerPivot.position.y = w.baseY + tilt * 0.14;
    }
    shadowPlane.visible = fb < 0.35;
  };

  const setHeadlightState = (ambientOpacity: number, flashBoost: number, time: number, hullPct: number) => {
    const dmg = THREE.MathUtils.clamp((100 - hullPct) / 100, 0, 1);
    let flicker = 1.0;
    if (dmg > 0.45) {
      const sputter = Math.sin(time * 27.1) * 0.5 + Math.sin(time * 53.7 + 1.3) * 0.35 + Math.sin(time * 11.9) * 0.15;
      flicker = sputter > -0.2 ? 0.88 + Math.max(0, sputter) * 0.25 : 0.2 + (sputter + 1.0) * 0.3;
    }
    const baseOp = ambientOpacity * flicker;
    const flash = THREE.MathUtils.clamp(flashBoost, 0, 1.5);
    headlightBeamMat.opacity = baseOp + flash * 0.12;
    // Drive the actual sculpted 3D headlight lenses (including textured GLB atlas) with flicker + flash boost
    const lensIntensity = (dmg > 0.45 ? 1.25 * flicker : 1.55) + flash * 3.4;
    headlightGlow.emissiveIntensity = lensIntensity;
    for (const hm of customHeadlightMats) hm.emissiveIntensity = lensIntensity;
  };

  return {
    root,
    bodyGroup,
    wheels,
    steeringWheel,
    cockpitWheel,
    driverRig,
    boostFlames,
    firePlumes,
    gunMuzzleLeft,
    gunMuzzleRight,
    powerAura,
    shieldDome,
    brakeLights,
    headlightGlow,
    headlightBeamMat,
    setHeadlightState,
    leftJetWing,
    rightJetWing,
    tailFin,
    hoverRings,
    leftPontoon,
    rightPontoon,
    attachCustomGlb,
    setCustomGlbFlip,
    clearCustomGlb,
    setCockpitView,
    applyTransform,
    applyDamage,
  };
}

/**
 * Full-Body Anatomically Sculpted 3D Character for Story Scenes & Superpower Arena
 */
export function createArenaFighter(config: RacerConfig, textures: TextureLibrary): ArenaFighterRig {
  const rig = createRealisticHumanoid(config, textures);
  rig.root.scale.setScalar(1.12);
  return rig;
}
