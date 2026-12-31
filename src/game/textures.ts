import * as THREE from 'three';
import type { ActorId, BiomeId } from './types';

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

function finalizeTexture(
  canvas: HTMLCanvasElement,
  repeatX = 1,
  repeatY = 1,
  isColor = true,
  anisotropy = 16,
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = repeatX > 1 ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  tex.wrapT = repeatY > 1 ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  tex.repeat.set(repeatX, repeatY);
  if (isColor) {
    tex.colorSpace = THREE.SRGBColorSpace;
  }
  tex.anisotropy = anisotropy;
  tex.needsUpdate = true;
  return tex;
}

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

// Smooth tileable 2D value noise + fBM (Procedural Noise!)
function makeNoiseField(size: number, seed: number, octaves = 4, freqBase = 8): Float32Array {
  const rng = mulberry32(seed);
  const grid = new Float32Array(size * size);
  const lattice = (f: number) => {
    const arr = new Float32Array(f * f);
    for (let i = 0; i < arr.length; i++) arr[i] = rng();
    return arr;
  };
  let amp = 1;
  let norm = 0;
  for (let o = 0; o < octaves; o++) {
    const f = freqBase * (1 << o);
    const lat = lattice(f);
    for (let y = 0; y < size; y++) {
      const fy = (y / size) * f;
      const y0 = Math.floor(fy) % f;
      const y1 = (y0 + 1) % f;
      const ty = fy - Math.floor(fy);
      const sy = ty * ty * (3 - 2 * ty);
      for (let x = 0; x < size; x++) {
        const fx = (x / size) * f;
        const x0 = Math.floor(fx) % f;
        const x1 = (x0 + 1) % f;
        const tx = fx - Math.floor(fx);
        const sx = tx * tx * (3 - 2 * tx);
        const v00 = lat[y0 * f + x0];
        const v10 = lat[y0 * f + x1];
        const v01 = lat[y1 * f + x0];
        const v11 = lat[y1 * f + x1];
        const v0 = v00 + (v10 - v00) * sx;
        const v1 = v01 + (v11 - v01) * sx;
        grid[y * size + x] += (v0 + (v1 - v0) * sy) * amp;
      }
    }
    norm += amp;
    amp *= 0.5;
  }
  for (let i = 0; i < grid.length; i++) grid[i] /= norm;
  return grid;
}

// Convert procedural height field into crisp Tangent-Space Normal Map, Roughness Map & AO Map
function buildPbrMapsFromHeight(
  height: Float32Array,
  size: number,
  normalStrength: number,
  roughMin: number,
  roughMax: number,
  aniso: number,
  repeatX = 4,
  repeatY = 4,
): { normal: THREE.CanvasTexture; roughness: THREE.CanvasTexture; ao: THREE.CanvasTexture } {
  const [nC, nCtx] = makeCanvas(size, size);
  const [rC, rCtx] = makeCanvas(size, size);
  const [aC, aCtx] = makeCanvas(size, size);
  const nImg = nCtx.createImageData(size, size);
  const rImg = rCtx.createImageData(size, size);
  const aImg = aCtx.createImageData(size, size);

  const at = (x: number, y: number) => height[((y + size) % size) * size + ((x + size) % size)];

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const idx = (y * size + x) * 4;
      const hL = at(x - 1, y);
      const hR = at(x + 1, y);
      const hD = at(x, y - 1);
      const hU = at(x, y + 1);
      const dx = (hL - hR) * normalStrength;
      const dy = (hD - hU) * normalStrength;
      const dz = 1;
      const len = Math.hypot(dx, dy, dz);
      nImg.data[idx] = Math.round(((dx / len) * 0.5 + 0.5) * 255);
      nImg.data[idx + 1] = Math.round(((dy / len) * 0.5 + 0.5) * 255);
      nImg.data[idx + 2] = Math.round(((dz / len) * 0.5 + 0.5) * 255);
      nImg.data[idx + 3] = 255;

      const h = at(x, y);
      const rv = Math.round((roughMin + (1 - h) * (roughMax - roughMin)) * 255);
      rImg.data[idx] = rv;
      rImg.data[idx + 1] = rv;
      rImg.data[idx + 2] = rv;
      rImg.data[idx + 3] = 255;

      // Ambient Occlusion shades local valleys/crevices darker!
      const avg = (hL + hR + hD + hU) * 0.25;
      const occ = Math.max(0.45, Math.min(1, 0.72 + (h - avg) * 2.8 + h * 0.35));
      const av = Math.round(occ * 255);
      aImg.data[idx] = av;
      aImg.data[idx + 1] = av;
      aImg.data[idx + 2] = av;
      aImg.data[idx + 3] = 255;
    }
  }
  nCtx.putImageData(nImg, 0, 0);
  rCtx.putImageData(rImg, 0, 0);
  aCtx.putImageData(aImg, 0, 0);

  return {
    normal: finalizeTexture(nC, repeatX, repeatY, false, aniso),
    roughness: finalizeTexture(rC, repeatX, repeatY, false, aniso),
    ao: finalizeTexture(aC, repeatX, repeatY, false, aniso),
  };
}

export interface BiomePbrSet {
  map: THREE.CanvasTexture;
  normalMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  aoMap: THREE.CanvasTexture;
}

export interface TextureLibrary {
  asphaltMap: THREE.CanvasTexture;
  asphaltNormal: THREE.CanvasTexture;
  asphaltRoughness: THREE.CanvasTexture;
  spaceRoadMap: THREE.CanvasTexture;
  iceRoadMap: THREE.CanvasTexture;
  biomePbr: Record<BiomeId, BiomePbrSet>;
  skyscraperFacades: THREE.CanvasTexture[];
  stuccoWall: THREE.CanvasTexture;
  roofTile: THREE.CanvasTexture;
  ancientStone: THREE.CanvasTexture;
  earth1Map: THREE.CanvasTexture;
  earth2Map: THREE.CanvasTexture;
  marsMap: THREE.CanvasTexture;
  gasGiantMap: THREE.CanvasTexture;
  saturnRingMap: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  dashGauge: THREE.CanvasTexture;
  glowSprite: THREE.CanvasTexture;
  fogPuff: THREE.CanvasTexture;
  fireSprite: THREE.CanvasTexture;
  skinNormal: THREE.CanvasTexture;
  skinRoughness: THREE.CanvasTexture;
  suitNormal: THREE.CanvasTexture;
  suitRoughness: THREE.CanvasTexture;
  armorNormal: THREE.CanvasTexture;
  armorRoughness: THREE.CanvasTexture;
  heroFaces: Record<ActorId, THREE.CanvasTexture>;
  heroSuits: Record<ActorId, THREE.CanvasTexture>;
  waterNormal: THREE.CanvasTexture;
  waterRoughness: THREE.CanvasTexture;
  waterFoam: THREE.CanvasTexture;
  seabedMap: THREE.CanvasTexture;
  seabedNormal: THREE.CanvasTexture;
  buoyStripe: THREE.CanvasTexture;
  dispose: () => void;
}

