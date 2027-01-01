import * as THREE from 'three';
import { loadingTracker } from './loadingTracker';
import { loadCustomGlbModel } from './models';
import { applyFresnelRim, createCausticWaterMaterial, sampleGerstnerWaveHeight } from './shaders';
import type { TextureLibrary } from './textures';
import { ROAD_HALF_WIDTH, type MultiverseTrack } from './track';

/** Minimum calm water depth above the submerged track deck during boat levels (meters). */
export const BOAT_WATER_DEPTH_M = 1.45;

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface BuildingCollider {
  x: number;
  z: number;
  yMin: number;
  yMax: number;
  radius: number;
  label: string;
}

export interface WaterEnvOptions {
  hasFlood?: boolean;
  trackY?: number;
  sunDir?: THREE.Vector3;
  sunColor?: THREE.Color;
  skyColor?: THREE.Color;
  horizonColor?: THREE.Color;
  fogDensity?: number;
  boatFwdX?: number;
  boatFwdZ?: number;
  boatSpeed?: number;
  reflectionTexture?: THREE.Texture | null;
}

export interface AnimatedEnvironmentHandles {
  group: THREE.Group;
  waterOverlay: THREE.Mesh;
  arenaCenter: THREE.Vector3;
  buildingColliders: BuildingCollider[];
  update: (
    time: number,
    playerBiomeId: string,
    isWaterLevel: boolean,
    playerPos: THREE.Vector3,
    opts?: WaterEnvOptions,
  ) => void;
  dispose: () => void;
}

