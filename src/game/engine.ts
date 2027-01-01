import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { RaceAudioEngine } from './audio';
import { BOAT_WATER_DEPTH_M, buildBiomeEnvironment, type AnimatedEnvironmentHandles } from './environment';
import {
  applyFighterImpulse,
  createFighterAnimState,
  stepFighterAnim,
  triggerFighterAttack,
  triggerFighterFlip,
  triggerFighterJump,
  triggerFighterRagdollKO,
  type FighterAnimState,
} from './fighterAnim';
import { animateHumanSkeleton, createRealisticHumanoid, type HumanSkeletonRig } from './humanoid';
import { loadingTracker } from './loadingTracker';
import {
  createArenaFighter,
  createSupercarWithDriver,
  loadCustomGlbModel,
  parseCustomGlbBuffer,
  WHEEL_RADIUS,
  type ArenaFighterRig,
  type CarRig,
} from './models';
import {
  BIOMES,
  getBiomeStartS,
  HERO_ROSTER,
  LEVELS,
  RACER_MAP,
  VILLAIN_ROSTER,
} from './roster';
import {
  createAtmosphereSkyDomeMaterial,
  createTsunamiWallMaterial,
  createVolumetricGradeShader,
  sampleGerstnerWaveSurface,
} from './shaders';
import { createTextureLibrary, type TextureLibrary } from './textures';
import { GUARD_HALF_WIDTH, MultiverseTrack } from './track';
import {
  TROPHY_DEFS,
  buildTrophySnapshot,
  evaluateTrophies,
  loadTrophyState,
  resetTrophyState,
  saveTrophyState,
  type LastRunSummary,
  type TrophySaveState,
  type TrophySnapshot,
  type TrophyToastInfo,
} from './trophies';
import type {
  ActorId,
  ArenaAttackKind,
  ArenaHudState,
  BiomeId,
  CameraMode,
  CharacterId,
  GamePhase,
  GraphicsQuality,
  HudSnapshot,
  RadioMessage,
  RacerConfig,
  StandingEntry,
  StoryHudState,
  TimeOfDayPreset,
  TrainingHudState,
  TrainingStep,
  VehicleMode,
  VillainId,
} from './types';

interface SkyPalette {
  top: string;
  mid: string;
  horizon: string;
  sun: string;
  sunDir: [number, number, number];
  clouds: number;
  stars: number;
  fog: string;
  fogDensity: number;
  sunIntensity: number;
  hemiSky: string;
  hemiGround: string;
  hemiIntensity: number;
  headlightOpacity: number;
}

const TIME_OF_DAY_PALETTES: Record<TimeOfDayPreset, SkyPalette> = {
  dawn: {
    top: '#183254', mid: '#566d91', horizon: '#f3a67c', sun: '#ffd3a0', sunDir: [0.45, 0.14, -0.88],
    clouds: 0.42, stars: 0.12, fog: '#8fa0b5', fogDensity: 0.0014, sunIntensity: 1.95, hemiSky: '#9ebce0', hemiGround: '#4a3d33', hemiIntensity: 0.92, headlightOpacity: 0.035,
  },
  golden_hour: {
    top: '#1f4e84', mid: '#7189a8', horizon: '#f6a868', sun: '#ffdaa0', sunDir: [-0.38, 0.2, -0.9],
    clouds: 0.36, stars: 0.0, fog: '#d4a379', fogDensity: 0.0011, sunIntensity: 2.25, hemiSky: '#f5cfa8', hemiGround: '#594230', hemiIntensity: 1.02, headlightOpacity: 0.02,
  },
  midday: {
    top: '#1c63ad', mid: '#5d9fd6', horizon: '#cbe3f4', sun: '#fff7e0', sunDir: [0.3, 0.68, -0.66],
    clouds: 0.3, stars: 0.0, fog: '#b5d0e6', fogDensity: 0.0009, sunIntensity: 2.35, hemiSky: '#bce2ff', hemiGround: '#5c5246', hemiIntensity: 1.05, headlightOpacity: 0.01,
  },
  dusk: {
    top: '#161b3a', mid: '#5b3964', horizon: '#f27c5e', sun: '#ffaa72', sunDir: [-0.52, 0.12, -0.84],
    clouds: 0.48, stars: 0.28, fog: '#7c5368', fogDensity: 0.00135, sunIntensity: 1.75, hemiSky: '#d48da4', hemiGround: '#302533', hemiIntensity: 0.85, headlightOpacity: 0.055,
  },
  night_neon: {
    top: '#050914', mid: '#0c1a32', horizon: '#1f3758', sun: '#94c5ff', sunDir: [0.25, 0.32, -0.9],
    clouds: 0.24, stars: 0.85, fog: '#0e1d36', fogDensity: 0.00155, sunIntensity: 1.05, hemiSky: '#3b6ca8', hemiGround: '#151a24', hemiIntensity: 0.76, headlightOpacity: 0.095,
  },
  storm: {
    top: '#0f1622', mid: '#233245', horizon: '#3f5164', sun: '#b5c8dc', sunDir: [0.1, 0.45, -0.88],
    clouds: 0.72, stars: 0.0, fog: '#2d3b4d', fogDensity: 0.0019, sunIntensity: 1.35, hemiSky: '#68829e', hemiGround: '#1d2229', hemiIntensity: 0.82, headlightOpacity: 0.08,
  },
  arctic_aurora: {
    top: '#071b2d', mid: '#12465b', horizon: '#52c0b8', sun: '#a2f5ea', sunDir: [0.2, 0.26, -0.94],
    clouds: 0.38, stars: 0.65, fog: '#2c687a', fogDensity: 0.0014, sunIntensity: 1.7, hemiSky: '#7ae3dd', hemiGround: '#243c4c', hemiIntensity: 0.96, headlightOpacity: 0.06,
  },
  eclipse: {
    top: '#0c080e', mid: '#2a1618', horizon: '#9c4324', sun: '#ff7034', sunDir: [0.05, 0.28, -0.95],
    clouds: 0.55, stars: 0.52, fog: '#402019', fogDensity: 0.0016, sunIntensity: 1.45, hemiSky: '#a84d30', hemiGround: '#1c1210', hemiIntensity: 0.8, headlightOpacity: 0.085,
  },
  deep_space: {
    top: '#02040a', mid: '#050a18', horizon: '#14203b', sun: '#e0f2ff', sunDir: [0.3, 0.35, -0.88],
    clouds: 0.0, stars: 1.0, fog: '#050814', fogDensity: 0.00042, sunIntensity: 2.1, hemiSky: '#5d8fff', hemiGround: '#141a33', hemiIntensity: 0.84, headlightOpacity: 0.07,
  },
};

interface ArenaFxItem {
  object: THREE.Object3D;
  life: number;
  maxLife: number;
  update: (t: number, dt: number) => void;
}

interface RacerState {
  config: RacerConfig;
  rig: CarRig;
  isPlayer: boolean;
  isVillain: boolean;
  s: number;
  totalDistance: number;
  lateral: number;
  altitude: number; // Flight altitude above road (0 on ground/water)
  altVel: number;
  speed: number;
  lateralVel: number;
  steerAngle: number;
  yawOffset: number;
  wheelSpin: number;
  pitch: number;
  roll: number;
  hull: number;
  maxHull: number;
  powerCharge: number;
  powerActive: boolean;
  powerTimer: number;
  missiles: number;
  maxMissiles: number;
  missileReloadTimer: number;
  gunCooldown: number;
  aiTargetLateral: number;
  aiTargetAlt: number;
  aiLaneTimer: number;
  aiFireCooldown: number;
  aiMissileCooldown: number;
  aiPowerCooldown: number;
  aiSkill: number;
  hitStaggerTimer: number;
  hitsScored: number;
  finished: boolean;
  finishTimeSec: number;
  worldPos: THREE.Vector3;
  worldForward: THREE.Vector3;
  lastBiomeId: BiomeId;
}

interface ArenaActor {
  config: RacerConfig;
  rig: ArenaFighterRig;
  animState: FighterAnimState;
  isPlayer: boolean;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  hp: number;
  maxHp: number;
  cooldown: number;
  attackAnim: number;
  attackMaxAnim: number;
  attackKind: 'punch' | 'kick' | 'special';
  hitFlash: number;
  facingYaw: number;
  defeated: boolean;
  pendingHitTimer: number;
  pendingHitTarget: ArenaActor | null;
  pendingHitDmg: number;
  pendingHitLabel: string;
  pendingHitColor: string;
  pendingHitPush: number;
  pendingHitZone: 'head' | 'torso' | 'low';
  pendingHitDir: THREE.Vector3;
  aiJumpCooldown: number;
}

interface Projectile {
  mesh: THREE.Mesh;
  ownerId: ActorId;
  isMissile: boolean;
  isArena: boolean;
  targetId: ActorId | null;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  life: number;
  damage: number;
}

interface BlastEffect {
  mesh: THREE.Mesh;
  life: number;
  maxLife: number;
  grow: number;
}

interface SparkParticle {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  life: number;
}

const CAMERA_MODES: CameraMode[] = ['chase', 'hero', 'cockpit', 'hood', 'aerial'];
const _vecA = new THREE.Vector3();
const _vecB = new THREE.Vector3();
const _vecC = new THREE.Vector3();
const _lookTarget = new THREE.Vector3();
const _camDesired = new THREE.Vector3();
const _targetSky = new THREE.Color();
const _targetFog = new THREE.Color();
const _targetSun = new THREE.Color();
const _targetHemiSky = new THREE.Color();
const _targetHemiGround = new THREE.Color();

const _waveOut = { height: 0, slopeX: 0, slopeZ: 0 };
const _sunProjVec = new THREE.Vector3();
const _sunDirScratch = new THREE.Vector3();

export class MultiverseRaceEngine {
  private readonly container: HTMLElement;
  private readonly onHudUpdate: (snapshot: HudSnapshot) => void;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly composer: EffectComposer | null = null;
  private readonly bloomPass: UnrealBloomPass | null = null;
  private readonly gradePass: ShaderPass | null = null;
  private readonly reflectionRT: THREE.WebGLRenderTarget | null = null;
  private readonly reflCamera = new THREE.PerspectiveCamera();
  private gradeBlend = 0;
  private lastWaterSurfaceY = 0;
  private isBoatRenderActive = false;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly isSoftwareGl: boolean;
  private readonly textures: TextureLibrary;
  private readonly track: MultiverseTrack;
  private readonly env: AnimatedEnvironmentHandles;
  private readonly audio = new RaceAudioEngine();

  private readonly sunLight: THREE.DirectionalLight;
  private readonly hemiLight: THREE.HemisphereLight;
  private readonly rimLight: THREE.DirectionalLight;
  private readonly fog: THREE.FogExp2;
  private readonly skyDome: THREE.Mesh;
  private readonly skyDomeMat: THREE.ShaderMaterial;

  private readonly tsunamiMesh: THREE.Mesh;
  private readonly tsunamiMat: THREE.ShaderMaterial;
  private floodS = -55;

  private readonly racers: RacerState[] = [];
  private readonly arenaActors: ArenaActor[] = [];
  private readonly arenaGroup = new THREE.Group();
  private readonly storyGroup = new THREE.Group();
  private readonly storyBackdropGroup = new THREE.Group();
  private storyRainMesh: THREE.LineSegments | null = null;
  private storyRainBase: Float32Array | null = null;
  private storyTsunamiMat: THREE.ShaderMaterial | null = null;
  private storySearchlights: THREE.Mesh[] = [];
  private storyBeacons: THREE.PointLight[] = [];
  private storyLineElapsed = 0;
  private storyActorARig: HumanSkeletonRig | null = null;
  private storyActorBRig: HumanSkeletonRig | null = null;
  private storyCarA: THREE.Object3D | null = null;
  private storyCarB: THREE.Object3D | null = null;
  private storyMotes: THREE.Points | null = null;
  private storyMotesBase: Float32Array | null = null;
  private storyLineIndex = 0;
  private storyViewMode: 'graphic' = 'graphic';
  private storyLightKey: THREE.DirectionalLight;
  private storyLightRim: THREE.DirectionalLight;
  private storyLightFill: THREE.PointLight;
  private readonly arenaFx: ArenaFxItem[] = [];
  private readonly trainingTargets: THREE.Mesh[] = [];
  private trainingDoneMap: Record<TrainingStep['id'], boolean> = {
    accel: false,
    steer: false,
    brake: false,
    gun: false,
    missile: false,
    power: false,
  };
  private trainingAccelTimer = 0;
  private trainingSteerTimer = 0;
  private arenaLastAttackLabel = '';
  private arenaHitStopTimer = 0;
  private arenaPrevJumpPressed = false;
  private playerThrottleSmooth = 0;
  private playerBrakeSmooth = 0;
  private readonly arenaIkTargetScratch = new THREE.Vector3();
  private readonly projectiles: Projectile[] = [];
  private readonly blasts: BlastEffect[] = [];
  private readonly sparks: SparkParticle[] = [];
  private readonly webLines: THREE.Line[] = [];

  private playerId: CharacterId = 'spiderman';
  private levelIndex = 0;
  private phase: GamePhase = 'title';
  private vehicleMode: VehicleMode = 'drive';
  private flyBlend = 0;
  private waterBlend = 0;
  private transformTarget: 'fly' | 'water' | null = null;
  private transformProgress = 0;

  private cameraMode: CameraMode = 'chase';
  private realtimeClockMode = false;
  private raceElapsedSec = 0;
  private levelElapsedSec = 0;
  private clockBonusBurnSec = 0;
  private graphicsQuality: GraphicsQuality = (() => {
    try {
      if (typeof window !== 'undefined') {
        const saved = window.localStorage.getItem('mgp_graphics_quality');
        if (saved === 'smooth' || saved === 'balanced' || saved === 'ultra') return saved;
      }
    } catch {
      // ignore storage errors
    }
    return 'balanced';
  })();
  private bloomEnabled = false;
  private defaultSvjScene: THREE.Group | null = null;
  private customCarScene: THREE.Group | null = null;
  private customCarName: string | null = null;
  private customCarFlipped = false;
  private customCarLoading = false;
  private customCarError: string | null = null;

  private frameId = 0;
  private lastTimestamp = 0;
  private simTime = 0;
  private headlightFlashTimer = 0;
  private headlightSpotLeft: THREE.SpotLight | null = null;
  private headlightSpotRight: THREE.SpotLight | null = null;
  private hudEmitTimer = 0;
  private disposed = false;

  private radio: RadioMessage | null = null;
  private radioTimer = 0;
  private radioSeq = 1;
  private hitMarkerTimer = 0;
  private damageFlash = 0;
  private lockBeepTimer = 0;
  private cameraShake = 0;
  private arenaCombo = 0;
  private arenaWaveMsg = '';
  private failReason: string | null = null;
  private highestUnlockedLevel: number = (() => {
    try {
      if (typeof window === 'undefined') return 0;
      const raw = window.localStorage.getItem('mgp_highest_unlocked_level');
      const parsed = raw ? Number.parseInt(raw, 10) : 0;
      if (Number.isFinite(parsed) && parsed >= 0) {
        return Math.min(LEVELS.length - 1, parsed);
      }
    } catch {
      // ignore storage errors
    }
    return 0;
  })();

  private unlockNextLevel(completedIndex: number) {
    const nextIdx = Math.min(LEVELS.length - 1, completedIndex + 1);
    if (nextIdx > this.highestUnlockedLevel) {
      this.highestUnlockedLevel = nextIdx;
      try {
        window.localStorage.setItem('mgp_highest_unlocked_level', String(this.highestUnlockedLevel));
      } catch {
        // ignore storage errors
      }
    }
  }

  private trophyState: TrophySaveState = loadTrophyState();
  private trophyToast: TrophyToastInfo | null = null;
  private trophyToastTimer = 0;
  private trophyFlushTimer = 0;
  private runDamageTaken = false;
  private runAirStreakSec = 0;
  private runPeakAirTimeSec = 0;
  private runPeakAltitudeM = 0;
  private runPeakSpeedKmh = 0;
  private runArenaFlips = 0;
  private runArenaComboPeak = 0;
  private lastRunSummary: LastRunSummary | null = null;

  private resetRunTrophyMetrics() {
    this.runDamageTaken = false;
    this.runAirStreakSec = 0;
    this.runPeakAirTimeSec = 0;
    this.runPeakAltitudeM = 0;
    this.runPeakSpeedKmh = 0;
    this.runArenaFlips = 0;
    this.runArenaComboPeak = 0;
    this.lastRunSummary = null;
  }

  private queueTrophyToasts(unlocked: TrophyToastInfo[]) {
    if (unlocked.length === 0) return;
    this.trophyToast = unlocked[0];
    this.trophyToastTimer = 4.6;
  }

  private checkAndPersistTrophies(forceSave = false): TrophyToastInfo[] {
    const newly = evaluateTrophies(this.trophyState);
    if (newly.length > 0) {
      this.queueTrophyToasts(newly);
      saveTrophyState(this.trophyState);
    } else if (forceSave) {
      saveTrophyState(this.trophyState);
    }
    return newly;
  }

  private finalizeLevelTrophies(position: number) {
    const lvl = LEVELS[this.levelIndex];
    const stats = this.trophyState.stats;
    const zeroDamage = !this.runDamageTaken;
    stats.totalWins += 1;
    if (position === 1) stats.podiumWins += 1;
    if (!stats.completedLevels.includes(this.levelIndex)) {
      stats.completedLevels.push(this.levelIndex);
    }
    if (zeroDamage) {
      stats.zeroDamageWins += 1;
      if (!stats.zeroDamageLevels.includes(this.levelIndex)) {
        stats.zeroDamageLevels.push(this.levelIndex);
      }
    }
    if (this.levelElapsedSec > 0) {
      const prev = stats.actBestTimeSec[lvl.act];
      if (!prev || this.levelElapsedSec < prev) {
        stats.actBestTimeSec[lvl.act] = this.levelElapsedSec;
      }
    }
    if (!stats.usedHeroes.includes(this.playerId)) {
      stats.usedHeroes.push(this.playerId);
    }
    const newTrophies = this.checkAndPersistTrophies(true);
    this.lastRunSummary = {
      levelIndex: this.levelIndex,
      zeroDamage,
      peakAirTimeSec: this.runPeakAirTimeSec,
      peakAltitudeM: this.runPeakAltitudeM,
      peakSpeedKmh: this.runPeakSpeedKmh,
      arenaFlips: this.runArenaFlips,
      arenaComboPeak: this.runArenaComboPeak,
      newTrophies,
    };
  }

  getTrophySnapshot(): TrophySnapshot {
    return buildTrophySnapshot(this.trophyState);
  }

  resetTrophies(): TrophySnapshot {
    this.trophyState = resetTrophyState();
    this.trophyToast = null;
    this.trophyToastTimer = 0;
    this.lastRunSummary = null;
    this.emitHud();
    return buildTrophySnapshot(this.trophyState);
  }

  private touchState = {
    left: false,
    right: false,
    accel: false,
    brake: false,
    drift: false,
    fire: false,
    climb: false,
    dive: false,
  };
  private touchSteerAnalog = 0;
  private readonly handleClearInputs = () => {
    this.touchState.left = false;
    this.touchState.right = false;
    this.touchState.accel = false;
    this.touchState.brake = false;
    this.touchState.drift = false;
    this.touchState.fire = false;
    this.touchState.climb = false;
    this.touchState.dive = false;
    this.touchSteerAnalog = 0;
  };
  private loopPaused = false;
  private readonly pauseLoop = () => {
    this.handleClearInputs();
    if (this.loopPaused) return;
    this.audio.suspend();
    this.loopPaused = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    this.frameId = 0;
  };
  private readonly resumeLoop = () => {
    if (document.hidden) return;
    this.lastTimestamp = performance.now();
    this.audio.resume();
    if (this.loopPaused) {
      this.loopPaused = false;
      this.tick();
    }
  };
  private readonly handleVisibilityChange = () => {
    if (document.hidden) {
      this.pauseLoop();
    } else {
      this.resumeLoop();
    }
  };
  private readonly bulletGeo = new THREE.SphereGeometry(0.28, 10, 10);
  private readonly missileGeo = new THREE.ConeGeometry(0.24, 1.4, 10);
  private readonly blastGeo = new THREE.SphereGeometry(1, 14, 12);
  private readonly sparkGeo = new THREE.BoxGeometry(0.18, 0.18, 0.65);

