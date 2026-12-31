import type { LastRunSummary, TrophyToastInfo } from './trophies';

export type BiomeId =
  | 'city'
  | 'village'
  | 'forest'
  | 'desert'
  | 'mountains'
  | 'iceberg'
  | 'ancient'
  | 'space';

export type CameraMode = 'chase' | 'hero' | 'cockpit' | 'hood' | 'aerial';

export type GamePhase = 'title' | 'training' | 'story' | 'transforming' | 'racing' | 'arena' | 'finished' | 'failed';

export type ArenaAttackKind = 'punch' | 'kick' | 'special' | 'ultimate' | 'flip';

export type VehicleMode = 'drive' | 'fly' | 'water';

export type GraphicsQuality = 'smooth' | 'balanced' | 'ultra';

export type CharacterId =
  | 'spiderman'
  | 'ironman'
  | 'g_one'
  | 'red_ranger'
  | 'green_ranger'
  | 'blue_ranger'
  | 'yellow_ranger'
  | 'pink_ranger'
  | 'silver_ranger'
  | 'thor'
  | 'cap'
  | 'widow';

export type VillainId = 'ra_one' | 'green_goblin' | 'prince_vekar';

export type ActorId = CharacterId | VillainId;

export type StoryShot = 'two_shot' | 'speaker_a' | 'speaker_b' | 'closeup_a' | 'closeup_b';

export interface StoryLine {
  speaker: ActorId;
  listener: ActorId;
  text: string;
  emotion: 'determined' | 'urgent' | 'angry' | 'calm' | 'heroic';
  shot: StoryShot;
  image?: string;
}

export interface VictoryGalleryItem {
  src: string;
  title: string;
  caption: string;
}

export type TimeOfDayPreset =
  | 'dawn'
  | 'golden_hour'
  | 'midday'
  | 'dusk'
  | 'night_neon'
  | 'storm'
  | 'arctic_aurora'
  | 'eclipse'
  | 'deep_space';

export interface LevelConfig {
  id: number;
  act: number;
  actName: string;
  code: string;
  hourRange: string;
  title: string;
  subtitle: string;
  mode: 'drive' | 'fly' | 'water' | 'combat' | 'arena' | 'final_race';
  biomeStart: BiomeId;
  timeOfDay: TimeOfDayPreset;
  weather: string;
  roadGrip: number;
  landmark: string;
  hazard: string;
  durationHintSec: number; // Real-time target pacing (e.g. 300s = 5 min)
  targetDistanceM: number; // Checkpoint finish distance
  difficulty: number; // 1..10 atomic scaling
  aiAggression: number; // 0.5..1.5
  floodSpeedBonus?: number;
  arenaEnemyHpMult?: number;
  hasFlood: boolean;
  hasVillains: boolean;
  scriptTitle: string;
  scriptQuote: string;
  speaker: ActorId;
  objective: string;
  transformCutscene?: 'fly' | 'water';
  storyImage?: string;
  storyActorA: ActorId;
  storyActorB: ActorId;
  dialogue: StoryLine[];
}

export interface BiomeConfig {
  id: BiomeId;
  name: string;
  subtitle: string;
  startFraction: number;
  endFraction: number;
  skyColor: string;
  fogColor: string;
  fogDensity: number;
  sunColor: string;
  sunIntensity: number;
  hemiSky: string;
  hemiGround: string;
  hemiIntensity: number;
  accentColor: string;
  radioSpeaker: ActorId;
  radioLine: string;
}

export interface RacerConfig {
  id: ActorId;
  name: string;
  heroTitle: string;
  franchise: string;
  carName: string;
  paintVariantName: string;
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
  rimColor: string;
  emissiveColor: string;
  skinColor: string;
  powerName: string;
  powerDescription: string;
  powerColor: string;
  baseTopSpeed: number;
  accel: number;
  handling: number;
  isVillain?: boolean;
  gridIndex: number;
}

export interface MinimapPoint {
  x: number;
  z: number;
}