export function buildBiomeEnvironment(
  track: MultiverseTrack,
  textures: TextureLibrary,
  maxAnisotropy = 16,
): AnimatedEnvironmentHandles {
  const group = new THREE.Group();
  const rng = mulberry32(2026);
  const dummy = new THREE.Object3D();

  const windmillBlades: THREE.Object3D[] = [];
  const planets: { mesh: THREE.Object3D; spin: number }[] = [];
  let blackHoleDisk: THREE.Mesh | null = null;
  let auroraMesh: THREE.Mesh | null = null;
  let snowPoints: THREE.Points | null = null;
  const brazierFlames: THREE.Mesh[] = [];
  const desertFogSprites: { sprite: THREE.Sprite; baseX: number; baseZ: number; speed: number }[] = [];
  const buildingColliders: BuildingCollider[] = [];
  const cityProceduralTowers = new THREE.Group();
  const ancientProceduralZiggurats = new THREE.Group();
  const proceduralTreesGroup = new THREE.Group();
  const treePlacements: {
    pos: THREE.Vector3;
    rotX: number;
    rotY: number;
    rotZ: number;
    scaleX: number;
    scaleY: number;
    scaleZ: number;
    kind: 0 | 1;
    tint: THREE.Color;
  }[] = [];
  const disposableRoots: THREE.Object3D[] = [];
  let isDisposed = false;
  group.add(cityProceduralTowers, ancientProceduralZiggurats, proceduralTreesGroup);

  const placeOnBiome = (fraction: number, lateralOffset: number, yOffset = 0) => {
    const sample = track.sampleAt(fraction * track.totalLength);
    const pos = sample.position.clone().addScaledVector(sample.right, lateralOffset);
    pos.y += yOffset;
    return { pos, right: sample.right, tan: sample.tangent };
  };

  // =========================================================
  // 1. CITY BIOME (0.000 - 0.125): Glass Skyscrapers (also for Flying Level 2!)
  // =========================================================
  {
    const towerMats = textures.skyscraperFacades.map(
      (tex) =>
        new THREE.MeshStandardMaterial({
          map: tex,
          roughness: 0.22,
          metalness: 0.68,
          emissive: new THREE.Color('#20334f'),
          emissiveMap: tex,
          emissiveIntensity: 0.55,
        }),
    );
    const spireMat = new THREE.MeshStandardMaterial({ color: '#94a3b8', metalness: 0.85, roughness: 0.2 });

    for (let i = 0; i < 82; i++) {
      const f = 0.004 + rng() * 0.12;
      const side = rng() > 0.5 ? 1 : -1;
      // Place closer skyscrapers inside the wider flight zone too for thrilling dodge/deflect physics!
      const lat = side * (ROAD_HALF_WIDTH + 6 + rng() * 68);
      const { pos } = placeOnBiome(f, lat, -0.4);
      const w = 12 + rng() * 19;
      const d = 12 + rng() * 19;
      const h = 55 + rng() * 128;

      const mat = towerMats[Math.floor(rng() * towerMats.length)];
      const tower = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
      tower.position.set(pos.x, pos.y + h / 2, pos.z);
      tower.rotation.y = rng() * Math.PI * 2;
      cityProceduralTowers.add(tower);

      buildingColliders.push({
        x: pos.x,
        z: pos.z,
        yMin: pos.y - 2,
        yMax: pos.y + h + 8,
        radius: Math.max(w, d) * 0.54,
        label: 'Skyscraper',
      });

      if (h > 92) {
        const crown = new THREE.Mesh(new THREE.BoxGeometry(w * 0.68, h * 0.14, d * 0.68), mat);
        crown.position.set(pos.x, pos.y + h + h * 0.07, pos.z);
        crown.rotation.y = tower.rotation.y;
        cityProceduralTowers.add(crown);
        const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.7, 22, 8), spireMat);
        spire.position.set(pos.x, pos.y + h + h * 0.14 + 11, pos.z);
        cityProceduralTowers.add(spire);
      }
    }

    const poleMat = new THREE.MeshStandardMaterial({ color: '#475569', metalness: 0.7, roughness: 0.3 });
    const bulbMat = new THREE.MeshBasicMaterial({ color: '#fff3cc' });
    for (let i = 0; i < 24; i++) {
      const f = (i / 24) * 0.122;
      for (const side of [-1, 1]) {
        const { pos, right } = placeOnBiome(f, side * (ROAD_HALF_WIDTH + 1.8), 0);
        const lamp = new THREE.Group();
        lamp.position.copy(pos);
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.18, 8.5, 8), poleMat);
        pole.position.y = 4.25;
        const arm = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.18, 0.18), poleMat);
        arm.position.set(-side * 1.1, 8.4, 0);
        const bulb = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.16, 0.38), bulbMat);
        bulb.position.set(-side * 2.0, 8.26, 0);
        lamp.add(pole, arm, bulb);
        lamp.lookAt(pos.clone().add(right));
        lamp.rotateY(Math.PI / 2);
        group.add(lamp);
      }
    }

    // GTA VI-Style Instanced Coastal Palm Trees framing the City & Village boulevards
    const palmCount = 96;
    const trunkGeo = new THREE.CylinderGeometry(0.18, 0.34, 12.5, 7);
    trunkGeo.translate(0, 6.25, 0);
    const trunkMat = new THREE.MeshStandardMaterial({ color: '#6b5344', roughness: 0.94 });
    const frondGeo = new THREE.ConeGeometry(3.4, 2.2, 6);
    frondGeo.translate(0, 12.8, 0);
    const frondMat = new THREE.MeshStandardMaterial({ color: '#2b6b3a', roughness: 0.84 });
    applyFresnelRim(frondMat, '#86efac', 2.4, 0.28);
    const palmTrunks = new THREE.InstancedMesh(trunkGeo, trunkMat, palmCount);
    const palmFronds = new THREE.InstancedMesh(frondGeo, frondMat, palmCount);
    for (let i = 0; i < palmCount; i++) {
      const f = i < 64 ? 0.005 + (i / 64) * 0.118 : 0.128 + ((i - 64) / 32) * 0.06;
      const side = i % 2 === 0 ? -1 : 1;
      const lat = side * (ROAD_HALF_WIDTH + 3.2 + (i % 3) * 1.1);
      const { pos } = placeOnBiome(f, lat, -0.35);
      const rx = (rng() - 0.5) * 0.06;
      const ry = rng() * Math.PI * 2;
      const rz = side * -0.04;
      const sc = 0.72 + rng() * 0.36;
      dummy.position.copy(pos);
      dummy.rotation.set(rx, ry, rz);
      dummy.scale.setScalar(sc);
      dummy.updateMatrix();
      palmTrunks.setMatrixAt(i, dummy.matrix);
      palmFronds.setMatrixAt(i, dummy.matrix);
      treePlacements.push({
        pos: pos.clone(),
        rotX: rx,
        rotY: ry,
        rotZ: rz,
        scaleX: sc,
        scaleY: sc,
        scaleZ: sc,
        kind: i % 2 === 0 ? 0 : 1,
        tint: new THREE.Color().setHSL(0.28 + rng() * 0.05, 0.25, 0.88 + rng() * 0.12),
      });
    }
    palmTrunks.instanceMatrix.needsUpdate = true;
    palmFronds.instanceMatrix.needsUpdate = true;
    palmTrunks.frustumCulled = false;
    palmFronds.frustumCulled = false;
    proceduralTreesGroup.add(palmTrunks, palmFronds);

    // Reflective amber/cyan highway guardrail cat-eye bollards around the ENTIRE track!
    const bollardCount = 260;
    const bollardGeo = new THREE.BoxGeometry(0.22, 0.55, 0.14);
    const bollardMat = new THREE.MeshBasicMaterial({ color: '#ffd166' });
    const bollards = new THREE.InstancedMesh(bollardGeo, bollardMat, bollardCount);
    for (let i = 0; i < bollardCount; i++) {
      const f = i / bollardCount;
      const side = i % 2 === 0 ? -1 : 1;
      const { pos, right } = placeOnBiome(f, side * (ROAD_HALF_WIDTH - 0.65), 1.38);
      dummy.position.copy(pos);
      dummy.lookAt(pos.clone().add(right));
      dummy.scale.setScalar(1);
      dummy.updateMatrix();
      bollards.setMatrixAt(i, dummy.matrix);
    }
    bollards.instanceMatrix.needsUpdate = true;
    bollards.frustumCulled = false;
    group.add(bollards);
  }

  // =========================================================
  // 2. VILLAGE BIOME (0.125 - 0.250): Cottages & Windmills
  // =========================================================
  {
    const wallMat = new THREE.MeshStandardMaterial({ map: textures.stuccoWall, roughness: 0.85 });
    const roofMat = new THREE.MeshStandardMaterial({ map: textures.roofTile, roughness: 0.78 });
    const woodMat = new THREE.MeshStandardMaterial({ color: '#5c3d24', roughness: 0.9 });
    const stoneBaseMat = new THREE.MeshStandardMaterial({ color: '#70685c', roughness: 0.92 });

    for (let i = 0; i < 42; i++) {
      const f = 0.128 + rng() * 0.118;
      const side = rng() > 0.5 ? 1 : -1;
      const lat = side * (ROAD_HALF_WIDTH + 10 + rng() * 52);
      const { pos } = placeOnBiome(f, lat, -0.3);

      const house = new THREE.Group();
      house.position.copy(pos);
      house.rotation.y = rng() * Math.PI * 2;
      house.scale.setScalar(0.85 + rng() * 0.55);

      const base = new THREE.Mesh(new THREE.BoxGeometry(7.6, 1.0, 6.2), stoneBaseMat);
      base.position.y = 0.5;
      const walls = new THREE.Mesh(new THREE.BoxGeometry(7.2, 5.0, 5.8), wallMat);
      walls.position.y = 3.5;
      const roof = new THREE.Mesh(new THREE.ConeGeometry(5.6, 3.8, 4), roofMat);
      roof.position.y = 7.8;
      roof.rotation.y = Math.PI / 4;
      const chimney = new THREE.Mesh(new THREE.BoxGeometry(0.9, 2.4, 0.9), stoneBaseMat);
      chimney.position.set(1.8, 7.6, -0.9);
      house.add(base, walls, roof, chimney);
      group.add(house);
      buildingColliders.push({
        x: pos.x,
        z: pos.z,
        yMin: pos.y - 1,
        yMax: pos.y + 12,
        radius: 4.8 * house.scale.x,
        label: 'Village Building',
      });
    }

    for (let w = 0; w < 5; w++) {
      const f = 0.145 + w * 0.022;
      const side = w % 2 === 0 ? -1 : 1;
      const { pos } = placeOnBiome(f, side * (ROAD_HALF_WIDTH + 28), -0.3);
      const mill = new THREE.Group();
      mill.position.copy(pos);
      const tower = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 4.2, 16, 10), wallMat);
      tower.position.y = 8;
      const cap = new THREE.Mesh(new THREE.ConeGeometry(2.8, 3.2, 10), roofMat);
      cap.position.y = 17.5;
      const blades = new THREE.Group();
      blades.position.set(0, 14.5, 2.6);
      for (let b = 0; b < 4; b++) {
        const arm = new THREE.Mesh(new THREE.BoxGeometry(0.9, 9.5, 0.22), woodMat);
        arm.position.y = 4.6;
        const sail = new THREE.Mesh(
          new THREE.PlaneGeometry(2.1, 7.2),
          new THREE.MeshStandardMaterial({ color: '#f3e7d0', side: THREE.DoubleSide, roughness: 0.9 }),
        );
        sail.position.set(1.0, 5.2, 0.16);
        const holder = new THREE.Group();
        holder.rotation.z = (b * Math.PI) / 2;
        holder.add(arm, sail);
        blades.add(holder);
      }
      mill.add(tower, cap, blades);
      group.add(mill);
      windmillBlades.push(blades);
      buildingColliders.push({
        x: pos.x,
        z: pos.z,
        yMin: pos.y - 1,
        yMax: pos.y + 20,
        radius: 4.5,
        label: 'Windmill',
      });
    }
  }

  // =========================================================
  // 3. DENSE FOREST BIOME (0.250 - 0.375): Instanced Redwoods w/ SSS rim
  // =========================================================
  {
    const treeCount = 460;
    const trunkGeo = new THREE.CylinderGeometry(0.45, 0.95, 11, 7);
    trunkGeo.translate(0, 5.5, 0);
    const trunkMat = new THREE.MeshStandardMaterial({ color: '#4c321f', roughness: 0.95 });

    const foliageLowGeo = new THREE.ConeGeometry(4.6, 11.5, 8);
    foliageLowGeo.translate(0, 12.2, 0);
    const foliageMidGeo = new THREE.ConeGeometry(3.6, 9.8, 8);
    foliageMidGeo.translate(0, 18.2, 0);
    const foliageTopGeo = new THREE.ConeGeometry(2.3, 8.0, 8);
    foliageTopGeo.translate(0, 23.0, 0);

    const foliageMat = new THREE.MeshStandardMaterial({ color: '#265c32', roughness: 0.88 });
    applyFresnelRim(foliageMat, '#72c968', 2.8, 0.28); // Subtle foliage SSS backlight!

    const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, treeCount);
    const lowCones = new THREE.InstancedMesh(foliageLowGeo, foliageMat, treeCount);
    const midCones = new THREE.InstancedMesh(foliageMidGeo, foliageMat, treeCount);
    const topCones = new THREE.InstancedMesh(foliageTopGeo, foliageMat, treeCount);

    const tint = new THREE.Color();
    for (let i = 0; i < treeCount; i++) {
      const f = 0.251 + rng() * 0.123;
      const side = rng() > 0.5 ? 1 : -1;
      const lat = side * (ROAD_HALF_WIDTH + 4.5 + Math.pow(rng(), 0.82) * 110);
      const { pos } = placeOnBiome(f, lat, -0.5);
      const sc = 0.72 + rng() * 1.15;
      const ry = rng() * Math.PI * 2;
      const sx = sc * (0.85 + rng() * 0.25);
      const sy = sc * (0.9 + rng() * 0.4);
      const sz = sc * (0.85 + rng() * 0.25);
      dummy.position.copy(pos);
      dummy.rotation.set(0, ry, 0);
      dummy.scale.set(sx, sy, sz);
      dummy.updateMatrix();
      trunks.setMatrixAt(i, dummy.matrix);
      lowCones.setMatrixAt(i, dummy.matrix);
      midCones.setMatrixAt(i, dummy.matrix);
      topCones.setMatrixAt(i, dummy.matrix);

      tint.setHSL(0.28 + rng() * 0.09, 0.45 + rng() * 0.25, 0.19 + rng() * 0.16);
      lowCones.setColorAt(i, tint);
      midCones.setColorAt(i, tint.clone().offsetHSL(0, 0, 0.04));
      topCones.setColorAt(i, tint.clone().offsetHSL(0, 0, 0.07));

      treePlacements.push({
        pos: pos.clone(),
        rotX: 0,
        rotY: ry,
        rotZ: 0,
        scaleX: sx,
        scaleY: sy,
        scaleZ: sz,
        kind: rng() > 0.42 ? 0 : 1,
        tint: new THREE.Color().setHSL(0.24 + rng() * 0.11, 0.22 + rng() * 0.16, 0.82 + rng() * 0.18),
      });
    }
    [trunks, lowCones, midCones, topCones].forEach((m) => {
      m.instanceMatrix.needsUpdate = true;
      if (m.instanceColor) m.instanceColor.needsUpdate = true;
      m.frustumCulled = false;
      proceduralTreesGroup.add(m);
    });
  }

  // =========================================================
  // 4. SAHARA DESERT (0.375 - 0.500): PBR Dunes, Mesas & VOLUMETRIC FOG!
  // =========================================================
  {
    const dunePbr = textures.biomePbr.desert;
    const duneMat = new THREE.MeshStandardMaterial({
      color: '#d89b56',
      normalMap: dunePbr.normalMap,
      roughnessMap: dunePbr.roughnessMap,
      normalScale: new THREE.Vector2(1.4, 1.4),
      roughness: 0.96,
      metalness: 0.02,
    });
    const mesaMat = new THREE.MeshStandardMaterial({
      color: '#a85d38',
      normalMap: dunePbr.normalMap,
      roughness: 0.93,
      metalness: 0.03,
    });

    const sandstoneGeo = new THREE.CylinderGeometry(16, 28, 36, 9);
    const mesaMesh = new THREE.InstancedMesh(sandstoneGeo, mesaMat, 28);
    for (let i = 0; i < 28; i++) {
      const f = 0.378 + rng() * 0.118;
      const side = rng() > 0.5 ? 1 : -1;
      const lat = side * (ROAD_HALF_WIDTH + 38 + rng() * 98);
      const { pos } = placeOnBiome(f, lat, -2);
      dummy.position.set(pos.x, pos.y + 12, pos.z);
      dummy.rotation.set(0, rng() * Math.PI * 2, 0);
      dummy.scale.set(0.75 + rng() * 1.1, 0.7 + rng() * 1.45, 0.75 + rng() * 1.1);
      dummy.updateMatrix();
      mesaMesh.setMatrixAt(i, dummy.matrix);
    }
    mesaMesh.instanceMatrix.needsUpdate = true;
    mesaMesh.frustumCulled = false;
    group.add(mesaMesh);

    const duneGeo = new THREE.SphereGeometry(26, 16, 12);
    const dunes = new THREE.InstancedMesh(duneGeo, duneMat, 55);
    for (let i = 0; i < 55; i++) {
      const f = 0.376 + rng() * 0.122;
      const side = rng() > 0.5 ? 1 : -1;
      const lat = side * (ROAD_HALF_WIDTH + 18 + rng() * 92);
      const { pos } = placeOnBiome(f, lat, -8);
      dummy.position.copy(pos);
      dummy.rotation.set(0, rng() * Math.PI, 0);
      dummy.scale.set(1.2 + rng() * 1.5, 0.38 + rng() * 0.42, 0.9 + rng() * 1.4);
      dummy.updateMatrix();
      dunes.setMatrixAt(i, dummy.matrix);
    }
    dunes.instanceMatrix.needsUpdate = true;
    dunes.frustumCulled = false;
    group.add(dunes);

    // Volumetric Swirling Golden Desert Dust Fog Plumes!
    for (let i = 0; i < 38; i++) {
      const f = 0.38 + rng() * 0.115;
      const lat = (rng() - 0.5) * 95;
      const { pos } = placeOnBiome(f, lat, 5 + rng() * 10);
      const sp = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: textures.fogPuff,
          color: '#f2c078',
          transparent: true,
          opacity: 0.28 + rng() * 0.2,
          depthWrite: false,
        }),
      );
      sp.position.copy(pos);
      sp.scale.set(42 + rng() * 38, 16 + rng() * 12, 1);
      group.add(sp);
      desertFogSprites.push({ sprite: sp, baseX: pos.x, baseZ: pos.z, speed: 0.4 + rng() * 0.5 });
    }
  }

  // =========================================================
  // 5. ALPINE MOUNTAINS (0.500 - 0.625): Jagged Snow-Cap Peaks
  // =========================================================
  {
    const mPbr = textures.biomePbr.mountains;
    const rockMat = new THREE.MeshStandardMaterial({
      color: '#5c6472',
      normalMap: mPbr.normalMap,
      roughness: 0.92,
      flatShading: true,
    });
    const snowMat = new THREE.MeshStandardMaterial({ color: '#f0f6fc', roughness: 0.62, flatShading: true });
    applyFresnelRim(snowMat, '#bae6fd', 2.4, 0.32);

    for (let i = 0; i < 48; i++) {
      const f = 0.502 + rng() * 0.12;
      const side = rng() > 0.5 ? 1 : -1;
      const lat = side * (ROAD_HALF_WIDTH + 32 + rng() * 115);
      const { pos } = placeOnBiome(f, lat, -8);
      const r = 24 + rng() * 34;
      const h = 65 + rng() * 125;
      const peak = new THREE.Group();
      peak.position.copy(pos);
      const baseRock = new THREE.Mesh(new THREE.ConeGeometry(r, h, 7), rockMat);
      baseRock.position.y = h / 2;
      baseRock.rotation.y = rng() * Math.PI * 2;
      const capH = h * 0.38;
      const cap = new THREE.Mesh(new THREE.ConeGeometry(r * 0.41, capH, 7), snowMat);
      cap.position.y = h - capH / 2 + 0.5;
      cap.rotation.y = baseRock.rotation.y;
      peak.add(baseRock, cap);
      group.add(peak);
    }
  }

  // =========================================================
  // 6. ARCTIC ICEBERG GLACIER (0.625 - 0.750): Subsurface Icebergs + Aurora
  // =========================================================
  {
    const iceMat = new THREE.MeshPhysicalMaterial({
      color: '#a2e4ff',
      roughness: 0.15,
      metalness: 0.08,
      clearcoat: 1.0,
      clearcoatRoughness: 0.06,
      flatShading: true,
    });
    // Backlit cyan Subsurface Scattering glow on glacier icebergs!
    applyFresnelRim(iceMat, '#38e8ff', 2.2, 0.75);

    const bergGeo = new THREE.DodecahedronGeometry(12, 0);
    const bergs = new THREE.InstancedMesh(bergGeo, iceMat, 56);
    const tint = new THREE.Color();
    for (let i = 0; i < 56; i++) {
      const f = 0.626 + rng() * 0.121;
      const side = rng() > 0.5 ? 1 : -1;
      const lat = side * (ROAD_HALF_WIDTH + 10 + rng() * 98);
      const { pos } = placeOnBiome(f, lat, -1.5);
      const sx = 0.8 + rng() * 1.9;
      const sy = 1.1 + rng() * 3.8;
      const sz = 0.8 + rng() * 1.9;
      dummy.position.set(pos.x, pos.y + sy * 5.2, pos.z);
      dummy.rotation.set(rng() * 0.3, rng() * Math.PI * 2, rng() * 0.3);
      dummy.scale.set(sx, sy, sz);
      dummy.updateMatrix();
      bergs.setMatrixAt(i, dummy.matrix);
      tint.setHSL(0.54 + rng() * 0.04, 0.72, 0.72 + rng() * 0.22);
      bergs.setColorAt(i, tint);
    }
    bergs.instanceMatrix.needsUpdate = true;
    if (bergs.instanceColor) bergs.instanceColor.needsUpdate = true;
    bergs.frustumCulled = false;
    group.add(bergs);

    const auroraCenter = placeOnBiome(0.688, 0, 145).pos;
    auroraMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(190, 220, 62, 48, 1, true, 0, Math.PI * 1.2),
      new THREE.MeshBasicMaterial({
        color: '#34d399',
        transparent: true,
        opacity: 0.28,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    auroraMesh.position.copy(auroraCenter);
    auroraMesh.rotation.y = Math.PI * 0.5;
    group.add(auroraMesh);

    const snowCount = 700;
    const snowPos = new Float32Array(snowCount * 3);
    for (let i = 0; i < snowCount; i++) {
      const f = 0.625 + rng() * 0.125;
      const p = placeOnBiome(f, (rng() - 0.5) * 90, 2 + rng() * 38).pos;
      snowPos[i * 3] = p.x;
      snowPos[i * 3 + 1] = p.y;
      snowPos[i * 3 + 2] = p.z;
    }
    const snowGeo = new THREE.BufferGeometry();
    snowGeo.setAttribute('position', new THREE.BufferAttribute(snowPos, 3));
    snowPoints = new THREE.Points(
      snowGeo,
      new THREE.PointsMaterial({ color: '#eefaff', size: 0.9, transparent: true, opacity: 0.8 }),
    );
    snowPoints.frustumCulled = false;
    group.add(snowPoints);
  }

  // PBR-Textured Gerstner Ocean Plane (tracks cleanly beneath player during Water/Boat & Flood levels!)
  const waterMat = createCausticWaterMaterial({
    normalMap: textures.waterNormal,
    roughnessMap: textures.waterRoughness,
    foamMap: textures.waterFoam,
  });
  const waterOverlay = new THREE.Mesh(new THREE.PlaneGeometry(540, 540, 96, 96), waterMat);
  waterOverlay.rotation.x = -Math.PI / 2;
  waterOverlay.visible = false;
  waterOverlay.frustumCulled = false;
  group.add(waterOverlay);

  // Submerged PBR rippled seabed floor visible through shallow turquoise water (>= 1.45m deep!)
  const seabedMat = new THREE.MeshStandardMaterial({
    map: textures.seabedMap,
    normalMap: textures.seabedNormal,
    normalScale: new THREE.Vector2(0.8, 0.8),
    roughness: 0.86,
    metalness: 0.04,
  });
  const seabedPlane = new THREE.Mesh(new THREE.PlaneGeometry(540, 540, 1, 1), seabedMat);
  seabedPlane.rotation.x = -Math.PI / 2;
  seabedPlane.visible = false;
  seabedPlane.frustumCulled = false;
  seabedPlane.receiveShadow = true;
  group.add(seabedPlane);

  // Procedural Instanced Flood & Boat Corridor Props (buoys, wreckage crates, sea-rocks/floes)
  const waterPropsGroup = new THREE.Group();
  waterPropsGroup.visible = false;
  group.add(waterPropsGroup);

  const buoyCount = 48;
  const buoyGeo = new THREE.CylinderGeometry(0.46, 0.62, 1.85, 14);
  const buoyMat = new THREE.MeshStandardMaterial({
    map: textures.buoyStripe,
    roughness: 0.42,
    metalness: 0.18,
  });
  const buoyInst = new THREE.InstancedMesh(buoyGeo, buoyMat, buoyCount);
  buoyInst.frustumCulled = false;
  const buoyBeaconGeo = new THREE.SphereGeometry(0.18, 10, 8);
  const buoyBeaconMat = new THREE.MeshBasicMaterial({ color: '#ffae38' });
  const buoyBeaconInst = new THREE.InstancedMesh(buoyBeaconGeo, buoyBeaconMat, buoyCount);
  buoyBeaconInst.frustumCulled = false;
  waterPropsGroup.add(buoyInst, buoyBeaconInst);

  interface FloatProp {
    x: number;
    z: number;
    baseY: number;
    yaw: number;
    scale: number;
    phase: number;
  }
  const buoyData: FloatProp[] = [];
  for (let i = 0; i < buoyCount; i++) {
    const f = (i / buoyCount) * 0.99;
    const side = i % 2 === 0 ? -1 : 1;
    const lat = side * (ROAD_HALF_WIDTH + 4.8 + rng() * 3.5);
    const { pos } = placeOnBiome(f, lat, 0);
    buoyData.push({
      x: pos.x,
      z: pos.z,
      baseY: pos.y,
      yaw: rng() * Math.PI * 2,
      scale: 0.85 + rng() * 0.45,
      phase: rng() * Math.PI * 2,
    });
  }

  const debrisCount = 64;
  const debrisGeo = new THREE.BoxGeometry(1.4, 0.72, 1.9);
  const debrisMat = new THREE.MeshStandardMaterial({
    map: textures.biomePbr.village.map,
    normalMap: textures.biomePbr.village.normalMap,
    roughness: 0.78,
    metalness: 0.12,
  });
  const debrisInst = new THREE.InstancedMesh(debrisGeo, debrisMat, debrisCount);
  debrisInst.frustumCulled = false;
  const debrisTint = new THREE.Color();
  const debrisData: FloatProp[] = [];
  for (let i = 0; i < debrisCount; i++) {
    const f = rng();
    const side = rng() > 0.5 ? 1 : -1;
    const lat = side * (ROAD_HALF_WIDTH + 7.5 + rng() * 44);
    const { pos } = placeOnBiome(f, lat, 0);
    debrisData.push({
      x: pos.x,
      z: pos.z,
      baseY: pos.y,
      yaw: rng() * Math.PI * 2,
      scale: 0.65 + rng() * 1.45,
      phase: rng() * Math.PI * 2,
    });
    debrisTint.setHSL(0.08 + rng() * 0.08, 0.25 + rng() * 0.2, 0.42 + rng() * 0.25);
    debrisInst.setColorAt(i, debrisTint);
  }
  if (debrisInst.instanceColor) debrisInst.instanceColor.needsUpdate = true;
  waterPropsGroup.add(debrisInst);

  const floeCount = 44;
  const floeGeo = new THREE.DodecahedronGeometry(2.6, 0);
  const floeMat = new THREE.MeshPhysicalMaterial({
    color: '#bae6fd',
    roughness: 0.24,
    metalness: 0.06,
    clearcoat: 0.9,
    clearcoatRoughness: 0.12,
    flatShading: true,
  });
  const floeInst = new THREE.InstancedMesh(floeGeo, floeMat, floeCount);
  floeInst.frustumCulled = false;
  const floeData: FloatProp[] = [];
  for (let i = 0; i < floeCount; i++) {
    const f = rng();
    const side = rng() > 0.5 ? 1 : -1;
    const lat = side * (ROAD_HALF_WIDTH + 18 + rng() * 72);
    const { pos } = placeOnBiome(f, lat, 0);
    floeData.push({
      x: pos.x,
      z: pos.z,
      baseY: pos.y,
      yaw: rng() * Math.PI * 2,
      scale: 0.75 + rng() * 1.9,
      phase: rng() * Math.PI * 2,
    });
    debrisTint.setHSL(0.54 + rng() * 0.05, 0.45 + rng() * 0.2, 0.72 + rng() * 0.22);
    floeInst.setColorAt(i, debrisTint);
  }
  if (floeInst.instanceColor) floeInst.instanceColor.needsUpdate = true;
  waterPropsGroup.add(floeInst);

  // =========================================================
  // 7. ANCIENT LOST CITY (0.750 - 0.875) + LEVEL 5 BOSS ARENA!
  // =========================================================
  const arenaCenter = new THREE.Vector3(0, 180, 0);
  {
    const stoneMat = new THREE.MeshStandardMaterial({
      map: textures.ancientStone,
      normalMap: textures.biomePbr.ancient.normalMap,
      roughness: 0.86,
      metalness: 0.04,
    });
    const flameMat = new THREE.MeshBasicMaterial({ color: '#ff8a24' });

    for (let p = 0; p < 6; p++) {
      const f = 0.76 + p * 0.02;
      const side = p % 2 === 0 ? -1 : 1;
      const { pos } = placeOnBiome(f, side * (ROAD_HALF_WIDTH + 48), -0.5);
      const zig = new THREE.Group();
      zig.position.copy(pos);
      for (let tier = 0; tier < 4; tier++) {
        const size = 44 - tier * 9;
        const block = new THREE.Mesh(new THREE.BoxGeometry(size, 7.5, size), stoneMat);
        block.position.y = tier * 7.5 + 3.75;
        zig.add(block);
      }
      ancientProceduralZiggurats.add(zig);
    }

    for (let i = 0; i < 32; i++) {
      const f = 0.753 + (i / 32) * 0.118;
      for (const side of [-1, 1]) {
        const { pos } = placeOnBiome(f, side * (ROAD_HALF_WIDTH + 4.8), -0.2);
        const col = new THREE.Group();
        col.position.copy(pos);
        const plinth = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.2, 2.6), stoneMat);
        plinth.position.y = 0.6;
        const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 1.05, 11.5, 12), stoneMat);
        shaft.position.y = 6.95;
        const cap = new THREE.Mesh(new THREE.BoxGeometry(2.9, 1.1, 2.9), stoneMat);
        cap.position.y = 13.0;
        col.add(plinth, shaft, cap);
        if (i % 2 === 0) {
          const flame = new THREE.Mesh(new THREE.ConeGeometry(0.65, 2.0, 8), flameMat);
          flame.position.y = 14.5;
          col.add(flame);
          brazierFlames.push(flame);
        }
        group.add(col);
        buildingColliders.push({
          x: pos.x,
          z: pos.z,
          yMin: pos.y - 1,
          yMax: pos.y + 15,
          radius: 1.9,
          label: 'Ancient Pillar',
        });
      }
    }

    // Dedicated Sky-Floating Ancient Stone Battle Arena for Level 5 Face-to-Face Combat!
    const arenaFloor = new THREE.Mesh(new THREE.CylinderGeometry(34, 38, 3, 40), stoneMat);
    arenaFloor.position.set(arenaCenter.x, arenaCenter.y - 1.5, arenaCenter.z);
    arenaFloor.receiveShadow = true;
    group.add(arenaFloor);

    const ringGlow = new THREE.Mesh(
      new THREE.TorusGeometry(33.2, 0.45, 12, 64),
      new THREE.MeshBasicMaterial({ color: '#f59e0b' }),
    );
    ringGlow.rotation.x = Math.PI / 2;
    ringGlow.position.set(arenaCenter.x, arenaCenter.y + 0.2, arenaCenter.z);
    group.add(ringGlow);

    for (let k = 0; k < 12; k++) {
      const a = (k / 12) * Math.PI * 2;
      const col = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.35, 14, 10), stoneMat);
      col.position.set(arenaCenter.x + Math.cos(a) * 32, arenaCenter.y + 7, arenaCenter.z + Math.sin(a) * 32);
      const flame = new THREE.Mesh(new THREE.ConeGeometry(0.75, 2.4, 8), flameMat);
      flame.position.set(col.position.x, arenaCenter.y + 15.2, col.position.z);
      group.add(col, flame);
      brazierFlames.push(flame);
    }
  }

  // =========================================================
  // 8. DEEP SPACE HIGHWAY (0.875 - 1.000): Stars, Textured Planets & BLACK HOLE!
  // =========================================================
  {
    const spaceCenter = placeOnBiome(0.94, 0, 20).pos;
    const starCount = 3800;
    const starPos = new Float32Array(starCount * 3);
    const starCol = new Float32Array(starCount * 3);
    const c = new THREE.Color();
    for (let i = 0; i < starCount; i++) {
      const radius = 950 + rng() * 1400;
      const theta = rng() * Math.PI * 2;
      const phi = Math.acos(2 * rng() - 1);
      starPos[i * 3] = spaceCenter.x + radius * Math.sin(phi) * Math.cos(theta);
      starPos[i * 3 + 1] = Math.abs(radius * Math.cos(phi)) * 0.85 - 220;
      starPos[i * 3 + 2] = spaceCenter.z + radius * Math.sin(phi) * Math.sin(theta);
      c.setHSL(0.55 + rng() * 0.16, rng() > 0.7 ? 0.55 : 0.1, 0.75 + rng() * 0.25);
      starCol[i * 3] = c.r;
      starCol[i * 3 + 1] = c.g;
      starCol[i * 3 + 2] = c.b;
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
    starGeo.setAttribute('color', new THREE.BufferAttribute(starCol, 3));
    const stars = new THREE.Points(
      starGeo,
      new THREE.PointsMaterial({ size: 5.5, vertexColors: true, transparent: true, opacity: 0.92, depthWrite: false }),
    );
    stars.frustumCulled = false;
    group.add(stars);

    const e2Mat = new THREE.MeshStandardMaterial({
      map: textures.earth2Map,
      roughness: 0.58,
      emissive: new THREE.Color('#0c4f6b'),
      emissiveIntensity: 0.28,
    });
    applyFresnelRim(e2Mat, '#38e8ff', 2.8, 0.75);
    const earth2 = new THREE.Mesh(new THREE.SphereGeometry(125, 48, 36), e2Mat);
    earth2.position.copy(placeOnBiome(0.96, 210, 120).pos);
    group.add(earth2);
    planets.push({ mesh: earth2, spin: 0.045 });

    const earth1 = new THREE.Mesh(
      new THREE.SphereGeometry(95, 42, 32),
      new THREE.MeshStandardMaterial({ map: textures.earth1Map, roughness: 0.62 }),
    );
    earth1.position.copy(placeOnBiome(0.895, -240, 110).pos);
    group.add(earth1);
    planets.push({ mesh: earth1, spin: 0.035 });

    const gasGiant = new THREE.Mesh(
      new THREE.SphereGeometry(88, 42, 32),
      new THREE.MeshStandardMaterial({ map: textures.gasGiantMap, roughness: 0.72 }),
    );
    gasGiant.position.copy(placeOnBiome(0.915, 295, 165).pos);
    const ringGeo = new THREE.RingGeometry(118, 198, 64);
    const ringPosAttr = ringGeo.attributes.position;
    const ringUvAttr = ringGeo.attributes.uv;
    for (let i = 0; i < ringPosAttr.count; i++) {
      const rx = ringPosAttr.getX(i);
      const ry = ringPosAttr.getY(i);
      ringUvAttr.setXY(i, (Math.sqrt(rx * rx + ry * ry) - 118) / (198 - 118), 0.5);
    }
    const rings = new THREE.Mesh(
      ringGeo,
      new THREE.MeshBasicMaterial({ map: textures.saturnRingMap, transparent: true, side: THREE.DoubleSide, depthWrite: false }),
    );
    rings.rotation.x = Math.PI / 2 - 0.34;
    rings.rotation.y = 0.25;
    gasGiant.add(rings);
    group.add(gasGiant);
    planets.push({ mesh: gasGiant, spin: 0.025 });

    const mars = new THREE.Mesh(
      new THREE.SphereGeometry(56, 36, 28),
      new THREE.MeshStandardMaterial({ map: textures.marsMap, roughness: 0.88 }),
    );
    mars.position.copy(placeOnBiome(0.955, -210, 95).pos);
    group.add(mars);
    planets.push({ mesh: mars, spin: 0.06 });

    const bhPos = placeOnBiome(0.932, -165, 130).pos;
    const blackHole = new THREE.Group();
    blackHole.position.copy(bhPos);
    blackHole.lookAt(spaceCenter);
    blackHole.add(new THREE.Mesh(new THREE.SphereGeometry(42, 36, 32), new THREE.MeshBasicMaterial({ color: '#000000' })));
    blackHole.add(
      new THREE.Mesh(
        new THREE.TorusGeometry(45, 2.8, 16, 64),
        new THREE.MeshBasicMaterial({ color: '#ffd080', transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending }),
      ),
    );
    blackHoleDisk = new THREE.Mesh(
      new THREE.RingGeometry(48, 118, 64),
      new THREE.MeshBasicMaterial({
        color: '#ff9033',
        transparent: true,
        opacity: 0.8,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    blackHoleDisk.rotation.x = Math.PI / 2.4;
    blackHoleDisk.add(
      new THREE.Mesh(
        new THREE.RingGeometry(44, 72, 64),
        new THREE.MeshBasicMaterial({
          color: '#fff1cc',
          transparent: true,
          opacity: 0.85,
          side: THREE.DoubleSide,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        }),
      ),
    );
    blackHole.add(blackHoleDisk);
    group.add(blackHole);

    const astGeo = new THREE.DodecahedronGeometry(6.5, 0);
    const astMat = new THREE.MeshStandardMaterial({ color: '#6b645c', roughness: 0.94, flatShading: true });
    const asteroids = new THREE.InstancedMesh(astGeo, astMat, 48);
    for (let i = 0; i < 48; i++) {
      const f = 0.88 + rng() * 0.115;
      const side = rng() > 0.5 ? 1 : -1;
      const { pos } = placeOnBiome(f, side * (ROAD_HALF_WIDTH + 22 + rng() * 140), (rng() - 0.3) * 85);
      dummy.position.copy(pos);
      dummy.rotation.set(rng() * Math.PI, rng() * Math.PI, rng() * Math.PI);
      dummy.scale.set(0.6 + rng() * 1.9, 0.6 + rng() * 1.6, 0.6 + rng() * 1.8);
      dummy.updateMatrix();
      asteroids.setMatrixAt(i, dummy.matrix);
    }
    asteroids.instanceMatrix.needsUpdate = true;
    asteroids.frustumCulled = false;
    group.add(asteroids);
  }

  // =========================================================
  // 9. ASYNC OPTIMIZED BIOME 3D MODELS (Cyberpunk City + Destroyed Ancient City)
  // =========================================================
  const prepareBiomeModel = (
    raw: THREE.Group,
    targetSpanM: number,
    opts: { isAncient?: boolean },
  ) => {
    raw.traverse((obj) => {
      if (!(obj as THREE.Mesh).isMesh) return;
      const m = obj as THREE.Mesh;
      m.castShadow = false;
      m.receiveShadow = true;
      const mats = Array.isArray(m.material) ? m.material : [m.material];
      for (const mat of mats) {
        if (!mat) continue;
        mat.side = THREE.DoubleSide;
        const std = mat as THREE.MeshStandardMaterial;
        if ('envMapIntensity' in std) {
          std.envMapIntensity = opts.isAncient ? 0.85 : 1.15;
        }
        if (!opts.isAncient && std.emissiveMap) {
          std.emissiveIntensity = Math.max(std.emissiveIntensity ?? 1, 1.35);
        }
        if (opts.isAncient && 'roughness' in std) {
          std.roughness = Math.max(std.roughness, 0.78);
        }
        for (const tex of [std.map, std.normalMap, std.roughnessMap, std.metalnessMap, std.emissiveMap]) {
          if (tex) {
            tex.anisotropy = maxAnisotropy;
            tex.needsUpdate = true;
          }
        }
        mat.needsUpdate = true;
      }
    });

    raw.updateMatrixWorld(true);
    const rawBox = new THREE.Box3();
    raw.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) rawBox.expandByObject(obj);
    });
    if (rawBox.isEmpty()) rawBox.setFromObject(raw);
    const rawSize = new THREE.Vector3();
    rawBox.getSize(rawSize);
    const maxHoriz = Math.max(0.001, rawSize.x, rawSize.z);
    const scale = targetSpanM / maxHoriz;
    raw.scale.setScalar(scale);

    // Align model's longest horizontal axis along local +Z so road tangent orientation is trivial
    const rotateToZ = rawSize.x > rawSize.z ? Math.PI / 2 : 0;
    raw.rotation.y = rotateToZ;
    raw.updateMatrixWorld(true);

    const finalBox = new THREE.Box3();
    raw.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) finalBox.expandByObject(obj);
    });
    if (finalBox.isEmpty()) finalBox.setFromObject(raw);
    const center = new THREE.Vector3();
    const size = new THREE.Vector3();
    finalBox.getCenter(center);
    finalBox.getSize(size);
    raw.position.set(-center.x, -finalBox.min.y - 0.5, -center.z);

    const normalized = new THREE.Group();
    normalized.add(raw);
    return { normalized, size };
  };

  const instanceStaticModelMeshes = (parent: THREE.Group, roots: THREE.Group[]) => {
    roots.forEach((root) => parent.add(root));
    parent.updateMatrixWorld(true);
    const inverseParent = parent.matrixWorld.clone().invert();
    const batches = new Map<
      string,
      { geometry: THREE.BufferGeometry; material: THREE.Material; meshes: THREE.Mesh[]; matrices: THREE.Matrix4[] }
    >();

    for (const root of roots) {
      root.traverse((obj) => {
        if (!(obj as THREE.Mesh).isMesh) return;
        const mesh = obj as THREE.Mesh;
        if (Array.isArray(mesh.material)) return;
        const key = `${mesh.geometry.uuid}|${mesh.material.uuid}`;
        const batch = batches.get(key) ?? {
          geometry: mesh.geometry,
          material: mesh.material,
          meshes: [],
          matrices: [],
        };
        batch.meshes.push(mesh);
        batch.matrices.push(inverseParent.clone().multiply(mesh.matrixWorld));
        batches.set(key, batch);
      });
    }

    for (const batch of batches.values()) {
      batch.geometry.computeBoundingSphere();
      const mesh = new THREE.InstancedMesh(batch.geometry, batch.material, batch.matrices.length);
      mesh.castShadow = false;
      mesh.receiveShadow = true;
      batch.matrices.forEach((matrix, index) => mesh.setMatrixAt(index, matrix));
      mesh.instanceMatrix.needsUpdate = true;
      mesh.computeBoundingSphere();
      parent.add(mesh);
      batch.meshes.forEach((source) => {
        source.visible = false;
      });
    }
  };

  // Dispose helper for cloned/loaded biome meshes, geometries, materials, and textures
  const disposeObjectTree = (root: THREE.Object3D) => {
    const geometries = new Set<THREE.BufferGeometry>();
    const materials = new Set<THREE.Material>();
    const texturesSet = new Set<THREE.Texture>();
    root.traverse((obj) => {
      if (!(obj as THREE.Mesh).isMesh) return;
      const m = obj as THREE.Mesh;
      if (m.geometry) geometries.add(m.geometry);
      const mats = Array.isArray(m.material) ? m.material : [m.material];
      for (const mat of mats) {
        if (!mat) continue;
        materials.add(mat);
        const std = mat as THREE.MeshStandardMaterial;
        for (const t of [std.map, std.normalMap, std.roughnessMap, std.metalnessMap, std.emissiveMap]) {
          if (t) texturesSet.add(t);
        }
      }
    });
    geometries.forEach((g) => g.dispose());
    texturesSet.forEach((t) => t.dispose());
    materials.forEach((mat) => mat.dispose());
  };

  // Compute curve-safe lateral offset so a long building block hugs the road tightly without any corner clipping the asphalt
  const computeSafeLatOffset = (
    centerFrac: number,
    halfLenFrac: number,
    side: -1 | 1,
    halfPerp: number,
    curbGap: number,
  ) => {
    const c = placeOnBiome(centerFrac, 0, 0);
    // Track curve tangent projected onto center right vector measures how much the road bends toward this side
    let maxInwardBend = 0;
    for (const sign of [-1, 1]) {
      const endFrac = (centerFrac + sign * halfLenFrac + 1) % 1;
      const e = placeOnBiome(endFrac, 0, 0);
      const dx = e.pos.x - c.pos.x;
      const dz = e.pos.z - c.pos.z;
      const bendAlongRight = (dx * c.right.x + dz * c.right.z) * side;
      if (bendAlongRight > maxInwardBend) maxInwardBend = bendAlongRight;
    }
    return side * (ROAD_HALF_WIDTH + curbGap + halfPerp + maxInwardBend);
  };

  // Load Cyberpunk City GLB (City Biome 0.000 - 0.125) — Road slices straight through BOTH sides!
  void loadCustomGlbModel('/models/cyberpunk_city.glb', (loaded, total) => {
    loadingTracker.updateProgress('city', loaded, total);
  })
    .then((raw) => {
      loadingTracker.markDone('city');
      if (isDisposed) {
        disposeObjectTree(raw);
        return;
      }
      const targetSpanM = 185;
      const { normalized, size } = prepareBiomeModel(raw, targetSpanM, { isAncient: false });
      disposableRoots.push(normalized);
      const halfPerp = size.x * 0.5;
      const halfLenFrac = (targetSpanM * 0.5) / track.totalLength;
      const cityGroup = new THREE.Group();

      // Continuous opposing skyscrapers lining BOTH sides of the highway so the road runs right through the city
      const stations = [0.006, 0.025, 0.044, 0.063, 0.082, 0.101, 0.118];
      let usedBase = false;
      for (let i = 0; i < stations.length; i++) {
        const f = stations[i];
        const stationRoots: THREE.Group[] = [];
        for (const side of [-1, 1] as const) {
          const lat = computeSafeLatOffset(f, halfLenFrac, side, halfPerp, 3.5);
          const { pos, tan } = placeOnBiome(f, lat, -0.4);
          const instance = !usedBase ? normalized : normalized.clone(true);
          usedBase = true;
          instance.position.copy(pos);
          instance.lookAt(pos.x + tan.x, pos.y + tan.y, pos.z + tan.z);
          // Flip right-side blocks so tall skyscraper facades & neon billboards face INWARD toward the road
          if (side === 1) instance.rotateY(Math.PI);
          if (i % 2 === 1) instance.rotateY(Math.PI);
          instance.scale.y = 1.0 + ((i + (side === 1 ? 1 : 0)) % 3) * 0.14;
          stationRoots.push(instance);
        }
        instanceStaticModelMeshes(cityGroup, stationRoots);
      }

      // Elevated neon skybridges crossing right OVER the highway linking left & right city blocks
      const bridgeSteelMat = new THREE.MeshStandardMaterial({
        color: '#1e293b',
        metalness: 0.78,
        roughness: 0.28,
      });
      const bridgeGlassMat = new THREE.MeshPhysicalMaterial({
        color: '#0ea5e9',
        transparent: true,
        opacity: 0.36,
        metalness: 0.1,
        roughness: 0.08,
        clearcoat: 1.0,
        depthWrite: false,
      });
      const neonCyanMat = new THREE.MeshBasicMaterial({ color: '#38e8ff' });
      const neonPinkMat = new THREE.MeshBasicMaterial({ color: '#ff3b8d' });
      const bridgeStations = [0.015, 0.04, 0.066, 0.091, 0.112];
      bridgeStations.forEach((f, idx) => {
        const { pos, tan } = placeOnBiome(f, 0, 29 + (idx % 2) * 8);
        const spanW = ROAD_HALF_WIDTH * 2 + 28;
        const bridge = new THREE.Group();
        bridge.position.copy(pos);
        bridge.lookAt(pos.x + tan.x, pos.y + tan.y, pos.z + tan.z);

        const deck = new THREE.Mesh(new THREE.BoxGeometry(spanW, 2.6, 8.5), bridgeSteelMat);
        const roof = new THREE.Mesh(new THREE.BoxGeometry(spanW, 1.1, 9.0), bridgeSteelMat);
        roof.position.y = 5.4;
        const glassWall = new THREE.Mesh(new THREE.BoxGeometry(spanW - 2, 4.2, 7.6), bridgeGlassMat);
        glassWall.position.y = 2.9;
        const stripMat = idx % 2 === 0 ? neonCyanMat : neonPinkMat;
        const stripFront = new THREE.Mesh(new THREE.BoxGeometry(spanW + 0.5, 0.48, 0.35), stripMat);
        stripFront.position.set(0, -0.7, 4.35);
        const stripBack = stripFront.clone();
        stripBack.position.z = -4.35;
        const topStripFront = new THREE.Mesh(new THREE.BoxGeometry(spanW + 0.5, 0.35, 0.35), idx % 2 === 0 ? neonPinkMat : neonCyanMat);
        topStripFront.position.set(0, 5.5, 4.65);
        const topStripBack = topStripFront.clone();
        topStripBack.position.z = -4.65;

        bridge.add(deck, roof, glassWall, stripFront, stripBack, topStripFront, topStripBack);
        cityGroup.add(bridge);
      });

      group.add(cityGroup);
      cityProceduralTowers.visible = false;
      for (let i = buildingColliders.length - 1; i >= 0; i--) {
        if (buildingColliders[i].label === 'Skyscraper') {
          buildingColliders.splice(i, 1);
        }
      }
    })
    .catch(() => {
      loadingTracker.markDone('city', true);
      // Keep procedural skyline active if GLB fails to fetch
    });

  // Load Destroyed Buildings GLB (Ancient City Biome 0.750 - 0.875 + Helios Arena flanks) — Road runs straight through!
  void loadCustomGlbModel('/models/destroyed_buildings.glb', (loaded, total) => {
    loadingTracker.updateProgress('ruins', loaded, total);
  })
    .then((raw) => {
      loadingTracker.markDone('ruins');
      if (isDisposed) {
        disposeObjectTree(raw);
        return;
      }
      const targetSpanM = 195;
      const { normalized, size } = prepareBiomeModel(raw, targetSpanM, { isAncient: true });
      disposableRoots.push(normalized);
      const halfPerp = size.x * 0.5;
      const halfLenFrac = (targetSpanM * 0.5) / track.totalLength;
      const ancientGroup = new THREE.Group();

      // Continuous opposing ruined city walls lining BOTH sides of the Ancient highway
      const stations = [0.756, 0.778, 0.8, 0.822, 0.844, 0.865];
      let usedBase = false;
      for (let i = 0; i < stations.length; i++) {
        const f = stations[i];
        const stationRoots: THREE.Group[] = [];
        for (const side of [-1, 1] as const) {
          const lat = computeSafeLatOffset(f, halfLenFrac, side, halfPerp, 2.8);
          const { pos, tan } = placeOnBiome(f, lat, -0.35);
          const instance = !usedBase ? normalized : normalized.clone(true);
          usedBase = true;
          instance.position.copy(pos);
          instance.lookAt(pos.x + tan.x, pos.y + tan.y, pos.z + tan.z);
          if (side === 1) instance.rotateY(Math.PI);
          instance.scale.y = 1.4 + ((i + (side === 1 ? 2 : 0)) % 3) * 0.22;
          stationRoots.push(instance);
        }
        instanceStaticModelMeshes(ancientGroup, stationRoots);
      }

      // Massive weathered ruined stone sky-arches crossing RIGHT OVER the highway between opposing ruins
      const archStoneMat = new THREE.MeshStandardMaterial({
        map: textures.ancientStone,
        normalMap: textures.biomePbr.ancient.normalMap,
        roughness: 0.9,
        metalness: 0.04,
      });
      const archStations = [0.768, 0.798, 0.828, 0.856];
      archStations.forEach((f, idx) => {
        const { pos, tan } = placeOnBiome(f, 0, 0);
        const arch = new THREE.Group();
        arch.position.copy(pos);
        arch.lookAt(pos.x + tan.x, pos.y + tan.y, pos.z + tan.z);

        const spanW = ROAD_HALF_WIDTH * 2 + 18;
        const pierH = 22 + (idx % 2) * 3;
        for (const side of [-1, 1]) {
          const pier = new THREE.Mesh(new THREE.BoxGeometry(6.5, pierH, 7.2), archStoneMat);
          pier.position.set(side * (ROAD_HALF_WIDTH + 7.2), pierH * 0.5 - 0.5, 0);
          arch.add(pier);
        }
        const lintel = new THREE.Mesh(new THREE.BoxGeometry(spanW, 3.6, 6.6), archStoneMat);
        lintel.position.set(0, pierH - 1.2, 0);
        lintel.rotation.z = idx % 2 === 0 ? 0.02 : -0.018;
        const parapet = new THREE.Mesh(new THREE.BoxGeometry(spanW * 0.72, 2.2, 5.2), archStoneMat);
        parapet.position.set((idx % 2 === 0 ? -1 : 1) * 5.0, pierH + 1.4, 0);
        arch.add(lintel, parapet);
        ancientGroup.add(arch);
      });

      // Surround the floating Helios Arena on BOTH flanks inside the ruined ancient city
      const arenaFlanks: THREE.Group[] = [];
      for (const side of [-1, 1] as const) {
        const flank = normalized.clone(true);
        flank.position.set(arenaCenter.x + side * (halfPerp + 36), arenaCenter.y - 6.5, arenaCenter.z);
        if (side === 1) flank.rotation.y = Math.PI;
        flank.scale.set(0.95, 1.35, 0.95);
        arenaFlanks.push(flank);
      }
      instanceStaticModelMeshes(ancientGroup, arenaFlanks);

      group.add(ancientGroup);
      ancientProceduralZiggurats.visible = false;
    })
    .catch(() => {
      loadingTracker.markDone('ruins', true);
      // Keep procedural ziggurats active if GLB fails to fetch
    });

  // Load 3D Tree Models GLB (replaces ALL procedural cone trees in City, Village & Elderwood Forest!)
  void loadCustomGlbModel('/models/trees.glb', (loaded, total) => {
    loadingTracker.updateProgress('trees', loaded, total);
  })
    .then((raw) => {
      loadingTracker.markDone('trees');
      if (isDisposed) {
        disposeObjectTree(raw);
        return;
      }
      raw.updateMatrixWorld(true);

      interface TreePart {
        geometry: THREE.BufferGeometry;
        material: THREE.Material;
        isLeaves: boolean;
      }
      const extractNormalizedTree = (nodeName: string, targetHeightM: number): TreePart[] => {
        const node = raw.getObjectByName(nodeName);
        if (!node) return [];
        const parts: TreePart[] = [];
        const box = new THREE.Box3();
        node.traverse((obj) => {
          if (!(obj as THREE.Mesh).isMesh) return;
          const m = obj as THREE.Mesh;
          const g = m.geometry.clone();
          g.applyMatrix4(m.matrixWorld);
          g.computeBoundingBox();
          if (g.boundingBox) box.union(g.boundingBox);
          const rawMat = (Array.isArray(m.material) ? m.material[0] : m.material) as THREE.MeshStandardMaterial;
          const mat = rawMat.clone();
          const isLeaves = (mat.name || '').toLowerCase().includes('leaves') || (m.name || '').toLowerCase().includes('leaves');
          if (isLeaves) {
            mat.color.set('#ffffff');
            mat.alphaTest = 0.45;
            mat.transparent = false;
            mat.depthWrite = true;
            mat.side = THREE.DoubleSide;
            mat.roughness = 0.82;
            mat.metalness = 0.02;
            applyFresnelRim(mat, '#9ef08d', 2.8, 0.24);
          } else {
            mat.side = THREE.DoubleSide;
            mat.roughness = 0.94;
            mat.metalness = 0.02;
          }
          for (const t of [mat.map, mat.normalMap, mat.roughnessMap, mat.metalnessMap]) {
            if (t) {
              t.anisotropy = maxAnisotropy;
              t.needsUpdate = true;
            }
          }
          mat.needsUpdate = true;
          parts.push({ geometry: g, material: mat, isLeaves });
        });
        if (parts.length === 0 || box.isEmpty()) return [];

        const size = new THREE.Vector3();
        const center = new THREE.Vector3();
        box.getSize(size);
        box.getCenter(center);
        const sc = targetHeightM / Math.max(0.001, size.y);
        const bakeMat = new THREE.Matrix4()
          .makeScale(sc, sc, sc)
          .multiply(new THREE.Matrix4().makeTranslation(-center.x, -box.min.y, -center.z));

        for (const p of parts) {
          p.geometry.applyMatrix4(bakeMat);
          p.geometry.computeBoundingSphere();
        }
        return parts;
      };

      const treeProtoA = extractNormalizedTree('TreeA', 22.0);
      const treeProtoB = extractNormalizedTree('TreeB', 17.5);
      // Release unbaked source geometries while keeping textures shared with cloned tree materials alive
      raw.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          (obj as THREE.Mesh).geometry?.dispose();
        }
      });

      if (treeProtoA.length === 0 && treeProtoB.length === 0) return;

      const listA = treePlacements.filter((t) => t.kind === 0 || treeProtoB.length === 0);
      const listB = treeProtoB.length > 0 ? treePlacements.filter((t) => t.kind === 1) : [];

      const treeGroup = new THREE.Group();
      const buildInstancedSpecies = (parts: TreePart[], list: typeof treePlacements) => {
        if (parts.length === 0 || list.length === 0) return;
        for (const part of parts) {
          const im = new THREE.InstancedMesh(part.geometry, part.material, list.length);
          for (let i = 0; i < list.length; i++) {
            const p = list[i];
            dummy.position.copy(p.pos);
            dummy.rotation.set(p.rotX, p.rotY, p.rotZ);
            dummy.scale.set(p.scaleX, p.scaleY, p.scaleZ);
            dummy.updateMatrix();
            im.setMatrixAt(i, dummy.matrix);
            if (part.isLeaves) {
              im.setColorAt(i, p.tint);
            }
          }
          im.instanceMatrix.needsUpdate = true;
          if (im.instanceColor) im.instanceColor.needsUpdate = true;
          im.frustumCulled = false;
          im.receiveShadow = true;
          treeGroup.add(im);
        }
      };

      buildInstancedSpecies(treeProtoA, listA);
      buildInstancedSpecies(treeProtoB, listB);

      disposableRoots.push(treeGroup);
      group.add(treeGroup);
      proceduralTreesGroup.visible = false;
    })
    .catch(() => {
      loadingTracker.markDone('trees', true);
      // Keep procedural trees active if GLB fails to fetch
    });

  return {
    group,
    waterOverlay,
    arenaCenter,
    buildingColliders,
    update: (
      time: number,
      playerBiomeId: string,
      isWaterLevel: boolean,
      playerPos: THREE.Vector3,
      opts?: WaterEnvOptions,
    ) => {
      for (const wb of windmillBlades) wb.rotation.z = time * 0.8;
      for (const p of planets) p.mesh.rotation.y = time * p.spin;
      if (blackHoleDisk) blackHoleDisk.rotation.z = time * 0.48;
      if (auroraMesh) (auroraMesh.material as THREE.MeshBasicMaterial).opacity = 0.18 + Math.sin(time * 0.9) * 0.08;
      if (snowPoints) {
        snowPoints.visible = playerBiomeId === 'iceberg';
        snowPoints.position.y = -((time * 4.5) % 8);
      }
      for (let i = 0; i < brazierFlames.length; i++) {
        const s = 0.88 + Math.sin(time * 12 + i * 1.7) * 0.22;
        brazierFlames[i].scale.set(s, 0.9 + Math.cos(time * 10 + i) * 0.28, s);
      }
      for (const df of desertFogSprites) {
        df.sprite.position.x = df.baseX + Math.sin(time * df.speed) * 14;
        df.sprite.position.z = df.baseZ + Math.cos(time * df.speed * 0.7) * 10;
      }

      const showWater = isWaterLevel;
      const showProps = isWaterLevel || Boolean(opts?.hasFlood);
      waterOverlay.visible = showWater;
      seabedPlane.visible = showWater;
      waterPropsGroup.visible = showProps;

      if (showWater) {
        const trackY = opts?.trackY ?? (playerPos.y - BOAT_WATER_DEPTH_M);
        const waterSurfaceY = trackY + BOAT_WATER_DEPTH_M;
        waterOverlay.position.set(playerPos.x, waterSurfaceY, playerPos.z);
        seabedPlane.position.set(playerPos.x, trackY - 0.12, playerPos.z);

        const u = (waterOverlay.material as THREE.ShaderMaterial).uniforms;
        u.uTime.value = time;
        u.uWaterDepth.value = BOAT_WATER_DEPTH_M + 0.15;
        u.uBoatPos.value.set(playerPos.x, waterSurfaceY, playerPos.z);
        if (opts?.sunDir) u.uSunDir.value.copy(opts.sunDir);
        if (opts?.sunColor) u.uSunColor.value.copy(opts.sunColor);
        if (opts?.skyColor) u.uSkyColor.value.copy(opts.skyColor);
        if (opts?.horizonColor) u.uHorizonColor.value.copy(opts.horizonColor);
        if (opts?.fogDensity !== undefined) u.uFogDensity.value = opts.fogDensity;
        if (opts?.boatFwdX !== undefined && opts?.boatFwdZ !== undefined) {
          u.uBoatFwd.value.set(opts.boatFwdX, opts.boatFwdZ).normalize();
        }
        if (opts?.boatSpeed !== undefined) u.uBoatSpeed.value = opts.boatSpeed;
        if (opts?.reflectionTexture) {
          u.uReflectionMap.value = opts.reflectionTexture;
          u.uHasReflection.value = 1.0;
        } else {
          u.uHasReflection.value = 0.0;
        }
      }

      if (showProps) {
        const surfaceOffset = isWaterLevel ? BOAT_WATER_DEPTH_M : 0.35;
        for (let i = 0; i < buoyCount; i++) {
          const b = buoyData[i];
          const wY = sampleGerstnerWaveHeight(b.x, b.z, time);
          const y = b.baseY + surfaceOffset + wY * 0.85;
          dummy.position.set(b.x, y + 0.2, b.z);
          dummy.rotation.set(
            Math.sin(time * 1.6 + b.phase) * 0.16,
            b.yaw,
            Math.cos(time * 1.4 + b.phase) * 0.16,
          );
          dummy.scale.setScalar(b.scale);
          dummy.updateMatrix();
          buoyInst.setMatrixAt(i, dummy.matrix);

          dummy.position.set(b.x, y + 1.25 * b.scale, b.z);
          dummy.rotation.set(0, 0, 0);
          dummy.scale.setScalar(b.scale * (0.85 + Math.sin(time * 5.2 + b.phase) * 0.25));
          dummy.updateMatrix();
          buoyBeaconInst.setMatrixAt(i, dummy.matrix);
        }
        buoyInst.instanceMatrix.needsUpdate = true;
        buoyBeaconInst.instanceMatrix.needsUpdate = true;

        for (let i = 0; i < debrisCount; i++) {
          const d = debrisData[i];
          const wY = sampleGerstnerWaveHeight(d.x, d.z, time);
          dummy.position.set(d.x, d.baseY + surfaceOffset + wY * 0.9 - 0.1, d.z);
          dummy.rotation.set(
            Math.sin(time * 1.3 + d.phase) * 0.18,
            d.yaw + Math.sin(time * 0.3 + d.phase) * 0.2,
            Math.cos(time * 1.5 + d.phase) * 0.18,
          );
          dummy.scale.set(d.scale, d.scale * 0.72, d.scale * 1.15);
          dummy.updateMatrix();
          debrisInst.setMatrixAt(i, dummy.matrix);
        }
        debrisInst.instanceMatrix.needsUpdate = true;

        for (let i = 0; i < floeCount; i++) {
          const fl = floeData[i];
          const wY = sampleGerstnerWaveHeight(fl.x, fl.z, time);
          dummy.position.set(fl.x, fl.baseY + surfaceOffset + wY * 0.6 - 0.35, fl.z);
          dummy.rotation.set(
            Math.sin(time * 0.9 + fl.phase) * 0.08,
            fl.yaw,
            Math.cos(time * 0.8 + fl.phase) * 0.08,
          );
          dummy.scale.set(fl.scale * 1.3, fl.scale * 0.42, fl.scale * 1.1);
          dummy.updateMatrix();
          floeInst.setMatrixAt(i, dummy.matrix);
        }
        floeInst.instanceMatrix.needsUpdate = true;
      }
    },
    dispose: () => {
      isDisposed = true;
      for (const r of disposableRoots) disposeObjectTree(r);
      disposableRoots.length = 0;
      disposeObjectTree(waterPropsGroup);
      waterOverlay.geometry.dispose();
      waterMat.dispose();
      seabedPlane.geometry.dispose();
      seabedMat.dispose();
    },
  };
}
