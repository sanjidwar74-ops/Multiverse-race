import * as THREE from 'three';
import { applyFresnelRim } from './shaders';
import type { TextureLibrary } from './textures';
import type { RacerConfig } from './types';

export interface LimbRig {
  shoulder: THREE.Group; // Deltoid / hip socket pivot
  upper: THREE.Group;
  elbow: THREE.Group; // Elbow / knee anatomical hinge
  lower: THREE.Group;
  hand: THREE.Group; // Wrist / ankle joint
}

export interface HumanSkeletonRig {
  root: THREE.Group;
  pelvis: THREE.Group;
  spine: THREE.Group;
  chest: THREE.Group;
  neck: THREE.Group;
  head: THREE.Group;
  jaw: THREE.Group; // Articulated lower mandible for speech lip-sync!
  leftClavicle: THREE.Group;
  rightClavicle: THREE.Group;
  leftArm: LimbRig;
  rightArm: LimbRig;
  leftLeg: LimbRig;
  rightLeg: LimbRig;
  leftEyelid?: THREE.Group;
  rightEyelid?: THREE.Group;
  leftBrow?: THREE.Group;
  rightBrow?: THREE.Group;
  leftEye?: THREE.Group;
  rightEye?: THREE.Group;
  weaponGlow: THREE.Mesh;
  auraRing: THREE.Mesh;
  cloak?: THREE.Mesh;
  shieldProp?: THREE.Mesh;
  hitFlashMats: THREE.MeshPhysicalMaterial[];
}

export type PoseMode = 'idle' | 'talk' | 'listen' | 'walk' | 'attack' | 'punch' | 'kick' | 'special' | 'drive' | 'victory';

// ------------------------------------------------------------------
// Shared Anatomical Lathe Profiles (sculpted organic silhouettes!)
// ------------------------------------------------------------------
function makeLathe(points: [number, number][], segs = 18): THREE.LatheGeometry {
  const vecs = points.map(([r, y]) => new THREE.Vector2(Math.max(0.002, r), y));
  const geo = new THREE.LatheGeometry(vecs, segs);
  geo.computeVertexNormals();
  return geo;
}

let cachedGeos: {
  ribcage: THREE.LatheGeometry;
  abdomen: THREE.LatheGeometry;
  pelvis: THREE.LatheGeometry;
  neck: THREE.LatheGeometry;
  bicep: THREE.LatheGeometry;
  forearm: THREE.LatheGeometry;
  thigh: THREE.LatheGeometry;
  calf: THREE.LatheGeometry;
  cranium: THREE.LatheGeometry;
} | null = null;

function getAnatomicalGeos() {
  if (cachedGeos) return cachedGeos;
  cachedGeos = {
    // Broad thoracic V-taper ribcage (narrow base at solar plexus, wide lats/pectorals)
    ribcage: makeLathe([
      [0.01, -0.02],
      [0.142, 0.0],
      [0.165, 0.08],
      [0.195, 0.19],
      [0.215, 0.3],
      [0.198, 0.38],
      [0.11, 0.42],
      [0.01, 0.43],
    ], 22),
    // Tapered muscular waist / rectus abdominis
    abdomen: makeLathe([
      [0.01, 0.0],
      [0.148, 0.02],
      [0.132, 0.09],
      [0.142, 0.18],
      [0.155, 0.24],
      [0.01, 0.25],
    ], 20),
    // Pelvic iliac crest & glute foundation
    pelvis: makeLathe([
      [0.01, -0.08],
      [0.115, -0.05],
      [0.162, 0.02],
      [0.158, 0.1],
      [0.142, 0.14],
      [0.01, 0.15],
    ], 20),
    // Muscular sternocleidomastoid neck taper
    neck: makeLathe([
      [0.072, 0.0],
      [0.058, 0.04],
      [0.056, 0.1],
      [0.06, 0.135],
    ], 16),
    // Upper arm: deltoid insertion -> full bicep/tricep peak -> elbow taper
    bicep: makeLathe([
      [0.01, -0.31],
      [0.043, -0.3],
      [0.054, -0.22],
      [0.064, -0.14],
      [0.06, -0.06],
      [0.048, 0.0],
      [0.01, 0.01],
    ], 16),
    // Forearm: wide brachioradialis peak below elbow -> slender athletic wrist
    forearm: makeLathe([
      [0.01, -0.28],
      [0.031, -0.27],
      [0.036, -0.2],
      [0.049, -0.1],
      [0.052, -0.04],
      [0.042, 0.0],
      [0.01, 0.01],
    ], 16),
    // Thigh: sweeping vastus lateralis & quadriceps bulk tapering to knee
    thigh: makeLathe([
      [0.01, -0.46],
      [0.058, -0.45],
      [0.072, -0.34],
      [0.095, -0.2],
      [0.105, -0.08],
      [0.094, 0.0],
      [0.01, 0.02],
    ], 18),
    // Calf: sculpted gastrocnemius muscle bulge tapering sharply into Achilles/ankle
    calf: makeLathe([
      [0.01, -0.45],
      [0.038, -0.44],
      [0.044, -0.34],
      [0.065, -0.22],
      [0.074, -0.13],
      [0.063, -0.04],
      [0.054, 0.0],
      [0.01, 0.01],
    ], 18),
    // High-resolution continuous smoothly sculpted human head (64x48 organic surface, zero seams!)
    cranium: buildSmoothHeadGeometry() as unknown as THREE.LatheGeometry,
  };
  return cachedGeos;
}

/**
 * Generates a single continuous high-resolution (64x48) smoothly sculpted human head mesh.
 * Brow ridge, eye sockets, cheekbones, smooth nose bridge/tip, tapered cheeks, and rounded jaw
 * are all organically displaced onto one seamless mesh with smooth vertex normals!
 */
function buildSmoothHeadGeometry(): THREE.BufferGeometry {
  const geo = new THREE.SphereGeometry(1, 64, 48);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const uv = geo.attributes.uv as THREE.BufferAttribute;

  const gauss = (x: number, y: number, z: number, cx: number, cy: number, cz: number, sx: number, sy: number, sz: number) => {
    const dx = (x - cx) / sx;
    const dy = (y - cy) / sy;
    const dz = (z - cz) / sz;
    return Math.exp(-(dx * dx + dy * dy + dz * dz));
  };

  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);

    // Base adult human cranial proportion (height ~24cm, width ~17.5cm, depth ~20.5cm)
    x *= 0.088;
    y *= 0.12;
    z *= 0.104;

    // Gentle vertical elongation at chin + smooth taper toward lower face (removes balloon-sphere look)
    if (y < 0.0) {
      const t = Math.min(1, -y / 0.12);
      const jawTaper = 1.0 - t * t * 0.34;
      x *= jawTaper;
      // Flatten underside slightly into graceful jawline curve
      y -= t * 0.012;
      // Shift lower face subtly forward toward chin
      if (z > 0) z += Math.sin(t * Math.PI * 0.65) * 0.014;
    }

    // Fuller occipital back skull
    if (z < -0.01 && y > -0.03) {
      z -= gauss(x, y, z, 0, 0.03, -0.08, 0.08, 0.08, 0.06) * 0.016;
    }

    // Smooth front-face organic sculpting (only on +Z side)
    if (z > 0.01) {
      // Subtle rounded forehead dome
      z += gauss(x, y, z, 0, 0.068, 0.075, 0.065, 0.038, 0.05) * 0.006;

      // Soft supraorbital brow curve
      z += gauss(x, y, z, 0, 0.036, 0.09, 0.056, 0.016, 0.035) * 0.007;

      // Gently recessed smooth eye sockets (symmetric)
      for (const side of [-1, 1]) {
        z -= gauss(x, y, z, side * 0.032, 0.016, 0.088, 0.024, 0.016, 0.03) * 0.012;
        // Soft zygomatic cheekbone contour
        const cheek = gauss(x, y, z, side * 0.05, -0.01, 0.075, 0.032, 0.026, 0.04);
        z += cheek * 0.008;
        x += side * cheek * 0.004;
        // Slight hollow below cheek for sleek athletic jawline
        x -= side * gauss(x, y, z, side * 0.062, -0.052, 0.042, 0.028, 0.03, 0.045) * 0.005;
      }

      // Smooth continuous sculpted nose bridge -> rounded tip (ZERO hard seam!)
      const noseBridge = gauss(x, y, z, 0, 0.005, 0.098, 0.016, 0.028, 0.032);
      const noseTip = gauss(x, y, z, 0, -0.022, 0.104, 0.018, 0.015, 0.028);
      z += noseBridge * 0.016 + noseTip * 0.024;
      y -= noseTip * 0.003;

      // Subtle alar nose wing fullness
      for (const side of [-1, 1]) {
        const wing = gauss(x, y, z, side * 0.016, -0.025, 0.098, 0.011, 0.009, 0.02);
        z += wing * 0.008;
        x += side * wing * 0.003;
      }

      // Soft philtrum & gently rounded chin prominence
      z -= gauss(x, y, z, 0, -0.042, 0.096, 0.012, 0.009, 0.025) * 0.003;
      z += gauss(x, y, z, 0, -0.088, 0.08, 0.028, 0.024, 0.035) * 0.01;
    }

    // Center head vertically to align with neck joint at y = 0 (head center at ~y = 0.055)
    pos.setXYZ(i, x, y + 0.055, z);

    // Clean front-centered planar UV mapping for crisp symmetrical face & helmet textures!
    const u = THREE.MathUtils.clamp(0.5 + x / 0.19, 0.02, 0.98);
    const v = THREE.MathUtils.clamp(0.5 + y / 0.25, 0.02, 0.98);
    uv.setXY(i, u, v);
  }

  geo.computeVertexNormals();
  return geo;
}

