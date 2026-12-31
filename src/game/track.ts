import * as THREE from 'three';
import { BIOMES, getBiomeAtFraction } from './roster';
import type { TextureLibrary } from './textures';
import type { BiomeConfig, BiomeId, MinimapPoint } from './types';

export interface TrackSample {
  position: THREE.Vector3;
  tangent: THREE.Vector3;
  right: THREE.Vector3;
  up: THREE.Vector3;
  curvature: number;
  bankAngle: number;
  biome: BiomeConfig;
  fraction: number;
}

export const ROAD_HALF_WIDTH = 22.0;
export const GUARD_HALF_WIDTH = 21.2;

export class MultiverseTrack {
  public readonly curve: THREE.CatmullRomCurve3;
  public readonly totalLength: number;
  public readonly group = new THREE.Group();
  public readonly minimapPoints: MinimapPoint[] = [];
  public readonly gantryPositions: { s: number; position: THREE.Vector3; tangent: THREE.Vector3; biome: BiomeConfig }[] = [];

  private readonly samples: TrackSample[] = [];
  private readonly sampleCount = 1200;
  private readonly worldUp = new THREE.Vector3(0, 1, 0);

  constructor(textures: TextureLibrary) {
    const controlPts: [number, number, number][] = [
      // 0: City (Earth-1 Departure)
      [0, 0, 0],
      [0, 0, -280],
      [45, 2, -560],
      [180, 5, -800],
      // 1: Sunridge Village
      [420, 10, -960],
      [700, 14, -990],
      [940, 8, -840],
      [1150, 12, -620],
      // 2: Elderwood Dense Forest
      [1380, 18, -420],
      [1520, 22, -160],
      [1420, 16, 120],
      [1260, 10, 380],
      // 3: Sahara Desert
      [1200, 6, 680],
      [1340, 14, 960],
      [1220, 18, 1250],
      [940, 10, 1400],
      // 4: Alpine Mountains
      [640, 32, 1380],
      [340, 52, 1260],
      [120, 62, 1480],
      [-180, 48, 1520],
      // 5: Arctic Glacier Iceberg Shelf
      [-480, 20, 1400],
      [-760, 4, 1240],
      [-980, 2, 1000],
      [-1080, 3, 700],
      // 6: Ancient Lost City
      [-960, 8, 420],
      [-820, 12, 160],
      [-860, 10, -140],
      [-740, 14, -420],
      // 7: Space Highway (Orbital lift into Earth-2 portal!)
      [-480, 36, -640],
      [-320, 28, -320],
      [-120, 8, 80],
      [-20, 1, 260],
      [0, 0, 160],
    ];

    const vectors = controlPts.map(([x, y, z]) => new THREE.Vector3(x, y, z));
    this.curve = new THREE.CatmullRomCurve3(vectors, true, 'catmullrom', 0.45);
    this.totalLength = this.curve.getLength();

    for (let i = 0; i < this.sampleCount; i++) {
      const t = i / this.sampleCount;
      const tPrev = ((i - 1 + this.sampleCount) % this.sampleCount) / this.sampleCount;
      const tNext = ((i + 1) % this.sampleCount) / this.sampleCount;

      const pos = this.curve.getPointAt(t);
      const tan = this.curve.getTangentAt(t).normalize();
      const prevTan = this.curve.getTangentAt(tPrev).normalize();
      const nextTan = this.curve.getTangentAt(tNext).normalize();

      const right = new THREE.Vector3().crossVectors(tan, this.worldUp).normalize();
      const up = new THREE.Vector3().crossVectors(right, tan).normalize();

      const dTan = new THREE.Vector3().subVectors(nextTan, prevTan);
      const curvature = dTan.dot(right) * 18;
      const bankAngle = THREE.MathUtils.clamp(curvature * 0.16, -0.14, 0.14);

      this.samples.push({
        position: pos,
        tangent: tan,
        right,
        up,
        curvature,
        bankAngle,
        biome: getBiomeAtFraction(t),
        fraction: t,
      });
    }

    for (let i = 0; i < this.sampleCount; i += 12) {
      const p = this.samples[i].position;
      this.minimapPoints.push({ x: p.x, z: p.z });
    }

    this.buildRoadGeometry(textures);
    this.buildBiomeGantries();
  }