export interface MinimapRacer {
  id: ActorId;
  x: number;
  z: number;
  color: string;
  isPlayer: boolean;
  isVillain: boolean;
}

export interface RadioMessage {
  id: number;
  speaker: string;
  heroTitle: string;
  color: string;
  text: string;
}

export interface StandingEntry {
  id: ActorId;
  name: string;
  heroTitle: string;
  carName: string;
  color: string;
  position: number;
  progress: number;
  isPlayer: boolean;
  isVillain: boolean;
  finished: boolean;
  finishTimeSec: number;
  hitsScored: number;
  hull: number;
}

export interface ArenaHudState {
  playerHp: number;
  playerMaxHp: number;
  playerPowerCharge: number;
  enemies: {
    id: VillainId;
    name: string;
    title: string;
    hp: number;
    maxHp: number;
    color: string;
    defeated: boolean;
  }[];
  comboCount: number;
  waveMessage: string;
  lastAttackLabel?: string;
}

export interface TrainingStep {
  id: 'accel' | 'steer' | 'brake' | 'gun' | 'missile' | 'power';
  label: string;
  hint: string;
  done: boolean;
}

export interface TrainingHudState {
  stepIndex: number;
  totalSteps: number;
  steps: TrainingStep[];
  allDone: boolean;
}

export interface StoryHudState {
  levelIndex: number;
  levelTitle: string;
  scriptTitle: string;
  storyImage: string | null;
  lineIndex: number;
  totalLines: number;
  actorAId: ActorId;
  actorBId: ActorId;
  speakerId: ActorId;
  listenerId: ActorId;
  speakerName: string;
  speakerTitle: string;
  speakerColor: string;
  isVillain: boolean;
  text: string;
  emotion: StoryLine['emotion'];
  shot: StoryShot;
  viewMode: 'graphic';
}

export interface HudSnapshot {
  phase: GamePhase;
  playerId: CharacterId;
  levelIndex: number;
  highestUnlockedLevel: number;
  totalLevels: number;
  levelTitle: string;
  levelAct: number;
  levelActName: string;
  levelHourRange: string;
  levelWeather: string;
  levelLandmark: string;
  levelHazard: string;
  timeOfDay: TimeOfDayPreset;
  levelObjective: string;
  levelMode: LevelConfig['mode'];
  difficulty: number;
  vehicleMode: VehicleMode;
  transformProgress: number; // 0..1 during animated flying/water cutscene
  transformTarget: 'fly' | 'water' | null;
  speedKmh: number;
  altitudeM: number;
  gear: number;
  rpmRatio: number;
  position: number;
  totalRacers: number;
  progressPct: number;
  floodDistanceM: number | null; // Distance behind player (positive = safe margin)
  hoursRemaining: number;
  realtimeClockMode: boolean;
  biomeId: BiomeId;
  biomeName: string;
  biomeSubtitle: string;
  biomeAccent: string;
  hull: number;
  maxHull: number;
  onFire: boolean;
  powerCharge: number;
  powerActive: boolean;
  powerName: string;
  missiles: number;
  maxMissiles: number;
  missileReloadPct: number;
  incomingMissileWarning: boolean;
  cameraMode: CameraMode;
  wrongWay: boolean;
  drifting: boolean;
  wallCrawlActive: boolean;
  muted: boolean;
  bloomEnabled: boolean;
  graphicsQuality: GraphicsQuality;
  customCarName: string | null;
  customCarFlipped: boolean;
  customCarLoading: boolean;
  customCarError: string | null;
  radio: RadioMessage | null;
  standings: StandingEntry[];
  minimapTrack: MinimapPoint[];
  minimapRacers: MinimapRacer[];
  hitMarkerTimer: number;
  damageFlash: number;
  raceElapsedSec: number;
  levelElapsedSec: number;
  arena: ArenaHudState | null;
  story: StoryHudState | null;
  training: TrainingHudState | null;
  failReason: string | null;
  trophyUnlockedCount: number;
  trophyTotalCount: number;
  trophyToast: TrophyToastInfo | null;
  lastRunSummary: LastRunSummary | null;
}