function getSkinColorHex(id: RacerConfig['id']): string {
  switch (id) {
    case 'g_one':
      return '#b98258';
    case 'red_ranger':
    case 'yellow_ranger':
      return '#c99776';
    case 'green_ranger':
      return '#c9936d';
    case 'blue_ranger':
    case 'silver_ranger':
      return '#dcba9c';
    case 'pink_ranger':
      return '#deb49a';
    case 'thor':
      return '#d4a682';
    case 'cap':
      return '#d2a684';
    case 'widow':
      return '#dfb89f';
    case 'green_goblin':
      return '#1b6d38';
    default:
      return '#c89b78';
  }
}

function hasExposedSkinFace(id: RacerConfig['id']): boolean {
  return (
    id === 'g_one' ||
    id === 'red_ranger' ||
    id === 'green_ranger' ||
    id === 'blue_ranger' ||
    id === 'yellow_ranger' ||
    id === 'pink_ranger' ||
    id === 'silver_ranger' ||
    id === 'thor' ||
    id === 'cap' ||
    id === 'widow' ||
    id === 'green_goblin'
  );
}

function buildSculptedHand(
  mat: THREE.Material,
  accentMat: THREE.Material,
  side: -1 | 1,
): THREE.Group {
  const hand = new THREE.Group();
  // Contoured anatomical palm
  const palm = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.082, 0.032), mat);
  palm.position.set(0, -0.044, 0.004);
  hand.add(palm);
  // Knuckle ridge guard
  const knuckle = new THREE.Mesh(new THREE.BoxGeometry(0.072, 0.02, 0.036), accentMat);
  knuckle.position.set(0, -0.078, 0.008);
  hand.add(knuckle);
  // Opposable thumb
  const thumb = new THREE.Mesh(new THREE.CapsuleGeometry(0.01, 0.036, 4, 8), mat);
  thumb.position.set(-side * 0.038, -0.048, 0.018);
  thumb.rotation.z = side * 0.55;
  thumb.rotation.x = 0.42;
  hand.add(thumb);
  // 4 curled articulated fingers
  const fingerLen = [0.046, 0.052, 0.049, 0.039];
  for (let i = 0; i < 4; i++) {
    const f = new THREE.Mesh(new THREE.CapsuleGeometry(0.0075, fingerLen[i], 4, 8), mat);
    const fx = (i - 1.5) * 0.0165;
    f.position.set(fx, -0.104 - fingerLen[i] * 0.25, 0.018);
    f.rotation.x = 0.52;
    hand.add(f);
  }
  return hand;
}

function buildSculptedBoot(
  bootMat: THREE.Material,
  soleMat: THREE.Material,
  accentMat: THREE.Material,
): THREE.Group {
  const foot = new THREE.Group();
  // Heavy treaded sole strictly grounded at bottom (y = -0.095 relative to ankle at y = 0.095)
  const sole = new THREE.Mesh(new THREE.BoxGeometry(0.112, 0.032, 0.285), soleMat);
  sole.position.set(0, -0.079, 0.058);
  sole.castShadow = true;
  foot.add(sole);
  // Heel counter
  const heel = new THREE.Mesh(new THREE.BoxGeometry(0.102, 0.095, 0.11), bootMat);
  heel.position.set(0, -0.025, -0.022);
  heel.castShadow = true;
  foot.add(heel);
  // Sculpted arch & toe box
  const toe = new THREE.Mesh(new THREE.CapsuleGeometry(0.048, 0.09, 6, 12), bootMat);
  toe.rotation.x = Math.PI / 2;
  toe.scale.set(1.06, 1.0, 0.72);
  toe.position.set(0, -0.044, 0.11);
  toe.castShadow = true;
  foot.add(toe);
  // Ankle collar band
  const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.058, 0.048, 14), accentMat);
  collar.position.set(0, 0.014, -0.01);
  foot.add(collar);
  return foot;
}

function getIrisColorHex(id: RacerConfig['id']): string {
  switch (id) {
    case 'thor':
      return '#4e9bd4';
    case 'cap':
      return '#386ca8';
    case 'widow':
      return '#2d7d61';
    case 'green_goblin':
      return '#d97706';
    case 'g_one':
      return '#4a2f1d';
    default:
      return '#3d2817';
  }
}

function getBrowColorHex(id: RacerConfig['id']): string {
  switch (id) {
    case 'thor':
      return '#7d5629';
    case 'widow':
      return '#6b281c';
    case 'green_goblin':
      return '#0e4220';
    default:
      return '#1d1512';
  }
}

function getLipColorHex(id: RacerConfig['id']): string {
  switch (id) {
    case 'widow':
      return '#9c524b';
    case 'g_one':
      return '#8c5344';
    case 'green_goblin':
      return '#134d27';
    default:
      return '#9c6355';
  }
}