  sampleAt(s: number, outPos?: THREE.Vector3, outTan?: THREE.Vector3, outRight?: THREE.Vector3): TrackSample {
    const wrapped = ((s % this.totalLength) + this.totalLength) % this.totalLength;
    const f = (wrapped / this.totalLength) * this.sampleCount;
    const i0 = Math.floor(f) % this.sampleCount;
    const i1 = (i0 + 1) % this.sampleCount;
    const alpha = f - Math.floor(f);

    const a = this.samples[i0];
    const b = this.samples[i1];

    const pos = outPos ?? new THREE.Vector3();
    const tan = outTan ?? new THREE.Vector3();
    const right = outRight ?? new THREE.Vector3();
    pos.lerpVectors(a.position, b.position, alpha);
    tan.lerpVectors(a.tangent, b.tangent, alpha).normalize();
    right.lerpVectors(a.right, b.right, alpha).normalize();
    const up = new THREE.Vector3().crossVectors(right, tan).normalize();

    return {
      position: pos,
      tangent: tan,
      right,
      up,
      curvature: THREE.MathUtils.lerp(a.curvature, b.curvature, alpha),
      bankAngle: THREE.MathUtils.lerp(a.bankAngle, b.bankAngle, alpha),
      biome: a.biome,
      fraction: wrapped / this.totalLength,
    };
  }