  constructor(container: HTMLElement, onHudUpdate: (snapshot: HudSnapshot) => void) {
    this.container = container;
    this.onHudUpdate = onHudUpdate;

    this.isSoftwareGl = (() => {
      try {
        const gl = document.createElement('canvas').getContext('webgl2');
        if (!gl) return true;
        const ext = gl.getExtension('WEBGL_debug_renderer_info');
        const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
        const gpu = String(gl.getParameter(param));
        gl.getExtension('WEBGL_lose_context')?.loseContext();
        return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      } catch {
        return true;
      }
    })();

    const w = container.clientWidth || window.innerWidth;
    const h = Math.max(1, container.clientHeight || window.innerHeight);

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.94;
    const maxDpr = this.getMaxDprForQuality(this.graphicsQuality);
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, maxDpr));
    this.renderer.shadowMap.enabled = !this.isSoftwareGl && this.graphicsQuality !== 'smooth';
    this.renderer.shadowMap.type = this.graphicsQuality === 'ultra' ? THREE.PCFSoftShadowMap : THREE.PCFShadowMap;
    this.bloomEnabled = !this.isSoftwareGl && this.graphicsQuality === 'ultra';
    this.renderer.setSize(w, h);
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    container.appendChild(this.renderer.domElement);
    this.renderer.domElement.addEventListener('webglcontextlost', (e) => e.preventDefault());

    loadingTracker.reset();
    this.scene = new THREE.Scene();
    const startBiome = BIOMES[0];
    this.scene.background = new THREE.Color(startBiome.skyColor);
    this.fog = new THREE.FogExp2(startBiome.fogColor, startBiome.fogDensity);
    this.scene.fog = this.fog;

    // GTA VI-Style Atmospheric Procedural Sky Dome (follows camera seamlessly)
    this.skyDomeMat = createAtmosphereSkyDomeMaterial();
    this.skyDome = new THREE.Mesh(new THREE.SphereGeometry(2900, 32, 20), this.skyDomeMat);
    this.skyDome.frustumCulled = false;
    this.scene.add(this.skyDome);

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    this.camera = new THREE.PerspectiveCamera(62, w / h, 0.2, 3800);

    // Emissive Bloom + Volumetric Sun Shafts & Color Grading Post-Processing on real GPUs
    if (!this.isSoftwareGl) {
      this.composer = new EffectComposer(this.renderer);
      this.composer.setPixelRatio(this.renderer.getPixelRatio());
      this.composer.addPass(new RenderPass(this.scene, this.camera));
      this.bloomPass = new UnrealBloomPass(new THREE.Vector2(w / 2, h / 2), 0.11, 0.24, 1.0);
      this.bloomPass.enabled = this.bloomEnabled;
      this.composer.addPass(this.bloomPass);
      this.gradePass = new ShaderPass(createVolumetricGradeShader());
      this.composer.addPass(this.gradePass);

      this.reflectionRT = new THREE.WebGLRenderTarget(
        Math.max(256, Math.floor(w * 0.5)),
        Math.max(144, Math.floor(h * 0.5)),
        {
          minFilter: THREE.LinearFilter,
          magFilter: THREE.LinearFilter,
          depthBuffer: true,
        },
      );
    }

    this.sunLight = new THREE.DirectionalLight(startBiome.sunColor, startBiome.sunIntensity);
    this.sunLight.position.set(80, 120, 60);
    this.sunLight.castShadow = !this.isSoftwareGl && this.graphicsQuality !== 'smooth';
    const initialShadowSize = this.graphicsQuality === 'ultra' ? 2048 : 1024;
    this.sunLight.shadow.mapSize.set(initialShadowSize, initialShadowSize);
    this.sunLight.shadow.camera.near = 2;
    this.sunLight.shadow.camera.far = 220;
    const d = this.graphicsQuality === 'ultra' ? 50 : 56;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.00045;
    this.sunLight.shadow.normalBias = 0.025;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    this.hemiLight = new THREE.HemisphereLight(startBiome.hemiSky, startBiome.hemiGround, startBiome.hemiIntensity);
    this.scene.add(this.hemiLight);
    this.rimLight = new THREE.DirectionalLight('#93c5fd', 0.9);
    this.rimLight.position.set(-60, 45, -80);
    this.scene.add(this.rimLight);

    // Dual real per-pixel automotive xenon SpotLights positioned ahead of the bumper (zero quad/plane/cone artifacts)
    this.headlightSpotLeft = new THREE.SpotLight('#f4f8ff', 0, 115, Math.PI * 0.17, 1.0, 1.25);
    this.headlightSpotRight = new THREE.SpotLight('#f4f8ff', 0, 115, Math.PI * 0.17, 1.0, 1.25);
    this.headlightSpotLeft.castShadow = false;
    this.headlightSpotRight.castShadow = false;
    this.scene.add(this.headlightSpotLeft, this.headlightSpotLeft.target);
    this.scene.add(this.headlightSpotRight, this.headlightSpotRight.target);

    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    this.textures = createTextureLibrary(maxAniso);
    this.track = new MultiverseTrack(this.textures);
    this.scene.add(this.track.group);

    this.env = buildBiomeEnvironment(this.track, this.textures, maxAniso);
    this.scene.add(this.env.group);

    // Colossal 45-Meter Animated Tsunami Flood Wall!
    this.tsunamiMat = createTsunamiWallMaterial();
    this.tsunamiMesh = new THREE.Mesh(new THREE.PlaneGeometry(165, 52, 32, 24), this.tsunamiMat);
    this.tsunamiMesh.visible = false;
    this.tsunamiMesh.frustumCulled = false;
    this.scene.add(this.tsunamiMesh);

    this.scene.add(this.arenaGroup);

    // Dedicated Live 3D Cinema Story Stage (wet reflective tarmac, 3-point portrait rig, atmospheric motes!)
    this.storyGroup.visible = false;
    const storyFloor = new THREE.Mesh(
      new THREE.CylinderGeometry(16, 17, 0.3, 48),
      new THREE.MeshPhysicalMaterial({
        color: '#141820',
        roughness: 0.24,
        metalness: 0.58,
        clearcoat: 0.85,
        clearcoatRoughness: 0.16,
        normalMap: this.textures.asphaltNormal,
        normalScale: new THREE.Vector2(0.35, 0.35),
      }),
    );
    storyFloor.position.y = -0.15;
    storyFloor.receiveShadow = true;
    this.storyGroup.add(storyFloor);

    // Subtle rain-slicked amber/cyan horizon glow ring behind actors
    const storyRing = new THREE.Mesh(
      new THREE.RingGeometry(2.6, 2.72, 64),
      new THREE.MeshBasicMaterial({ color: '#f59e0b', transparent: true, opacity: 0.28, side: THREE.DoubleSide }),
    );
    storyRing.rotation.x = -Math.PI / 2;
    storyRing.position.y = 0.015;
    this.storyGroup.add(storyRing);



    // Floating dust / rain / ember motes backlit across the cinema stage
    const moteCount = 110;
    const motePositions = new Float32Array(moteCount * 3);
    for (let i = 0; i < moteCount; i++) {
      motePositions[i * 3] = (Math.random() - 0.5) * 14;
      motePositions[i * 3 + 1] = 0.2 + Math.random() * 4.2;
      motePositions[i * 3 + 2] = -4.5 + Math.random() * 7.5;
    }
    this.storyMotesBase = motePositions.slice();
    const moteGeo = new THREE.BufferGeometry();
    moteGeo.setAttribute('position', new THREE.BufferAttribute(motePositions, 3));
    const moteMat = new THREE.PointsMaterial({
      map: this.textures.glowSprite,
      color: '#ffdca8',
      size: 0.14,
      transparent: true,
      opacity: 0.42,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.storyMotes = new THREE.Points(moteGeo, moteMat);
    this.storyGroup.add(this.storyMotes);

    // 3-Point Cinema Portrait Lighting Rig (warm key, cool cyan rim, soft ambient bounce fill)
    this.storyLightKey = new THREE.DirectionalLight('#ffebd0', 3.4);
    this.storyLightKey.position.set(2.8, 3.8, 4.2);
    this.storyLightKey.target.position.set(0, 1.45, 0);
    this.storyLightKey.castShadow = true;
    this.storyGroup.add(this.storyLightKey, this.storyLightKey.target);

    this.storyLightRim = new THREE.DirectionalLight('#5cc2ff', 2.8);
    this.storyLightRim.position.set(-3.8, 2.8, -3.8);
    this.storyLightRim.target.position.set(0, 1.45, 0);
    this.storyGroup.add(this.storyLightRim, this.storyLightRim.target);

    this.storyLightFill = new THREE.PointLight('#ffb978', 2.2, 12, 1.6);
    this.storyLightFill.position.set(0, 2.2, 2.8);
    this.storyGroup.add(this.storyLightFill);

    this.storyGroup.add(this.storyBackdropGroup);
    this.scene.add(this.storyGroup);

    // Twin 3D Web-Sling cables
    for (let i = 0; i < 2; i++) {
      const geo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]);
      const line = new THREE.Line(geo, new THREE.LineBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.92 }));
      line.visible = false;
      line.frustumCulled = false;
      this.scene.add(line);
      this.webLines.push(line);
    }

    this.missileGeo.rotateX(Math.PI / 2);
    this.spawnRacers(false);
    loadingTracker.markDone('engine');
    this.preloadDefaultSvj();
    this.bindEvents();

    if (!this.isSoftwareGl) this.renderer.compile(this.scene, this.camera);

    this.lastTimestamp = performance.now();
    this.emitHud();
    this.tick();
  }

  private clearAllDynamic() {
    for (const r of this.racers) this.scene.remove(r.rig.root);
    this.racers.length = 0;
    for (const a of this.arenaActors) this.arenaGroup.remove(a.rig.root);
    this.arenaActors.length = 0;
    for (const p of this.projectiles) this.scene.remove(p.mesh);
    this.projectiles.length = 0;
    for (const b of this.blasts) this.scene.remove(b.mesh);
    this.blasts.length = 0;
    for (const sp of this.sparks) this.scene.remove(sp.mesh);
    this.sparks.length = 0;
    for (const fx of this.arenaFx) this.scene.remove(fx.object);
    this.arenaFx.length = 0;
    for (const t of this.trainingTargets) this.scene.remove(t);
    this.trainingTargets.length = 0;
    for (const wl of this.webLines) wl.visible = false;
    this.tsunamiMesh.visible = false;
    this.clearStoryStage();
  }

  private clearStoryStage() {
    if (this.storyActorARig) {
      this.storyGroup.remove(this.storyActorARig.root);
      this.storyActorARig = null;
    }
    if (this.storyActorBRig) {
      this.storyGroup.remove(this.storyActorBRig.root);
      this.storyActorBRig = null;
    }
    if (this.storyCarA) {
      this.storyGroup.remove(this.storyCarA);
      this.storyCarA = null;
    }
    if (this.storyCarB) {
      this.storyGroup.remove(this.storyCarB);
      this.storyCarB = null;
    }
    while (this.storyBackdropGroup.children.length > 0) {
      this.storyBackdropGroup.remove(this.storyBackdropGroup.children[0]);
    }
    this.storyRainMesh = null;
    this.storyRainBase = null;
    this.storyTsunamiMat = null;
    this.storySearchlights = [];
    this.storyBeacons = [];
    this.storyGroup.visible = false;
  }

  private buildStoryBackdrop(lvl: typeof LEVELS[number]) {
    while (this.storyBackdropGroup.children.length > 0) {
      this.storyBackdropGroup.remove(this.storyBackdropGroup.children[0]);
    }
    this.storyRainMesh = null;
    this.storyRainBase = null;
    this.storyTsunamiMat = null;
    this.storySearchlights = [];
    this.storyBeacons = [];

    // 1. Act 1 — Manhattan Flood Evacuation Photorealistic Cinema Set!
    if (lvl.id === 1) {
      // Towering storm-lit skyscraper silhouettes framing the evacuation bridge
      const towerMat = new THREE.MeshPhysicalMaterial({
        color: '#0e1624',
        roughness: 0.25,
        metalness: 0.72,
        clearcoat: 0.9,
      });
      const winMat = new THREE.MeshBasicMaterial({ color: '#ffd996' });
      const towerSpecs = [
        [-10.5, 19, -14, 4.8, 38, 4.8],
        [-5.2, 13, -18, 3.8, 26, 4.2],
        [5.6, 15, -17, 4.2, 30, 4.4],
        [10.8, 22, -13, 5.2, 44, 5.2],
        [-14.5, 14, -7, 4.2, 28, 4.2],
        [14.2, 16, -8, 4.4, 32, 4.4],
      ];
      for (const [x, y, z, w, h, d] of towerSpecs) {
        const tower = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), towerMat);
        tower.position.set(x, y - 0.5, z);
        this.storyBackdropGroup.add(tower);
        // Illuminated vertical office window bands
        for (let row = 0; row < 5; row++) {
          const strip = new THREE.Mesh(new THREE.PlaneGeometry(w * 0.62, 0.22), winMat);
          strip.position.set(x, 4 + row * 4.5, z + d / 2 + 0.04);
          this.storyBackdropGroup.add(strip);
        }
      }

      // Colossal backlit 45m animated tsunami flood wall rising behind the heroes!
      const wallMat = createTsunamiWallMaterial();
      const wall = new THREE.Mesh(new THREE.PlaneGeometry(66, 26, 24, 18), wallMat);
      wall.position.set(0, 11.5, -24);
      this.storyTsunamiMat = wallMat;
      this.storyBackdropGroup.add(wall);

      // Sweeping cyan-white rescue helicopter volumetric searchlight cones
      const coneMat = new THREE.MeshBasicMaterial({
        color: '#b8e8ff',
        transparent: true,
        opacity: 0.085,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
      for (const side of [-1, 1]) {
        const cone = new THREE.Mesh(new THREE.ConeGeometry(4.2, 26, 20, 1, true), coneMat);
        cone.position.set(side * 6.5, 14, -10);
        cone.rotation.z = side * 0.35;
        cone.rotation.x = 0.22;
        this.storyBackdropGroup.add(cone);
        this.storySearchlights.push(cone);
      }

      // Emergency amber/red flashing rescue beacons reflecting off wet asphalt
      const beaconColors = ['#ff5533', '#f59e0b'];
      beaconColors.forEach((col, i) => {
        const pt = new THREE.PointLight(col, 4.2, 18, 1.5);
        pt.position.set(i === 0 ? -4.8 : 4.8, 1.6, -2.2);
        this.storyBackdropGroup.add(pt);
        this.storyBeacons.push(pt);
      });

      // Falling angled storm rain streaks!
      const dropCount = 260;
      const rainPos = new Float32Array(dropCount * 6);
      for (let i = 0; i < dropCount; i++) {
        const rx = (Math.random() - 0.5) * 18;
        const ry = Math.random() * 8.5;
        const rz = -7 + Math.random() * 11;
        rainPos[i * 6] = rx;
        rainPos[i * 6 + 1] = ry;
        rainPos[i * 6 + 2] = rz;
        rainPos[i * 6 + 3] = rx - 0.08;
        rainPos[i * 6 + 4] = ry - 0.65;
        rainPos[i * 6 + 5] = rz;
      }
      this.storyRainBase = rainPos.slice();
      const rainGeo = new THREE.BufferGeometry();
      rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPos, 3));
      const rainMat = new THREE.LineBasicMaterial({
        color: '#b8e4ff',
        transparent: true,
        opacity: 0.34,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      this.storyRainMesh = new THREE.LineSegments(rainGeo, rainMat);
      this.storyBackdropGroup.add(this.storyRainMesh);
      return;
    }

    // 2. Act 2 — Neon Sky City Rain & Towers
    if (lvl.biomeStart === 'city') {
      const neonMat = new THREE.MeshBasicMaterial({ color: '#38bdf8' });
      const towerMat = new THREE.MeshStandardMaterial({ color: '#101829', roughness: 0.35, metalness: 0.7 });
      for (const side of [-1, 1]) {
        const t = new THREE.Mesh(new THREE.BoxGeometry(5.5, 36, 5.5), towerMat);
        t.position.set(side * 9.5, 16, -13);
        this.storyBackdropGroup.add(t);
        const strip = new THREE.Mesh(new THREE.BoxGeometry(0.18, 30, 0.18), neonMat);
        strip.position.set(side * 6.8, 15, -10.2);
        this.storyBackdropGroup.add(strip);
      }
      const cone = new THREE.Mesh(
        new THREE.ConeGeometry(4.0, 22, 18, 1, true),
        new THREE.MeshBasicMaterial({
          color: '#38bdf8',
          transparent: true,
          opacity: 0.075,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          side: THREE.DoubleSide,
        }),
      );
      cone.position.set(0, 12, -10);
      this.storyBackdropGroup.add(cone);
      this.storySearchlights.push(cone);
      return;
    }

    // 3. Act 3 — Arctic Iceberg Spires & Falling Snow
    if (lvl.biomeStart === 'iceberg') {
      const iceMat = new THREE.MeshPhysicalMaterial({
        color: '#a8e4ff',
        roughness: 0.16,
        metalness: 0.12,
        clearcoat: 1.0,
        transmission: 0.35,
      });
      for (const [x, h, z, r] of [[-9, 18, -14, 4.5], [0, 22, -20, 6.2], [9, 16, -13, 4.0]]) {
        const spire = new THREE.Mesh(new THREE.ConeGeometry(r, h, 7), iceMat);
        spire.position.set(x, h * 0.45, z);
        this.storyBackdropGroup.add(spire);
      }
      const snowLight = new THREE.PointLight('#7dd3fc', 3.2, 22, 1.4);
      snowLight.position.set(0, 5, -8);
      this.storyBackdropGroup.add(snowLight);
      return;
    }

    // 4. Act 4 — Sahara Sunset Pillars & Warm Amber Dust Haze
    if (lvl.biomeStart === 'desert') {
      const duneMat = new THREE.MeshStandardMaterial({ color: '#b47439', roughness: 0.92 });
      for (const [x, r, z] of [[-12, 9, -15], [11, 10, -16], [0, 14, -23]]) {
        const dune = new THREE.Mesh(new THREE.SphereGeometry(r, 20, 14), duneMat);
        dune.scale.set(1.6, 0.55, 1.0);
        dune.position.set(x, 0.2, z);
        this.storyBackdropGroup.add(dune);
      }
      const sunOrb = new THREE.Mesh(
        new THREE.CircleGeometry(6.2, 32),
        new THREE.MeshBasicMaterial({ color: '#ffb86b', transparent: true, opacity: 0.72 }),
      );
      sunOrb.position.set(0, 6.5, -24);
      this.storyBackdropGroup.add(sunOrb);
      return;
    }

    // 5. Act 5 — Ancient Helios Arena Glowing Monoliths
    if (lvl.biomeStart === 'ancient') {
      const stoneMat = new THREE.MeshStandardMaterial({ color: '#5c5243', roughness: 0.85 });
      const runeMat = new THREE.MeshBasicMaterial({ color: '#fbbf24' });
      for (const side of [-1, 1]) {
        const col = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 1.15, 14, 12), stoneMat);
        col.position.set(side * 6.4, 7, -7.5);
        this.storyBackdropGroup.add(col);
        const ring = new THREE.Mesh(new THREE.TorusGeometry(1.05, 0.08, 8, 24), runeMat);
        ring.rotation.x = Math.PI / 2;
        ring.position.set(side * 6.4, 8.5, -7.5);
        this.storyBackdropGroup.add(ring);
      }
      const fireLight = new THREE.PointLight('#f59e0b', 4.0, 20, 1.4);
      fireLight.position.set(0, 4.5, -7);
      this.storyBackdropGroup.add(fireLight);
      return;
    }

    // 6. Act 6 — Orbital Space Nebula Ring & Earth-2 Horizon
    const planet = new THREE.Mesh(
      new THREE.SphereGeometry(9.5, 32, 24),
      new THREE.MeshPhysicalMaterial({
        color: '#2563eb',
        emissive: new THREE.Color('#0c4a6e'),
        emissiveIntensity: 0.85,
        roughness: 0.42,
      }),
    );
    planet.position.set(0, 8.5, -28);
    const orbitRing = new THREE.Mesh(
      new THREE.TorusGeometry(13.2, 0.35, 12, 64),
      new THREE.MeshBasicMaterial({ color: '#93c5fd', transparent: true, opacity: 0.65 }),
    );
    orbitRing.rotation.set(1.22, 0.25, 0);
    orbitRing.position.set(0, 8.5, -28);
    this.storyBackdropGroup.add(planet, orbitRing);
  }

  private setupStoryStage(_index: number) {
    this.clearAllDynamic();
    // Photorealistic cinema stills drive every level's conversation (no 3D talking rigs)
    this.storyGroup.visible = false;
    this.storyLineIndex = 0;
    this.storyLineElapsed = 0;
    this.storyViewMode = 'graphic';
    this.phase = 'story';
    this.audio.playBiomeChime();
    this.emitHud();
  }

  private spawnRacers(includeVillains: boolean, startBiomeId: BiomeId = 'city') {
    this.clearAllDynamic();
    const startBaseS = getBiomeStartS(startBiomeId, this.track.totalLength);
    const heroes = [
      RACER_MAP[this.playerId],
      ...HERO_ROSTER.filter((r) => r.id !== this.playerId),
    ];
    const list = includeVillains ? [...heroes.slice(0, 4), ...VILLAIN_ROSTER] : heroes;

    list.forEach((cfg, idx) => {
      const rig = createSupercarWithDriver(cfg, this.textures);
      this.scene.add(rig.root);
      const isPlayer = idx === 0;
      if (isPlayer && this.customCarScene) {
        rig.attachCustomGlb(this.customCarScene, this.customCarFlipped, false);
      } else if (this.defaultSvjScene) {
        rig.attachCustomGlb(this.defaultSvjScene, false, true);
      }
      const startS = ((startBaseS + (isPlayer ? 18 : 30 + (idx - 1) * 11)) % this.track.totalLength + this.track.totalLength) % this.track.totalLength;
      const rowLat = idx === 0 ? 0 : idx % 2 === 1 ? -5.0 : 5.0;
      const state: RacerState = {
        config: cfg,
        rig,
        isPlayer,
        isVillain: Boolean(cfg.isVillain),
        s: startS,
        totalDistance: 0,
        lateral: rowLat,
        altitude: 0,
        altVel: 0,
        speed: isPlayer ? 0 : 12,
        lateralVel: 0,
        steerAngle: 0,
        yawOffset: 0,
        wheelSpin: 0,
        pitch: 0,
        roll: 0,
        hull: 100,
        maxHull: 100,
        powerCharge: 100,
        powerActive: false,
        powerTimer: 0,
        missiles: 5,
        maxMissiles: 5,
        missileReloadTimer: 0,
        gunCooldown: 0,
        aiTargetLateral: rowLat,
        aiTargetAlt: 16 + (idx % 3) * 8,
        aiLaneTimer: 1.5 + idx * 0.4,
        aiFireCooldown: 2.2 + idx * 0.6,
        aiMissileCooldown: 6.0 + idx * 1.1,
        aiPowerCooldown: 9.0 + idx * 1.6,
        aiSkill: cfg.isVillain ? 0.98 : 0.88 + (idx % 3) * 0.05,
        hitStaggerTimer: 0,
        hitsScored: 0,
        finished: false,
        finishTimeSec: 0,
        worldPos: new THREE.Vector3(),
        worldForward: new THREE.Vector3(0, 0, -1),
        lastBiomeId: startBiomeId,
      };
      this.syncRacerTransform(state, 0);
      this.racers.push(state);
    });

    this.floodS = ((startBaseS - 55) % this.track.totalLength + this.track.totalLength) % this.track.totalLength;
  }

  private setupArenaBattle() {
    this.clearAllDynamic();
    this.arenaGroup.position.copy(this.env.arenaCenter);
    this.arenaCombo = 0;
    this.arenaHitStopTimer = 0;
    this.arenaPrevJumpPressed = false;
    this.arenaWaveMsg = 'Heroes vs Villains — Defeat Ra.One, Green Goblin & Prince Vekar!';

    // Player full-body 3D fighter
    const pCfg = RACER_MAP[this.playerId];
    const pRig = createArenaFighter(pCfg, this.textures);
    const pPos = new THREE.Vector3(0, 0, 12);
    pRig.root.position.copy(pPos);
    this.arenaGroup.add(pRig.root);
    this.arenaActors.push({
      config: pCfg,
      rig: pRig,
      animState: createFighterAnimState(pPos, Math.PI),
      isPlayer: true,
      pos: pPos,
      vel: new THREE.Vector3(),
      hp: 150,
      maxHp: 150,
      cooldown: 0,
      attackAnim: 0,
      attackMaxAnim: 0.36,
      attackKind: 'punch',
      hitFlash: 0,
      facingYaw: Math.PI,
      defeated: false,
      pendingHitTimer: 0,
      pendingHitTarget: null,
      pendingHitDmg: 0,
      pendingHitLabel: '',
      pendingHitColor: '#facc15',
      pendingHitPush: 0,
      pendingHitZone: 'torso',
      pendingHitDir: new THREE.Vector3(0, 0, -1),
      aiJumpCooldown: 4,
    });

    // 3 Villain Bosses facing you across the arena (scaled by atomic level HP mult!)
    const hpMult = LEVELS[this.levelIndex]?.arenaEnemyHpMult ?? 1.0;
    VILLAIN_ROSTER.forEach((vCfg, idx) => {
      const vRig = createArenaFighter(vCfg, this.textures);
      const x = (idx - 1) * 10;
      const vPos = new THREE.Vector3(x, 0, -11);
      vRig.root.position.copy(vPos);
      this.arenaGroup.add(vRig.root);
      const scaledHp = Math.round(120 * hpMult);
      this.arenaActors.push({
        config: vCfg,
        rig: vRig,
        animState: createFighterAnimState(vPos, 0),
        isPlayer: false,
        pos: vPos,
        vel: new THREE.Vector3(),
        hp: scaledHp,
        maxHp: scaledHp,
        cooldown: Math.max(0.9, (1.5 + idx * 0.7) / Math.max(0.8, LEVELS[this.levelIndex]?.aiAggression ?? 1)),
        attackAnim: 0,
        attackMaxAnim: 0.36,
        attackKind: 'special',
        hitFlash: 0,
        facingYaw: 0,
        defeated: false,
        pendingHitTimer: 0,
        pendingHitTarget: null,
        pendingHitDmg: 0,
        pendingHitLabel: '',
        pendingHitColor: '#ef4444',
        pendingHitPush: 0,
        pendingHitZone: 'torso',
        pendingHitDir: new THREE.Vector3(0, 0, 1),
        aiJumpCooldown: 3.5 + idx * 1.4,
      });
    });

    this.phase = 'arena';
    this.pushRadio(LEVELS[this.levelIndex].speaker, LEVELS[this.levelIndex].scriptQuote);
    this.audio.playBiomeChime();
    this.emitHud();
  }

  // Public API for React UI
  selectDriver(id: CharacterId) {
    this.playerId = id;
    if (this.phase === 'title') this.spawnRacers(false, 'city');
    this.emitHud();
  }

  toggleRealtimeClock() {
    this.realtimeClockMode = !this.realtimeClockMode;
    this.emitHud();
  }

  private getMaxDprForQuality(q: GraphicsQuality): number {
    if (q === 'smooth') return 1.5;
    if (q === 'balanced') return 1.85;
    return 2.5;
  }

  setGraphicsQuality(q: GraphicsQuality) {
    this.graphicsQuality = q;
    try {
      window.localStorage.setItem('mgp_graphics_quality', q);
    } catch {
      // ignore storage errors
    }
    const maxDpr = this.getMaxDprForQuality(q);
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, maxDpr));
    const shadowsOn = !this.isSoftwareGl && q !== 'smooth';
    this.renderer.shadowMap.enabled = shadowsOn;
    this.renderer.shadowMap.type = q === 'ultra' ? THREE.PCFSoftShadowMap : THREE.PCFShadowMap;
    this.sunLight.castShadow = shadowsOn;
    const desiredSize = q === 'ultra' ? 2048 : 1024;
    if (this.sunLight.shadow.mapSize.x !== desiredSize) {
      this.sunLight.shadow.map?.dispose();
      this.sunLight.shadow.map = null;
      this.sunLight.shadow.mapSize.set(desiredSize, desiredSize);
      const d = q === 'ultra' ? 50 : 56;
      this.sunLight.shadow.camera.left = -d;
      this.sunLight.shadow.camera.right = d;
      this.sunLight.shadow.camera.top = d;
      this.sunLight.shadow.camera.bottom = -d;
      this.sunLight.shadow.camera.updateProjectionMatrix();
    }
    this.renderer.shadowMap.needsUpdate = true;
    this.bloomEnabled = !this.isSoftwareGl && q === 'ultra';
    if (this.bloomPass) this.bloomPass.enabled = this.bloomEnabled;
    this.handleResize();
    this.emitHud();
  }

  toggleBloom() {
    this.bloomEnabled = !this.bloomEnabled;
    if (this.bloomPass) this.bloomPass.enabled = this.bloomEnabled;
    this.emitHud();
  }

  async loadCustomCarFile(file: File) {
    this.customCarLoading = true;
    this.customCarError = null;
    this.emitHud();
    try {
      const buffer = await file.arrayBuffer();
      const scene = await parseCustomGlbBuffer(buffer);
      this.customCarScene = scene;
      this.customCarName = file.name.replace(/\.(glb|gltf)$/i, '');
      this.customCarFlipped = false;
      this.customCarError = null;
      const player = this.getPlayer();
      if (player) player.rig.attachCustomGlb(scene, this.customCarFlipped);
    } catch (err) {
      const detail = err instanceof Error ? err.message : '';
      this.customCarError = detail
        ? `Failed to load ${file.name}: ${detail}`
        : 'Could not load that file. Choose a self-contained .glb file.';
    } finally {
      this.customCarLoading = false;
      this.emitHud();
    }
  }

  async loadCustomCarUrl(rawUrl: string) {
    const trimmed = rawUrl.trim();
    if (!trimmed) return;
    this.customCarLoading = true;
    this.customCarError = null;
    this.emitHud();
    try {
      const scene = await loadCustomGlbModel(trimmed);
      this.customCarScene = scene;
      this.customCarName = trimmed.split('/').pop()?.split('?')[0] || 'Custom Model';
      this.customCarFlipped = false;
      this.customCarError = null;
      const player = this.getPlayer();
      if (player) player.rig.attachCustomGlb(scene, this.customCarFlipped);
    } catch {
      this.customCarError = 'Direct URL failed (needs a CORS-friendly .glb link or local upload).';
    } finally {
      this.customCarLoading = false;
      this.emitHud();
    }
  }

  flipCustomCar() {
    this.customCarFlipped = !this.customCarFlipped;
    const player = this.getPlayer();
    if (player && this.customCarScene) {
      player.rig.setCustomGlbFlip(this.customCarFlipped);
    }
    this.emitHud();
  }

  private async preloadDefaultSvj() {
    try {
      const scene = await loadCustomGlbModel('/models/aventador_svj.glb', (loaded, total) => {
        loadingTracker.updateProgress('car', loaded, total);
      });
      loadingTracker.markDone('car');
      if (this.disposed) {
        loadingTracker.markDone('shaders');
        return;
      }
      this.defaultSvjScene = scene;
      for (const r of this.racers) {
        if (r.isPlayer && this.customCarScene) continue;
        r.rig.attachCustomGlb(scene, false, true);
      }
      // PSO-style shader pre-compilation after 3D models attach (eliminates mid-race hitching)
      if (!this.isSoftwareGl) {
        this.renderer.compile(this.scene, this.camera);
      }
      loadingTracker.markDone('shaders');
      this.emitHud();
    } catch {
      loadingTracker.markDone('car', true);
      loadingTracker.markDone('shaders');
      // Fallback gracefully if model fails to fetch
    }
  }

  resetCustomCar() {
    this.customCarScene = null;
    this.customCarName = null;
    this.customCarFlipped = false;
    this.customCarError = null;
    const player = this.getPlayer();
    if (player) {
      if (this.defaultSvjScene) {
        player.rig.attachCustomGlb(this.defaultSvjScene, false, true);
      } else {
        player.rig.clearCustomGlb();
      }
    }
    this.emitHud();
  }

  openStory(index: number) {
    const clamped = Math.max(0, Math.min(LEVELS.length - 1, index));
    if (clamped > this.highestUnlockedLevel) {
      this.pushRadio(this.playerId, `Complete ${LEVELS[this.highestUnlockedLevel].code} first to unlock ${LEVELS[clamped].code}.`);
      this.emitHud();
      return;
    }
    this.audio.unlock();
    this.levelIndex = clamped;
    this.failReason = null;
    this.setupStoryStage(this.levelIndex);
  }

  previousStoryLine() {
    if (this.phase !== 'story') return;
    if (this.storyLineIndex > 0) {
      this.storyLineIndex -= 1;
      this.storyLineElapsed = 0;
      this.audio.playBiomeChime();
      this.emitHud();
    }
  }

  goToStoryLine(idx: number) {
    if (this.phase !== 'story') return;
    const lvl = LEVELS[this.levelIndex];
    this.storyLineIndex = Math.max(0, Math.min(lvl.dialogue.length - 1, idx));
    this.storyLineElapsed = 0;
    this.audio.playBiomeChime();
    this.emitHud();
  }

  advanceStoryLine() {
    if (this.phase !== 'story') return;
    const lvl = LEVELS[this.levelIndex];
    if (this.storyLineIndex < lvl.dialogue.length - 1) {
      this.storyLineIndex += 1;
      this.storyLineElapsed = 0;
      this.audio.playBiomeChime();
      this.emitHud();
    } else {
      this.startLevel(this.levelIndex, true);
    }
  }

  skipStory() {
    if (this.phase !== 'story') return;
    this.startLevel(this.levelIndex, true);
  }

  startLevel(index: number, skipStory = false) {
    const clamped = Math.max(0, Math.min(LEVELS.length - 1, index));
    if (clamped > this.highestUnlockedLevel) {
      this.pushRadio(this.playerId, `Complete ${LEVELS[this.highestUnlockedLevel].code} first to unlock ${LEVELS[clamped].code}.`);
      this.emitHud();
      return;
    }
    this.audio.unlock();
    this.levelIndex = clamped;
    const lvl = LEVELS[this.levelIndex];

    // Play cinematic two-character story dialogue scene before every level!
    if (!skipStory && lvl.dialogue.length > 0) {
      this.openStory(this.levelIndex);
      return;
    }

    this.failReason = null;
    this.levelElapsedSec = 0;
    this.resetRunTrophyMetrics();
    if (index === 0) {
      this.raceElapsedSec = 0;
      this.clockBonusBurnSec = 0;
    }
    this.cameraMode = 'chase';

    if (lvl.mode === 'arena') {
      this.vehicleMode = 'drive';
      this.flyBlend = 0;
      this.waterBlend = 0;
      this.setupArenaBattle();
      return;
    }

    this.spawnRacers(lvl.hasVillains, lvl.biomeStart);
    this.flyBlend = 0;
    this.waterBlend = 0;
    this.vehicleMode = 'drive';
    this.tsunamiMesh.visible = lvl.hasFlood;

    if (lvl.transformCutscene) {
      // Trigger dramatic 3.2-second live 3D Transformation Cutscene!
      this.phase = 'transforming';
      this.transformTarget = lvl.transformCutscene;
      this.transformProgress = 0;
      this.audio.playTransform();
      this.pushRadio(lvl.speaker, lvl.scriptQuote);
    } else {
      this.phase = 'racing';
      this.transformTarget = null;
      this.pushRadio(lvl.speaker, lvl.scriptQuote);
      this.audio.playBiomeChime();
    }
    this.emitHud();
  }

  nextLevel() {
    if (this.levelIndex < LEVELS.length - 1 && this.levelIndex + 1 <= this.highestUnlockedLevel) {
      this.startLevel(this.levelIndex + 1);
    } else if (this.levelIndex >= LEVELS.length - 1) {
      this.startLevel(0);
    }
  }

  startTraining() {
    this.audio.unlock();
    this.levelIndex = 0;
    this.failReason = null;
    this.levelElapsedSec = 0;
    this.cameraMode = 'chase';
    this.vehicleMode = 'drive';
    this.flyBlend = 0;
    this.waterBlend = 0;
    this.trainingDoneMap = {
      accel: false,
      steer: false,
      brake: false,
      gun: false,
      missile: false,
      power: false,
    };
    this.trainingAccelTimer = 0;
    this.trainingSteerTimer = 0;

    // Calm open highway straightaway with only the player SVJ & glowing holographic target gates
    this.clearAllDynamic();
    const startBaseS = getBiomeStartS('city', this.track.totalLength);
    const cfg = RACER_MAP[this.playerId];
    const rig = createSupercarWithDriver(cfg, this.textures);
    this.scene.add(rig.root);
    const pState: RacerState = {
      config: cfg,
      rig,
      isPlayer: true,
      isVillain: false,
      s: startBaseS + 20,
      totalDistance: 0,
      lateral: 0,
      altitude: 0,
      altVel: 0,
      speed: 0,
      lateralVel: 0,
      steerAngle: 0,
      yawOffset: 0,
      wheelSpin: 0,
      pitch: 0,
      roll: 0,
      hull: 100,
      maxHull: 100,
      powerCharge: 100,
      powerActive: false,
      powerTimer: 0,
      missiles: 5,
      maxMissiles: 5,
      missileReloadTimer: 0,
      gunCooldown: 0,
      aiTargetLateral: 0,
      aiTargetAlt: 18,
      aiLaneTimer: 2,
      aiFireCooldown: 99,
      aiMissileCooldown: 99,
      aiPowerCooldown: 99,
      aiSkill: 1,
      hitStaggerTimer: 0,
      hitsScored: 0,
      finished: false,
      finishTimeSec: 0,
      worldPos: new THREE.Vector3(),
      worldForward: new THREE.Vector3(0, 0, -1),
      lastBiomeId: 'city',
    };
    this.syncRacerTransform(pState, 0);
    this.racers.push(pState);

    // Spawn 3 floating holographic target rings ahead on the road to practice driving & aim
    const ringGeo = new THREE.TorusGeometry(4.2, 0.25, 12, 32);
    const ringMat = new THREE.MeshBasicMaterial({
      color: '#38bdf8',
      transparent: true,
      opacity: 0.78,
      blending: THREE.AdditiveBlending,
    });
    for (let i = 1; i <= 3; i++) {
      const sample = this.track.sampleAt(pState.s + i * 75);
      const ring = new THREE.Mesh(ringGeo, ringMat);
      ring.position.copy(sample.position);
      ring.position.y += 3.2;
      ring.lookAt(sample.position.clone().add(sample.tangent));
      this.scene.add(ring);
      this.trainingTargets.push(ring);
    }

    this.phase = 'training';
    this.pushRadio('cap', 'Training run active. Hold GAS to accelerate, use Tilt/Wheel/Arrows to steer, GUN to fire, Missile and Power to engage.');
    this.audio.playBiomeChime();
    this.emitHud();
  }

  skipTraining() {
    try {
      window.localStorage.setItem('mgp_training_done', '1');
    } catch {
      // ignore storage errors
    }
    this.startLevel(0);
  }

  private getTrainingHud(): TrainingHudState {
    const steps: TrainingStep[] = [
      { id: 'accel', label: 'Accelerate', hint: 'Hold GAS', done: this.trainingDoneMap.accel },
      { id: 'steer', label: 'Steer Left & Right', hint: 'Tilt / Wheel / ◀ ▶', done: this.trainingDoneMap.steer },
      { id: 'brake', label: 'Brake or Drift', hint: 'Hold BRK / DRIFT', done: this.trainingDoneMap.brake },
      { id: 'gun', label: 'Fire Autocannons', hint: 'Hold GUN', done: this.trainingDoneMap.gun },
      { id: 'missile', label: 'Launch Missile', hint: 'Tap Missile', done: this.trainingDoneMap.missile },
      { id: 'power', label: 'Activate Hero Power', hint: 'Tap Power', done: this.trainingDoneMap.power },
    ];
    const doneCount = steps.filter((s) => s.done).length;
    const firstIncomplete = steps.findIndex((s) => !s.done);
    const allDone = doneCount === steps.length;
    if (allDone) {
      try {
        window.localStorage.setItem('mgp_training_done', '1');
      } catch {
        // ignore storage errors
      }
    }
    return {
      stepIndex: firstIncomplete === -1 ? steps.length - 1 : firstIncomplete,
      totalSteps: steps.length,
      steps,
      allDone,
    };
  }

  startRace() {
    this.startLevel(0);
  }

  restartRace() {
    this.startLevel(this.levelIndex);
  }

  returnToTitle() {
    this.phase = 'title';
    this.vehicleMode = 'drive';
    this.flyBlend = 0;
    this.waterBlend = 0;
    this.spawnRacers(false, 'city');
    this.emitHud();
  }

  cycleCamera() {
    const idx = CAMERA_MODES.indexOf(this.cameraMode);
    this.cameraMode = CAMERA_MODES[(idx + 1) % CAMERA_MODES.length];
    this.emitHud();
  }

  setCameraMode(mode: CameraMode) {
    this.cameraMode = mode;
    this.emitHud();
  }

  toggleMute() {
    this.audio.unlock();
    this.audio.setMuted(!this.audio.isMuted());
    this.emitHud();
  }

  triggerHorn(on: boolean) {
    this.audio.unlock();
    this.audio.setHorn(on);
  }

  resetPlayerPosition() {
    const p = this.getPlayer();
    if (!p) return;
    p.lateral = 0;
    p.lateralVel = 0;
    p.yawOffset = 0;
    p.hitStaggerTimer = 0;
    p.pitch = 0;
    p.roll = 0;
    if (this.vehicleMode === 'fly') p.altitude = 18;
    p.speed = Math.max(p.speed, 22);
  }

  triggerPlayerPower() {
    if (this.phase === 'arena') {
      this.arenaPlayerAttack('ultimate');
      return;
    }
    const p = this.getPlayer();
    if (!p || (this.phase !== 'racing' && this.phase !== 'training')) return;
    if (this.phase === 'training') this.trainingDoneMap.power = true;
    this.activatePower(p);
  }

  triggerPlayerMissile() {
    const p = this.getPlayer();
    if (!p || (this.phase !== 'racing' && this.phase !== 'training')) return;
    if (this.phase === 'training') this.trainingDoneMap.missile = true;
    this.fireMissile(p);
  }

  triggerArenaMove(kind: ArenaAttackKind) {
    if (this.phase !== 'arena') return;
    this.audio.unlock();
    this.arenaPlayerAttack(kind);
  }

  setTouchControl(control: keyof typeof this.touchState, pressed: boolean) {
    this.audio.unlock();
    this.touchState[control] = pressed;
  }

  setTouchSteer(value: number) {
    this.touchSteerAnalog = Math.max(-1, Math.min(1, value));
  }

  private getPlayer(): RacerState | undefined {
    return this.racers.find((r) => r.isPlayer);
  }

  private pushRadio(speakerId: ActorId, text: string) {
    const cfg = RACER_MAP[speakerId] ?? HERO_ROSTER[0];
    this.radio = {
      id: this.radioSeq++,
      speaker: cfg.name,
      heroTitle: cfg.heroTitle,
      color: cfg.primaryColor === '#14080a' ? '#ef4444' : cfg.primaryColor,
      text,
    };
    this.radioTimer = 6.2;
  }

  private bindEvents() {
    window.addEventListener('resize', this.handleResize);
    window.addEventListener('blur', this.pauseLoop);
    window.addEventListener('focus', this.resumeLoop);
    document.addEventListener('visibilitychange', this.handleVisibilityChange);
  }

  private handleResize = () => {
    const w = this.container.clientWidth || window.innerWidth;
    const h = Math.max(1, this.container.clientHeight || window.innerHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    if (this.composer) {
      this.composer.setPixelRatio(this.renderer.getPixelRatio());
      this.composer.setSize(w, h);
    }
    if (this.bloomPass) this.bloomPass.resolution.set(w / 2, h / 2);
    if (this.reflectionRT) {
      this.reflectionRT.setSize(
        Math.max(256, Math.floor(w * 0.5)),
        Math.max(144, Math.floor(h * 0.5)),
      );
    }
  };

  private activatePower(r: RacerState) {
    if (r.powerActive || r.powerCharge < 35) return;
    r.powerActive = true;
    r.powerTimer = Math.max(2.6, (r.powerCharge / 100) * 4.4);
    r.powerCharge = 0;
    if (r.isPlayer) {
      this.audio.playWebOrPower();
      this.cameraShake = 0.25;
    }
  }

  private fireGuns(r: RacerState) {
    if (r.gunCooldown > 0) return;
    r.gunCooldown = 0.13;
    if (r.isPlayer) this.audio.playGun();

    const muzzles = [r.rig.gunMuzzleLeft, r.rig.gunMuzzleRight];
    for (const muzzle of muzzles) {
      const origin = new THREE.Vector3();
      muzzle.getWorldPosition(origin);
      const dir = r.worldForward.clone().normalize();
      const mesh = new THREE.Mesh(this.bulletGeo, new THREE.MeshBasicMaterial({ color: r.config.emissiveColor }));
      mesh.position.copy(origin);
      this.scene.add(mesh);
      this.projectiles.push({
        mesh,
        ownerId: r.config.id,
        isMissile: false,
        isArena: false,
        targetId: null,
        pos: origin,
        vel: dir.multiplyScalar(r.speed + 135),
        life: 1.6,
        damage: 7,
      });
    }
  }

  private fireMissile(r: RacerState) {
    if (r.missiles <= 0) return;
    r.missiles -= 1;
    if (r.isPlayer) this.audio.playMissileLaunch();

    let bestTarget: RacerState | null = null;
    let bestDist = Infinity;
    for (const other of this.racers) {
      if (other === r) continue;
      if (r.isVillain && other.isVillain) continue;
      const dist = other.worldPos.distanceTo(r.worldPos);
      const relFwd = _vecA.subVectors(other.worldPos, r.worldPos).dot(r.worldForward);
      if (relFwd > 2 && dist < 250 && dist < bestDist) {
        bestDist = dist;
        bestTarget = other;
      }
    }

    const origin = r.worldPos.clone().addScaledVector(r.worldForward, 3.2);
    origin.y += 1.3;
    const mesh = new THREE.Mesh(
      this.missileGeo,
      new THREE.MeshStandardMaterial({
        color: '#f8fafc',
        emissive: new THREE.Color(r.isVillain ? '#ef4444' : '#f59e0b'),
        emissiveIntensity: 2.2,
        roughness: 0.22,
        metalness: 0.72,
      }),
    );
    mesh.position.copy(origin);
    this.scene.add(mesh);
    this.projectiles.push({
      mesh,
      ownerId: r.config.id,
      isMissile: true,
      isArena: false,
      targetId: bestTarget ? bestTarget.config.id : null,
      pos: origin,
      vel: r.worldForward.clone().multiplyScalar(r.speed + 82),
      life: 4.2,
      damage: 24,
    });
  }

  private spawnSparks(pos: THREE.Vector3, count = 12, color = '#ffbb33') {
    const mat = new THREE.MeshBasicMaterial({ color });
    for (let i = 0; i < count; i++) {
      const mesh = new THREE.Mesh(this.sparkGeo, mat);
      mesh.position.copy(pos);
      const vel = new THREE.Vector3(
        (Math.random() - 0.5) * 28,
        4 + Math.random() * 14,
        (Math.random() - 0.5) * 28,
      );
      this.scene.add(mesh);
      this.sparks.push({ mesh, vel, life: 0.35 + Math.random() * 0.25 });
    }
  }

  private spawnBlast(pos: THREE.Vector3, color: string, size = 4.6) {
    const mesh = new THREE.Mesh(
      this.blastGeo,
      new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity: 0.92,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    mesh.position.copy(pos);
    mesh.scale.setScalar(size * 0.25);
    this.scene.add(mesh);
    this.blasts.push({ mesh, life: 0.48, maxLife: 0.48, grow: size });
  }

  private spawnBeamFx(start: THREE.Vector3, end: THREE.Vector3, color: string, radius = 0.08, duration = 0.28) {
    const dist = Math.max(0.2, start.distanceTo(end));
    const mesh = new THREE.Mesh(
      new THREE.CylinderGeometry(radius, radius * 1.15, dist, 8),
      new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity: 0.96,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    const mid = start.clone().lerp(end, 0.5);
    mesh.position.copy(mid);
    const dir = end.clone().sub(start).normalize();
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
    this.scene.add(mesh);
    this.arenaFx.push({
      object: mesh,
      life: duration,
      maxLife: duration,
      update: (t) => {
        (mesh.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 1 - t);
        mesh.scale.set(1 - t * 0.5, 1, 1 - t * 0.5);
      },
    });
  }

  private spawnLightningFx(target: THREE.Vector3, color = '#7dd3fc') {
    const pts: THREE.Vector3[] = [];
    const segs = 10;
    for (let i = 0; i <= segs; i++) {
      const f = i / segs;
      const jitter = i === 0 || i === segs ? 0 : 1.15;
      pts.push(
        new THREE.Vector3(
          target.x + (Math.random() - 0.5) * jitter,
          target.y + (1 - f) * 24,
          target.z + (Math.random() - 0.5) * jitter,
        ),
      );
    }
    const geo = new THREE.BufferGeometry().setFromPoints(pts);
    const mat = new THREE.LineBasicMaterial({ color, transparent: true, opacity: 1 });
    const line = new THREE.Line(geo, mat);
    this.scene.add(line);
    this.arenaFx.push({
      object: line,
      life: 0.36,
      maxLife: 0.36,
      update: (t) => {
        mat.opacity = Math.max(0, 1 - t);
      },
    });
    this.spawnBeamFx(
      new THREE.Vector3(target.x, target.y + 24, target.z),
      target,
      '#bae6fd',
      0.16,
      0.24,
    );
  }

  private spawnShieldBoomerang(player: ArenaActor, target: ArenaActor, startPos: THREE.Vector3, endPos: THREE.Vector3) {
    const shield = new THREE.Mesh(
      new THREE.CylinderGeometry(0.46, 0.46, 0.06, 28),
      new THREE.MeshPhysicalMaterial({ color: '#b91c28', metalness: 0.85, roughness: 0.16, clearcoat: 1 }),
    );
    const white = new THREE.Mesh(
      new THREE.CylinderGeometry(0.35, 0.35, 0.065, 28),
      new THREE.MeshPhysicalMaterial({ color: '#f8fafc', metalness: 0.7, roughness: 0.2 }),
    );
    const blue = new THREE.Mesh(
      new THREE.CylinderGeometry(0.18, 0.18, 0.07, 28),
      new THREE.MeshPhysicalMaterial({ color: '#1d4ed8', metalness: 0.8, roughness: 0.2 }),
    );
    shield.add(white, blue);
    shield.position.copy(startPos);
    this.scene.add(shield);
    if (player.rig.shieldProp) player.rig.shieldProp.visible = false;

    let hitApplied = false;
    this.arenaFx.push({
      object: shield,
      life: 0.72,
      maxLife: 0.72,
      update: (t) => {
        const curPlayer = player.pos.clone().add(this.env.arenaCenter);
        curPlayer.y += 1.6;
        const arcPos = t < 0.5
          ? startPos.clone().lerp(endPos, t * 2)
          : endPos.clone().lerp(curPlayer, (t - 0.5) * 2);
        arcPos.x += Math.sin(t * Math.PI) * 1.4;
        shield.position.copy(arcPos);
        shield.rotation.y += 0.55;
        if (!hitApplied && t >= 0.48) {
          hitApplied = true;
          if (!target.defeated) {
            const sDir = endPos.clone().sub(startPos);
            sDir.y = 0;
            if (sDir.lengthSq() > 0.01) sDir.normalize();
            else sDir.set(0, 0, -1);
            this.damageArenaEnemy(
              target,
              26,
              'Vibranium Shield Hit!',
              '#38bdf8',
              2.6,
              sDir,
              'torso',
            );
            if (target.hp <= 0) {
              this.arenaWaveMsg = `${target.config.name} defeated by Vibranium Shield!`;
            }
          }
        }
        if (t >= 0.96 && player.rig.shieldProp) {
          player.rig.shieldProp.visible = true;
        }
      },
    });
  }

  private damageArenaEnemy(
    enemy: ArenaActor,
    dmg: number,
    label: string,
    color: string,
    pushForce: number,
    dir: THREE.Vector3,
    zone: 'head' | 'torso' | 'low' = 'torso',
  ) {
    if (enemy.defeated) return;
    enemy.hp = Math.max(0, enemy.hp - dmg);
    enemy.hitFlash = 0.24;
    // Active ragdoll physics impulse & velocity knockback!
    enemy.vel.x += dir.x * (pushForce * 4.8);
    enemy.vel.z += dir.z * (pushForce * 4.8);
    if (pushForce >= 2.2) {
      enemy.vel.y = Math.max(enemy.vel.y, 4.2);
    }
    applyFighterImpulse(
      enemy.animState,
      dir,
      enemy.facingYaw,
      Math.min(1.8, 0.55 + pushForce * 0.38),
      zone,
    );
    const ePos = enemy.pos.clone().add(this.env.arenaCenter);
    ePos.y += zone === 'head' ? 1.75 : 1.35;
    this.spawnBlast(ePos, color, pushForce >= 2.4 ? 4.4 : 3.2);
    this.spawnSparks(ePos, pushForce >= 2.4 ? 18 : 12, color);
    this.arenaCombo += 1;
    if (this.arenaCombo > this.runArenaComboPeak) this.runArenaComboPeak = this.arenaCombo;
    if (this.arenaCombo > this.trophyState.stats.bestArenaCombo) {
      this.trophyState.stats.bestArenaCombo = this.arenaCombo;
      this.checkAndPersistTrophies(false);
    }
    this.hitMarkerTimer = 0.28;
    this.cameraShake = Math.max(this.cameraShake, pushForce >= 2.4 ? 0.36 : 0.24);
    this.arenaHitStopTimer = Math.max(this.arenaHitStopTimer, pushForce >= 2.4 ? 0.036 : 0.018);
    this.arenaLastAttackLabel = label;
    if (enemy.hp <= 0) {
      enemy.defeated = true;
      enemy.pendingHitTimer = 0;
      enemy.pendingHitTarget = null;
      this.arenaHitStopTimer = 0.068;
      triggerFighterRagdollKO(enemy.animState, dir, enemy.vel, enemy.facingYaw);
      this.audio.playExplosion();
      this.arenaWaveMsg = `${enemy.config.name} knocked out!`;
    }
  }

  private arenaPlayerAttack(kind: ArenaAttackKind) {
    const player = this.arenaActors.find((a) => a.isPlayer);
    if (!player || player.defeated || player.animState.ragdollKO) return;

    if (kind === 'flip') {
      const moveX = (this.touchState.right ? 1 : 0) - (this.touchState.left ? 1 : 0) || this.touchSteerAnalog;
      const moveZ = (this.touchState.brake ? 1 : 0) - (this.touchState.accel ? 1 : 0);
      if (triggerFighterFlip(player.animState, player.pos, player.vel, player.facingYaw, moveX, moveZ)) {
        this.audio.playCollision(0.32);
        this.arenaLastAttackLabel = 'Acrobatic Flip!';
        this.runArenaFlips += 1;
        this.trophyState.stats.totalArenaFlips += 1;
        this.checkAndPersistTrophies(true);
        const dPos = player.pos.clone().add(this.env.arenaCenter);
        dPos.y += 0.25;
        this.spawnSparks(dPos, 8, '#e2e8f0');
      }
      return;
    }

    if (player.cooldown > 0) return;
    if (kind === 'ultimate' && this.getArenaPowerPct() < 40) return;

    const animDur = kind === 'kick' ? 0.48 : kind === 'punch' ? 0.34 : kind === 'ultimate' ? 0.58 : 0.48;
    player.cooldown = kind === 'punch' ? 0.24 : kind === 'kick' ? 0.38 : kind === 'ultimate' ? 0.72 : 0.42;
    player.attackAnim = animDur;
    player.attackMaxAnim = animDur;
    player.attackKind = kind === 'ultimate' ? 'special' : kind;

    const origin = player.pos.clone().add(this.env.arenaCenter);
    origin.y += 1.65;

    // Aim at closest living villain
    let best: ArenaActor | null = null;
    let bestD = Infinity;
    for (const enemy of this.arenaActors) {
      if (enemy.isPlayer || enemy.defeated) continue;
      const d = enemy.pos.distanceTo(player.pos);
      if (d < bestD) {
        bestD = d;
        best = enemy;
      }
    }
    const dir = best
      ? best.pos.clone().sub(player.pos).normalize()
      : new THREE.Vector3(Math.sin(player.facingYaw), 0, Math.cos(player.facingYaw));
    player.facingYaw = Math.atan2(dir.x, dir.z);

    // Motion Warping smoothly pulls the fighter to optimal contact range during anticipation->strike!
    triggerFighterAttack(player.animState, kind, player.pos, best ? best.pos : null, animDur);

    if (kind === 'punch') {
      this.audio.playCollision(0.42);
      this.arenaLastAttackLabel = 'Power Jab';
      if (best && bestD < 10.5) {
        // Schedule impact at the exact kinetic-chain fist peak (~42% of punch duration)
        player.pendingHitTimer = animDur * 0.40;
        player.pendingHitTarget = best;
        player.pendingHitDmg = 14;
        player.pendingHitLabel = 'Power Jab Hit!';
        player.pendingHitColor = '#facc15';
        player.pendingHitPush = 1.45;
        player.pendingHitZone = 'head';
        player.pendingHitDir.copy(dir);
      }
      return;
    }

    if (kind === 'kick') {
      this.audio.playCollision(0.72);
      this.arenaLastAttackLabel = 'Roundhouse Kick';
      if (best && bestD < 11.2) {
        player.pendingHitTimer = animDur * 0.44;
        player.pendingHitTarget = best;
        player.pendingHitDmg = 24;
        player.pendingHitLabel = 'Roundhouse Kick!';
        player.pendingHitColor = '#fb923c';
        player.pendingHitPush = 2.95;
        player.pendingHitZone = 'torso';
        player.pendingHitDir.copy(dir);
      } else {
        const arcPos = origin.clone().addScaledVector(dir, 2.2);
        this.spawnBlast(arcPos, '#fb923c', 2.5);
      }
      return;
    }

    if (kind === 'ultimate') {
      this.audio.playExplosion();
      this.arenaLastAttackLabel = `${player.config.powerName} Nova!`;
      this.spawnBlast(origin, player.config.powerColor, 15);
      this.cameraShake = 0.55;
      for (const e of this.arenaActors) {
        if (e.isPlayer || e.defeated) continue;
        if (e.pos.distanceTo(player.pos) < 19) {
          this.damageArenaEnemy(e, 44, `${player.config.powerName} Nova!`, player.config.powerColor, 3.2, e.pos.clone().sub(player.pos).normalize());
        }
      }
      return;
    }

    // Character-specific Signature 3D Special Power!
    this.audio.playWebOrPower();
    const targetPos = best
      ? best.pos.clone().add(this.env.arenaCenter).add(new THREE.Vector3(0, 1.55, 0))
      : origin.clone().addScaledVector(dir, 16);
    const rightVec = new THREE.Vector3(-dir.z, 0, dir.x);
    const leftHandOrigin = origin.clone().addScaledVector(rightVec, -0.35);
    const rightHandOrigin = origin.clone().addScaledVector(rightVec, 0.35);

    if (player.config.id === 'spiderman') {
      this.arenaLastAttackLabel = 'Twin Web Shot!';
      this.spawnBeamFx(leftHandOrigin, targetPos, '#ffffff', 0.06, 0.34);
      this.spawnBeamFx(rightHandOrigin, targetPos, '#e2e8f0', 0.06, 0.34);
      if (best) this.damageArenaEnemy(best, 22, 'Web-Shot Strike!', '#e2e8f0', 0.8, dir);
    } else if (player.config.id === 'ironman') {
      this.arenaLastAttackLabel = 'Twin Repulsor Blast!';
      this.spawnBeamFx(leftHandOrigin, targetPos, '#38f0ff', 0.14, 0.32);
      this.spawnBeamFx(rightHandOrigin, targetPos, '#7dd3fc', 0.14, 0.32);
      if (best) this.damageArenaEnemy(best, 24, 'Repulsor Beam!', '#38f0ff', 2.2, dir);
    } else if (player.config.id === 'cap' && best) {
      this.arenaLastAttackLabel = 'Vibranium Shield Throw!';
      this.spawnShieldBoomerang(player, best, rightHandOrigin, targetPos);
    } else if (player.config.id === 'thor') {
      this.arenaLastAttackLabel = 'Bifrost Lightning Strike!';
      this.spawnLightningFx(targetPos, '#93c5fd');
      this.audio.playExplosion();
      if (best) this.damageArenaEnemy(best, 28, 'Mjolnir Lightning!', '#93c5fd', 2.4, dir);
    } else if (
      player.config.id === 'red_ranger' ||
      player.config.id === 'green_ranger' ||
      player.config.id === 'blue_ranger' ||
      player.config.id === 'yellow_ranger' ||
      player.config.id === 'pink_ranger' ||
      player.config.id === 'silver_ranger'
    ) {
      this.arenaLastAttackLabel = `${player.config.heroTitle} Saber Wave!`;
      const slash = new THREE.Mesh(
        new THREE.TorusGeometry(2.1, 0.16, 8, 24, Math.PI * 0.9),
        new THREE.MeshBasicMaterial({ color: player.config.powerColor, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending }),
      );
      slash.position.copy(origin.clone().addScaledVector(dir, 1.5));
      slash.rotation.set(Math.PI * 0.35, player.facingYaw, -0.4);
      this.scene.add(slash);
      this.arenaFx.push({
        object: slash,
        life: 0.42,
        maxLife: 0.42,
        update: (t) => {
          slash.position.addScaledVector(dir, 0.45);
          (slash.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 1 - t);
          slash.scale.setScalar(1 + t * 1.1);
        },
      });
      if (best) this.damageArenaEnemy(best, 25, `${player.config.powerName}!`, player.config.powerColor, 2.6, dir);
    } else if (player.config.id === 'widow') {
      this.arenaLastAttackLabel = "Widow's Bite Stingers!";
      this.spawnBeamFx(leftHandOrigin, targetPos, '#38bdf8', 0.08, 0.28);
      this.spawnBeamFx(rightHandOrigin, targetPos, '#0ea5e9', 0.08, 0.28);
      if (best) this.damageArenaEnemy(best, 22, "Widow's Bite Shock!", '#38bdf8', 1.4, dir);
    } else {
      // G.One / fallback plasma lance beam
      this.arenaLastAttackLabel = 'H.A.R.T. Plasma Lance!';
      this.spawnBeamFx(leftHandOrigin, targetPos, player.config.powerColor, 0.14, 0.34);
      this.spawnBeamFx(rightHandOrigin, targetPos, '#ffffff', 0.09, 0.34);
      if (best) this.damageArenaEnemy(best, 25, 'Plasma Lance!', player.config.powerColor, 2.0, dir);
    }
  }

  private getArenaPowerPct(): number {
    return Math.min(100, (this.arenaCombo * 25) % 101);
  }

  private stepArena(dt: number) {
    this.simTime += dt;
    this.levelElapsedSec += dt;
    this.raceElapsedSec += dt;
    this.hitMarkerTimer = Math.max(0, this.hitMarkerTimer - dt);
    this.damageFlash = Math.max(0, this.damageFlash - dt * 2.2);
    this.cameraShake = Math.max(0, this.cameraShake - dt * 1.8);
    if (this.trophyToastTimer > 0) {
      this.trophyToastTimer -= dt;
      if (this.trophyToastTimer <= 0) this.trophyToast = null;
    }

    // Brief kinetic hit-stop freeze-frame on heavy strikes/KOs for AAA impact feel!
    if (this.arenaHitStopTimer > 0) {
      this.arenaHitStopTimer = Math.max(0, this.arenaHitStopTimer - dt);
      const playerHs = this.arenaActors.find((a) => a.isPlayer);
      if (playerHs) {
        const pWorld = _vecC.copy(playerHs.pos).add(this.env.arenaCenter);
        this.camera.position.x += (Math.random() - 0.5) * this.cameraShake * 0.4;
        this.camera.position.y += (Math.random() - 0.5) * this.cameraShake * 0.4;
        this.camera.lookAt(pWorld.x, pWorld.y + 2.0, pWorld.z - 2);
      }
      return;
    }

    const player = this.arenaActors.find((a) => a.isPlayer);
    if (!player) return;

    const w = this.touchState.accel;
    const s = this.touchState.brake;
    const a = this.touchState.left;
    const d = this.touchState.right;
    const digitalMoveX = (d ? 1 : 0) - (a ? 1 : 0);
    const moveX = digitalMoveX !== 0 ? digitalMoveX : Math.abs(this.touchSteerAnalog) > 0.05 ? this.touchSteerAnalog : 0;
    const moveZ = (s ? 1 : 0) - (w ? 1 : 0);

    if (this.touchState.fire) this.arenaPlayerAttack('special');

    const speed = player.attackAnim > 0 ? 6.5 : 16.5;
    player.vel.x = THREE.MathUtils.damp(player.vel.x, moveX * speed, player.pos.y > 0.1 ? 3.5 : 9.5, dt);
    player.vel.z = THREE.MathUtils.damp(player.vel.z, moveZ * speed, player.pos.y > 0.1 ? 3.5 : 9.5, dt);

    // Jump rising-edge detection: ground = anticipation crouch -> launch, airborne = 360° flip!
    const jumpPressed = this.touchState.drift;
    if (jumpPressed && !this.arenaPrevJumpPressed) {
      const res = triggerFighterJump(player.animState, player.pos, player.vel, player.facingYaw, moveX, moveZ);
      if (res === 'flip') {
        this.audio.playCollision(0.3);
        this.arenaLastAttackLabel = 'Mid-Air Flip!';
        this.runArenaFlips += 1;
        this.trophyState.stats.totalArenaFlips += 1;
        this.checkAndPersistTrophies(true);
      }
    }
    this.arenaPrevJumpPressed = jumpPressed;

    if (!player.animState.ragdollKO) {
      player.vel.y -= 34 * dt;
      player.pos.addScaledVector(player.vel, dt);
      if (player.pos.y < 0) {
        player.pos.y = 0;
        player.vel.y = 0;
      }
      // Keep inside 30m stone arena radius
      const pr = Math.hypot(player.pos.x, player.pos.z);
      if (pr > 29) {
        player.pos.x *= 29 / pr;
        player.pos.z *= 29 / pr;
      }
      if (Math.abs(moveX) + Math.abs(moveZ) > 0.1 && player.attackAnim <= 0) {
        const targetYaw = Math.atan2(moveX, moveZ);
        let diff = targetYaw - player.facingYaw;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        player.facingYaw += diff * (1 - Math.exp(-13 * dt));
      }
      if (player.pos.y > 0.25) {
        this.runAirStreakSec += dt;
        this.trophyState.stats.totalAirTimeSec += dt;
        if (this.runAirStreakSec > this.runPeakAirTimeSec) this.runPeakAirTimeSec = this.runAirStreakSec;
        if (this.runAirStreakSec > this.trophyState.stats.bestAirTimeSec) {
          this.trophyState.stats.bestAirTimeSec = this.runAirStreakSec;
        }
        this.trophyFlushTimer += dt;
        if (this.trophyFlushTimer >= 2.0) {
          this.trophyFlushTimer = 0;
          this.checkAndPersistTrophies(true);
        }
      } else {
        this.runAirStreakSec = 0;
      }
    }

    // Find closest living villain for player look-at & Hand IK target
    let closestVillain: ArenaActor | null = null;
    let closestVD = Infinity;
    for (const actor of this.arenaActors) {
      if (actor.isPlayer || actor.defeated) continue;
      const dist = actor.pos.distanceTo(player.pos);
      if (dist < closestVD) {
        closestVD = dist;
        closestVillain = actor;
      }
    }

    // Update all arena actors & villain AI
    let aliveVillains = 0;
    for (const actor of this.arenaActors) {
      actor.cooldown = Math.max(0, actor.cooldown - dt);
      actor.attackAnim = Math.max(0, actor.attackAnim - dt);
      actor.hitFlash = Math.max(0, actor.hitFlash - dt);

      // Update crisp emissive hit-flash feedback on fighter suit materials
      const flashAmt = actor.hitFlash > 0 ? Math.min(1, actor.hitFlash / 0.24) * 0.65 : 0;
      for (let m = 0; m < actor.rig.hitFlashMats.length; m++) {
        actor.rig.hitFlashMats[m].emissiveIntensity = flashAmt;
        if (flashAmt > 0.01) actor.rig.hitFlashMats[m].emissive.setHex(0xffffff);
        else actor.rig.hitFlashMats[m].emissive.setHex(0x000000);
      }

      // Resolve delayed kinetic-chain melee strikes right at fist/foot peak!
      if (actor.pendingHitTimer > 0 && !actor.defeated) {
        actor.pendingHitTimer -= dt;
        if (actor.pendingHitTimer <= 0 && actor.pendingHitTarget && !actor.pendingHitTarget.defeated) {
          const tDist = actor.pos.distanceTo(actor.pendingHitTarget.pos);
          if (tDist < 6.4) {
            this.damageArenaEnemy(
              actor.pendingHitTarget,
              actor.pendingHitDmg,
              actor.pendingHitLabel,
              actor.pendingHitColor,
              actor.pendingHitPush,
              actor.pendingHitDir,
              actor.pendingHitZone,
            );
          }
          actor.pendingHitTarget = null;
        }
      }

      if (actor.defeated) {
        // Keep knocked-out villain visibly tumbling & settled on the arena floor via Active Ragdoll!
        stepFighterAnim(actor.rig, actor.animState, {
          pos: actor.pos,
          vel: actor.vel,
          facingYaw: actor.facingYaw,
          attackAnim: 0,
          attackMaxAnim: 0.36,
          attackKind: 'punch',
          hitFlash: actor.hitFlash,
          actorId: actor.config.id,
          time: this.simTime,
          dt,
          lookTargetPos: null,
          handIkTargetPos: null,
          hasCloak: Boolean(actor.rig.cloak),
          isPlayer: actor.isPlayer,
        });
        continue;
      }

      if (!actor.isPlayer) {
        aliveVillains += 1;
        const toPlayer = _vecA.subVectors(player.pos, actor.pos);
        const dist = toPlayer.length();
        const desiredYaw = Math.atan2(toPlayer.x, toPlayer.z);
        let diff = desiredYaw - actor.facingYaw;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        actor.facingYaw += diff * (1 - Math.exp(-9 * dt));

        // Velocity-driven AI movement so villains get stride warping, foot-locking IK & lean!
        let desiredVx = 0;
        let desiredVz = 0;
        if (actor.animState.hitStaggerTimer <= 0.05) {
          if (dist > 8.2) {
            toPlayer.normalize();
            desiredVx = toPlayer.x * 7.4;
            desiredVz = toPlayer.z * 7.4;
          } else if (dist < 4.4) {
            toPlayer.normalize();
            // Circle-strafe / backpedal retreat gait
            desiredVx = -toPlayer.x * 3.8 - toPlayer.z * 3.4;
            desiredVz = -toPlayer.z * 3.8 + toPlayer.x * 3.4;
          } else {
            // Combat strafe orbiting the player
            const nx = toPlayer.x / Math.max(0.1, dist);
            const nz = toPlayer.z / Math.max(0.1, dist);
            const orbitDir = actor.config.gridIndex % 2 === 0 ? 1 : -1;
            desiredVx = -nz * 3.8 * orbitDir;
            desiredVz = nx * 3.8 * orbitDir;
          }
        }
        actor.vel.x = THREE.MathUtils.damp(actor.vel.x, desiredVx, actor.pos.y > 0.1 ? 2.5 : 7.5, dt);
        actor.vel.z = THREE.MathUtils.damp(actor.vel.z, desiredVz, actor.pos.y > 0.1 ? 2.5 : 7.5, dt);
        actor.vel.y -= 34 * dt;
        actor.pos.addScaledVector(actor.vel, dt);
        if (actor.pos.y < 0) {
          actor.pos.y = 0;
          actor.vel.y = 0;
        }
        const vr = Math.hypot(actor.pos.x, actor.pos.z);
        if (vr > 28.5) {
          actor.pos.x *= 28.5 / vr;
          actor.pos.z *= 28.5 / vr;
        }

        // Occasional acrobatic villain evade jump/flip
        actor.aiJumpCooldown -= dt;
        if (actor.aiJumpCooldown <= 0 && actor.pos.y <= 0.08 && actor.animState.hitStaggerTimer <= 0 && dist < 11) {
          actor.aiJumpCooldown = 5.5 + Math.random() * 4.5;
          triggerFighterFlip(actor.animState, actor.pos, actor.vel, actor.facingYaw, -desiredVx, -desiredVz);
        }

        actor.cooldown -= dt;
        if (actor.cooldown <= 0 && actor.animState.hitStaggerTimer <= 0) {
          actor.cooldown = 1.9 + Math.random() * 1.4;
          actor.attackAnim = 0.42;
          actor.attackMaxAnim = 0.42;
          actor.attackKind = 'special';
          triggerFighterAttack(actor.animState, 'special', actor.pos, player.pos, 0.42);
          const origin = actor.pos.clone().add(this.env.arenaCenter);
          origin.y += 1.55;
          const dir = player.pos.clone().sub(actor.pos).normalize();
          const mesh = new THREE.Mesh(
            new THREE.SphereGeometry(0.42, 10, 10),
            new THREE.MeshBasicMaterial({ color: actor.config.powerColor }),
          );
          mesh.position.copy(origin);
          this.scene.add(mesh);
          this.projectiles.push({
            mesh,
            ownerId: actor.config.id,
            isMissile: false,
            isArena: true,
            targetId: player.config.id,
            pos: origin,
            vel: dir.multiplyScalar(28),
            life: 2.2,
            damage: 11,
          });
        }
      }

      // Compute Hand IK & Look-At target in arena-local space
      const lookTarget = actor.isPlayer ? closestVillain : player;
      if (lookTarget) {
        this.arenaIkTargetScratch.set(lookTarget.pos.x, lookTarget.pos.y + 1.38, lookTarget.pos.z);
      }

      // Full 17-feature AAA procedural fighting animation step!
      stepFighterAnim(actor.rig, actor.animState, {
        pos: actor.pos,
        vel: actor.vel,
        facingYaw: actor.facingYaw,
        attackAnim: actor.attackAnim,
        attackMaxAnim: actor.attackMaxAnim,
        attackKind: actor.attackKind,
        hitFlash: actor.hitFlash,
        actorId: actor.config.id,
        time: this.simTime,
        dt,
        lookTargetPos: lookTarget ? lookTarget.pos : null,
        handIkTargetPos: lookTarget && actor.attackAnim > 0 ? this.arenaIkTargetScratch : null,
        hasCloak: Boolean(actor.rig.cloak),
        isPlayer: actor.isPlayer,
        onJumpLaunch: () => {
          if (actor.isPlayer) this.audio.playCollision(0.22);
          const jp = actor.pos.clone().add(this.env.arenaCenter);
          jp.y += 0.15;
          this.spawnSparks(jp, 6, '#e2e8f0');
        },
        onLand: (impactSpeed) => {
          const lp = actor.pos.clone().add(this.env.arenaCenter);
          lp.y += 0.15;
          this.spawnSparks(lp, impactSpeed > 11 ? 12 : 6, '#cbd5e1');
          if (actor.isPlayer && impactSpeed > 10) {
            this.cameraShake = Math.max(this.cameraShake, Math.min(0.28, impactSpeed * 0.015));
            this.audio.playCollision(0.28);
          }
        },
      });
      actor.rig.auraRing.scale.setScalar(1 + Math.sin(this.simTime * 5) * 0.08);
    }

    // Update signature power beams, lightning bolts, saber slash waves & Cap's boomerang shield
    for (let i = this.arenaFx.length - 1; i >= 0; i--) {
      const fx = this.arenaFx[i];
      fx.life -= dt;
      const t = Math.max(0, Math.min(1, 1 - fx.life / fx.maxLife));
      fx.update(t, dt);
      if (fx.life <= 0) {
        this.scene.remove(fx.object);
        this.arenaFx.splice(i, 1);
      }
    }

    // Update Arena Projectiles
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      p.life -= dt;
      p.pos.addScaledVector(p.vel, dt);
      p.mesh.position.copy(p.pos);

      let hit = false;
      for (const actor of this.arenaActors) {
        if (actor.defeated || actor.config.id === p.ownerId) continue;
        const awPos = _vecA.copy(actor.pos).add(this.env.arenaCenter);
        awPos.y += 1.4;
        if (awPos.distanceTo(p.pos) < 1.9) {
          hit = true;
          actor.hp = Math.max(0, actor.hp - p.damage);
          actor.hitFlash = 0.24;
          const hitDir = _vecB.copy(p.vel).normalize();
          hitDir.y = 0;
          if (hitDir.lengthSq() > 0.01) hitDir.normalize();
          applyFighterImpulse(actor.animState, hitDir, actor.facingYaw, 0.9, 'torso');
          actor.vel.x += hitDir.x * 4.5;
          actor.vel.z += hitDir.z * 4.5;
          this.spawnBlast(p.pos, actor.isPlayer ? '#ef4444' : '#38bdf8', 3.4);
          this.spawnSparks(p.pos, 10, actor.isPlayer ? '#ff4444' : '#facc15');
          if (actor.isPlayer) {
            this.runDamageTaken = true;
            this.damageFlash = 0.65;
            this.cameraShake = 0.35;
          } else {
            this.hitMarkerTimer = 0.25;
            this.arenaCombo += 1;
            if (this.arenaCombo > this.runArenaComboPeak) this.runArenaComboPeak = this.arenaCombo;
            if (this.arenaCombo > this.trophyState.stats.bestArenaCombo) {
              this.trophyState.stats.bestArenaCombo = this.arenaCombo;
            }
            if (actor.hp <= 0) {
              actor.defeated = true;
              triggerFighterRagdollKO(actor.animState, hitDir, actor.vel, actor.facingYaw);
              this.audio.playExplosion();
              this.arenaWaveMsg = `${actor.config.name} defeated!`;
            }
          }
          break;
        }
      }
      if (hit || p.life <= 0) {
        this.scene.remove(p.mesh);
        this.projectiles.splice(i, 1);
      }
    }

    this.stepEffects(dt);

    if (aliveVillains === 0) {
      this.unlockNextLevel(this.levelIndex);
      this.finalizeLevelTrophies(1);
      this.phase = 'finished';
      this.audio.playBiomeChime();
      this.pushRadio('g_one', 'All villains defeated! Next chapter permanently unlocked!');
    } else if (player.hp <= 0) {
      if (!player.animState.ragdollKO) {
        triggerFighterRagdollKO(player.animState, _vecB.set(0, 0, 1), player.vel, player.facingYaw);
      }
      this.phase = 'failed';
      this.failReason = 'Defeated in the Face-to-Face Superpower Showdown!';
    }

    // Dynamic 3rd-person arena camera framing player + nearest active villain!
    const pWorld = _vecC.copy(player.pos).add(this.env.arenaCenter);
    _camDesired.set(pWorld.x, pWorld.y + 7.2, pWorld.z + 15.5);
    this.camera.position.lerp(_camDesired, 1 - Math.exp(-5.5 * dt));
    this.camera.position.x += (Math.random() - 0.5) * this.cameraShake * 0.32;
    this.camera.position.y += (Math.random() - 0.5) * this.cameraShake * 0.32;
    this.camera.lookAt(pWorld.x, pWorld.y + 1.9, pWorld.z - 2.2);
  }

  private stepEffects(dt: number) {
    for (let i = this.blasts.length - 1; i >= 0; i--) {
      const b = this.blasts[i];
      b.life -= dt;
      const t = 1 - b.life / b.maxLife;
      b.mesh.scale.setScalar(0.5 + t * b.grow);
      (b.mesh.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 1 - t);
      if (b.life <= 0) {
        this.scene.remove(b.mesh);
        this.blasts.splice(i, 1);
      }
    }
    for (let i = this.sparks.length - 1; i >= 0; i--) {
      const sp = this.sparks[i];
      sp.life -= dt;
      sp.vel.y -= 28 * dt;
      sp.mesh.position.addScaledVector(sp.vel, dt);
      if (sp.life <= 0) {
        this.scene.remove(sp.mesh);
        this.sparks.splice(i, 1);
      }
    }
  }

  private stepStory(dt: number) {
    this.simTime += dt;
    this.storyLineElapsed += dt;
    // Story scenes are pure photorealistic movie stills (3D talking rigs removed).
    if (!this.storyActorARig || !this.storyActorBRig) return;
    const lvl = LEVELS[this.levelIndex];
    const line = lvl.dialogue[this.storyLineIndex] ?? lvl.dialogue[0];
    if (!line) return;

    const aSpeaking = line.speaker === lvl.storyActorA;
    animateHumanSkeleton(this.storyActorARig, aSpeaking ? 'talk' : 'listen', this.simTime, {
      seed: 0.4,
      lookYaw: 0.28,
      emotion: aSpeaking ? line.emotion : 'determined',
    });
    animateHumanSkeleton(this.storyActorBRig, !aSpeaking ? 'talk' : 'listen', this.simTime, {
      seed: 2.3,
      lookYaw: -0.28,
      emotion: !aSpeaking ? line.emotion : 'determined',
    });

    // Drift atmospheric dust/rain/ember motes slowly across backlit stage
    if (this.storyMotes && this.storyMotesBase) {
      const posAttr = this.storyMotes.geometry.attributes.position as THREE.BufferAttribute;
      const arr = posAttr.array as Float32Array;
      for (let i = 0; i < arr.length; i += 3) {
        arr[i] = this.storyMotesBase[i] + Math.sin(this.simTime * 0.35 + i) * 0.4;
        arr[i + 1] = ((this.storyMotesBase[i + 1] + this.simTime * 0.14 + i * 0.01) % 4.4) + 0.15;
        arr[i + 2] = this.storyMotesBase[i + 2] + Math.cos(this.simTime * 0.28 + i) * 0.25;
      }
      posAttr.needsUpdate = true;
    }

    // Animate Act 1 storm rain streaks, tsunami wall surge, searchlights & emergency beacons!
    if (this.storyTsunamiMat) {
      this.storyTsunamiMat.uniforms.uTime.value = this.simTime;
    }
    if (this.storyRainMesh && this.storyRainBase) {
      const rAttr = this.storyRainMesh.geometry.attributes.position as THREE.BufferAttribute;
      const rArr = rAttr.array as Float32Array;
      for (let i = 0; i < rArr.length; i += 6) {
        const dropY = ((this.storyRainBase[i + 1] - this.simTime * 11.5) % 8.5 + 8.5) % 8.5;
        rArr[i + 1] = dropY;
        rArr[i + 4] = dropY - 0.65;
      }
      rAttr.needsUpdate = true;
    }
    this.storySearchlights.forEach((cone, idx) => {
      cone.rotation.z = (idx === 0 ? -0.35 : 0.35) + Math.sin(this.simTime * 0.65 + idx * 2.1) * 0.22;
    });
    this.storyBeacons.forEach((pt, idx) => {
      pt.intensity = 2.6 + Math.pow(Math.max(0, Math.sin(this.simTime * 4.2 + idx * Math.PI)), 2) * 3.8;
    });

    // Dynamic 3-point key/fill/rim portrait shift toward the active speaker!
    const targetFillX = aSpeaking ? -1.1 : 1.1;
    this.storyLightFill.position.x = THREE.MathUtils.damp(this.storyLightFill.position.x, targetFillX, 4.0, dt);
    this.storyLightKey.position.x = THREE.MathUtils.damp(this.storyLightKey.position.x, aSpeaking ? -2.2 : 2.2, 3.0, dt);
    this.storyLightRim.position.x = THREE.MathUtils.damp(this.storyLightRim.position.x, aSpeaking ? 3.5 : -3.5, 3.0, dt);

    // Smooth establishing dolly-in + handheld cinema breathing + shot-reverse-shot framing
    const dolly = Math.min(1, this.storyLineElapsed / 4.5);
    const breatheX = Math.sin(this.simTime * 0.65) * 0.04;
    const breatheY = Math.cos(this.simTime * 0.5) * 0.022;
    const origin = this.storyGroup.position;
    let targetFov = 39;

    if (line.shot === 'speaker_a' || line.shot === 'closeup_a') {
      _camDesired.set(origin.x + 0.58 + breatheX, origin.y + 1.62 + breatheY, origin.z + 2.28 - dolly * 0.36);
      _lookTarget.set(origin.x - 0.96, origin.y + 1.54, origin.z + 0.24);
      targetFov = 34;
    } else if (line.shot === 'speaker_b' || line.shot === 'closeup_b') {
      _camDesired.set(origin.x - 0.58 + breatheX, origin.y + 1.62 + breatheY, origin.z + 2.28 - dolly * 0.36);
      _lookTarget.set(origin.x + 0.96, origin.y + 1.54, origin.z + 0.24);
      targetFov = 34;
    } else {
      // Dramatic low establishing push-in showcasing heroes, SVJ cars & Act backdrop (tsunami/towers/ice/desert/space)
      _camDesired.set(
        origin.x + Math.sin(this.simTime * 0.22) * 0.45 + breatheX,
        origin.y + 1.56 - dolly * 0.06 + breatheY,
        origin.z + 4.45 - dolly * 0.62,
      );
      _lookTarget.set(origin.x, origin.y + 1.48, origin.z - 0.35);
      targetFov = 42 - dolly * 2.5;
    }

    this.camera.position.lerp(_camDesired, 1 - Math.exp(-3.8 * dt));
    this.camera.lookAt(_lookTarget);
    this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 4.0, dt);
    this.camera.updateProjectionMatrix();

    const activeBiome = BIOMES.find((b) => b.id === lvl.biomeStart) ?? BIOMES[0];
    (this.scene.background as THREE.Color).set(lvl.id === 1 ? '#0c1626' : activeBiome.skyColor);
    this.fog.color.set(lvl.id === 1 ? '#122238' : activeBiome.fogColor);
    this.fog.density = lvl.id === 1 ? 0.018 : Math.max(0.0012, activeBiome.fogDensity * 1.15);
    this.env.update(this.simTime, activeBiome.id, lvl.mode === 'water', origin);
  }

  private stepSimulation(dt: number) {
    if (this.phase === 'story') {
      this.stepStory(dt);
      return;
    }
    if (this.phase === 'arena') {
      this.stepArena(dt);
      return;
    }

    this.simTime += dt;
    if (this.radioTimer > 0) {
      this.radioTimer -= dt;
      if (this.radioTimer <= 0) this.radio = null;
    }
    if (this.trophyToastTimer > 0) {
      this.trophyToastTimer -= dt;
      if (this.trophyToastTimer <= 0) this.trophyToast = null;
    }
    this.hitMarkerTimer = Math.max(0, this.hitMarkerTimer - dt);
    this.damageFlash = Math.max(0, this.damageFlash - dt * 2.2);
    this.cameraShake = Math.max(0, this.cameraShake - dt * 1.8);

    const lvl = LEVELS[this.levelIndex];
    const player = this.getPlayer();

    // Animated 3.2-Second 3D Transformation Cutscene (Fly or Water Hydro-Boat!)
    if (this.phase === 'transforming' && player) {
      this.transformProgress += dt / 3.2;
      if (this.transformTarget === 'fly') {
        this.flyBlend = Math.min(1, this.transformProgress);
        this.waterBlend = 0;
        player.altitude = this.flyBlend * 18;
      } else {
        this.waterBlend = Math.min(1, this.transformProgress);
        this.flyBlend = 0;
      }
      for (const r of this.racers) {
        r.rig.applyTransform(this.flyBlend, this.waterBlend, this.simTime);
        this.syncRacerTransform(r, dt);
      }
      // Dramatic rotating cutscene hero camera watching SVJ Roadster transform!
      const angle = this.transformProgress * Math.PI * 1.65;
      _camDesired.set(
        player.worldPos.x + Math.sin(angle) * 7.2,
        player.worldPos.y + 2.6 + this.flyBlend * 1.2,
        player.worldPos.z + Math.cos(angle) * 7.2,
      );
      this.camera.position.lerp(_camDesired, 1 - Math.exp(-8 * dt));
      this.camera.lookAt(player.worldPos.x, player.worldPos.y + 1.0, player.worldPos.z);

      const tSample = this.track.sampleAt(player.s, _vecA, _vecB, _vecC);
      this.lastWaterSurfaceY = tSample.position.y + BOAT_WATER_DEPTH_M;
      this.isBoatRenderActive = this.transformTarget === 'water';
      this.env.update(this.simTime, tSample.biome.id, this.transformTarget === 'water', player.worldPos, {
        hasFlood: lvl.hasFlood,
        trackY: tSample.position.y,
        sunDir: this.skyDomeMat.uniforms.uSunDir.value as THREE.Vector3,
        sunColor: this.skyDomeMat.uniforms.uSunColor.value as THREE.Color,
        skyColor: this.skyDomeMat.uniforms.uMidColor.value as THREE.Color,
        horizonColor: this.skyDomeMat.uniforms.uHorizonColor.value as THREE.Color,
        fogDensity: this.fog.density,
        boatFwdX: tSample.tangent.x,
        boatFwdZ: tSample.tangent.z,
        boatSpeed: Math.abs(player.speed),
        reflectionTexture: this.graphicsQuality === 'ultra' ? this.reflectionRT?.texture ?? null : null,
      });

      if (this.transformProgress >= 1) {
        this.phase = 'racing';
        this.vehicleMode = this.transformTarget === 'fly' ? 'fly' : 'water';
        this.transformTarget = null;
        this.audio.playBiomeChime();
      }
      return;
    }

    if (this.phase === 'racing') {
      this.raceElapsedSec += dt;
      this.levelElapsedSec += dt;
    }

    // Advance Tsunami Flood Wall in flood-escape levels!
    if (this.phase === 'racing' && lvl.hasFlood && player) {
      const floodSpeed = (this.vehicleMode === 'water' ? 35 : 32) + (lvl.floodSpeedBonus ?? 0) + lvl.difficulty * 1.1;
      this.floodS = ((this.floodS + floodSpeed * dt) % this.track.totalLength + this.track.totalLength) % this.track.totalLength;
      const fSample = this.track.sampleAt(this.floodS);
      this.tsunamiMesh.visible = true;
      this.tsunamiMesh.position.copy(fSample.position);
      this.tsunamiMesh.position.y += 22;
      this.tsunamiMesh.lookAt(fSample.position.clone().add(fSample.tangent));
      this.tsunamiMat.uniforms.uTime.value = this.simTime;
      (this.tsunamiMat.uniforms.uSunDir.value as THREE.Vector3).copy(this.skyDomeMat.uniforms.uSunDir.value as THREE.Vector3);
      (this.tsunamiMat.uniforms.uSunColor.value as THREE.Color).copy(this.skyDomeMat.uniforms.uSunColor.value as THREE.Color);

      // Signed gap along spline behind player
      let diff = player.s - this.floodS;
      if (diff < -this.track.totalLength / 2) diff += this.track.totalLength;
      if (diff > this.track.totalLength / 2) diff -= this.track.totalLength;
      if (diff < -4 && this.levelElapsedSec > 8) {
        this.phase = 'failed';
        this.failReason = 'Swallowed by the 45-Meter Tsunami Flood Wave!';
        this.audio.playCollision(1);
      }
    } else {
      this.tsunamiMesh.visible = false;
    }

    // Update each SVJ Roadster racer (100% spline-locked, ZERO fly-away bugs!)
    for (const r of this.racers) {
      r.gunCooldown = Math.max(0, r.gunCooldown - dt);
      r.hitStaggerTimer = Math.max(0, r.hitStaggerTimer - dt);

      if (r.missiles < r.maxMissiles) {
        r.missileReloadTimer += dt;
        if (r.missileReloadTimer >= 6.5) {
          r.missileReloadTimer = 0;
          r.missiles += 1;
        }
      }

      if (r.powerActive) {
        r.powerTimer -= dt;
        if (r.powerTimer <= 0) r.powerActive = false;
      } else {
        r.powerCharge = Math.min(100, r.powerCharge + dt * (r.isPlayer ? 9.0 : 5.0));
      }

      const sample = this.track.sampleAt(r.s, _vecA, _vecB, _vecC);
      const isIce = sample.biome.id === 'iceberg';

      let throttle = 0;
      let brake = 0;
      let steerInput = 0;
      let drifting = false;
      let climbInput = 0;

      if ((this.phase === 'racing' || this.phase === 'training') && !r.finished) {
        if (r.isPlayer) {
          const w = this.touchState.accel;
          const s = this.touchState.brake;
          const a = this.touchState.left;
          const d = this.touchState.right;
          drifting = this.touchState.drift;
          // Smooth hydraulic pedal curve matching physical Accelerator/Brake pedal travel
          this.playerThrottleSmooth = THREE.MathUtils.damp(this.playerThrottleSmooth, w ? 1 : 0, w ? 12 : 9, dt);
          this.playerBrakeSmooth = THREE.MathUtils.damp(this.playerBrakeSmooth, s ? 1 : 0, s ? 15 : 11, dt);
          throttle = this.playerThrottleSmooth < 0.02 ? 0 : this.playerThrottleSmooth;
          brake = this.playerBrakeSmooth < 0.02 ? 0 : this.playerBrakeSmooth;
          const digitalSteer = (d ? 1 : 0) - (a ? 1 : 0);
          steerInput = digitalSteer !== 0 ? digitalSteer : Math.abs(this.touchSteerAnalog) > 0.01 ? this.touchSteerAnalog : 0;
          if (this.vehicleMode === 'fly') {
            climbInput = (this.touchState.climb ? 1 : 0) - (this.touchState.dive ? 1 : 0);
          }
          if (this.touchState.fire) {
            if (this.phase === 'training') this.trainingDoneMap.gun = true;
            this.fireGuns(r);
          }
          if (this.phase === 'training') {
            if (w) {
              this.trainingAccelTimer += dt;
              if (this.trainingAccelTimer > 0.65) this.trainingDoneMap.accel = true;
            }
            if (Math.abs(steerInput) > 0.2) {
              this.trainingSteerTimer += dt;
              if (this.trainingSteerTimer > 0.45) this.trainingDoneMap.steer = true;
            }
            if (s || drifting) this.trainingDoneMap.brake = true;
          }
        } else {
          r.aiLaneTimer -= dt;
          if (r.aiLaneTimer <= 0) {
            r.aiLaneTimer = 1.6 + Math.random() * 2.1;
            r.aiTargetLateral = (Math.random() - 0.5) * (GUARD_HALF_WIDTH * 1.4);
            r.aiTargetAlt = 14 + Math.random() * 24;
          }
          const distGap = player ? r.totalDistance - player.totalDistance : 0;
          let paceMult = r.aiSkill * (0.9 + lvl.aiAggression * 0.14) + (lvl.difficulty - 1) * 0.015;
          if (distGap > 180) paceMult *= 0.85;
          else if (distGap < -140) paceMult *= 1.16;

          throttle = r.speed < r.config.baseTopSpeed * paceMult ? 1 : 0.45;
          if (Math.abs(sample.curvature) > 0.55 && r.speed > 46 && this.vehicleMode !== 'fly') brake = 0.35;
          steerInput = THREE.MathUtils.clamp((r.aiTargetLateral - r.lateral) * 0.28, -0.85, 0.85);
          if (this.vehicleMode === 'fly') {
            climbInput = THREE.MathUtils.clamp((r.aiTargetAlt - r.altitude) * 0.15, -1, 1);
          }

          if (player && Math.abs(player.totalDistance - r.totalDistance) < 175) {
            r.aiFireCooldown -= dt;
            if (r.aiFireCooldown <= 0 && (r.isVillain || lvl.hasVillains || Math.random() > 0.5)) {
              r.aiFireCooldown = ((r.isVillain ? 1.5 : 3.2) + Math.random() * 2.2) / Math.max(0.75, lvl.aiAggression);
              this.fireGuns(r);
            }
            r.aiMissileCooldown -= dt;
            if (r.aiMissileCooldown <= 0 && r.missiles > 0) {
              r.aiMissileCooldown = ((r.isVillain ? 5.8 : 9.0) + Math.random() * 5.0) / Math.max(0.75, lvl.aiAggression);
              this.fireMissile(r);
            }
          }
          r.aiPowerCooldown -= dt;
          if (r.aiPowerCooldown <= 0 && r.powerCharge >= 80) {
            r.aiPowerCooldown = 11 + Math.random() * 7;
            this.activatePower(r);
          }
        }
      }

      const powerBoostMult = r.powerActive ? (r.config.id === 'spiderman' ? 1.38 : 1.32) : 1.0;
      const damageMult = r.hitStaggerTimer > 0 ? 0.68 : 1.0;
      const topSpeed = r.config.baseTopSpeed * powerBoostMult * damageMult;

      if (throttle > 0) r.speed += r.config.accel * throttle * (r.powerActive ? 1.55 : 1.0) * dt;
      else if (brake > 0) r.speed -= (r.speed > 1.5 ? 42 : 16) * brake * dt;
      else r.speed *= Math.exp(-0.55 * dt);
      if (drifting && Math.abs(r.speed) > 12 && this.vehicleMode === 'drive') r.speed *= Math.exp(-0.42 * dt);
      r.speed = THREE.MathUtils.clamp(r.speed, -16, Math.max(topSpeed, 88));

      const baseGrip = r.powerActive && r.config.id === 'spiderman' ? 14.0 : this.vehicleMode === 'water' ? 6.2 : isIce ? 4.4 : drifting ? 5.8 : 9.5;
      const grip = baseGrip * Math.max(0.65, lvl.roadGrip);
      r.steerAngle = THREE.MathUtils.damp(r.steerAngle, steerInput * 0.4, 11, dt);
      const speedFactor = THREE.MathUtils.clamp(Math.abs(r.speed) / 24, 0.25, 1.35);
      const lateralDrive = steerInput * r.config.handling * (this.vehicleMode === 'fly' ? 22 : 17) * speedFactor * (r.speed >= -0.5 ? 1 : -1);
      const wallCrawlHold = r.powerActive && r.config.id === 'spiderman' ? 0.12 : 1.0;
      const centrifugal = this.vehicleMode === 'fly' ? 0 : -sample.curvature * (r.speed * r.speed) * 0.0018 * wallCrawlHold;

      r.lateralVel = THREE.MathUtils.damp(r.lateralVel, lateralDrive + centrifugal, grip, dt);
      r.lateral += r.lateralVel * dt;

      // Altitude physics for Flying Level 2!
      if (this.vehicleMode === 'fly') {
        r.altVel = THREE.MathUtils.damp(r.altVel, climbInput * 18, 6, dt);
        r.altitude = THREE.MathUtils.clamp(r.altitude + r.altVel * dt, 4, 62);
      } else {
        r.altitude = THREE.MathUtils.damp(r.altitude, 0, 8, dt);
      }

      const maxLat = this.vehicleMode === 'fly' ? 28 : GUARD_HALF_WIDTH - 1.35;
      if (r.lateral > maxLat || r.lateral < -maxLat) {
        const hitRight = r.lateral > maxLat;
        const impactVel = Math.abs(r.lateralVel);
        r.lateral = hitRight ? maxLat : -maxLat;
        r.lateralVel = (hitRight ? -1 : 1) * Math.max(8, impactVel * 0.62);
        r.speed *= 0.85;
        if (Math.abs(r.speed) > 22 || impactVel > 10) {
          r.hull = Math.max(8, r.hull - 3);
          r.hitStaggerTimer = Math.max(r.hitStaggerTimer, 0.22);
          if (r.isPlayer) {
            this.runDamageTaken = true;
            this.spawnSparks(r.worldPos, 10, '#facc15');
            this.audio.playCollision(0.65);
            this.cameraShake = Math.max(this.cameraShake, 0.28);
            this.damageFlash = Math.max(this.damageFlash, 0.25);
          }
        }
      }

      const ds = r.speed * dt;
      r.s = ((r.s + ds) % this.track.totalLength + this.track.totalLength) % this.track.totalLength;
      if (this.phase === 'racing') r.totalDistance = Math.max(0, r.totalDistance + ds);

      const newBiome = this.track.sampleAt(r.s).biome;
      if (r.isPlayer && this.phase === 'racing' && newBiome.id !== r.lastBiomeId) {
        r.lastBiomeId = newBiome.id;
        this.pushRadio(newBiome.radioSpeaker, newBiome.radioLine);
        this.audio.playBiomeChime();
      }

      // Live racing milestone telemetry (air time, peak altitude, peak speed, drift time)
      if (r.isPlayer && this.phase === 'racing') {
        const speedKmhNow = Math.abs(r.speed) * 3.15;
        if (speedKmhNow > this.runPeakSpeedKmh) this.runPeakSpeedKmh = speedKmhNow;
        if (speedKmhNow > this.trophyState.stats.bestSpeedKmh) this.trophyState.stats.bestSpeedKmh = speedKmhNow;
        if (r.altitude > this.runPeakAltitudeM) this.runPeakAltitudeM = r.altitude;
        if (r.altitude > this.trophyState.stats.bestAltitudeM) this.trophyState.stats.bestAltitudeM = r.altitude;
        if (drifting && Math.abs(r.speed) > 15 && this.vehicleMode === 'drive') {
          this.trophyState.stats.totalDriftSec += dt;
        }
        if (r.altitude > 1.2) {
          this.runAirStreakSec += dt;
          this.trophyState.stats.totalAirTimeSec += dt;
          if (this.runAirStreakSec > this.runPeakAirTimeSec) this.runPeakAirTimeSec = this.runAirStreakSec;
          if (this.runAirStreakSec > this.trophyState.stats.bestAirTimeSec) {
            this.trophyState.stats.bestAirTimeSec = this.runAirStreakSec;
          }
        } else {
          this.runAirStreakSec = 0;
        }
        this.trophyFlushTimer += dt;
        if (this.trophyFlushTimer >= 2.0) {
          this.trophyFlushTimer = 0;
          this.checkAndPersistTrophies(true);
        }
      }

      // Level Goal Check
      if (this.phase === 'racing' && r.isPlayer && r.totalDistance >= lvl.targetDistanceM) {
        r.finished = true;
        r.finishTimeSec = this.levelElapsedSec;
        const finishPos = this.racers.filter((other) => other.totalDistance > r.totalDistance).length + 1;
        this.unlockNextLevel(this.levelIndex);
        this.finalizeLevelTrophies(finishPos);
        this.phase = 'finished';
        this.audio.playBiomeChime();
        this.pushRadio(r.config.id, `${lvl.title} Complete! Next chapter permanently unlocked.`);
      }

      const targetYaw = THREE.MathUtils.clamp(
        steerInput * (drifting ? -0.32 : -0.14) - r.lateralVel * 0.012 + (r.hitStaggerTimer > 0 ? Math.sin(this.simTime * 22) * 0.14 : 0),
        -0.46,
        0.46,
      );
      r.yawOffset = THREE.MathUtils.damp(r.yawOffset, targetYaw, 9, dt);
      r.pitch = THREE.MathUtils.damp(
        r.pitch,
        this.vehicleMode === 'fly' ? climbInput * -0.18 : THREE.MathUtils.clamp((throttle * -0.025) + (brake * 0.045), -0.06, 0.06),
        10,
        dt,
      );
      r.roll = THREE.MathUtils.damp(
        r.roll,
        THREE.MathUtils.clamp(steerInput * (this.vehicleMode === 'fly' ? 0.32 : 0.06) * speedFactor, -0.4, 0.4),
        10,
        dt,
      );
      r.wheelSpin = (r.wheelSpin - (r.speed * dt) / WHEEL_RADIUS) % (Math.PI * 2);
      r.rig.brakeLights.emissiveIntensity = brake > 0 || drifting ? 4.2 : 1.6;
      r.rig.applyTransform(this.flyBlend, this.waterBlend, this.simTime);

      // Progressive structural car damage: scorches, cracked windshield, bent hood/wing, smoke & fire
      r.rig.applyDamage(r.hull, this.simTime);

      this.syncRacerTransform(r, dt);

      // Solid Building Collision Deflection (skyscrapers, houses, windmills, ancient pillars)
      const carRadius = 2.2;
      for (const c of this.env.buildingColliders) {
        if (r.worldPos.y < c.yMin - 1.2 || r.worldPos.y > c.yMax + 1.5) continue;
        const dx = r.worldPos.x - c.x;
        const dz = r.worldPos.z - c.z;
        const minDist = c.radius + carRadius;
        const distSq = dx * dx + dz * dz;
        if (distSq < minDist * minDist && distSq > 0.0001) {
          const dist = Math.sqrt(distSq);
          const nx = dx / dist;
          const nz = dz / dist;
          const pen = minDist - dist;

          // Project horizontal push normal onto the spline right vector to deflect cleanly along track frame
          const rightSample = this.track.sampleAt(r.s, _vecA, _vecB, _vecC);
          const dotRight = nx * rightSample.right.x + nz * rightSample.right.z;
          const deflectDir = Math.abs(dotRight) > 0.12 ? Math.sign(dotRight) : (r.lateral > 0 ? -1 : 1);
          const pushLat = Math.max(pen + 0.65, 1.2);
          r.lateral = THREE.MathUtils.clamp(r.lateral + deflectDir * pushLat, -29, 29);
          r.lateralVel = deflectDir * Math.max(14, Math.abs(r.lateralVel) * 0.85 + 6);
          r.speed *= 0.68;
          r.hull = Math.max(8, r.hull - 9);
          r.hitStaggerTimer = 0.55;
          r.yawOffset += deflectDir * 0.24;
          r.rig.applyDamage(r.hull, this.simTime);

          const impactPt = _vecA.set(c.x + nx * c.radius, r.worldPos.y + 0.9, c.z + nz * c.radius);
          this.spawnSparks(impactPt, 18, '#ffbb33');
          this.spawnBlast(impactPt, '#ff6622', 3.1);
          if (r.isPlayer) {
            this.runDamageTaken = true;
            this.audio.playCollision(0.95);
            this.cameraShake = Math.max(this.cameraShake, 0.52);
            this.damageFlash = Math.max(this.damageFlash, 0.65);
          }
          this.syncRacerTransform(r, dt);
          break;
        }
      }
    }

    // Real Physics Car-to-Car Collisions WITH Sparks, Crunch Sound, Damage & Camera Shake!
    for (let i = 0; i < this.racers.length; i++) {
      for (let j = i + 1; j < this.racers.length; j++) {
        const a = this.racers[i];
        const b = this.racers[j];
        if (Math.abs(a.altitude - b.altitude) > 3.5) continue;
        const dS = Math.abs(a.s - b.s);
        const wrappedDs = Math.min(dS, this.track.totalLength - dS);
        const dLat = b.lateral - a.lateral;
        if (wrappedDs < 4.8 && Math.abs(dLat) < 2.55) {
          const push = (2.55 - Math.abs(dLat)) * 0.58;
          const sign = dLat >= 0 ? 1 : -1;
          a.lateral -= sign * push;
          b.lateral += sign * push;
          a.lateralVel -= sign * 15;
          b.lateralVel += sign * 15;
          a.speed *= 0.93;
          b.speed *= 0.93;
          a.hull = Math.max(10, a.hull - 4);
          b.hull = Math.max(10, b.hull - 4);
          a.hitStaggerTimer = 0.32;
          b.hitStaggerTimer = 0.32;

          const mid = _vecA.copy(a.worldPos).lerp(b.worldPos, 0.5);
          mid.y += 0.9;
          this.spawnSparks(mid, 14, '#ffbb33');
          this.spawnBlast(mid, '#ff7722', 2.4);
          if (a.isPlayer || b.isPlayer) {
            this.runDamageTaken = true;
            this.cameraShake = 0.42;
            this.damageFlash = 0.48;
            this.audio.playCollision(0.9);
          }
        }
      }
    }

    // Spider-Man 3D Twin Web-Sling Cables!
    const spidey = this.racers.find((r) => r.config.id === 'spiderman');
    if (spidey && spidey.powerActive) {
      const forwardAnchor = this.track.sampleAt(spidey.s + 60);
      for (let i = 0; i < 2; i++) {
        const side = i === 0 ? -1 : 1;
        const start = spidey.worldPos.clone();
        start.y += 1.15;
        const end = forwardAnchor.position.clone().addScaledVector(forwardAnchor.right, side * 13);
        end.y += 9.5 + spidey.altitude;
        const posAttr = this.webLines[i].geometry.attributes.position as THREE.BufferAttribute;
        posAttr.setXYZ(0, start.x, start.y, start.z);
        posAttr.setXYZ(1, end.x, end.y, end.z);
        posAttr.needsUpdate = true;
        this.webLines[i].visible = true;
      }
    } else {
      for (const wl of this.webLines) wl.visible = false;
    }

    // Projectiles & Missiles with Burning Explosions!
    let incomingWarning = false;
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      p.life -= dt;
      if (p.isMissile && p.targetId) {
        const tgt = this.racers.find((r) => r.config.id === p.targetId);
        if (tgt) {
          if (tgt.isPlayer) incomingWarning = true;
          const desired = _vecA.subVectors(tgt.worldPos, p.pos);
          desired.y += 0.9;
          if (desired.length() > 0.1) {
            desired.normalize().multiplyScalar(p.vel.length());
            p.vel.lerp(desired, Math.min(1, dt * 6.5));
          }
        }
      }
      p.pos.addScaledVector(p.vel, dt);
      p.mesh.position.copy(p.pos);
      if (p.isMissile) p.mesh.lookAt(p.pos.x + p.vel.x, p.pos.y + p.vel.y, p.pos.z + p.vel.z);

      let hit = false;
      for (const tgt of this.racers) {
        if (tgt.config.id === p.ownerId) continue;
        if (tgt.worldPos.distanceTo(p.pos) < (p.isMissile ? 4.2 : 3.2)) {
          hit = true;
          const dmg = tgt.powerActive && (tgt.config.id === 'cap' || tgt.config.id === 'thor') ? p.damage * 0.25 : p.damage;
          tgt.hull = Math.max(8, tgt.hull - dmg);
          tgt.hitStaggerTimer = p.isMissile ? 1.2 : 0.28;
          tgt.speed *= p.isMissile ? 0.7 : 0.94;
          tgt.lateralVel += (Math.random() > 0.5 ? 1 : -1) * (p.isMissile ? 16 : 5);
          const shooter = this.racers.find((r) => r.config.id === p.ownerId);
          if (shooter) shooter.hitsScored += 1;

          this.spawnSparks(p.pos, p.isMissile ? 22 : 8, p.isMissile ? '#ff8822' : '#38e8ff');
          this.spawnBlast(p.pos, p.isMissile ? '#ff6a18' : '#38e8ff', p.isMissile ? 6.5 : 2.2);
          if (tgt.isPlayer) {
            this.runDamageTaken = true;
            this.damageFlash = p.isMissile ? 0.9 : 0.4;
            this.cameraShake = p.isMissile ? 0.58 : 0.2;
            this.clockBonusBurnSec += p.isMissile ? 0.35 : 0;
          } else if (p.ownerId === this.playerId) {
            this.hitMarkerTimer = 0.28;
            this.trophyState.stats.totalHitsScored += 1;
            this.checkAndPersistTrophies(false);
          }
          if (p.isMissile) this.audio.playExplosion();
          break;
        }
      }
      if (hit || p.life <= 0) {
        this.scene.remove(p.mesh);
        this.projectiles.splice(i, 1);
      }
    }

    if (incomingWarning && this.phase === 'racing') {
      this.lockBeepTimer -= dt;
      if (this.lockBeepTimer <= 0) {
        this.lockBeepTimer = 0.35;
        this.audio.playLockBeep();
      }
    }

    this.stepEffects(dt);

    if (player) {
      const activeBiome = this.track.sampleAt(player.s).biome;
      const todKey: TimeOfDayPreset = activeBiome.id === 'space' ? 'deep_space' : lvl.timeOfDay;
      const pal = TIME_OF_DAY_PALETTES[todKey];
      _targetSky.set(pal.horizon);
      _targetFog.set(activeBiome.id === 'desert' ? activeBiome.fogColor : pal.fog);
      _targetSun.set(pal.sun);
      _targetHemiSky.set(pal.hemiSky);
      _targetHemiGround.set(pal.hemiGround);
      const blend = 1 - Math.exp(-1.6 * dt);
      (this.scene.background as THREE.Color).lerp(_targetSky, blend);
      this.fog.color.lerp(_targetFog, blend);
      this.fog.density = THREE.MathUtils.damp(this.fog.density, Math.max(pal.fogDensity, activeBiome.id === 'desert' ? 0.0021 : 0.00042), 1.5, dt);
      this.sunLight.color.lerp(_targetSun, blend);
      this.sunLight.intensity = THREE.MathUtils.damp(this.sunLight.intensity, pal.sunIntensity, 1.5, dt);
      this.hemiLight.color.lerp(_targetHemiSky, blend);
      this.hemiLight.groundColor.lerp(_targetHemiGround, blend);
      this.hemiLight.intensity = THREE.MathUtils.damp(this.hemiLight.intensity, pal.hemiIntensity, 1.5, dt);

      // Update GTA VI Procedural Sky Dome centered on the player
      this.skyDome.position.copy(player.worldPos);
      this.skyDomeMat.uniforms.uTime.value = this.simTime;
      (this.skyDomeMat.uniforms.uTopColor.value as THREE.Color).lerp(new THREE.Color(pal.top), blend);
      (this.skyDomeMat.uniforms.uMidColor.value as THREE.Color).lerp(new THREE.Color(pal.mid), blend);
      (this.skyDomeMat.uniforms.uHorizonColor.value as THREE.Color).lerp(new THREE.Color(pal.horizon), blend);
      (this.skyDomeMat.uniforms.uSunColor.value as THREE.Color).lerp(new THREE.Color(pal.sun), blend);
      (this.skyDomeMat.uniforms.uSunDir.value as THREE.Vector3).set(pal.sunDir[0], pal.sunDir[1], pal.sunDir[2]).normalize();
      this.skyDomeMat.uniforms.uCloudOpacity.value = THREE.MathUtils.damp(this.skyDomeMat.uniforms.uCloudOpacity.value, pal.clouds, 1.5, dt);
      this.skyDomeMat.uniforms.uStarOpacity.value = THREE.MathUtils.damp(this.skyDomeMat.uniforms.uStarOpacity.value, pal.stars, 1.5, dt);

      // Update realistic twin-pulse xenon high-beam flash envelope (fast attack, smooth phosphor decay)
      if (this.headlightFlashTimer > 0) {
        this.headlightFlashTimer = Math.max(0, this.headlightFlashTimer - dt);
      }
      const flashElapsed = 0.42 - this.headlightFlashTimer;
      let playerFlash = 0;
      if (this.headlightFlashTimer > 0) {
        const pulse1 = Math.exp(-Math.pow((flashElapsed - 0.03) / 0.045, 2));
        const pulse2 = Math.exp(-Math.pow((flashElapsed - 0.21) / 0.068, 2));
        playerFlash = Math.max(pulse1, pulse2);
      }

      // Drive realistic volumetric headlight beams, ground spill, lens flares & ballast flicker on all cars
      for (const rc of this.racers) {
        const boostFlash = rc.isPlayer
          ? Math.max(playerFlash, rc.powerActive ? 0.35 + Math.sin(this.simTime * 10) * 0.08 : 0)
          : (rc.powerActive ? 0.25 : 0);
        rc.rig.setHeadlightState(pal.headlightOpacity, boostFlash, this.simTime, rc.hull);
      }

      // Position real twin automotive SpotLights strictly ahead of the player's front bumper using car orientation
      if (this.headlightSpotLeft && this.headlightSpotRight) {
        const fwd = _vecA.set(0, 0, -1).applyQuaternion(player.rig.root.quaternion);
        const right = _vecB.set(1, 0, 0).applyQuaternion(player.rig.root.quaternion);
        const darknessFactor = THREE.MathUtils.clamp((pal.headlightOpacity - 0.015) / 0.07, 0, 1);
        const intensity = 6 + darknessFactor * 74 + playerFlash * 110;

        this.headlightSpotLeft.position.set(
          player.worldPos.x + fwd.x * 2.68 - right.x * 0.74,
          player.worldPos.y + 0.56,
          player.worldPos.z + fwd.z * 2.68 - right.z * 0.74,
        );
        this.headlightSpotLeft.target.position.set(
          player.worldPos.x + fwd.x * 42 - right.x * 1.15,
          player.worldPos.y - 0.15,
          player.worldPos.z + fwd.z * 42 - right.z * 1.15,
        );
        this.headlightSpotLeft.target.updateMatrixWorld();
        this.headlightSpotLeft.intensity = intensity;

        this.headlightSpotRight.position.set(
          player.worldPos.x + fwd.x * 2.68 + right.x * 0.74,
          player.worldPos.y + 0.56,
          player.worldPos.z + fwd.z * 2.68 + right.z * 0.74,
        );
        this.headlightSpotRight.target.position.set(
          player.worldPos.x + fwd.x * 42 + right.x * 1.15,
          player.worldPos.y - 0.15,
          player.worldPos.z + fwd.z * 42 + right.z * 1.15,
        );
        this.headlightSpotRight.target.updateMatrixWorld();
        this.headlightSpotRight.intensity = intensity;
      }

      this.sunLight.position.set(player.worldPos.x + pal.sunDir[0] * 120, player.worldPos.y + Math.max(40, pal.sunDir[1] * 120), player.worldPos.z + pal.sunDir[2] * 120);
      this.sunLight.target.position.copy(player.worldPos);

      const isWaterActive = this.vehicleMode === 'water' || this.transformTarget === 'water';
      const pSample = this.track.sampleAt(player.s, _vecA, _vecB, _vecC);
      this.lastWaterSurfaceY = pSample.position.y + BOAT_WATER_DEPTH_M;
      this.isBoatRenderActive = isWaterActive;

      this.env.update(this.simTime, activeBiome.id, isWaterActive, player.worldPos, {
        hasFlood: lvl.hasFlood,
        trackY: pSample.position.y,
        sunDir: this.skyDomeMat.uniforms.uSunDir.value as THREE.Vector3,
        sunColor: this.skyDomeMat.uniforms.uSunColor.value as THREE.Color,
        skyColor: this.skyDomeMat.uniforms.uMidColor.value as THREE.Color,
        horizonColor: this.skyDomeMat.uniforms.uHorizonColor.value as THREE.Color,
        fogDensity: this.fog.density,
        boatFwdX: pSample.tangent.x,
        boatFwdZ: pSample.tangent.z,
        boatSpeed: Math.abs(player.speed),
        reflectionTexture: this.graphicsQuality === 'ultra' && isWaterActive ? this.reflectionRT?.texture ?? null : null,
      });

      // Smoothly activate Volumetric Sun Shafts + Cinematic Color Grading in Flood & Boat levels
      const targetGrade = isWaterActive || lvl.hasFlood ? 1.0 : 0.0;
      this.gradeBlend = THREE.MathUtils.damp(this.gradeBlend, targetGrade, 2.2, dt);
      if (this.gradePass) {
        const gu = this.gradePass.uniforms;
        gu.uTime.value = this.simTime;
        gu.uGradeBlend.value = this.gradeBlend;
        gu.uIsBoatMode.value = isWaterActive ? 1.0 : 0.0;
        (gu.uSunColor.value as THREE.Color).copy(this.skyDomeMat.uniforms.uSunColor.value as THREE.Color);

        _sunDirScratch.copy(this.skyDomeMat.uniforms.uSunDir.value as THREE.Vector3).normalize();
        _sunProjVec.copy(this.camera.position).addScaledVector(_sunDirScratch, 600);
        _sunProjVec.project(this.camera);
        const sunInFront = _sunProjVec.z < 1.0;
        gu.uSunScreenPos.value.set(
          sunInFront ? THREE.MathUtils.clamp(_sunProjVec.x * 0.5 + 0.5, -0.3, 1.3) : 0.5,
          sunInFront ? THREE.MathUtils.clamp(_sunProjVec.y * 0.5 + 0.5, -0.2, 1.3) : 1.15,
        );
        const rayVis = sunInFront ? (isWaterActive ? 0.92 : lvl.hasFlood ? 0.78 : 0.25) : 0.12;
        gu.uSunRayIntensity.value = rayVis * Math.max(0.25, this.gradeBlend);
      }

      this.audio.updateEngine(
        Math.abs(player.speed) / player.config.baseTopSpeed,
        this.phase === 'racing' || this.phase === 'training',
        player.powerActive,
      );
      if (this.phase === 'training') {
        this.trainingTargets.forEach((ring, i) => {
          ring.scale.setScalar(1 + Math.sin(this.simTime * 3.5 + i) * 0.08);
          ring.rotation.z += dt * 0.9;
        });
      }
    }

    this.updateCamera(dt, player);
  }

  private syncRacerTransform(r: RacerState, dt: number) {
    const sample = this.track.sampleAt(r.s, _vecA, _vecB, _vecC);
    const bankDrop = -Math.sin(sample.bankAngle) * r.lateral;
    const px = sample.position.x + sample.right.x * r.lateral;
    const pz = sample.position.z + sample.right.z * r.lateral;

    let waveHeight = 0;
    let wavePitch = 0;
    let waveRoll = 0;
    const inWater = this.vehicleMode === 'water' || this.waterBlend > 0.02;
    if (inWater) {
      sampleGerstnerWaveSurface(px, pz, this.simTime, _waveOut);
      const depthBlend = this.vehicleMode === 'water' ? 1.0 : this.waterBlend;
      // Float visibly on top of >= 1.45m deep water over the submerged track deck
      waveHeight = (BOAT_WATER_DEPTH_M + _waveOut.height * 0.85) * depthBlend;
      wavePitch = Math.atan(_waveOut.slopeZ) * 0.45 * depthBlend;
      waveRoll = -Math.atan(_waveOut.slopeX) * 0.45 * depthBlend;
    }

    const py = sample.position.y + bankDrop + r.altitude + waveHeight;

    if (!Number.isFinite(px) || !Number.isFinite(py) || !Number.isFinite(pz)) return;

    r.worldPos.set(px, py, pz);
    r.worldForward.copy(sample.tangent);
    r.rig.root.position.set(px, py, pz);
    _lookTarget.set(px - sample.tangent.x, py - sample.tangent.y, pz - sample.tangent.z);
    r.rig.root.lookAt(_lookTarget);
    r.rig.root.rotateY(r.yawOffset);
    r.rig.root.rotateZ(sample.bankAngle * 0.65);

    r.rig.bodyGroup.rotation.x = r.pitch + wavePitch;
    r.rig.bodyGroup.rotation.z = r.roll + waveRoll;

    for (const w of r.rig.wheels) {
      w.steerPivot.rotation.y = w.isFront ? -r.steerAngle : 0;
      w.spinPivot.rotation.x = r.wheelSpin;
    }

    const wheelAngle = -r.steerAngle * 2.2;
    r.rig.steeringWheel.rotation.z = wheelAngle;
    r.rig.cockpitWheel.rotation.z = wheelAngle;
    animateHumanSkeleton(r.rig.driverRig, 'drive', this.simTime, {
      steerAngle: r.steerAngle,
      seed: r.config.gridIndex,
    });

    const flameScale = r.powerActive || this.vehicleMode === 'fly' ? 1.65 + Math.sin(this.simTime * 45) * 0.35 : r.speed > 26 ? 0.55 : 0.01;
    for (const flame of r.rig.boostFlames) {
      flame.scale.set(r.powerActive ? 1.3 : 0.85, flameScale, r.powerActive ? 1.3 : 0.85);
    }
    (r.rig.powerAura.material as THREE.MeshBasicMaterial).opacity = THREE.MathUtils.damp(
      (r.rig.powerAura.material as THREE.MeshBasicMaterial).opacity,
      r.powerActive ? 0.72 : 0,
      8,
      Math.max(dt, 0.016),
    );
    (r.rig.shieldDome.material as THREE.MeshBasicMaterial).opacity = THREE.MathUtils.damp(
      (r.rig.shieldDome.material as THREE.MeshBasicMaterial).opacity,
      r.powerActive ? 0.34 : 0,
      8,
      Math.max(dt, 0.016),
    );
  }

  private updateCamera(dt: number, player?: RacerState) {
    if (!player) return;
    const fwd = player.worldForward;
    const pos = player.worldPos;
    const right = _vecC.crossVectors(fwd, new THREE.Vector3(0, 1, 0)).normalize();

    // Toggle dedicated inside-car cockpit rig strictly when player is in cockpit view
    const inCockpit = this.phase !== 'title' && this.cameraMode === 'cockpit';
    player.rig.setCockpitView(inCockpit);

    if (this.phase === 'title') {
      const sway = Math.sin(this.simTime * 0.42) * 0.42;
      const sideDist = 2.85 + Math.sin(this.simTime * 0.3) * 0.25;
      _camDesired.copy(pos).addScaledVector(fwd, 3.45).addScaledVector(right, sideDist + sway);
      _camDesired.y = pos.y + 1.48;
      _lookTarget.set(pos.x, pos.y + 0.65, pos.z);
      this.camera.position.lerp(_camDesired, 1 - Math.exp(-5 * dt));
      this.camera.lookAt(_lookTarget);
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, 42, 5, dt);
      this.camera.updateProjectionMatrix();
      return;
    }

    const shakeX = this.cameraShake > 0 ? (Math.random() - 0.5) * this.cameraShake : 0;
    const shakeY = this.cameraShake > 0 ? (Math.random() - 0.5) * this.cameraShake : 0;
    let targetFov = 54 + Math.min(14, (Math.abs(player.speed) / 72) * 12) + (player.powerActive ? 5 : 0);

    if (this.cameraMode === 'chase') {
      _camDesired.copy(pos).addScaledVector(fwd, -5.85);
      _camDesired.y += 2.22;
      _lookTarget.copy(pos).addScaledVector(fwd, 14);
      _lookTarget.y += 0.96;
    } else if (this.cameraMode === 'hero') {
      _camDesired.copy(pos).addScaledVector(fwd, -3.35).addScaledVector(right, 1.05);
      _camDesired.y += 1.58;
      _lookTarget.copy(pos).addScaledVector(fwd, 2.4);
      _lookTarget.y += 0.86;
      targetFov = 48;
    } else if (this.cameraMode === 'cockpit') {
      _camDesired.copy(pos).addScaledVector(fwd, -0.22);
      _camDesired.y += 1.06;
      _lookTarget.copy(pos).addScaledVector(fwd, 24);
      _lookTarget.y += 0.94;
      targetFov = 64;
    } else if (this.cameraMode === 'hood') {
      _camDesired.copy(pos).addScaledVector(fwd, 1.15);
      _camDesired.y += 1.02;
      _lookTarget.copy(pos).addScaledVector(fwd, 28);
      _lookTarget.y += 0.88;
      targetFov = 60;
    } else {
      _camDesired.copy(pos).addScaledVector(fwd, -10.5).addScaledVector(right, 7.2);
      _camDesired.y += 7.2;
      _lookTarget.copy(pos).addScaledVector(fwd, 6);
      _lookTarget.y += 0.85;
      targetFov = 48;
    }

    const damp = this.cameraMode === 'cockpit' || this.cameraMode === 'hood' ? 28 : 9.5;
    this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, _camDesired.x, damp, dt) + shakeX;
    this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, _camDesired.y, damp, dt) + shakeY;
    this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, _camDesired.z, damp, dt);
    this.camera.lookAt(_lookTarget);
    this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 6, dt);
    this.camera.updateProjectionMatrix();
  }

  private emitHud() {
    const lvl = LEVELS[this.levelIndex];
    const hoursRemaining = this.realtimeClockMode
      ? Math.max(0, 72 - (this.raceElapsedSec / 3600) * 72)
      : Math.max(0, 72 - (this.levelIndex * 11) - (this.levelElapsedSec / Math.max(60, lvl.durationHintSec)) * 11 - this.clockBonusBurnSec * 0.1);

    if (this.phase === 'story') {
      const line = lvl.dialogue[this.storyLineIndex] ?? lvl.dialogue[0];
      const spCfg = RACER_MAP[line.speaker];
      const storyHud: StoryHudState = {
        levelIndex: this.levelIndex,
        levelTitle: lvl.title,
        scriptTitle: lvl.scriptTitle,
        storyImage: line.image ?? lvl.storyImage ?? null,
        lineIndex: this.storyLineIndex,
        totalLines: lvl.dialogue.length,
        actorAId: lvl.storyActorA,
        actorBId: lvl.storyActorB,
        speakerId: line.speaker,
        listenerId: line.listener,
        speakerName: spCfg.name,
        speakerTitle: spCfg.heroTitle,
        speakerColor: spCfg.primaryColor === '#14080a' ? '#ef4444' : spCfg.primaryColor,
        isVillain: Boolean(spCfg.isVillain),
        text: line.text,
        emotion: line.emotion,
        shot: line.shot,
        viewMode: 'graphic',
      };
      this.onHudUpdate({
        phase: this.phase,
        playerId: this.playerId,
        levelIndex: this.levelIndex,
        highestUnlockedLevel: this.highestUnlockedLevel,
        totalLevels: LEVELS.length,
        levelTitle: lvl.title,
        levelAct: lvl.act,
        levelActName: lvl.actName,
        levelHourRange: lvl.hourRange,
        levelWeather: lvl.weather,
        levelLandmark: lvl.landmark,
        levelHazard: lvl.hazard,
        timeOfDay: lvl.timeOfDay,
        levelObjective: lvl.objective,
        levelMode: lvl.mode,
        difficulty: lvl.difficulty,
        vehicleMode: 'drive',
        transformProgress: 0,
        transformTarget: null,
        speedKmh: 0,
        altitudeM: 0,
        gear: 1,
        rpmRatio: 0,
        position: 1,
        totalRacers: 2,
        progressPct: 0,
        floodDistanceM: null,
        hoursRemaining,
        realtimeClockMode: this.realtimeClockMode,
        biomeId: lvl.biomeStart,
        biomeName: lvl.scriptTitle,
        biomeSubtitle: lvl.subtitle,
        biomeAccent: spCfg.accentColor,
        hull: 100,
        maxHull: 100,
        onFire: false,
        powerCharge: 100,
        powerActive: false,
        powerName: RACER_MAP[this.playerId].powerName,
        missiles: 5,
        maxMissiles: 5,
        missileReloadPct: 100,
        incomingMissileWarning: false,
        cameraMode: this.cameraMode,
        wrongWay: false,
        drifting: false,
        wallCrawlActive: false,
        muted: this.audio.isMuted(),
        bloomEnabled: this.bloomEnabled,
        graphicsQuality: this.graphicsQuality,
        customCarName: this.customCarName,
        customCarFlipped: this.customCarFlipped,
        customCarLoading: this.customCarLoading,
        customCarError: this.customCarError,
        radio: null,
        standings: [],
        minimapTrack: [],
        minimapRacers: [],
        hitMarkerTimer: 0,
        damageFlash: 0,
        raceElapsedSec: this.raceElapsedSec,
        levelElapsedSec: this.levelElapsedSec,
        arena: null,
        story: storyHud,
        training: null,
        failReason: null,
        trophyUnlockedCount: Object.keys(this.trophyState.unlocked).length,
        trophyTotalCount: TROPHY_DEFS.length,
        trophyToast: this.trophyToast,
        lastRunSummary: this.lastRunSummary,
      });
      return;
    }

    if (this.phase === 'arena') {
      const p = this.arenaActors.find((a) => a.isPlayer);
      const arenaHud: ArenaHudState = {
        playerHp: Math.round(p?.hp ?? 0),
        playerMaxHp: p?.maxHp ?? 150,
        playerPowerCharge: Math.round(this.getArenaPowerPct()),
        enemies: this.arenaActors
          .filter((a) => !a.isPlayer)
          .map((e) => ({
            id: e.config.id as VillainId,
            name: e.config.name,
            title: e.config.heroTitle,
            hp: Math.round(e.hp),
            maxHp: e.maxHp,
            color: e.config.primaryColor === '#14080a' ? '#ef4444' : e.config.primaryColor,
            defeated: e.defeated,
          })),
        comboCount: this.arenaCombo,
        waveMessage: this.arenaWaveMsg,
        lastAttackLabel: this.arenaLastAttackLabel,
      };
      this.onHudUpdate({
        phase: this.phase,
        playerId: this.playerId,
        levelIndex: this.levelIndex,
        highestUnlockedLevel: this.highestUnlockedLevel,
        totalLevels: LEVELS.length,
        levelTitle: lvl.title,
        levelAct: lvl.act,
        levelActName: lvl.actName,
        levelHourRange: lvl.hourRange,
        levelWeather: lvl.weather,
        levelLandmark: lvl.landmark,
        levelHazard: lvl.hazard,
        timeOfDay: lvl.timeOfDay,
        levelObjective: lvl.objective,
        levelMode: lvl.mode,
        difficulty: lvl.difficulty,
        vehicleMode: 'drive',
        transformProgress: 0,
        transformTarget: null,
        speedKmh: 0,
        altitudeM: 0,
        gear: 1,
        rpmRatio: 0,
        position: 1,
        totalRacers: 4,
        progressPct: 100,
        floodDistanceM: null,
        hoursRemaining,
        realtimeClockMode: this.realtimeClockMode,
        biomeId: 'ancient',
        biomeName: 'Helios Sky Arena',
        biomeSubtitle: 'Face-to-Face Superpower Clash',
        biomeAccent: '#eab308',
        hull: Math.round(p?.hp ?? 0),
        maxHull: p?.maxHp ?? 150,
        onFire: false,
        powerCharge: Math.round(this.getArenaPowerPct()),
        powerActive: false,
        powerName: RACER_MAP[this.playerId].powerName,
        missiles: 0,
        maxMissiles: 0,
        missileReloadPct: 0,
        incomingMissileWarning: false,
        cameraMode: this.cameraMode,
        wrongWay: false,
        drifting: false,
        wallCrawlActive: false,
        muted: this.audio.isMuted(),
        bloomEnabled: this.bloomEnabled,
        graphicsQuality: this.graphicsQuality,
        customCarName: this.customCarName,
        customCarFlipped: this.customCarFlipped,
        customCarLoading: this.customCarLoading,
        customCarError: this.customCarError,
        radio: this.radio,
        standings: [],
        minimapTrack: [],
        minimapRacers: [],
        hitMarkerTimer: this.hitMarkerTimer,
        damageFlash: this.damageFlash,
        raceElapsedSec: this.raceElapsedSec,
        levelElapsedSec: this.levelElapsedSec,
        arena: arenaHud,
        story: null,
        training: null,
        failReason: this.failReason,
        trophyUnlockedCount: Object.keys(this.trophyState.unlocked).length,
        trophyTotalCount: TROPHY_DEFS.length,
        trophyToast: this.trophyToast,
        lastRunSummary: this.lastRunSummary,
      });
      return;
    }

    const player = this.getPlayer();
    if (!player) return;

    const sorted = [...this.racers].sort((a, b) => b.totalDistance - a.totalDistance);
    const standings: StandingEntry[] = sorted.map((r, i) => ({
      id: r.config.id,
      name: r.config.name,
      heroTitle: r.config.heroTitle,
      carName: r.config.carName,
      color: r.config.primaryColor === '#14080a' ? '#ef4444' : r.config.primaryColor,
      position: i + 1,
      progress: Math.min(100, (r.totalDistance / Math.max(1, lvl.targetDistanceM)) * 100),
      isPlayer: r.isPlayer,
      isVillain: r.isVillain,
      finished: r.finished,
      finishTimeSec: r.finishTimeSec,
      hitsScored: r.hitsScored,
      hull: Math.round(r.hull),
    }));

    let floodDist: number | null = null;
    if (lvl.hasFlood) {
      let diff = player.s - this.floodS;
      if (diff < -this.track.totalLength / 2) diff += this.track.totalLength;
      if (diff > this.track.totalLength / 2) diff -= this.track.totalLength;
      floodDist = Math.round(diff);
    }

    const biome = this.track.sampleAt(player.s).biome;
    const speedKmh = Math.round(Math.abs(player.speed) * 3.15);

    this.onHudUpdate({
      phase: this.phase,
      playerId: this.playerId,
      levelIndex: this.levelIndex,
      highestUnlockedLevel: this.highestUnlockedLevel,
      totalLevels: LEVELS.length,
      levelTitle: lvl.title,
      levelAct: lvl.act,
      levelActName: lvl.actName,
      levelHourRange: lvl.hourRange,
      levelWeather: lvl.weather,
      levelLandmark: lvl.landmark,
      levelHazard: lvl.hazard,
      timeOfDay: lvl.timeOfDay,
      levelObjective: lvl.objective,
      levelMode: lvl.mode,
      difficulty: lvl.difficulty,
      vehicleMode: this.vehicleMode,
      transformProgress: this.transformProgress,
      transformTarget: this.transformTarget,
      speedKmh,
      altitudeM: Math.round(player.altitude),
      gear: player.speed < -0.5 ? -1 : Math.min(7, Math.max(1, Math.floor(speedKmh / 48) + 1)),
      rpmRatio: (speedKmh % 52) / 52,
      position: standings.find((s) => s.isPlayer)?.position ?? 1,
      totalRacers: this.racers.length,
      progressPct: Math.min(100, (player.totalDistance / Math.max(1, lvl.targetDistanceM)) * 100),
      floodDistanceM: floodDist,
      hoursRemaining,
      realtimeClockMode: this.realtimeClockMode,
      biomeId: biome.id,
      biomeName: biome.name,
      biomeSubtitle: biome.subtitle,
      biomeAccent: biome.accentColor,
      hull: Math.round(player.hull),
      maxHull: player.maxHull,
      onFire: player.hull < 65,
      powerCharge: Math.round(player.powerCharge),
      powerActive: player.powerActive,
      powerName: player.config.powerName,
      missiles: player.missiles,
      maxMissiles: player.maxMissiles,
      missileReloadPct: Math.min(100, (player.missileReloadTimer / 6.5) * 100),
      incomingMissileWarning: this.projectiles.some((p) => p.isMissile && p.targetId === this.playerId),
      cameraMode: this.cameraMode,
      wrongWay: player.speed < -4,
      drifting: this.touchState.drift && Math.abs(player.speed) > 15 && this.vehicleMode === 'drive',
      wallCrawlActive: player.powerActive && player.config.id === 'spiderman',
      muted: this.audio.isMuted(),
      bloomEnabled: this.bloomEnabled,
      graphicsQuality: this.graphicsQuality,
      customCarName: this.customCarName,
      customCarFlipped: this.customCarFlipped,
      customCarLoading: this.customCarLoading,
      customCarError: this.customCarError,
      radio: this.radio,
      standings,
      minimapTrack: this.track.minimapPoints,
      minimapRacers: this.racers.map((r) => ({
        id: r.config.id,
        x: r.worldPos.x,
        z: r.worldPos.z,
        color: r.isPlayer ? '#ffffff' : r.isVillain ? '#ef4444' : r.config.primaryColor,
        isPlayer: r.isPlayer,
        isVillain: r.isVillain,
      })),
      hitMarkerTimer: this.hitMarkerTimer,
      damageFlash: this.damageFlash,
      raceElapsedSec: this.raceElapsedSec,
      levelElapsedSec: this.levelElapsedSec,
      arena: null,
      story: null,
      training: this.phase === 'training' ? this.getTrainingHud() : null,
      failReason: this.failReason,
      trophyUnlockedCount: Object.keys(this.trophyState.unlocked).length,
      trophyTotalCount: TROPHY_DEFS.length,
      trophyToast: this.trophyToast,
      lastRunSummary: this.lastRunSummary,
    });
  }

  private afterDraw(cb: () => void) {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (!gl || !gl.fenceSync) {
      this.frameId = requestAnimationFrame(cb);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) this.frameId = window.setTimeout(poll, 5);
      else {
        if (sync) gl.deleteSync(sync);
        this.frameId = requestAnimationFrame(cb);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private tick = () => {
    if (this.disposed || this.loopPaused) return;
    if (document.hidden) {
      this.pauseLoop();
      return;
    }
    const now = performance.now();
    const dt = Math.min(0.045, Math.max(0.001, (now - this.lastTimestamp) / 1000));
    this.lastTimestamp = now;

    this.stepSimulation(dt);
    if (this.storyGroup) {
      this.storyLightKey.castShadow = this.phase === 'story' && !this.isSoftwareGl;
    }

    // Real-time planar mirror water reflection pass (ultra / 4K quality during boat level!)
    if (
      this.reflectionRT &&
      this.isBoatRenderActive &&
      this.graphicsQuality === 'ultra' &&
      !this.isSoftwareGl &&
      (this.phase === 'racing' || this.phase === 'transforming')
    ) {
      this.reflCamera.copy(this.camera);
      this.reflCamera.position.y = 2 * this.lastWaterSurfaceY - this.camera.position.y;
      _lookTarget.set(0, 0, -1).applyQuaternion(this.camera.quaternion).add(this.camera.position);
      _lookTarget.y = 2 * this.lastWaterSurfaceY - _lookTarget.y;
      this.reflCamera.up.set(0, 1, 0);
      this.reflCamera.lookAt(_lookTarget);
      this.reflCamera.updateProjectionMatrix();
      this.reflCamera.updateMatrixWorld();

      const prevWaterVis = this.env.waterOverlay.visible;
      this.env.waterOverlay.visible = false;
      const prevTarget = this.renderer.getRenderTarget();
      this.renderer.setRenderTarget(this.reflectionRT);
      this.renderer.clear();
      this.renderer.render(this.scene, this.reflCamera);
      this.renderer.setRenderTarget(prevTarget);
      this.env.waterOverlay.visible = prevWaterVis;
    }

    const useComposer =
      this.composer &&
      !this.isSoftwareGl &&
      (this.bloomEnabled || this.gradeBlend > 0.01);
    if (useComposer) {
      if (this.bloomPass) this.bloomPass.enabled = this.bloomEnabled;
      if (this.gradePass) this.gradePass.enabled = this.gradeBlend > 0.01;
      this.composer!.render();
    } else {
      this.renderer.render(this.scene, this.camera);
    }

    this.hudEmitTimer += dt;
    if (this.hudEmitTimer >= 0.1) {
      this.hudEmitTimer = 0;
      this.emitHud();
    }

    if (this.isSoftwareGl) this.afterDraw(this.tick);
    else this.frameId = requestAnimationFrame(this.tick);
  };

  dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    window.removeEventListener('resize', this.handleResize);
    window.removeEventListener('blur', this.pauseLoop);
    window.removeEventListener('focus', this.resumeLoop);
    document.removeEventListener('visibilitychange', this.handleVisibilityChange);
    this.audio.dispose();
    this.env.dispose();
    this.textures.dispose();
    this.reflectionRT?.dispose();
    this.composer?.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