function buildSculptedHead(
  config: RacerConfig,
  textures: TextureLibrary,
  faceMat: THREE.MeshPhysicalMaterial,
  skinMat: THREE.MeshPhysicalMaterial,
  accentMat: THREE.MeshPhysicalMaterial,
): {
  head: THREE.Group;
  jaw: THREE.Group;
  leftEyelid?: THREE.Group;
  rightEyelid?: THREE.Group;
  leftBrow?: THREE.Group;
  rightBrow?: THREE.Group;
  leftEye?: THREE.Group;
  rightEye?: THREE.Group;
} {
  const geos = getAnatomicalGeos();
  const head = new THREE.Group();
  const isExposed = hasExposedSkinFace(config.id);
  const browMat = new THREE.MeshStandardMaterial({
    color: getBrowColorHex(config.id),
    roughness: 0.9,
  });
  const lipMat = new THREE.MeshPhysicalMaterial({
    color: getLipColorHex(config.id),
    roughness: 0.44,
    metalness: 0.0,
    clearcoat: 0.25,
    clearcoatRoughness: 0.35,
    normalMap: textures.skinNormal,
    normalScale: new THREE.Vector2(0.18, 0.18),
  });

  // 1. Single continuous silky-smooth 64x48 sculpted human head mesh (ZERO seams!)
  const skull = new THREE.Mesh(geos.cranium, faceMat);
  skull.castShadow = true;
  head.add(skull);

  // 2. Smooth softly contoured ears nestled smoothly into the sides of the head
  for (const side of [-1, 1]) {
    const ear = new THREE.Mesh(new THREE.SphereGeometry(0.022, 16, 12), isExposed ? skinMat : accentMat);
    ear.scale.set(0.38, 1.18, 0.72);
    ear.position.set(side * 0.085, 0.056, -0.008);
    ear.rotation.y = side * -0.18;
    head.add(ear);
  }

  // 3. Photorealistic Layered Eyes + Smooth Blinking Eyelids + Delicate Eyebrows
  let leftEyelid: THREE.Group | undefined;
  let rightEyelid: THREE.Group | undefined;
  let leftBrow: THREE.Group | undefined;
  let rightBrow: THREE.Group | undefined;
  let leftEye: THREE.Group | undefined;
  let rightEye: THREE.Group | undefined;

  if (isExposed) {
    const scleraMat = new THREE.MeshPhysicalMaterial({
      color: '#f2efea',
      roughness: 0.1,
      metalness: 0.0,
      clearcoat: 1.0,
      clearcoatRoughness: 0.03,
    });
    const irisMat = new THREE.MeshPhysicalMaterial({
      color: getIrisColorHex(config.id),
      roughness: 0.16,
      clearcoat: 0.95,
      clearcoatRoughness: 0.04,
    });
    const pupilMat = new THREE.MeshBasicMaterial({ color: '#050608' });
    const glintMat = new THREE.MeshBasicMaterial({ color: '#ffffff' });

    for (const side of [-1, 1]) {
      const eyeGroup = new THREE.Group();
      eyeGroup.position.set(side * 0.031, 0.071, 0.082);

      const eyeball = new THREE.Mesh(new THREE.SphereGeometry(0.0135, 20, 16), scleraMat);
      eyeball.scale.set(1.06, 0.88, 0.88);
      eyeGroup.add(eyeball);

      const iris = new THREE.Mesh(new THREE.CircleGeometry(0.0068, 22), irisMat);
      iris.position.set(0, 0, 0.012);
      eyeGroup.add(iris);

      const pupil = new THREE.Mesh(new THREE.CircleGeometry(0.0032, 16), pupilMat);
      pupil.position.set(0, 0, 0.0123);
      eyeGroup.add(pupil);

      const glint = new THREE.Mesh(new THREE.CircleGeometry(0.0015, 10), glintMat);
      glint.position.set(0.0025, 0.0025, 0.0126);
      eyeGroup.add(glint);

      head.add(eyeGroup);
      if (side === -1) leftEye = eyeGroup;
      else rightEye = eyeGroup;

      // Smooth upper eyelid pivot for natural blinking
      const eyelidPivot = new THREE.Group();
      eyelidPivot.position.set(side * 0.031, 0.071, 0.082);
      const lidShell = new THREE.Mesh(
        new THREE.SphereGeometry(0.0148, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.56),
        skinMat,
      );
      lidShell.scale.set(1.1, 0.92, 0.96);
      lidShell.rotation.x = -0.34;
      eyelidPivot.add(lidShell);

      const lashLine = new THREE.Mesh(
        new THREE.TorusGeometry(0.013, 0.0013, 8, 20, Math.PI * 0.82),
        browMat,
      );
      lashLine.position.set(0, 0.0055, 0.0085);
      lashLine.rotation.z = Math.PI * 0.09;
      eyelidPivot.add(lashLine);

      head.add(eyelidPivot);
      if (side === -1) leftEyelid = eyelidPivot;
      else rightEyelid = eyelidPivot;

      // Delicate arched eyebrow sitting cleanly above the smooth brow curve
      const browPivot = new THREE.Group();
      browPivot.position.set(side * 0.031, 0.093, 0.103);
      const browHair = new THREE.Mesh(
        new THREE.CapsuleGeometry(0.0036, 0.028, 6, 12),
        browMat,
      );
      browHair.rotation.z = Math.PI / 2 + side * -0.06;
      browHair.scale.set(1.0, 1.0, 0.55);
      browPivot.add(browHair);
      head.add(browPivot);
      if (side === -1) leftBrow = browPivot;
      else rightBrow = browPivot;
    }
  } else {
    // Sleek glossy beveled helmet lenses/visors wrapping smoothly on the sculpted mask
    const lensGlowColor =
      config.id === 'ironman'
        ? '#7ff8ff'
        : config.id === 'ra_one'
        ? '#ff2a2a'
        : '#f8fafc';
    const frameMat = new THREE.MeshStandardMaterial({ color: '#0c0e12', roughness: 0.35, metalness: 0.78 });
    const lensMat = new THREE.MeshPhysicalMaterial({
      color: lensGlowColor,
      emissive: new THREE.Color(lensGlowColor),
      emissiveIntensity: config.id === 'spiderman' ? 0.16 : 1.05,
      roughness: 0.06,
      metalness: 0.2,
      clearcoat: 1.0,
      clearcoatRoughness: 0.04,
    });
    for (const side of [-1, 1]) {
      const frame = new THREE.Mesh(new THREE.SphereGeometry(0.017, 18, 12), frameMat);
      frame.scale.set(1.52, 0.68, 0.38);
      frame.position.set(side * 0.032, 0.071, 0.088);
      frame.rotation.z = side * (config.id === 'spiderman' ? 0.18 : 0.08);
      frame.rotation.y = side * -0.22;
      head.add(frame);

      const lens = new THREE.Mesh(new THREE.SphereGeometry(0.014, 18, 12), lensMat);
      lens.scale.set(1.42, 0.56, 0.38);
      lens.position.set(side * 0.032, 0.071, 0.092);
      lens.rotation.z = side * (config.id === 'spiderman' ? 0.18 : 0.08);
      lens.rotation.y = side * -0.22;
      head.add(lens);
    }
  }

  // 4. Smoothly nested upper lip & shadowed inner mouth slit
  if (isExposed) {
    const mouthCavity = new THREE.Mesh(
      new THREE.PlaneGeometry(0.044, 0.018),
      new THREE.MeshStandardMaterial({ color: '#240b0a', roughness: 0.96, side: THREE.DoubleSide }),
    );
    mouthCavity.position.set(0, 0.003, 0.097);
    head.add(mouthCavity);

    const upperLip = new THREE.Mesh(new THREE.CapsuleGeometry(0.0046, 0.028, 6, 14), lipMat);
    upperLip.rotation.z = Math.PI / 2;
    upperLip.scale.set(1.0, 0.85, 0.65);
    upperLip.position.set(0, 0.01, 0.103);
    head.add(upperLip);
  }

  // 5. Smooth Articulated Lower Lip / Jaw Pivot (blended smoothly into the single sculpted chin!)
  const jaw = new THREE.Group();
  jaw.position.set(0, 0.004, 0.012);

  if (isExposed) {
    const lowerLip = new THREE.Mesh(new THREE.CapsuleGeometry(0.0048, 0.024, 6, 14), lipMat);
    lowerLip.rotation.z = Math.PI / 2;
    lowerLip.scale.set(1.0, 0.82, 0.66);
    lowerLip.position.set(0, -0.009, 0.091);
    jaw.add(lowerLip);
  }

  // Subtle lower chin blend so jaw drop feels organic without creating hard rectangular seams
  const jawBlend = new THREE.Mesh(new THREE.SphereGeometry(0.044, 24, 18), isExposed ? skinMat : faceMat);
  jawBlend.scale.set(1.04, 0.68, 0.98);
  jawBlend.position.set(0, -0.036, 0.046);
  jaw.add(jawBlend);

  if (config.id === 'thor' || config.id === 'g_one') {
    const beardMat = new THREE.MeshPhysicalMaterial({
      color: config.id === 'thor' ? '#7a5429' : '#1b1614',
      roughness: 0.92,
      sheen: 0.25,
    });
    const beard = new THREE.Mesh(new THREE.SphereGeometry(0.056, 24, 16), beardMat);
    beard.scale.set(0.98, 0.64, 0.86);
    beard.position.set(0, -0.038, 0.044);
    jaw.add(beard);
  }
  head.add(jaw);

  // 6. Smooth High-Res Character Hair / Helmet Silhouettes
  if (
    config.id === 'thor' ||
    config.id === 'widow' ||
    config.id === 'g_one' ||
    config.id === 'red_ranger' ||
    config.id === 'green_ranger' ||
    config.id === 'blue_ranger' ||
    config.id === 'yellow_ranger' ||
    config.id === 'pink_ranger' ||
    config.id === 'silver_ranger'
  ) {
    const hairColor =
      config.id === 'thor'
        ? '#b0843c'
        : config.id === 'widow'
          ? '#7a2416'
          : config.id === 'silver_ranger'
            ? '#7c5d3a'
            : config.id === 'yellow_ranger'
              ? '#2e1d14'
              : '#141212';
    const hairMat = new THREE.MeshPhysicalMaterial({
      color: hairColor,
      roughness: 0.68,
      sheen: 0.55,
      sheenColor: new THREE.Color('#e0cfb4'),
    });
    const hairCrown = new THREE.Mesh(
      new THREE.SphereGeometry(config.id === 'green_ranger' ? 0.106 : 0.098, 40, 24, 0, Math.PI * 2, 0, Math.PI * 0.54),
      hairMat,
    );
    hairCrown.scale.set(1.0, config.id === 'green_ranger' ? 1.24 : 1.15, 1.12);
    hairCrown.position.set(0, 0.072, -0.006);
    head.add(hairCrown);
    if (config.id === 'thor' || config.id === 'widow' || config.id === 'pink_ranger' || config.id === 'yellow_ranger') {
      const locks = new THREE.Mesh(new THREE.CapsuleGeometry(0.074, 0.14, 10, 22), hairMat);
      locks.scale.set(1.06, 1.0, 0.82);
      locks.position.set(0, -0.025, -0.048);
      locks.rotation.x = 0.22;
      head.add(locks);
    }
  } else if (config.id === 'prince_vekar') {
    const crest = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.13, 0.16), accentMat);
    crest.position.set(0, 0.195, 0.01);
    crest.rotation.x = -0.25;
    head.add(crest);
  } else if (config.id === 'ra_one') {
    for (const side of [-1, 1]) {
      const fin = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.085, 0.13), accentMat);
      fin.position.set(side * 0.086, 0.11, -0.048);
      fin.rotation.z = side * -0.45;
      head.add(fin);
    }
  }

  return { head, jaw, leftEyelid, rightEyelid, leftBrow, rightBrow, leftEye, rightEye };
}