  private buildRoadGeometry(textures: TextureLibrary) {
    const roadMats: Record<'asphalt' | 'ice' | 'space', THREE.MeshStandardMaterial> = {
      asphalt: new THREE.MeshStandardMaterial({
        map: textures.asphaltMap,
        normalMap: textures.asphaltNormal,
        roughnessMap: textures.asphaltRoughness,
        normalScale: new THREE.Vector2(1.1, 1.1),
        roughness: 0.9,
        metalness: 0.08,
        side: THREE.DoubleSide,
      }),
      ice: new THREE.MeshStandardMaterial({
        map: textures.iceRoadMap,
        normalMap: textures.asphaltNormal,
        normalScale: new THREE.Vector2(0.8, 0.8),
        roughness: 0.24,
        metalness: 0.26,
        side: THREE.DoubleSide,
      }),
      space: new THREE.MeshStandardMaterial({
        map: textures.spaceRoadMap,
        emissive: new THREE.Color('#134680'),
        emissiveIntensity: 0.72,
        roughness: 0.22,
        metalness: 0.78,
        side: THREE.DoubleSide,
      }),
    };

    const segsPerRoad = 3;
    const buckets: Record<'asphalt' | 'ice' | 'space', { pos: number[]; uv: number[]; idx: number[]; vOff: number }> = {
      asphalt: { pos: [], uv: [], idx: [], vOff: 0 },
      ice: { pos: [], uv: [], idx: [], vOff: 0 },
      space: { pos: [], uv: [], idx: [], vOff: 0 },
    };

    const deckPos: number[] = [];
    const deckIdx: number[] = [];
    let deckV = 0;

    const railPos: number[] = [];
    const railIdx: number[] = [];
    let railV = 0;

    const groundBuckets: Record<BiomeId, { pos: number[]; uv: number[]; idx: number[]; vOff: number }> = {} as Record<
      BiomeId,
      { pos: number[]; uv: number[]; idx: number[]; vOff: number }
    >;
    for (const b of BIOMES) {
      groundBuckets[b.id] = { pos: [], uv: [], idx: [], vOff: 0 };
    }

    const totalSegs = this.sampleCount;
    for (let i = 0; i < totalSegs; i += segsPerRoad) {
      const iNext = (i + segsPerRoad) % totalSegs;
      const s0 = this.samples[i];
      const s1 = this.samples[iNext];
      const roadType: 'asphalt' | 'ice' | 'space' =
        s0.biome.id === 'space' ? 'space' : s0.biome.id === 'iceberg' ? 'ice' : 'asphalt';
      const b = buckets[roadType];

      const halfW = ROAD_HALF_WIDTH;
      const bank0 = Math.sin(s0.bankAngle) * halfW;
      const bank1 = Math.sin(s1.bankAngle) * halfW;

      const l0 = s0.position.clone().addScaledVector(s0.right, -halfW);
      l0.y += bank0;
      const r0 = s0.position.clone().addScaledVector(s0.right, halfW);
      r0.y -= bank0;
      const l1 = s1.position.clone().addScaledVector(s1.right, -halfW);
      l1.y += bank1;
      const r1 = s1.position.clone().addScaledVector(s1.right, halfW);
      r1.y -= bank1;

      const v0 = (i / totalSegs) * 260;
      const v1 = ((i + segsPerRoad) / totalSegs) * 260;

      b.pos.push(l0.x, l0.y, l0.z, r0.x, r0.y, r0.z, l1.x, l1.y, l1.z, r1.x, r1.y, r1.z);
      b.uv.push(0, v0, 1, v0, 0, v1, 1, v1);
      b.idx.push(b.vOff, b.vOff + 1, b.vOff + 2, b.vOff + 1, b.vOff + 3, b.vOff + 2);
      b.vOff += 4;

      const drop = 5.5;
      deckPos.push(
        l0.x, l0.y, l0.z, l0.x, l0.y - drop, l0.z, l1.x, l1.y, l1.z, l1.x, l1.y - drop, l1.z,
        r0.x, r0.y, r0.z, r0.x, r0.y - drop, r0.z, r1.x, r1.y, r1.z, r1.x, r1.y - drop, r1.z,
      );
      deckIdx.push(
        deckV, deckV + 2, deckV + 1, deckV + 1, deckV + 2, deckV + 3,
        deckV + 4, deckV + 5, deckV + 6, deckV + 5, deckV + 7, deckV + 6,
      );
      deckV += 8;

      const gh = 1.15;
      railPos.push(
        l0.x, l0.y, l0.z, l0.x, l0.y + gh, l0.z, l1.x, l1.y, l1.z, l1.x, l1.y + gh, l1.z,
        r0.x, r0.y, r0.z, r0.x, r0.y + gh, r0.z, r1.x, r1.y, r1.z, r1.x, r1.y + gh, r1.z,
      );
      railIdx.push(
        railV, railV + 2, railV + 1, railV + 1, railV + 2, railV + 3,
        railV + 4, railV + 5, railV + 6, railV + 5, railV + 7, railV + 6,
      );
      railV += 8;

      if (s0.biome.id !== 'space') {
        const gb = groundBuckets[s0.biome.id];
        const shoulderY = -0.35;
        const innerOff = ROAD_HALF_WIDTH - 0.5;
        const outerOff = 240;

        const hOuterL0 = Math.sin(i * 0.08) * (s0.biome.id === 'mountains' ? 18 : s0.biome.id === 'desert' ? 9 : 4);
        const hOuterR0 = Math.cos(i * 0.07) * (s0.biome.id === 'mountains' ? 22 : s0.biome.id === 'desert' ? 10 : 4);
        const hOuterL1 = Math.sin((i + segsPerRoad) * 0.08) * (s0.biome.id === 'mountains' ? 18 : s0.biome.id === 'desert' ? 9 : 4);
        const hOuterR1 = Math.cos((i + segsPerRoad) * 0.07) * (s0.biome.id === 'mountains' ? 22 : s0.biome.id === 'desert' ? 10 : 4);

        const gLIn0 = s0.position.clone().addScaledVector(s0.right, -innerOff);
        gLIn0.y += bank0 + shoulderY;
        const gLOut0 = s0.position.clone().addScaledVector(s0.right, -outerOff);
        gLOut0.y += shoulderY + (s0.biome.id === 'iceberg' ? -1.4 : hOuterL0);

        const gLIn1 = s1.position.clone().addScaledVector(s1.right, -innerOff);
        gLIn1.y += bank1 + shoulderY;
        const gLOut1 = s1.position.clone().addScaledVector(s1.right, -outerOff);
        gLOut1.y += shoulderY + (s0.biome.id === 'iceberg' ? -1.4 : hOuterL1);

        const gRIn0 = s0.position.clone().addScaledVector(s0.right, innerOff);
        gRIn0.y -= bank0 - shoulderY;
        const gROut0 = s0.position.clone().addScaledVector(s0.right, outerOff);
        gROut0.y += shoulderY + (s0.biome.id === 'iceberg' ? -1.4 : hOuterR0);

        const gRIn1 = s1.position.clone().addScaledVector(s1.right, innerOff);
        gRIn1.y -= bank1 - shoulderY;
        const gROut1 = s1.position.clone().addScaledVector(s1.right, outerOff);
        gROut1.y += shoulderY + (s0.biome.id === 'iceberg' ? -1.4 : hOuterR1);

        const gv0 = (i / totalSegs) * 42;
        const gv1 = ((i + segsPerRoad) / totalSegs) * 42;

        gb.pos.push(
          gLOut0.x, gLOut0.y, gLOut0.z, gLIn0.x, gLIn0.y, gLIn0.z,
          gLOut1.x, gLOut1.y, gLOut1.z, gLIn1.x, gLIn1.y, gLIn1.z,
        );
        gb.uv.push(0, gv0, 2, gv0, 0, gv1, 2, gv1);
        gb.idx.push(gb.vOff, gb.vOff + 1, gb.vOff + 2, gb.vOff + 1, gb.vOff + 3, gb.vOff + 2);
        gb.vOff += 4;

        gb.pos.push(
          gRIn0.x, gRIn0.y, gRIn0.z, gROut0.x, gROut0.y, gROut0.z,
          gRIn1.x, gRIn1.y, gRIn1.z, gROut1.x, gROut1.y, gROut1.z,
        );
        gb.uv.push(0, gv0, 2, gv0, 0, gv1, 2, gv1);
        gb.idx.push(gb.vOff, gb.vOff + 1, gb.vOff + 2, gb.vOff + 1, gb.vOff + 3, gb.vOff + 2);
        gb.vOff += 4;
      }
    }

    (Object.keys(buckets) as Array<'asphalt' | 'ice' | 'space'>).forEach((key) => {
      const b = buckets[key];
      if (!b.idx.length) return;
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(b.pos, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(b.uv, 2));
      geo.setIndex(b.idx);
      geo.computeVertexNormals();
      const mesh = new THREE.Mesh(geo, roadMats[key]);
      mesh.receiveShadow = true;
      mesh.frustumCulled = false;
      this.group.add(mesh);
    });

    const deckGeo = new THREE.BufferGeometry();
    deckGeo.setAttribute('position', new THREE.Float32BufferAttribute(deckPos, 3));
    deckGeo.setIndex(deckIdx);
    deckGeo.computeVertexNormals();
    const deckMesh = new THREE.Mesh(
      deckGeo,
      new THREE.MeshStandardMaterial({ color: '#1b202a', roughness: 0.78, metalness: 0.2, side: THREE.DoubleSide }),
    );
    deckMesh.frustumCulled = false;
    this.group.add(deckMesh);

    const railGeo = new THREE.BufferGeometry();
    railGeo.setAttribute('position', new THREE.Float32BufferAttribute(railPos, 3));
    railGeo.setIndex(railIdx);
    railGeo.computeVertexNormals();
    const railMesh = new THREE.Mesh(
      railGeo,
      new THREE.MeshStandardMaterial({ color: '#cbd5e1', roughness: 0.32, metalness: 0.78, side: THREE.DoubleSide }),
    );
    railMesh.receiveShadow = true;
    railMesh.frustumCulled = false;
    this.group.add(railMesh);

    // Distinct Biome Ground Corridors with full PBR Normal + Roughness + AO Maps!
    for (const biome of BIOMES) {
      const gb = groundBuckets[biome.id];
      if (!gb.idx.length) continue;
      const pbr = textures.biomePbr[biome.id];
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(gb.pos, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(gb.uv, 2));
      geo.setAttribute('uv2', new THREE.Float32BufferAttribute(gb.uv, 2)); // Required for aoMap!
      geo.setIndex(gb.idx);
      geo.computeVertexNormals();

      const mat = new THREE.MeshStandardMaterial({
        map: pbr.map,
        normalMap: pbr.normalMap,
        normalScale: new THREE.Vector2(biome.id === 'desert' ? 1.8 : 1.3, biome.id === 'desert' ? 1.8 : 1.3),
        roughnessMap: pbr.roughnessMap,
        aoMap: pbr.aoMap,
        aoMapIntensity: 0.85,
        roughness: biome.id === 'iceberg' ? 0.28 : 1.0,
        metalness: biome.id === 'iceberg' ? 0.2 : 0.04,
        side: THREE.DoubleSide,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.receiveShadow = true;
      mesh.frustumCulled = false;
      this.group.add(mesh);
    }
  }

  private buildBiomeGantries() {
    const pillarMat = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.35, metalness: 0.78 });
    for (const biome of BIOMES) {
      const s = biome.startFraction * this.totalLength;
      const sample = this.sampleAt(s);
      const isPortal = biome.id === 'space' || biome.id === 'city';
      const gantry = new THREE.Group();
      gantry.position.copy(sample.position);
      gantry.lookAt(sample.position.clone().add(sample.tangent));

      const glowMat = new THREE.MeshStandardMaterial({
        color: biome.accentColor,
        emissive: new THREE.Color(biome.accentColor),
        emissiveIntensity: 1.8,
        roughness: 0.2,
        metalness: 0.4,
      });

      const leftPillar = new THREE.Mesh(new THREE.BoxGeometry(1.4, isPortal ? 14 : 11, 1.8), pillarMat);
      leftPillar.position.set(-ROAD_HALF_WIDTH - 0.8, isPortal ? 7 : 5.5, 0);
      const rightPillar = leftPillar.clone();
      rightPillar.position.x = ROAD_HALF_WIDTH + 0.8;
      const beam = new THREE.Mesh(new THREE.BoxGeometry(ROAD_HALF_WIDTH * 2 + 3.2, 2.0, 2.2), pillarMat);
      beam.position.set(0, isPortal ? 13.5 : 10.5, 0);
      const strip = new THREE.Mesh(new THREE.BoxGeometry(ROAD_HALF_WIDTH * 2 + 1.8, 0.55, 2.4), glowMat);
      strip.position.set(0, isPortal ? 12.6 : 9.6, 0);
      gantry.add(leftPillar, rightPillar, beam, strip);
      this.group.add(gantry);

      if (biome.id === 'space') {
        const ring = new THREE.Mesh(
          new THREE.TorusGeometry(ROAD_HALF_WIDTH + 2.5, 0.85, 16, 64),
          new THREE.MeshStandardMaterial({
            color: '#a78bfa',
            emissive: new THREE.Color('#60a5fa'),
            emissiveIntensity: 2.2,
            roughness: 0.1,
            metalness: 0.85,
          }),
        );
        ring.position.set(0, 6, 0);
        gantry.add(ring);
      }

      this.gantryPositions.push({ s, position: sample.position.clone(), tangent: sample.tangent.clone(), biome });
    }
  }
}