export function createTextureLibrary(maxAnisotropy: number): TextureLibrary {
  const aniso = Math.min(16, Math.max(1, maxAnisotropy));
  const allTextures: THREE.CanvasTexture[] = [];
  const track = (t: THREE.CanvasTexture) => {
    allTextures.push(t);
    return t;
  };

  // 1. Road Asphalt with Procedural Noise + Normal + Roughness
  const roadNoise = makeNoiseField(256, 303, 4, 16);
  const roadMaps = buildPbrMapsFromHeight(roadNoise, 256, 2.8, 0.58, 0.92, aniso, 1, 1);
  track(roadMaps.normal);
  track(roadMaps.roughness);
  track(roadMaps.ao);

  const [roadC, rCtx] = makeCanvas(512, 512);
  const randRoad = mulberry32(101);
  rCtx.fillStyle = '#23272f';
  rCtx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 16000; i++) {
    const shade = 24 + Math.floor(randRoad() * 34);
    rCtx.fillStyle = `rgb(${shade},${shade + 2},${shade + 5})`;
    rCtx.fillRect(randRoad() * 512, randRoad() * 512, 2, 2);
  }
  const tireGrad1 = rCtx.createLinearGradient(110, 0, 195, 0);
  tireGrad1.addColorStop(0, 'rgba(8,10,14,0)');
  tireGrad1.addColorStop(0.5, 'rgba(8,10,14,0.34)');
  tireGrad1.addColorStop(1, 'rgba(8,10,14,0)');
  rCtx.fillStyle = tireGrad1;
  rCtx.fillRect(110, 0, 85, 512);
  rCtx.save();
  rCtx.translate(215, 0);
  rCtx.fillRect(110, 0, 85, 512);
  rCtx.restore();
  rCtx.fillStyle = '#dde4ec';
  rCtx.fillRect(28, 0, 10, 512);
  rCtx.fillRect(474, 0, 10, 512);
  for (let y = 0; y < 512; y += 64) {
    rCtx.fillStyle = (y / 64) % 2 === 0 ? '#c8282f' : '#e5eaf0';
    rCtx.fillRect(0, y, 22, 64);
    rCtx.fillRect(490, y, 22, 64);
  }
  rCtx.fillStyle = '#e5a934';
  for (let y = 16; y < 512; y += 128) {
    rCtx.fillRect(247, y, 6, 70);
    rCtx.fillRect(259, y, 6, 70);
  }
  rCtx.fillStyle = 'rgba(225,232,240,0.65)';
  for (let y = 32; y < 512; y += 128) {
    rCtx.fillRect(138, y, 5, 54);
    rCtx.fillRect(369, y, 5, 54);
  }
  const asphaltMap = track(finalizeTexture(roadC, 1, 1, true, aniso));

  // Space Energy Highway Deck
  const [spC, spCtx] = makeCanvas(512, 512);
  spCtx.fillStyle = '#090f20';
  spCtx.fillRect(0, 0, 512, 512);
  spCtx.strokeStyle = 'rgba(64,196,255,0.28)';
  spCtx.lineWidth = 2;
  for (let x = 0; x <= 512; x += 64) {
    spCtx.beginPath();
    spCtx.moveTo(x, 0);
    spCtx.lineTo(x, 512);
    spCtx.stroke();
  }
  for (let y = 0; y <= 512; y += 64) {
    spCtx.beginPath();
    spCtx.moveTo(0, y);
    spCtx.lineTo(512, y);
    spCtx.stroke();
  }
  const railGrad = spCtx.createLinearGradient(0, 0, 42, 0);
  railGrad.addColorStop(0, '#38e8ff');
  railGrad.addColorStop(1, 'rgba(56,232,255,0)');
  spCtx.fillStyle = railGrad;
  spCtx.fillRect(0, 0, 42, 512);
  spCtx.save();
  spCtx.translate(512, 0);
  spCtx.scale(-1, 1);
  spCtx.fillRect(0, 0, 42, 512);
  spCtx.restore();
  spCtx.strokeStyle = 'rgba(130, 195, 255, 0.85)';
  spCtx.lineWidth = 8;
  for (let y = 64; y < 512; y += 256) {
    spCtx.beginPath();
    spCtx.moveTo(150, y + 60);
    spCtx.lineTo(256, y);
    spCtx.lineTo(362, y + 60);
    spCtx.stroke();
  }
  const spaceRoadMap = track(finalizeTexture(spC, 1, 1, true, aniso));

  // Ice Highway sheen texture
  const [irC, irCtx] = makeCanvas(512, 512);
  irCtx.drawImage(roadC, 0, 0);
  irCtx.fillStyle = 'rgba(130,215,250,0.28)';
  irCtx.fillRect(0, 0, 512, 512);
  irCtx.strokeStyle = 'rgba(235,250,255,0.58)';
  irCtx.lineWidth = 2;
  for (let i = 0; i < 24; i++) {
    irCtx.beginPath();
    const sx = randRoad() * 512;
    const sy = randRoad() * 512;
    irCtx.moveTo(sx, sy);
    irCtx.lineTo(sx + (randRoad() - 0.5) * 90, sy + (randRoad() - 0.5) * 90);
    irCtx.stroke();
  }
  const iceRoadMap = track(finalizeTexture(irC, 1, 1, true, aniso));

  // 2. DISTINCT Biome PBR Sets (Albedo + Normal + Roughness + AO for EVERY biome!)
  const makeBiomePbr = (biome: BiomeId): BiomePbrSet => {
    const size = 256;
    const noise = makeNoiseField(size, biome.charCodeAt(0) * 997 + biome.charCodeAt(1) * 53, 4, biome === 'desert' ? 6 : 10);

    // Sculpt rippled Sahara dune heightfield for authentic normal/roughness/AO mapping!
    if (biome === 'desert') {
      for (let y = 0; y < size; y++) {
        for (let x = 0; x < size; x++) {
          const ripple = Math.sin((y / size) * Math.PI * 18 + Math.sin((x / size) * Math.PI * 4) * 1.4) * 0.5 + 0.5;
          noise[y * size + x] = noise[y * size + x] * 0.45 + ripple * 0.55;
        }
      }
    }

    const roughBounds: [number, number] =
      biome === 'iceberg' ? [0.12, 0.42] : biome === 'desert' ? [0.76, 0.98] : biome === 'city' ? [0.42, 0.88] : [0.68, 0.96];
    const normStrength = biome === 'desert' ? 5.2 : biome === 'mountains' ? 6.4 : biome === 'iceberg' ? 4.4 : 3.8;
    const maps = buildPbrMapsFromHeight(noise, size, normStrength, roughBounds[0], roughBounds[1], aniso, 4, 4);
    track(maps.normal);
    track(maps.roughness);
    track(maps.ao);

    const [c, ctx] = makeCanvas(512, 512);
    const rng = mulberry32(biome.charCodeAt(0) * 733 + 17);
    if (biome === 'city') {
      ctx.fillStyle = '#383d46';
      ctx.fillRect(0, 0, 512, 512);
      ctx.strokeStyle = '#252a33';
      ctx.lineWidth = 4;
      for (let i = 0; i <= 512; i += 64) {
        ctx.beginPath();
        ctx.moveTo(i, 0);
        ctx.lineTo(i, 512);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(0, i);
        ctx.lineTo(512, i);
        ctx.stroke();
      }
    } else if (biome === 'village') {
      ctx.fillStyle = '#8e754d';
      ctx.fillRect(0, 0, 512, 512);
      for (let i = 0; i < 1800; i++) {
        ctx.fillStyle = rng() > 0.45 ? 'rgba(122,100,64,0.48)' : 'rgba(102,114,72,0.34)';
        ctx.beginPath();
        ctx.arc(rng() * 512, rng() * 512, 4 + rng() * 14, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (biome === 'forest') {
      ctx.fillStyle = '#243822';
      ctx.fillRect(0, 0, 512, 512);
      for (let i = 0; i < 3200; i++) {
        const pick = rng();
        ctx.fillStyle = pick < 0.45 ? 'rgba(34,62,28,0.58)' : pick < 0.8 ? 'rgba(62,48,28,0.48)' : 'rgba(48,88,38,0.42)';
        ctx.beginPath();
        ctx.arc(rng() * 512, rng() * 512, 3 + rng() * 9, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (biome === 'desert') {
      // Pure golden Sahara dunes with procedural ripple shading (zero green!)
      const img = ctx.createImageData(512, 512);
      for (let y = 0; y < 512; y++) {
        for (let x = 0; x < 512; x++) {
          const h = noise[(Math.floor(y / 2) % size) * size + (Math.floor(x / 2) % size)];
          const idx = (y * 512 + x) * 4;
          img.data[idx] = Math.round(176 + h * 64);
          img.data[idx + 1] = Math.round(122 + h * 58);
          img.data[idx + 2] = Math.round(64 + h * 46);
          img.data[idx + 3] = 255;
        }
      }
      ctx.putImageData(img, 0, 0);
    } else if (biome === 'mountains') {
      const img = ctx.createImageData(512, 512);
      for (let y = 0; y < 512; y++) {
        for (let x = 0; x < 512; x++) {
          const h = noise[(Math.floor(y / 2) % size) * size + (Math.floor(x / 2) % size)];
          const snow = h > 0.72 ? (h - 0.72) / 0.28 : 0;
          const base = 76 + h * 72;
          const idx = (y * 512 + x) * 4;
          img.data[idx] = Math.round(base * (1 - snow) + 235 * snow);
          img.data[idx + 1] = Math.round((base + 4) * (1 - snow) + 242 * snow);
          img.data[idx + 2] = Math.round((base + 10) * (1 - snow) + 252 * snow);
          img.data[idx + 3] = 255;
        }
      }
      ctx.putImageData(img, 0, 0);
    } else if (biome === 'iceberg') {
      ctx.fillStyle = '#8ad0eb';
      ctx.fillRect(0, 0, 512, 512);
      for (let i = 0; i < 650; i++) {
        ctx.fillStyle = rng() > 0.5 ? 'rgba(220,248,255,0.42)' : 'rgba(56,138,185,0.3)';
        ctx.beginPath();
        ctx.arc(rng() * 512, rng() * 512, 8 + rng() * 34, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.strokeStyle = 'rgba(240,252,255,0.72)';
      ctx.lineWidth = 2;
      for (let i = 0; i < 55; i++) {
        let x = rng() * 512;
        let y = rng() * 512;
        ctx.beginPath();
        ctx.moveTo(x, y);
        for (let k = 0; k < 4; k++) {
          x += (rng() - 0.5) * 60;
          y += (rng() - 0.5) * 60;
          ctx.lineTo(x, y);
        }
        ctx.stroke();
      }
    } else if (biome === 'ancient') {
      ctx.fillStyle = '#ad8052';
      ctx.fillRect(0, 0, 512, 512);
      ctx.strokeStyle = '#6c4b2c';
      ctx.lineWidth = 3;
      for (let y = 0; y < 512; y += 64) {
        const offset = ((y / 64) % 2) * 32;
        for (let x = -32; x < 512; x += 64) {
          const sh = 148 + Math.floor(rng() * 44);
          ctx.fillStyle = `rgb(${sh},${Math.floor(sh * 0.72)},${Math.floor(sh * 0.45)})`;
          ctx.fillRect(x + offset + 2, y + 2, 60, 60);
          ctx.strokeRect(x + offset + 2, y + 2, 60, 60);
        }
      }
    } else {
      ctx.fillStyle = '#050812';
      ctx.fillRect(0, 0, 512, 512);
    }

    return {
      map: track(finalizeTexture(c, 4, 4, true, aniso)),
      normalMap: maps.normal,
      roughnessMap: maps.roughness,
      aoMap: maps.ao,
    };
  };

  const biomePbr: Record<BiomeId, BiomePbrSet> = {
    city: makeBiomePbr('city'),
    village: makeBiomePbr('village'),
    forest: makeBiomePbr('forest'),
    desert: makeBiomePbr('desert'),
    mountains: makeBiomePbr('mountains'),
    iceberg: makeBiomePbr('iceberg'),
    ancient: makeBiomePbr('ancient'),
    space: makeBiomePbr('space'),
  };

  // Skyscraper facades
  const makeFacade = (baseHex: string, windowLit: string, seed: number) => {
    const [c, ctx] = makeCanvas(256, 512);
    const rng = mulberry32(seed);
    ctx.fillStyle = baseHex;
    ctx.fillRect(0, 0, 256, 512);
    const cols = 8;
    const rows = 28;
    const cw = 256 / cols;
    const rh = 512 / rows;
    for (let r = 0; r < rows; r++) {
      for (let col = 0; col < cols; col++) {
        if (rng() > 0.34) {
          ctx.fillStyle = rng() > 0.38 ? windowLit : '#7cc8f5';
          ctx.globalAlpha = 0.55 + rng() * 0.45;
        } else {
          ctx.fillStyle = '#121b2c';
          ctx.globalAlpha = 0.85;
        }
        ctx.fillRect(col * cw + 4, r * rh + 3, cw - 8, rh - 6);
      }
    }
    ctx.globalAlpha = 1;
    ctx.fillStyle = 'rgba(20,28,42,0.75)';
    for (let col = 0; col <= cols; col++) ctx.fillRect(col * cw - 1, 0, 2, 512);
    return track(finalizeTexture(c, 1, 1, true, aniso));
  };

  const skyscraperFacades = [
    makeFacade('#232e42', '#ffe0a3', 701),
    makeFacade('#1b2535', '#bfe9ff', 702),
    makeFacade('#2f3540', '#ffd28e', 703),
  ];

  // Stucco, Roof, Ancient stone
  const [stC, stCtx] = makeCanvas(256, 256);
  stCtx.fillStyle = '#e5d5bc';
  stCtx.fillRect(0, 0, 256, 256);
  const stRng = mulberry32(411);
  for (let i = 0; i < 2500; i++) {
    const v = 195 + Math.floor(stRng() * 40);
    stCtx.fillStyle = `rgb(${v},${v - 18},${v - 42})`;
    stCtx.fillRect(stRng() * 256, stRng() * 256, 4, 4);
  }
  stCtx.fillStyle = '#5c3c24';
  stCtx.fillRect(0, 0, 12, 256);
  stCtx.fillRect(244, 0, 12, 256);
  stCtx.fillRect(0, 118, 256, 12);
  stCtx.fillStyle = '#ffcf7a';
  stCtx.fillRect(92, 52, 72, 52);
  stCtx.strokeStyle = '#472d18';
  stCtx.lineWidth = 6;
  stCtx.strokeRect(92, 52, 72, 52);
  const stuccoWall = track(finalizeTexture(stC, 1, 1, true, aniso));

  const [rtC, rtCtx] = makeCanvas(256, 256);
  rtCtx.fillStyle = '#a8472a';
  rtCtx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 24) {
    for (let x = 0; x < 256; x += 32) {
      rtCtx.fillStyle = stRng() > 0.5 ? '#ba5332' : '#963b21';
      rtCtx.fillRect(x + 1, y + 1, 30, 20);
      rtCtx.fillStyle = 'rgba(0,0,0,0.22)';
      rtCtx.fillRect(x, y + 20, 32, 4);
    }
  }
  const roofTile = track(finalizeTexture(rtC, 2, 2, true, aniso));

  const [asC, asCtx] = makeCanvas(256, 256);
  asCtx.fillStyle = '#be9362';
  asCtx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 32) {
    const off = ((y / 32) % 2) * 32;
    for (let x = -32; x < 256; x += 64) {
      const s = 165 + Math.floor(stRng() * 40);
      asCtx.fillStyle = `rgb(${s},${Math.floor(s * 0.75)},${Math.floor(s * 0.48)})`;
      asCtx.fillRect(x + off + 2, y + 2, 60, 28);
    }
  }
  const ancientStone = track(finalizeTexture(asC, 2, 2, true, aniso));

  // Planetary maps
  const makeEarth = (oceanHex: string, landHex1: string, landHex2: string, seed: number) => {
    const [c, ctx] = makeCanvas(1024, 512);
    const rng = mulberry32(seed);
    const ocean = ctx.createLinearGradient(0, 0, 0, 512);
    ocean.addColorStop(0, '#c5e8fa');
    ocean.addColorStop(0.11, oceanHex);
    ocean.addColorStop(0.89, oceanHex);
    ocean.addColorStop(1, '#dceff8');
    ctx.fillStyle = ocean;
    ctx.fillRect(0, 0, 1024, 512);
    for (let i = 0; i < 42; i++) {
      ctx.fillStyle = rng() > 0.32 ? landHex1 : landHex2;
      ctx.beginPath();
      ctx.ellipse(rng() * 1024, 65 + rng() * 380, 25 + rng() * 95, 18 + rng() * 68, rng() * Math.PI, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = 'rgba(240,248,255,0.92)';
    ctx.fillRect(0, 0, 1024, 34);
    ctx.fillRect(0, 478, 1024, 34);
    ctx.fillStyle = 'rgba(255,255,255,0.42)';
    for (let i = 0; i < 95; i++) {
      ctx.beginPath();
      ctx.ellipse(rng() * 1024, rng() * 512, 40 + rng() * 120, 4 + rng() * 14, (rng() - 0.5) * 0.25, 0, Math.PI * 2);
      ctx.fill();
    }
    return track(finalizeTexture(c, 1, 1, true, aniso));
  };

  const earth1Map = makeEarth('#124b8a', '#2e7d43', '#8c6b3b', 9001);
  const earth2Map = makeEarth('#0e6678', '#1f9e6b', '#d4a652', 9002);

  const [mC, mCtx] = makeCanvas(512, 256);
  const mRng = mulberry32(9003);
  mCtx.fillStyle = '#a84729';
  mCtx.fillRect(0, 0, 512, 256);
  for (let i = 0; i < 160; i++) {
    mCtx.fillStyle = mRng() > 0.5 ? 'rgba(130,45,22,0.45)' : 'rgba(205,112,68,0.38)';
    mCtx.beginPath();
    mCtx.ellipse(mRng() * 512, mRng() * 256, 12 + mRng() * 55, 6 + mRng() * 28, mRng(), 0, Math.PI * 2);
    mCtx.fill();
  }
  const marsMap = track(finalizeTexture(mC, 1, 1, true, aniso));

  const [gC, gCtx] = makeCanvas(512, 256);
  const gPalette = ['#c9a473', '#9e6b43', '#e0c69a', '#b8824d', '#d6a46f', '#7e5232', '#ebd7b5'];
  let gy = 0;
  while (gy < 256) {
    const h = 8 + Math.floor(mRng() * 22);
    gCtx.fillStyle = gPalette[Math.floor(mRng() * gPalette.length)];
    gCtx.fillRect(0, gy, 512, h + 1);
    gy += h;
  }
  gCtx.fillStyle = '#b95335';
  gCtx.beginPath();
  gCtx.ellipse(190, 152, 34, 16, 0, 0, Math.PI * 2);
  gCtx.fill();
  const gasGiantMap = track(finalizeTexture(gC, 1, 1, true, aniso));

  const [srC, srCtx] = makeCanvas(512, 64);
  for (let x = 0; x < 512; x++) {
    const t = x / 512;
    const edge = Math.sin(t * Math.PI);
    const gap = t > 0.56 && t < 0.62 ? 0.08 : 1;
    const band = 0.6 + 0.4 * Math.sin(t * 78);
    const alpha = Math.max(0, Math.min(1, edge * gap * band * 0.9));
    srCtx.fillStyle = `rgba(${210 + Math.floor(band * 35)}, ${185 + Math.floor(band * 30)}, ${140 + Math.floor(band * 20)}, ${alpha})`;
    srCtx.fillRect(x, 0, 1, 64);
  }
  const saturnRingMap = track(finalizeTexture(srC, 1, 1, true, aniso));

  // Sprites (Contact shadow, Glow, Volumetric Fog puff, Fire Flame!)
  const [csC, csCtx] = makeCanvas(128, 128);
  const csGrad = csCtx.createRadialGradient(64, 64, 10, 64, 64, 62);
  csGrad.addColorStop(0, 'rgba(0,0,0,0.82)');
  csGrad.addColorStop(0.58, 'rgba(0,0,0,0.42)');
  csGrad.addColorStop(1, 'rgba(0,0,0,0)');
  csCtx.fillStyle = csGrad;
  csCtx.fillRect(0, 0, 128, 128);
  const contactShadow = track(finalizeTexture(csC, 1, 1, true, aniso));

  const [glC, glCtx] = makeCanvas(128, 128);
  const glGrad = glCtx.createRadialGradient(64, 64, 2, 64, 64, 62);
  glGrad.addColorStop(0, 'rgba(255,255,255,1)');
  glGrad.addColorStop(0.35, 'rgba(255,220,155,0.65)');
  glGrad.addColorStop(1, 'rgba(255,120,25,0)');
  glCtx.fillStyle = glGrad;
  glCtx.fillRect(0, 0, 128, 128);
  const glowSprite = track(finalizeTexture(glC, 1, 1, true, aniso));

  const [fpC, fpCtx] = makeCanvas(128, 128);
  const fpGrad = fpCtx.createRadialGradient(64, 64, 6, 64, 64, 62);
  fpGrad.addColorStop(0, 'rgba(245,198,132,0.55)');
  fpGrad.addColorStop(0.5, 'rgba(218,158,88,0.22)');
  fpGrad.addColorStop(1, 'rgba(218,158,88,0)');
  fpCtx.fillStyle = fpGrad;
  fpCtx.fillRect(0, 0, 128, 128);
  const fogPuff = track(finalizeTexture(fpC, 1, 1, true, aniso));

  const [frC, frCtx] = makeCanvas(128, 128);
  const frGrad = frCtx.createRadialGradient(64, 72, 4, 64, 60, 56);
  frGrad.addColorStop(0, 'rgba(255,255,210,1)');
  frGrad.addColorStop(0.3, 'rgba(255,175,40,0.9)');
  frGrad.addColorStop(0.68, 'rgba(225,52,18,0.55)');
  frGrad.addColorStop(1, 'rgba(80,10,4,0)');
  frCtx.fillStyle = frGrad;
  frCtx.fillRect(0, 0, 128, 128);
  const fireSprite = track(finalizeTexture(frC, 1, 1, true, aniso));

  const [dgC, dgCtx] = makeCanvas(256, 96);
  dgCtx.fillStyle = '#090d16';
  dgCtx.fillRect(0, 0, 256, 96);
  dgCtx.strokeStyle = '#38bdf8';
  dgCtx.lineWidth = 3;
  dgCtx.strokeRect(4, 4, 248, 88);
  dgCtx.fillStyle = '#38e8ff';
  dgCtx.font = 'bold 26px monospace';
  dgCtx.fillText('SVJ-72', 16, 40);
  dgCtx.fillStyle = '#f59e0b';
  dgCtx.fillRect(16, 56, 170, 14);
  dgCtx.fillStyle = '#22c55e';
  dgCtx.fillRect(194, 56, 46, 14);
  const dashGauge = track(finalizeTexture(dgC, 1, 1, true, aniso));

  // ------------------------------------------------------------------
  // 5. Realistic Anatomical Skin, Micro-Weave Suit & Armor PBR Maps
  // ------------------------------------------------------------------
  // Silky smooth skin micro-finish (gentle roughness variation, zero orange-peel noise!)
  const skinNoise = makeNoiseField(256, 4409, 2, 8);
  const skinMaps = buildPbrMapsFromHeight(skinNoise, 256, 0.22, 0.44, 0.56, aniso, 1, 1);
  track(skinMaps.normal);
  track(skinMaps.roughness);
  track(skinMaps.ao);

  // Hexagonal Kevlar / Micro-weave Suit normal + roughness map
  const suitSize = 256;
  const suitHeight = new Float32Array(suitSize * suitSize);
  const sMicro = makeNoiseField(suitSize, 8817, 3, 16);
  for (let y = 0; y < suitSize; y++) {
    for (let x = 0; x < suitSize; x++) {
      const hex = Math.sin(x * 0.48) * Math.sin(y * 0.48 + (Math.floor(x / 6) % 2) * 1.5);
      const weave = Math.cos(x * 1.1) * Math.cos(y * 1.1) * 0.3;
      suitHeight[y * suitSize + x] = 0.5 + hex * 0.25 + weave * 0.12 + (sMicro[y * suitSize + x] - 0.5) * 0.22;
    }
  }
  const suitMaps = buildPbrMapsFromHeight(suitHeight, suitSize, 2.8, 0.36, 0.72, aniso, 3, 3);
  track(suitMaps.normal);
  track(suitMaps.roughness);
  track(suitMaps.ao);

  // Brushed Battle-Worn Alloy Armor normal + roughness map (scratches, panel bevels)
  const armorNoise = makeNoiseField(256, 5501, 4, 10);
  const armorHeight = new Float32Array(256 * 256);
  const arRng = mulberry32(5519);
  for (let i = 0; i < armorHeight.length; i++) armorHeight[i] = armorNoise[i] * 0.55 + 0.22;
  for (let s = 0; s < 140; s++) {
    const sy = Math.floor(arRng() * 256);
    const sx = Math.floor(arRng() * 256);
    const len = 12 + Math.floor(arRng() * 38);
    const horizontal = arRng() > 0.35;
    for (let k = 0; k < len; k++) {
      const px = (sx + (horizontal ? k : 0)) % 256;
      const py = (sy + (horizontal ? 0 : k)) % 256;
      armorHeight[py * 256 + px] = Math.max(0, armorHeight[py * 256 + px] - 0.25);
    }
  }
  const armorMaps = buildPbrMapsFromHeight(armorHeight, 256, 3.1, 0.18, 0.48, aniso, 2, 2);
  track(armorMaps.normal);
  track(armorMaps.roughness);
  track(armorMaps.ao);

  // Detailed Realistic Face & Helmet Textures (paired with sculpted 3D head/jaw/nose/eyes!)
  const paintShadedEye = (ctx: CanvasRenderingContext2D, cx: number, cy: number, irisHex: string, rx = 16, ry = 8) => {
    ctx.save();
    // Socket AO
    const socket = ctx.createRadialGradient(cx, cy, 4, cx, cy, rx * 1.9);
    socket.addColorStop(0, 'rgba(30,18,14,0.45)');
    socket.addColorStop(1, 'rgba(30,18,14,0)');
    ctx.fillStyle = socket;
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx * 1.9, ry * 2.2, 0, 0, Math.PI * 2);
    ctx.fill();
    // Sclera
    ctx.fillStyle = '#e8eaee';
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
    // Iris with limbal ring
    const ir = ctx.createRadialGradient(cx, cy, 1, cx, cy, ry * 0.92);
    ir.addColorStop(0, '#07090d');
    ir.addColorStop(0.32, '#07090d');
    ir.addColorStop(0.38, irisHex);
    ir.addColorStop(0.84, irisHex);
    ir.addColorStop(1, '#111827');
    ctx.fillStyle = ir;
    ctx.beginPath();
    ctx.arc(cx, cy, ry * 0.92, 0, Math.PI * 2);
    ctx.fill();
    // Specular corneal catchlight
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    ctx.beginPath();
    ctx.arc(cx - 2.5, cy - 2.2, 2.1, 0, Math.PI * 2);
    ctx.fill();
    // Upper lash shadow
    ctx.strokeStyle = '#1f1612';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx, ry, 0, Math.PI, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  };

  const paintRealisticSkinBase = (
    ctx: CanvasRenderingContext2D,
    baseHex: string,
    warmHex: string,
    shadowHex: string,
    stubbleHex?: string,
  ) => {
    const g = ctx.createRadialGradient(128, 118, 14, 128, 128, 152);
    g.addColorStop(0, warmHex);
    g.addColorStop(0.62, baseHex);
    g.addColorStop(1, shadowHex);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 256, 256);

    // Soft cheek subsurface warmth (no blocky grain or hard painted edges!)
    for (const side of [-1, 1]) {
      const blush = ctx.createRadialGradient(128 + side * 44, 142, 6, 128 + side * 44, 142, 42);
      blush.addColorStop(0, 'rgba(198,92,82,0.16)');
      blush.addColorStop(1, 'rgba(198,92,82,0)');
      ctx.fillStyle = blush;
      ctx.fillRect(128 + side * 44 - 44, 98, 88, 88);

      // Subtle soft eye-socket ambient occlusion gradient behind 3D blinking eyes
      const ao = ctx.createRadialGradient(128 + side * 28, 114, 4, 128 + side * 28, 114, 28);
      ao.addColorStop(0, 'rgba(55,28,22,0.22)');
      ao.addColorStop(1, 'rgba(55,28,22,0)');
      ctx.fillStyle = ao;
      ctx.fillRect(128 + side * 28 - 30, 84, 60, 60);
    }

    // Gentle forehead & nose-bridge luminous highlight
    const forehead = ctx.createRadialGradient(128, 82, 4, 128, 82, 46);
    forehead.addColorStop(0, 'rgba(255,244,232,0.18)');
    forehead.addColorStop(1, 'rgba(255,244,232,0)');
    ctx.fillStyle = forehead;
    ctx.fillRect(80, 36, 96, 92);

    // Soft diffused stubble shadow (smooth translucent strokes, never noisy dots)
    if (stubbleHex) {
      const sb = ctx.createRadialGradient(128, 206, 10, 128, 206, 68);
      sb.addColorStop(0, stubbleHex);
      sb.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = sb;
      ctx.fillRect(58, 152, 140, 104);
    }
  };

  const makeHeroFace = (id: ActorId): THREE.CanvasTexture => {
    const [c, ctx] = makeCanvas(256, 256);
    if (id === 'spiderman') {
      const grad = ctx.createRadialGradient(128, 118, 12, 128, 128, 160);
      grad.addColorStop(0, '#c81d2a');
      grad.addColorStop(0.65, '#9d1420');
      grad.addColorStop(1, '#580a12');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 256, 256);
      // Fine raised tactical web grid
      ctx.strokeStyle = 'rgba(14,14,18,0.88)';
      ctx.lineWidth = 2.2;
      for (let x = 0; x <= 256; x += 22) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.quadraticCurveTo(128, 122, x, 256);
        ctx.stroke();
      }
      for (let r = 20; r <= 145; r += 22) {
        ctx.beginPath();
        ctx.arc(128, 122, r, 0, Math.PI * 2);
        ctx.stroke();
      }
      const drawLens = (flip: number) => {
        ctx.save();
        ctx.translate(128, 116);
        ctx.scale(flip, 1);
        ctx.fillStyle = '#0e0f14';
        ctx.beginPath();
        ctx.moveTo(8, 8);
        ctx.quadraticCurveTo(28, -26, 54, -18);
        ctx.quadraticCurveTo(50, 16, 8, 16);
        ctx.closePath();
        ctx.fill();
        const lg = ctx.createLinearGradient(14, -18, 48, 14);
        lg.addColorStop(0, '#ffffff');
        lg.addColorStop(0.7, '#dce5f0');
        lg.addColorStop(1, '#8fa3bd');
        ctx.fillStyle = lg;
        ctx.beginPath();
        ctx.moveTo(13, 6);
        ctx.quadraticCurveTo(29, -19, 48, -12);
        ctx.quadraticCurveTo(43, 12, 13, 12);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      };
      drawLens(1);
      drawLens(-1);
    } else if (id === 'ironman') {
      const grad = ctx.createLinearGradient(0, 0, 256, 256);
      grad.addColorStop(0, '#8d141c');
      grad.addColorStop(0.5, '#680d14');
      grad.addColorStop(1, '#3e070b');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 256, 256);
      const plate = ctx.createLinearGradient(76, 40, 180, 210);
      plate.addColorStop(0, '#f3ca60');
      plate.addColorStop(0.5, '#c89428');
      plate.addColorStop(1, '#8b6012');
      ctx.fillStyle = plate;
      ctx.beginPath();
      ctx.moveTo(84, 42);
      ctx.lineTo(172, 42);
      ctx.lineTo(182, 148);
      ctx.lineTo(156, 204);
      ctx.lineTo(100, 204);
      ctx.lineTo(74, 148);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#3f2806';
      ctx.lineWidth = 3;
      ctx.stroke();
      // Glowing eye slits with bloom halo
      ctx.fillStyle = '#0c2938';
      ctx.fillRect(88, 108, 30, 11);
      ctx.fillRect(138, 108, 30, 11);
      ctx.fillStyle = '#9cfaff';
      ctx.fillRect(92, 111, 22, 6);
      ctx.fillRect(142, 111, 22, 6);
      // Jaw vent seam
      ctx.strokeStyle = '#3f2806';
      ctx.beginPath();
      ctx.moveTo(104, 178);
      ctx.lineTo(152, 178);
      ctx.stroke();
    } else if (id === 'g_one') {
      paintRealisticSkinBase(ctx, '#b98258', '#d39f75', '#7e5232', 'rgba(30,18,12,0.28)');
      paintShadedEye(ctx, 102, 114, '#243a4d');
      paintShadedEye(ctx, 154, 114, '#243a4d');
      // Subtle cybernetic temple & jaw light trace
      ctx.strokeStyle = 'rgba(0,229,255,0.75)';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(64, 116);
      ctx.lineTo(78, 116);
      ctx.lineTo(88, 168);
      ctx.moveTo(192, 116);
      ctx.lineTo(178, 116);
      ctx.lineTo(168, 168);
      ctx.stroke();
      ctx.fillStyle = '#141720';
      ctx.beginPath();
      ctx.moveTo(86, 86);
      ctx.lineTo(116, 88);
      ctx.moveTo(140, 88);
      ctx.lineTo(170, 86);
      ctx.lineWidth = 5;
      ctx.strokeStyle = '#16110e';
      ctx.stroke();
    } else if (id === 'ra_one') {
      const grad = ctx.createRadialGradient(128, 118, 10, 128, 128, 155);
      grad.addColorStop(0, '#2a0b0e');
      grad.addColorStop(0.6, '#140608');
      grad.addColorStop(1, '#080203');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 256, 256);
      ctx.strokeStyle = '#ff2626';
      ctx.lineWidth = 2.6;
      for (const side of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(128 + side * 12, 48);
        ctx.lineTo(128 + side * 52, 86);
        ctx.lineTo(128 + side * 44, 164);
        ctx.lineTo(128 + side * 14, 206);
        ctx.stroke();
      }
      ctx.fillStyle = '#ff3838';
      ctx.beginPath();
      ctx.moveTo(88, 112);
      ctx.lineTo(118, 120);
      ctx.lineTo(112, 106);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(168, 112);
      ctx.lineTo(138, 120);
      ctx.lineTo(144, 106);
      ctx.closePath();
      ctx.fill();
    } else if (id === 'green_goblin') {
      paintRealisticSkinBase(ctx, '#1b6d38', '#2a8f4e', '#0c3b1e');
      ctx.fillStyle = '#4c1d95';
      ctx.fillRect(0, 0, 256, 48);
    } else if (id === 'prince_vekar') {
      const g = ctx.createLinearGradient(0, 0, 256, 256);
      g.addColorStop(0, '#5a220c');
      g.addColorStop(0.5, '#92400e');
      g.addColorStop(1, '#3b1506');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 256, 256);
      ctx.fillStyle = '#f5be36';
      ctx.beginPath();
      ctx.moveTo(64, 38);
      ctx.lineTo(192, 38);
      ctx.lineTo(176, 86);
      ctx.lineTo(128, 98);
      ctx.lineTo(80, 86);
      ctx.closePath();
      ctx.fill();
    } else if (id === 'red_ranger' || id === 'green_ranger' || id === 'blue_ranger' || id === 'yellow_ranger' || id === 'pink_ranger' || id === 'silver_ranger') {
      const tone =
        id === 'green_ranger'
          ? ['#c9936d', '#e2b18d', '#8e6042']
          : id === 'blue_ranger' || id === 'silver_ranger'
            ? ['#dcba9c', '#f0d2b8', '#9c785c']
            : id === 'pink_ranger'
              ? ['#deb49a', '#f2ceb6', '#a47a62']
              : ['#c99776', '#e0b394', '#8e6248'];
      paintRealisticSkinBase(ctx, tone[0], tone[1], tone[2]);
    } else if (id === 'thor') {
      paintRealisticSkinBase(ctx, '#d4a682', '#e8bfa0', '#9b6e4e', 'rgba(130,86,42,0.22)');
    } else if (id === 'cap') {
      paintRealisticSkinBase(ctx, '#d2a684', '#e8bfa0', '#946b4c');
      // Tactical matte navy cowl over top half (smooth edge, no painted duplicate eyes!)
      const cowl = ctx.createLinearGradient(0, 0, 0, 148);
      cowl.addColorStop(0, '#1e3a6e');
      cowl.addColorStop(1, '#122548');
      ctx.fillStyle = cowl;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(256, 0);
      ctx.lineTo(256, 136);
      ctx.lineTo(186, 136);
      ctx.lineTo(168, 102);
      ctx.lineTo(128, 98);
      ctx.lineTo(88, 102);
      ctx.lineTo(70, 136);
      ctx.lineTo(0, 136);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#e5e7eb';
      ctx.font = 'bold 42px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('A', 128, 76);
    } else {
      paintRealisticSkinBase(ctx, '#dfb89f', '#f2d0ba', '#aa7f67');
    }
    return track(finalizeTexture(c, 1, 1, true, aniso));
  };

  // Natural, soft athletic torso shading (no harsh 6-pack lines or protruding creases)
  const paintMuscleShading = (ctx: CanvasRenderingContext2D, isFemale = false) => {
    if (isFemale) {
      // Soft natural sternum & subtle tailored seam shading for feminine silhouette
      const midline = ctx.createLinearGradient(118, 0, 138, 0);
      midline.addColorStop(0, 'rgba(0,0,0,0)');
      midline.addColorStop(0.5, 'rgba(0,0,0,0.16)');
      midline.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = midline;
      ctx.fillRect(118, 62, 20, 120);

      // Gentle curved bust highlight & soft lower contour
      for (const cx of [96, 160]) {
        const highlight = ctx.createRadialGradient(cx, 82, 4, cx, 84, 34);
        highlight.addColorStop(0, 'rgba(255,255,255,0.13)');
        highlight.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = highlight;
        ctx.beginPath();
        ctx.arc(cx, 84, 34, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.strokeStyle = 'rgba(0,0,0,0.18)';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(74, 108);
      ctx.quadraticCurveTo(98, 120, 122, 108);
      ctx.moveTo(182, 108);
      ctx.quadraticCurveTo(158, 120, 134, 108);
      ctx.stroke();

      // Subtle hourglass waist taper shading
      const leftWaist = ctx.createLinearGradient(0, 0, 88, 0);
      leftWaist.addColorStop(0, 'rgba(0,0,0,0.34)');
      leftWaist.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = leftWaist;
      ctx.fillRect(0, 96, 88, 140);

      const rightWaist = ctx.createLinearGradient(168, 0, 256, 0);
      rightWaist.addColorStop(0, 'rgba(0,0,0,0)');
      rightWaist.addColorStop(1, 'rgba(0,0,0,0.34)');
      ctx.fillStyle = rightWaist;
      ctx.fillRect(168, 96, 88, 140);
      return;
    }

    // Subtle sternum center shading
    const midline = ctx.createLinearGradient(118, 0, 138, 0);
    midline.addColorStop(0, 'rgba(0,0,0,0)');
    midline.addColorStop(0.5, 'rgba(0,0,0,0.12)');
    midline.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = midline;
    ctx.fillRect(118, 60, 20, 165);

    // Gentle soft pectoral contour (natural athletic chest)
    ctx.strokeStyle = 'rgba(0,0,0,0.18)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(64, 96);
    ctx.quadraticCurveTo(94, 108, 124, 101);
    ctx.moveTo(192, 96);
    ctx.quadraticCurveTo(162, 108, 132, 101);
    ctx.stroke();

    // Very soft upper chest light gradient
    for (const cx of [92, 164]) {
      const grad = ctx.createRadialGradient(cx, 78, 4, cx, 80, 36);
      grad.addColorStop(0, 'rgba(255,255,255,0.09)');
      grad.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(cx, 80, 36, 0, Math.PI * 2);
      ctx.fill();
    }

    // Smooth torso side falloff (no exaggerated hard stripes or 6-pack blocks)
    const leftObl = ctx.createLinearGradient(0, 0, 74, 0);
    leftObl.addColorStop(0, 'rgba(0,0,0,0.28)');
    leftObl.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = leftObl;
    ctx.fillRect(0, 0, 74, 256);

    const rightObl = ctx.createLinearGradient(182, 0, 256, 0);
    rightObl.addColorStop(0, 'rgba(0,0,0,0)');
    rightObl.addColorStop(1, 'rgba(0,0,0,0.28)');
    ctx.fillStyle = rightObl;
    ctx.fillRect(182, 0, 74, 256);
  };

  const makeHeroSuit = (id: ActorId): THREE.CanvasTexture => {
    const [c, ctx] = makeCanvas(256, 256);
    if (id === 'spiderman') {
      ctx.fillStyle = '#0f3376';
      ctx.fillRect(0, 0, 256, 256);
      ctx.fillStyle = '#b91a26';
      ctx.beginPath();
      ctx.moveTo(64, 0);
      ctx.lineTo(192, 0);
      ctx.lineTo(176, 128);
      ctx.lineTo(156, 256);
      ctx.lineTo(100, 256);
      ctx.lineTo(80, 128);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = 'rgba(10,10,14,0.68)';
      ctx.lineWidth = 1.6;
      for (let i = 0; i < 256; i += 20) {
        ctx.beginPath();
        ctx.moveTo(i, 0);
        ctx.lineTo(128, 92);
        ctx.lineTo(i, 256);
        ctx.stroke();
      }
      paintMuscleShading(ctx);
      // Detailed spider emblem
      ctx.fillStyle = '#0c0c10';
      ctx.beginPath();
      ctx.ellipse(128, 92, 10, 19, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#0c0c10';
      ctx.lineWidth = 3;
      for (const side of [-1, 1]) {
        for (const a of [-1, -0.3, 0.3, 1]) {
          ctx.beginPath();
          ctx.moveTo(128 + side * 6, 92 + a * 8);
          ctx.lineTo(128 + side * 26, 86 + a * 26);
          ctx.stroke();
        }
      }
    } else if (id === 'ironman') {
      const bg = ctx.createLinearGradient(0, 0, 0, 256);
      bg.addColorStop(0, '#a01822');
      bg.addColorStop(0.6, '#6e0e15');
      bg.addColorStop(1, '#3d080c');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, 256, 256);
      ctx.fillStyle = '#d4a134';
      ctx.fillRect(72, 152, 112, 48);
      paintMuscleShading(ctx);
      // Glowing Arc Reactor chest plate
      const arc = ctx.createRadialGradient(128, 86, 4, 128, 86, 30);
      arc.addColorStop(0, '#ffffff');
      arc.addColorStop(0.45, '#38f0ff');
      arc.addColorStop(1, 'rgba(56,240,255,0)');
      ctx.fillStyle = arc;
      ctx.beginPath();
      ctx.arc(128, 86, 30, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#99f6ff';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(128, 86, 16, 0, Math.PI * 2);
      ctx.stroke();
    } else if (id === 'g_one') {
      ctx.fillStyle = '#0e244c';
      ctx.fillRect(0, 0, 256, 256);
      paintMuscleShading(ctx);
      ctx.strokeStyle = '#00e5ff';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(64, 16);
      ctx.lineTo(128, 72);
      ctx.lineTo(192, 16);
      ctx.moveTo(92, 118);
      ctx.lineTo(128, 224);
      ctx.lineTo(164, 118);
      ctx.stroke();
      const hart = ctx.createRadialGradient(128, 88, 3, 128, 88, 28);
      hart.addColorStop(0, '#ffffff');
      hart.addColorStop(0.4, '#38f0ff');
      hart.addColorStop(1, 'rgba(0,229,255,0)');
      ctx.fillStyle = hart;
      ctx.beginPath();
      ctx.arc(128, 88, 28, 0, Math.PI * 2);
      ctx.fill();
    } else if (id === 'ra_one') {
      ctx.fillStyle = '#180709';
      ctx.fillRect(0, 0, 256, 256);
      paintMuscleShading(ctx);
      ctx.strokeStyle = '#ff2626';
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.moveTo(58, 20);
      ctx.lineTo(128, 90);
      ctx.lineTo(198, 20);
      ctx.moveTo(86, 128);
      ctx.lineTo(128, 222);
      ctx.lineTo(170, 128);
      ctx.stroke();
      const core = ctx.createRadialGradient(128, 90, 4, 128, 90, 28);
      core.addColorStop(0, '#ffecec');
      core.addColorStop(0.45, '#ff1f1f');
      core.addColorStop(1, 'rgba(255,31,31,0)');
      ctx.fillStyle = core;
      ctx.beginPath();
      ctx.arc(128, 90, 28, 0, Math.PI * 2);
      ctx.fill();
    } else if (id === 'green_goblin') {
      ctx.fillStyle = '#14532d';
      ctx.fillRect(0, 0, 256, 256);
      ctx.fillStyle = '#4c1d95';
      ctx.fillRect(62, 18, 132, 126);
      paintMuscleShading(ctx);
      ctx.fillStyle = '#f97316';
      ctx.beginPath();
      ctx.arc(128, 92, 16, 0, Math.PI * 2);
      ctx.fill();
    } else if (id === 'prince_vekar') {
      ctx.fillStyle = '#6c240d';
      ctx.fillRect(0, 0, 256, 256);
      ctx.fillStyle = '#d99924';
      ctx.fillRect(66, 20, 124, 118);
      paintMuscleShading(ctx);
    } else if (
      id === 'red_ranger' ||
      id === 'green_ranger' ||
      id === 'blue_ranger' ||
      id === 'yellow_ranger' ||
      id === 'pink_ranger' ||
      id === 'silver_ranger'
    ) {
      ctx.fillStyle =
        id === 'green_ranger'
          ? '#15803d'
          : id === 'blue_ranger'
            ? '#1d4ed8'
            : id === 'yellow_ranger'
              ? '#eab308'
              : id === 'pink_ranger'
                ? '#db2777'
                : id === 'silver_ranger'
                  ? '#94a3b8'
                  : '#b91c22';
      ctx.fillRect(0, 0, 256, 256);
      ctx.strokeStyle = id === 'silver_ranger' ? '#0f172a' : '#f5be36';
      ctx.lineWidth = 14;
      ctx.beginPath();
      ctx.moveTo(42, 16);
      ctx.lineTo(214, 240);
      ctx.stroke();
      paintMuscleShading(ctx, id === 'yellow_ranger' || id === 'pink_ranger');
    } else if (id === 'thor') {
      ctx.fillStyle = '#262f3d';
      ctx.fillRect(0, 0, 256, 256);
      paintMuscleShading(ctx);
      ctx.fillStyle = '#94a3b8';
      for (const cx of [92, 164]) {
        for (const cy of [76, 128, 178]) {
          ctx.beginPath();
          ctx.arc(cx, cy, 17, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    } else if (id === 'cap') {
      ctx.fillStyle = '#1d3c73';
      ctx.fillRect(0, 0, 256, 256);
      ctx.fillStyle = '#b82832';
      ctx.fillRect(72, 148, 22, 108);
      ctx.fillRect(116, 148, 22, 108);
      ctx.fillRect(160, 148, 22, 108);
      ctx.fillStyle = '#e5e7eb';
      ctx.fillRect(94, 148, 22, 108);
      ctx.fillRect(138, 148, 22, 108);
      paintMuscleShading(ctx);
      ctx.fillStyle = '#e5e7eb';
      ctx.font = 'bold 58px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('★', 128, 106);
    } else {
      ctx.fillStyle = '#181c24';
      ctx.fillRect(0, 0, 256, 256);
      paintMuscleShading(ctx, id === 'widow');
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(96, 10);
      ctx.lineTo(128, 92);
      ctx.lineTo(160, 10);
      ctx.stroke();
    }
    return track(finalizeTexture(c, 1, 1, true, aniso));
  };

  const ids: ActorId[] = [
    'spiderman',
    'ironman',
    'g_one',
    'red_ranger',
    'green_ranger',
    'blue_ranger',
    'yellow_ranger',
    'pink_ranger',
    'silver_ranger',
    'thor',
    'cap',
    'widow',
    'ra_one',
    'green_goblin',
    'prince_vekar',
  ];
  const heroFaces = {} as Record<ActorId, THREE.CanvasTexture>;
  const heroSuits = {} as Record<ActorId, THREE.CanvasTexture>;
  for (const id of ids) {
    heroFaces[id] = makeHeroFace(id);
    heroSuits[id] = makeHeroSuit(id);
  }

  // Water PBR micro-ripple normal, wind-slick roughness, and cellular sea-foam lace
  const waterNoise = makeNoiseField(256, 8821, 5, 6);
  const waterMaps = buildPbrMapsFromHeight(waterNoise, 256, 3.8, 0.04, 0.28, aniso, 1, 1);
  waterMaps.normal.wrapS = THREE.RepeatWrapping;
  waterMaps.normal.wrapT = THREE.RepeatWrapping;
  waterMaps.roughness.wrapS = THREE.RepeatWrapping;
  waterMaps.roughness.wrapT = THREE.RepeatWrapping;
  track(waterMaps.normal);
  track(waterMaps.roughness);
  track(waterMaps.ao);

  const [foamC, foamCtx] = makeCanvas(256, 256);
  const foamRand = mulberry32(4492);
  foamCtx.fillStyle = '#000000';
  foamCtx.fillRect(0, 0, 256, 256);
  // Layered Voronoi-like sea-foam bubble rings (seamlessly wrapped across edges)
  for (let i = 0; i < 160; i++) {
    const cx = foamRand() * 256;
    const cy = foamRand() * 256;
    const r = 6 + foamRand() * 22;
    const alpha = 0.2 + foamRand() * 0.42;
    foamCtx.strokeStyle = `rgba(255,255,255,${alpha.toFixed(2)})`;
    foamCtx.lineWidth = 1.2 + foamRand() * 2.2;
    for (const ox of [-256, 0, 256]) {
      for (const oy of [-256, 0, 256]) {
        foamCtx.beginPath();
        foamCtx.arc(cx + ox, cy + oy, r, 0, Math.PI * 2);
        foamCtx.stroke();
      }
    }
  }
  const waterFoam = track(finalizeTexture(foamC, 1, 1, true, aniso));
  waterFoam.wrapS = THREE.RepeatWrapping;
  waterFoam.wrapT = THREE.RepeatWrapping;

  // Deep submerged rippled seabed / silt riverbed PBR maps (>= 1m depth clarity!)
  const seabedNoise = makeNoiseField(256, 7319, 4, 8);
  const seabedMaps = buildPbrMapsFromHeight(seabedNoise, 256, 3.2, 0.72, 0.96, aniso, 10, 10);
  track(seabedMaps.normal);
  track(seabedMaps.roughness);
  track(seabedMaps.ao);

  const [sbC, sbCtx] = makeCanvas(256, 256);
  const sbImg = sbCtx.createImageData(256, 256);
  for (let y = 0; y < 256; y++) {
    const ripple = Math.sin((y / 256) * Math.PI * 2 * 6) * 0.5 + 0.5;
    for (let x = 0; x < 256; x++) {
      const n = seabedNoise[y * 256 + x];
      const idx = (y * 256 + x) * 4;
      const v = n * 0.65 + ripple * 0.35;
      sbImg.data[idx] = Math.round(14 + v * 32);
      sbImg.data[idx + 1] = Math.round(38 + v * 58);
      sbImg.data[idx + 2] = Math.round(52 + v * 66);
      sbImg.data[idx + 3] = 255;
    }
  }
  sbCtx.putImageData(sbImg, 0, 0);
  const seabedMap = track(finalizeTexture(sbC, 10, 10, true, aniso));

  // Weathered maritime rescue buoy hazard stripes (orange / off-white / dark steel bands)
  const [buoyC, buoyCtx] = makeCanvas(128, 128);
  buoyCtx.fillStyle = '#ea580c';
  buoyCtx.fillRect(0, 0, 128, 128);
  buoyCtx.fillStyle = '#f1f5f9';
  buoyCtx.fillRect(0, 26, 128, 22);
  buoyCtx.fillRect(0, 78, 128, 22);
  buoyCtx.fillStyle = 'rgba(15,23,42,0.28)';
  for (let i = 0; i < 650; i++) {
    buoyCtx.fillRect(foamRand() * 128, foamRand() * 128, 2, 2);
  }
  const buoyStripe = track(finalizeTexture(buoyC, 1, 1, true, aniso));

  return {
    asphaltMap,
    asphaltNormal: roadMaps.normal,
    asphaltRoughness: roadMaps.roughness,
    spaceRoadMap,
    iceRoadMap,
    biomePbr,
    skyscraperFacades,
    stuccoWall,
    roofTile,
    ancientStone,
    earth1Map,
    earth2Map,
    marsMap,
    gasGiantMap,
    saturnRingMap,
    contactShadow,
    dashGauge,
    glowSprite,
    fogPuff,
    fireSprite,
    skinNormal: skinMaps.normal,
    skinRoughness: skinMaps.roughness,
    suitNormal: suitMaps.normal,
    suitRoughness: suitMaps.roughness,
    armorNormal: armorMaps.normal,
    armorRoughness: armorMaps.roughness,
    heroFaces,
    heroSuits,
    waterNormal: waterMaps.normal,
    waterRoughness: waterMaps.roughness,
    waterFoam,
    seabedMap,
    seabedNormal: seabedMaps.normal,
    buoyStripe,
    dispose: () => {
      allTextures.forEach((t) => t.dispose());
    },
  };
}