/**
 * Creates a full-body anatomically sculpted realistic 3D human with:
 * - Hierarchical skeletal rig (pelvis, spine, chest, clavicles, neck, head, jaw, arms, elbows, hands, legs, knees, boots)
 * - Sculpted muscle anatomy (pectorals, 6-pack abs, lats, deltoids, biceps/triceps, forearms, quads, calves)
 * - Micro-weave / skin-pore / brushed-alloy PBR normal & roughness maps + Fresnel rim light
 * - Grounded strictly flush at y = 0!
 */
export function createRealisticHumanoid(
  config: RacerConfig,
  textures: TextureLibrary,
  options?: { upperBodyOnly?: boolean },
): HumanSkeletonRig {
  const geos = getAnatomicalGeos();
  const root = new THREE.Group();
  const isMetallic =
    config.id === 'ironman' ||
    config.id === 'g_one' ||
    config.id === 'ra_one' ||
    config.id === 'prince_vekar';

  // Primary anatomical suit material with micro-weave/armor normal & roughness maps!
  const suitMat = new THREE.MeshPhysicalMaterial({
    map: textures.heroSuits[config.id],
    normalMap: isMetallic ? textures.armorNormal : textures.suitNormal,
    normalScale: new THREE.Vector2(isMetallic ? 0.65 : 0.75, isMetallic ? 0.65 : 0.75),
    roughnessMap: isMetallic ? textures.armorRoughness : textures.suitRoughness,
    roughness: isMetallic ? 0.28 : 0.62,
    metalness: isMetallic ? 0.78 : 0.16,
    clearcoat: isMetallic ? 0.85 : 0.12,
    clearcoatRoughness: isMetallic ? 0.18 : 0.45,
    sheen: isMetallic ? 0 : 0.35,
    sheenRoughness: 0.65,
  });
  applyFresnelRim(suitMat, config.accentColor, 3.0, 0.38);

  const primaryLimbMat = new THREE.MeshPhysicalMaterial({
    color: config.primaryColor,
    normalMap: isMetallic ? textures.armorNormal : textures.suitNormal,
    normalScale: new THREE.Vector2(0.55, 0.55),
    roughness: isMetallic ? 0.28 : 0.55,
    metalness: isMetallic ? 0.76 : 0.14,
  });
  applyFresnelRim(primaryLimbMat, config.accentColor, 3.0, 0.28);

  const secondaryMat = new THREE.MeshPhysicalMaterial({
    color: config.secondaryColor,
    normalMap: textures.suitNormal,
    normalScale: new THREE.Vector2(0.5, 0.5),
    roughness: isMetallic ? 0.34 : 0.64,
    metalness: isMetallic ? 0.65 : 0.2,
  });

  const accentMat = new THREE.MeshPhysicalMaterial({
    color: config.accentColor,
    roughness: 0.26,
    metalness: 0.7,
    emissive: new THREE.Color(config.isVillain || config.id === 'ironman' || config.id === 'g_one' ? config.emissiveColor : '#000000'),
    emissiveIntensity: config.isVillain ? 0.4 : 0.25,
  });

  const faceMat = new THREE.MeshPhysicalMaterial({
    map: textures.heroFaces[config.id],
    normalMap: hasExposedSkinFace(config.id) ? textures.skinNormal : isMetallic ? textures.armorNormal : textures.suitNormal,
    normalScale: new THREE.Vector2(hasExposedSkinFace(config.id) ? 0.06 : 0.24, hasExposedSkinFace(config.id) ? 0.06 : 0.24),
    roughnessMap: hasExposedSkinFace(config.id) ? textures.skinRoughness : textures.suitRoughness,
    roughness: hasExposedSkinFace(config.id) ? 0.44 : isMetallic ? 0.22 : 0.48,
    metalness: isMetallic && !hasExposedSkinFace(config.id) ? 0.78 : 0.04,
    clearcoat: hasExposedSkinFace(config.id) ? 0.08 : isMetallic ? 0.9 : 0.12,
    clearcoatRoughness: hasExposedSkinFace(config.id) ? 0.55 : 0.16,
    sheen: hasExposedSkinFace(config.id) ? 0.24 : 0.12,
    sheenColor: new THREE.Color('#ffcab2'),
  });

  const skinMat = new THREE.MeshPhysicalMaterial({
    color: getSkinColorHex(config.id),
    normalMap: textures.skinNormal,
    normalScale: new THREE.Vector2(0.06, 0.06),
    roughnessMap: textures.skinRoughness,
    roughness: 0.46,
    metalness: 0.02,
    clearcoat: 0.06,
    clearcoatRoughness: 0.58,
    sheen: 0.26,
    sheenColor: new THREE.Color('#ffbfa0'),
  });

  const soleMat = new THREE.MeshStandardMaterial({ color: '#101218', roughness: 0.88, metalness: 0.08 });
  const hitFlashMats = [suitMat, primaryLimbMat, secondaryMat, faceMat];

  // Ground contact shadow (skipped inside car cockpit)
  if (!options?.upperBodyOnly) {
    const sh = new THREE.Mesh(
      new THREE.PlaneGeometry(1.35, 1.35),
      new THREE.MeshBasicMaterial({
        map: textures.contactShadow,
        transparent: true,
        opacity: 0.72,
        depthWrite: false,
      }),
    );
    sh.rotation.x = -Math.PI / 2;
    sh.position.y = 0.015;
    root.add(sh);
  }

  // Aura ring beneath feet
  const auraRing = new THREE.Mesh(
    new THREE.RingGeometry(0.52, 0.78, 32),
    new THREE.MeshBasicMaterial({
      color: config.powerColor,
      transparent: true,
      opacity: config.isVillain ? 0.55 : 0.25,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  auraRing.rotation.x = -Math.PI / 2;
  auraRing.position.y = 0.025;
  auraRing.visible = !options?.upperBodyOnly;
  root.add(auraRing);

  const isFemale = config.id === 'widow' || config.id === 'yellow_ranger' || config.id === 'pink_ranger';

  // ==============================================================
  // SKELETAL HIERARCHY: Pelvis (y=0.98) -> Spine -> Chest -> Neck -> Head -> Jaw
  // ==============================================================
  const pelvis = new THREE.Group();
  pelvis.position.set(0, options?.upperBodyOnly ? 0 : 0.98, 0);
  root.add(pelvis);

  const pelvisMesh = new THREE.Mesh(geos.pelvis, secondaryMat);
  pelvisMesh.scale.set(isFemale ? 1.14 : 1.02, 1.0, isFemale ? 0.88 : 0.8);
  pelvisMesh.castShadow = true;
  pelvis.add(pelvisMesh);

  // Subtle curved hips for natural feminine silhouette
  if (isFemale) {
    for (const side of [-1, 1]) {
      const hipCurve = new THREE.Mesh(new THREE.SphereGeometry(0.105, 16, 12), secondaryMat);
      hipCurve.scale.set(0.86, 1.05, 0.96);
      hipCurve.position.set(side * 0.095, -0.02, -0.012);
      pelvis.add(hipCurve);
    }
  }

  // Tactical belt & buckle
  const beltRadius = isFemale ? 0.132 : 0.156;
  const belt = new THREE.Mesh(new THREE.CylinderGeometry(beltRadius, beltRadius * 1.03, 0.044, 20), soleMat);
  belt.scale.set(isFemale ? 1.06 : 1.0, 1.0, isFemale ? 0.72 : 0.76);
  belt.position.y = 0.11;
  pelvis.add(belt);
  const buckle = new THREE.Mesh(new THREE.BoxGeometry(isFemale ? 0.056 : 0.068, 0.042, 0.026), accentMat);
  buckle.position.set(0, 0.11, isFemale ? 0.098 : 0.12);
  pelvis.add(buckle);

  // Spine (Smooth natural abdomen & waist)
  const spine = new THREE.Group();
  spine.position.set(0, 0.12, 0);
  pelvis.add(spine);

  const absMesh = new THREE.Mesh(geos.abdomen, suitMat);
  absMesh.scale.set(isFemale ? 0.78 : 0.98, 1.0, isFemale ? 0.68 : 0.76);
  absMesh.castShadow = true;
  spine.add(absMesh);

  // Chest (Normal athletic ribcage; smooth feminine contour for Black Widow)
  const chest = new THREE.Group();
  chest.position.set(0, 0.21, 0);
  spine.add(chest);

  const ribMesh = new THREE.Mesh(geos.ribcage, suitMat);
  ribMesh.scale.set(isFemale ? 0.9 : 1.04, 1.0, isFemale ? 0.72 : 0.78);
  ribMesh.castShadow = true;
  chest.add(ribMesh);

  if (isFemale) {
    // Natural, smooth feminine bust contour nestled gently into upper chest
    for (const side of [-1, 1]) {
      const bust = new THREE.Mesh(new THREE.SphereGeometry(0.066, 20, 16), suitMat);
      bust.scale.set(1.02, 0.92, 0.86);
      bust.position.set(side * 0.064, 0.275, 0.078);
      chest.add(bust);
    }
    // Gentle shoulder-to-neck line
    for (const side of [-1, 1]) {
      const trap = new THREE.Mesh(new THREE.CapsuleGeometry(0.032, 0.1, 6, 10), primaryLimbMat);
      trap.position.set(side * 0.088, 0.378, -0.015);
      trap.rotation.z = side * 0.92;
      chest.add(trap);
    }
  } else {
    // Soft natural shoulder/upper-back transition (no protruding chest spheres)
    for (const side of [-1, 1]) {
      const lat = new THREE.Mesh(new THREE.CapsuleGeometry(0.048, 0.12, 6, 10), secondaryMat);
      lat.position.set(side * 0.1, 0.23, -0.078);
      lat.rotation.z = side * 0.28;
      chest.add(lat);

      const trap = new THREE.Mesh(new THREE.CapsuleGeometry(0.038, 0.11, 6, 10), primaryLimbMat);
      trap.position.set(side * 0.1, 0.382, -0.018);
      trap.rotation.z = side * 0.88;
      chest.add(trap);
    }
  }

  // Glowing sternal core for Iron Man / G.One / Ra.One
  if (config.id === 'ironman' || config.id === 'g_one' || config.id === 'ra_one') {
    const core = new THREE.Mesh(
      new THREE.CylinderGeometry(0.036, 0.036, 0.02, 16),
      new THREE.MeshBasicMaterial({ color: config.emissiveColor }),
    );
    core.rotation.x = Math.PI / 2;
    core.position.set(0, 0.275, 0.155);
    chest.add(core);
  }

  // Optional flowing cape for Thor / Prince Vekar
  let cloak: THREE.Mesh | undefined;
  if (!options?.upperBodyOnly && (config.id === 'thor' || config.id === 'prince_vekar')) {
    const cMat = new THREE.MeshPhysicalMaterial({
      color: config.id === 'thor' ? '#7f1d1d' : '#450a0a',
      roughness: 0.82,
      sheen: 0.35,
      side: THREE.DoubleSide,
    });
    cloak = new THREE.Mesh(new THREE.PlaneGeometry(0.46, 1.18, 6, 10), cMat);
    cloak.position.set(0, -0.22, -0.18);
    cloak.rotation.x = 0.1;
    chest.add(cloak);
  }

  // Detailed Vibranium Shield strapped to Captain America's back (also hidden while thrown!)
  let shieldProp: THREE.Mesh | undefined;
  if (config.id === 'cap') {
    shieldProp = new THREE.Mesh(
      new THREE.CylinderGeometry(0.32, 0.32, 0.036, 32),
      new THREE.MeshPhysicalMaterial({
        color: '#b91c28',
        metalness: 0.85,
        roughness: 0.18,
        clearcoat: 1.0,
      }),
    );
    const whiteRing = new THREE.Mesh(
      new THREE.CylinderGeometry(0.245, 0.245, 0.04, 32),
      new THREE.MeshPhysicalMaterial({ color: '#f1f5f9', metalness: 0.72, roughness: 0.22 }),
    );
    const redInner = new THREE.Mesh(
      new THREE.CylinderGeometry(0.185, 0.185, 0.042, 32),
      new THREE.MeshPhysicalMaterial({ color: '#b91c28', metalness: 0.82, roughness: 0.2 }),
    );
    const blueCore = new THREE.Mesh(
      new THREE.CylinderGeometry(0.12, 0.12, 0.045, 32),
      new THREE.MeshPhysicalMaterial({ color: '#1d4ed8', metalness: 0.8, roughness: 0.22 }),
    );
    shieldProp.add(whiteRing, redInner, blueCore);
    shieldProp.rotation.x = Math.PI / 2;
    shieldProp.position.set(0, 0.24, -0.175);
    chest.add(shieldProp);
  }

  // Neck
  const neck = new THREE.Group();
  neck.position.set(0, 0.39, 0.01);
  chest.add(neck);
  const neckMesh = new THREE.Mesh(geos.neck, hasExposedSkinFace(config.id) ? skinMat : primaryLimbMat);
  if (isFemale) neckMesh.scale.set(0.84, 1.0, 0.84);
  neckMesh.castShadow = true;
  neck.add(neckMesh);

  // Head & Articulated Jawbone + Photorealistic Eyes/Brows
  const { head, jaw, leftEyelid, rightEyelid, leftBrow, rightBrow, leftEye, rightEye } = buildSculptedHead(
    config,
    textures,
    faceMat,
    skinMat,
    accentMat,
  );
  head.position.set(0, 0.19, 0.01);
  neck.add(head);

  // Left & Right Clavicles -> Shoulders (Deltoid) -> Upper Arm -> Elbow -> Forearm -> Hand
  const buildArm = (side: -1 | 1): { clavicle: THREE.Group; limb: LimbRig } => {
    const clavicle = new THREE.Group();
    clavicle.position.set(side * (isFemale ? 0.068 : 0.078), 0.352, 0.0);
    chest.add(clavicle);

    const collarBone = new THREE.Mesh(new THREE.CapsuleGeometry(isFemale ? 0.017 : 0.02, isFemale ? 0.1 : 0.12, 4, 8), primaryLimbMat);
    collarBone.rotation.z = Math.PI / 2;
    collarBone.position.set(side * 0.055, 0.01, 0.058);
    clavicle.add(collarBone);

    const shoulder = new THREE.Group();
    shoulder.position.set(side * (isFemale ? 0.152 : 0.175), -0.02, 0.0);
    clavicle.add(shoulder);

    // Natural Shoulder Cap (sleeker for female silhouette, balanced athletic for male)
    const deltoid = new THREE.Mesh(new THREE.SphereGeometry(isFemale ? 0.062 : 0.072, 16, 12), isMetallic ? accentMat : primaryLimbMat);
    deltoid.scale.set(isFemale ? 0.88 : 0.92, 1.12, isFemale ? 0.88 : 0.9);
    deltoid.position.set(side * 0.008, -0.022, 0);
    deltoid.castShadow = true;
    shoulder.add(deltoid);

    const upper = new THREE.Group();
    shoulder.add(upper);
    const bicepMesh = new THREE.Mesh(geos.bicep, primaryLimbMat);
    if (isFemale) bicepMesh.scale.set(0.84, 1.0, 0.84);
    bicepMesh.castShadow = true;
    upper.add(bicepMesh);

    // Elbow Anatomical Joint Hinge
    const elbow = new THREE.Group();
    elbow.position.set(0, -0.305, 0);
    upper.add(elbow);

    const elbowCap = new THREE.Mesh(new THREE.SphereGeometry(isFemale ? 0.036 : 0.042, 12, 10), secondaryMat);
    elbow.add(elbowCap);

    const lower = new THREE.Group();
    elbow.add(lower);
    const forearmMesh = new THREE.Mesh(geos.forearm, secondaryMat);
    if (isFemale) forearmMesh.scale.set(0.84, 1.0, 0.84);
    forearmMesh.castShadow = true;
    lower.add(forearmMesh);

    // Tactical wrist bracer
    const bracer = new THREE.Mesh(
      new THREE.CylinderGeometry(isFemale ? 0.035 : 0.04, isFemale ? 0.031 : 0.036, 0.08, 14),
      accentMat,
    );
    bracer.position.set(0, -0.22, 0);
    lower.add(bracer);

    // Sculpted Hand with Palm + Thumb + 4 Fingers
    const hand = buildSculptedHand(secondaryMat, accentMat, side);
    if (isFemale) hand.scale.setScalar(0.88);
    hand.position.set(0, -0.275, 0);
    lower.add(hand);

    return { clavicle, limb: { shoulder, upper, elbow, lower, hand } };
  };

  const leftA = buildArm(-1);
  const rightA = buildArm(1);

  // Glowing power energy orb mounted in right hand
  const weaponGlow = new THREE.Mesh(
    new THREE.SphereGeometry(0.11, 14, 12),
    new THREE.MeshBasicMaterial({
      color: config.powerColor,
      transparent: true,
      opacity: 0.0,
      blending: THREE.AdditiveBlending,
    }),
  );
  weaponGlow.position.set(0, -0.09, 0.04);
  rightA.limb.hand.add(weaponGlow);

  // Left & Right Legs (Hip -> Thigh -> Knee -> Calf -> Grounded Boot)
  const buildLeg = (side: -1 | 1): LimbRig => {
    const shoulder = new THREE.Group(); // Hip socket
    shoulder.position.set(side * (isFemale ? 0.118 : 0.112), -0.04, 0);
    if (!options?.upperBodyOnly) pelvis.add(shoulder);

    const upper = new THREE.Group();
    shoulder.add(upper);
    const thighMesh = new THREE.Mesh(geos.thigh, secondaryMat);
    thighMesh.scale.set(isFemale ? 0.98 : 1.02, 1.0, isFemale ? 1.02 : 1.04);
    thighMesh.castShadow = true;
    upper.add(thighMesh);

    // Knee Anatomical Joint & Patella Guard
    const elbow = new THREE.Group();
    elbow.position.set(0, -0.455, 0);
    upper.add(elbow);

    const kneeGuard = new THREE.Mesh(new THREE.BoxGeometry(isFemale ? 0.072 : 0.084, 0.086, 0.056), accentMat);
    kneeGuard.position.set(0, 0.0, 0.046);
    elbow.add(kneeGuard);

    const lower = new THREE.Group();
    elbow.add(lower);
    const calfMesh = new THREE.Mesh(geos.calf, primaryLimbMat);
    if (isFemale) calfMesh.scale.set(0.9, 1.0, 0.92);
    calfMesh.castShadow = true;
    lower.add(calfMesh);

    // Grounded Tactical Combat Boot (ankle y = 0.98 - 0.04 - 0.455 - 0.44 = ~0.045 -> sole flush at 0!)
    const hand = buildSculptedBoot(primaryLimbMat, soleMat, accentMat);
    if (isFemale) hand.scale.set(0.88, 0.98, 0.92);
    hand.position.set(0, -0.405, 0);
    lower.add(hand);

    return { shoulder, upper, elbow, lower, hand };
  };

  const leftLeg = buildLeg(-1);
  const rightLeg = buildLeg(1);

  return {
    root,
    pelvis,
    spine,
    chest,
    neck,
    head,
    jaw,
    leftClavicle: leftA.clavicle,
    rightClavicle: rightA.clavicle,
    leftArm: leftA.limb,
    rightArm: rightA.limb,
    leftLeg,
    rightLeg,
    leftEyelid,
    rightEyelid,
    leftBrow,
    rightBrow,
    leftEye,
    rightEye,
    weaponGlow,
    auraRing,
    cloak,
    shieldProp,
    hitFlashMats,
  };
}

/**
 * Animates the realistic hierarchical skeleton smoothly for talking, listening, walking, fighting, or driving!
 */
export function animateHumanSkeleton(
  rig: HumanSkeletonRig,
  mode: PoseMode,
  time: number,
  options?: {
    moveAmt?: number;
    attackAmt?: number;
    attackKind?: 'punch' | 'kick' | 'special';
    attackProgress?: number; // 0..1 forward timeline of active strike
    actorId?: RacerConfig['id'];
    steerAngle?: number;
    seed?: number;
    lookYaw?: number;
    emotion?: 'calm' | 'determined' | 'urgent' | 'angry' | 'heroic';
  },
) {
  const seed = options?.seed ?? 0;
  const move = options?.moveAmt ?? 0;
  const atk = options?.attackAmt ?? 0;
  const atkKind = options?.attackKind ?? 'special';
  const atkProg = Math.max(0, Math.min(1, options?.attackProgress ?? 0.5));
  const actorId = options?.actorId;
  const steer = options?.steerAngle ?? 0;
  const lookYaw = options?.lookYaw ?? 0;
  const emotion = options?.emotion ?? 'calm';

  const breath = Math.sin(time * 2.1 + seed) * 0.025;
  rig.chest.scale.set(1 + breath * 0.35, 1, 1 + breath * 0.7);
  rig.leftClavicle.rotation.z = breath * 0.8;
  rig.rightClavicle.rotation.z = -breath * 0.8;

  // Natural blinking every ~3.4–4.6 seconds + subtle eye micro-saccades
  if (rig.leftEyelid && rig.rightEyelid) {
    const blinkCycle = (time + seed * 1.7) % 3.85;
    const blinkAmt =
      blinkCycle < 0.09
        ? blinkCycle / 0.09
        : blinkCycle < 0.2
          ? 1 - (blinkCycle - 0.09) / 0.11
          : 0;
    const lidRot = blinkAmt * 1.15;
    rig.leftEyelid.rotation.x = lidRot;
    rig.rightEyelid.rotation.x = lidRot;
  }
  if (rig.leftEye && rig.rightEye) {
    const saccadeY = Math.sin(time * 0.85 + seed) * 0.055 + Math.sin(time * 2.7 + seed) * 0.015;
    const saccadeX = Math.cos(time * 1.15 + seed) * 0.025;
    rig.leftEye.rotation.set(saccadeX, saccadeY, 0);
    rig.rightEye.rotation.set(saccadeX, saccadeY, 0);
  }
  if (rig.leftBrow && rig.rightBrow) {
    const speakPulse = mode === 'talk' ? Math.sin(time * 4.5 + seed) * 0.004 : 0;
    if (emotion === 'angry') {
      rig.leftBrow.rotation.z = -0.26;
      rig.rightBrow.rotation.z = 0.26;
      rig.leftBrow.position.y = 0.086;
      rig.rightBrow.position.y = 0.086;
    } else if (emotion === 'urgent') {
      rig.leftBrow.rotation.z = 0.16;
      rig.rightBrow.rotation.z = -0.16;
      rig.leftBrow.position.y = 0.096 + speakPulse;
      rig.rightBrow.position.y = 0.096 + speakPulse;
    } else if (emotion === 'determined') {
      rig.leftBrow.rotation.z = -0.12;
      rig.rightBrow.rotation.z = 0.12;
      rig.leftBrow.position.y = 0.088 + speakPulse * 0.5;
      rig.rightBrow.position.y = 0.088 + speakPulse * 0.5;
    } else {
      rig.leftBrow.rotation.z = 0.04;
      rig.rightBrow.rotation.z = -0.04;
      rig.leftBrow.position.y = 0.092 + speakPulse;
      rig.rightBrow.position.y = 0.092 + speakPulse;
    }
  }

  if (mode === 'drive') {
    // Seated realistic driving pose with elbows bent and gloved hands gripping steering wheel!
    rig.spine.rotation.x = 0.08;
    rig.chest.rotation.z = -steer * 0.14;
    rig.head.rotation.y = -steer * 0.38;
    rig.head.rotation.x = 0.04;
    rig.jaw.rotation.x = 0;

    rig.leftArm.shoulder.rotation.set(-1.12, -0.22, -0.2);
    rig.leftArm.elbow.rotation.set(-0.55, 0, 0);
    rig.leftArm.hand.rotation.set(0.25, 0, 0.25);

    rig.rightArm.shoulder.rotation.set(-1.12, 0.22, 0.2);
    rig.rightArm.elbow.rotation.set(-0.55, 0, 0);
    rig.rightArm.hand.rotation.set(0.25, 0, -0.25);

    // Shift left/right elbow heights in sync with steering wheel turn
    rig.leftArm.shoulder.rotation.x += steer * 0.22;
    rig.rightArm.shoulder.rotation.x -= steer * 0.22;
    return;
  }

  if (mode === 'talk') {
    // Expressive phrase-cadenced speech (natural pauses between syllables!)
    const phraseGate = Math.max(0, Math.sin(time * 2.2 + seed * 1.4) + 0.35);
    const syllables =
      Math.abs(Math.sin(time * 9.8 + seed)) * 0.65 + Math.abs(Math.sin(time * 15.2 + seed * 2)) * 0.35;
    rig.jaw.rotation.x = Math.min(0.24, syllables * Math.min(1, phraseGate) * 0.24);

    rig.pelvis.position.y = 0.98 + Math.sin(time * 1.8 + seed) * 0.008;
    rig.spine.rotation.set(0.03 + Math.sin(time * 2.2) * 0.025, Math.sin(time * 1.4 + seed) * 0.075, Math.sin(time * 1.2) * 0.02);
    rig.chest.rotation.set(breath * 0.5, Math.sin(time * 1.6 + seed) * 0.08, 0);
    rig.head.rotation.set(
      -0.02 + Math.sin(time * 3.8 + seed) * 0.052,
      lookYaw + Math.sin(time * 1.8 + seed) * 0.1,
      Math.sin(time * 1.4 + seed) * 0.035,
    );

    // Natural conversational hand gestures (right hand emphasizing points!)
    rig.rightArm.shoulder.rotation.set(
      -0.55 + Math.sin(time * 3.4 + seed) * 0.22,
      0.18 + Math.cos(time * 2.6) * 0.13,
      0.18 + Math.sin(time * 2.1) * 0.07,
    );
    rig.rightArm.elbow.rotation.set(-1.12 + Math.sin(time * 3.9 + seed) * 0.2, 0, 0);
    rig.rightArm.hand.rotation.set(0.12, Math.sin(time * 4.1) * 0.2, -0.3);

    rig.leftArm.shoulder.rotation.set(
      -0.25 + Math.sin(time * 1.9 + seed) * 0.1,
      -0.12,
      -0.16,
    );
    rig.leftArm.elbow.rotation.set(-0.62 + Math.cos(time * 2.2) * 0.11, 0, 0);

    // Relaxed hero stance legs
    rig.leftLeg.shoulder.rotation.set(-0.04, 0, -0.05);
    rig.leftLeg.elbow.rotation.set(0.06, 0, 0);
    rig.rightLeg.shoulder.rotation.set(0.04, 0, 0.05);
    rig.rightLeg.elbow.rotation.set(0.04, 0, 0);
  } else if (mode === 'listen') {
    // Attentive listener: slight lean, subtle nod, closed jaw, folded/alert ready arms
    rig.jaw.rotation.x = 0.01;
    rig.spine.rotation.set(0.02, Math.sin(time * 1.0 + seed) * 0.04, 0);
    rig.head.rotation.set(
      Math.sin(time * 1.7 + seed) * 0.042,
      lookYaw + Math.sin(time * 0.9 + seed) * 0.055,
      0.028,
    );
    rig.rightArm.shoulder.rotation.set(-0.18, 0.12, 0.16);
    rig.rightArm.elbow.rotation.set(-0.65, 0, 0);
    rig.leftArm.shoulder.rotation.set(-0.22, -0.14, -0.16);
    rig.leftArm.elbow.rotation.set(-0.72, 0, 0);
    rig.leftLeg.shoulder.rotation.set(-0.02, 0, -0.06);
    rig.rightLeg.shoulder.rotation.set(0.03, 0, 0.06);
    rig.leftLeg.elbow.rotation.set(0.03, 0, 0);
    rig.rightLeg.elbow.rotation.set(0.03, 0, 0);
  } else {
    // Idle / Walk / Combat Attack Animation (Level 5 Arena!)
    const walkPhase = time * 10.5 + seed;
    const stride = Math.sin(walkPhase) * move;
    rig.jaw.rotation.x = atk > 0 ? 0.18 : 0;

    rig.pelvis.position.y = 0.98 + Math.abs(Math.cos(walkPhase)) * 0.04 * move;
    rig.spine.rotation.set(0.08 * move + atk * 0.18, -stride * 0.14, 0);
    rig.head.rotation.set(-0.04 * move, stride * 0.08 + lookYaw, 0);

    rig.leftLeg.shoulder.rotation.set(-stride * 0.58, 0, -0.03);
    rig.leftLeg.elbow.rotation.set(Math.max(0.04, stride * 0.65 + 0.12 * move), 0, 0);
    rig.rightLeg.shoulder.rotation.set(stride * 0.58, 0, 0.03);
    rig.rightLeg.elbow.rotation.set(Math.max(0.04, -stride * 0.65 + 0.12 * move), 0, 0);

    // Reset subtle chest twist cleanly before combat branches
    rig.chest.rotation.set(0, 0, 0);
    rig.head.rotation.set(-0.04 * move, stride * 0.08 + lookYaw, 0);

    if (atk > 0 && atkKind === 'punch') {
      // Crisp athletic jab / cross strike with torso torque & tucked guard hand!
      const snap = Math.sin(atkProg * Math.PI);
      const isLeft = Math.floor(seed * 7) % 2 === 1;
      rig.pelvis.position.y = 0.94;
      rig.spine.rotation.set(0.14 * snap, (isLeft ? 1 : -1) * 0.58 * snap, 0);
      rig.chest.rotation.set(0.06, (isLeft ? 1 : -1) * 0.36 * snap, 0);
      rig.head.rotation.set(-0.06, (isLeft ? -1 : 1) * 0.45 * snap + lookYaw, 0);

      rig.leftLeg.shoulder.rotation.set(-0.34, 0, -0.08);
      rig.leftLeg.elbow.rotation.set(0.32, 0, 0);
      rig.rightLeg.shoulder.rotation.set(0.3, 0, 0.08);
      rig.rightLeg.elbow.rotation.set(0.24, 0, 0);

      if (isLeft) {
        rig.leftArm.shoulder.rotation.set(-1.55 * snap - 0.15, 0.1, -0.05);
        rig.leftArm.elbow.rotation.set(-0.12, 0, 0);
        rig.rightArm.shoulder.rotation.set(-0.78, 0.35, 0.34);
        rig.rightArm.elbow.rotation.set(-1.42, 0, 0);
      } else {
        rig.rightArm.shoulder.rotation.set(-1.58 * snap - 0.15, -0.1, 0.05);
        rig.rightArm.elbow.rotation.set(-0.12, 0, 0);
        rig.leftArm.shoulder.rotation.set(-0.78, -0.35, -0.34);
        rig.leftArm.elbow.rotation.set(-1.42, 0, 0);
      }
      (rig.weaponGlow.material as THREE.MeshBasicMaterial).opacity = 0.55 * snap;
      rig.weaponGlow.scale.setScalar(0.95 + snap * 0.45);
    } else if (atk > 0 && atkKind === 'kick') {
      // High dynamic roundhouse / snap front kick with counter-balanced lean!
      const snap = Math.sin(atkProg * Math.PI);
      rig.pelvis.position.y = 0.96 + snap * 0.06;
      rig.spine.rotation.set(-0.26 * snap, -0.34 * snap, -0.18 * snap);
      rig.chest.rotation.set(-0.1 * snap, 0.18 * snap, -0.12 * snap);
      rig.head.rotation.set(0.14 * snap, lookYaw, 0.1 * snap);

      // Planted left leg
      rig.leftLeg.shoulder.rotation.set(0.12 * snap, -0.1, -0.08);
      rig.leftLeg.elbow.rotation.set(0.14, 0, 0);

      // Explosive right leg kick!
      rig.rightLeg.shoulder.rotation.set(-1.72 * snap - 0.1, 0.18 * snap, 0.24 * snap);
      rig.rightLeg.elbow.rotation.set(0.15 + (1 - snap) * 1.1, 0, 0);

      // Boxing guard arms counterbalancing the kick
      rig.leftArm.shoulder.rotation.set(-0.85, -0.22, -0.46);
      rig.leftArm.elbow.rotation.set(-1.15, 0, 0);
      rig.rightArm.shoulder.rotation.set(-0.48, 0.28, 0.42);
      rig.rightArm.elbow.rotation.set(-1.02, 0, 0);
      (rig.weaponGlow.material as THREE.MeshBasicMaterial).opacity = 0.28;
      rig.weaponGlow.scale.setScalar(0.8);
    } else if (atk > 0) {
      // Character-specific Signature Special Power Stance!
      const snap = Math.sin(atkProg * Math.PI);
      rig.pelvis.position.y = 0.93;
      rig.leftLeg.shoulder.rotation.set(-0.36 * snap, 0, -0.1);
      rig.leftLeg.elbow.rotation.set(0.32 * snap, 0, 0);
      rig.rightLeg.shoulder.rotation.set(0.28 * snap, 0, 0.1);
      rig.rightLeg.elbow.rotation.set(0.22 * snap, 0, 0);

      if (actorId === 'spiderman') {
        // Classic Spider-Man dual-wrist thwip web-shooting pose!
        rig.spine.rotation.set(0.24 * snap, 0, 0);
        rig.rightArm.shoulder.rotation.set(-1.48 * snap, -0.12, 0.08);
        rig.rightArm.elbow.rotation.set(-0.18, 0, 0);
        rig.leftArm.shoulder.rotation.set(-1.44 * snap, 0.12, -0.08);
        rig.leftArm.elbow.rotation.set(-0.22, 0, 0);
      } else if (actorId === 'ironman' || actorId === 'g_one' || actorId === 'ra_one' || actorId === 'widow') {
        // Dual palm forward repulsor / energy beam stance!
        rig.spine.rotation.set(-0.08 * snap, 0, 0);
        rig.rightArm.shoulder.rotation.set(-1.58 * snap, -0.08, 0.1);
        rig.rightArm.elbow.rotation.set(-0.06, 0, 0);
        rig.leftArm.shoulder.rotation.set(-1.58 * snap, 0.08, -0.1);
        rig.leftArm.elbow.rotation.set(-0.06, 0, 0);
      } else if (actorId === 'cap') {
        // Sweeping right-arm Vibranium shield throw with follow-through!
        rig.spine.rotation.set(0.14 * snap, -0.78 * snap, 0);
        rig.chest.rotation.set(0, -0.42 * snap, 0);
        rig.rightArm.shoulder.rotation.set(-1.42 * snap, 0.35 - atkProg * 0.9, 0.32);
        rig.rightArm.elbow.rotation.set(-0.14, 0, 0);
        rig.leftArm.shoulder.rotation.set(0.35 * snap, -0.2, -0.35);
        rig.leftArm.elbow.rotation.set(-0.85, 0, 0);
      } else if (actorId === 'thor') {
        // Mjolnir / Stormbreaker skyward lightning summon!
        rig.spine.rotation.set(-0.18 * snap, -0.2 * snap, 0);
        rig.rightArm.shoulder.rotation.set(-2.65 * snap, 0, 0.25);
        rig.rightArm.elbow.rotation.set(-0.12, 0, 0);
        rig.leftArm.shoulder.rotation.set(-0.6 * snap, -0.2, -0.3);
        rig.leftArm.elbow.rotation.set(-0.7, 0, 0);
      } else if (
        actorId === 'red_ranger' ||
        actorId === 'green_ranger' ||
        actorId === 'blue_ranger' ||
        actorId === 'yellow_ranger' ||
        actorId === 'pink_ranger' ||
        actorId === 'silver_ranger'
      ) {
        // Super Mega Saber golden slash arc!
        rig.spine.rotation.set(0.16 * snap, -0.68 * snap, 0);
        rig.rightArm.shoulder.rotation.set(-1.35 * snap, -0.45 + atkProg * 1.1, 0.35);
        rig.rightArm.elbow.rotation.set(-0.2, 0, 0);
        rig.leftArm.shoulder.rotation.set(-0.5, -0.15, -0.35);
        rig.leftArm.elbow.rotation.set(-0.9, 0, 0);
      } else {
        rig.spine.rotation.set(0.18 * snap, 0, 0);
        rig.rightArm.shoulder.rotation.set(-1.48 * snap, -0.1, 0.12);
        rig.rightArm.elbow.rotation.set(-0.22, 0, 0);
        rig.leftArm.shoulder.rotation.set(-0.35 * snap, -0.12, -0.2);
        rig.leftArm.elbow.rotation.set(-0.65, 0, 0);
      }
      (rig.weaponGlow.material as THREE.MeshBasicMaterial).opacity = 0.95;
      rig.weaponGlow.scale.setScalar(1.35 + Math.sin(time * 32) * 0.28);
    } else {
      rig.leftArm.shoulder.rotation.set(stride * 0.42 - 0.1, 0, -0.16);
      rig.leftArm.elbow.rotation.set(-0.42 - Math.abs(stride) * 0.25, 0, 0);
      rig.rightArm.shoulder.rotation.set(-stride * 0.42 - 0.16, 0, 0.16);
      rig.rightArm.elbow.rotation.set(-0.48 - Math.abs(stride) * 0.2, 0, 0);
      (rig.weaponGlow.material as THREE.MeshBasicMaterial).opacity = 0.35 + Math.sin(time * 6) * 0.15;
      rig.weaponGlow.scale.setScalar(0.85);
    }
  }

  if (rig.cloak) {
    rig.cloak.rotation.x = 0.12 + move * 0.28 + Math.sin(time * 3.8 + seed) * 0.06;
  }
}
