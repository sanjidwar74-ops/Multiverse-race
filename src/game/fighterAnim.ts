import * as THREE from 'three';
import type { ArenaAttackKind, CharacterId, VillainId } from './types';
import type { HumanSkeletonRig, LimbRig } from './humanoid';

export type FighterActionKind = 'none' | 'punch' | 'kick' | 'special' | 'ultimate';

export type FighterAnimMode =
  | 'idle'
  | 'run'
  | 'jump_antic'
  | 'air'
  | 'flip'
  | 'land'
  | 'attack'
  | 'hit'
  | 'ragdoll';

type BoneKey =
  | 'pelvisY'
  | 'pelvisRx'
  | 'pelvisRy'
  | 'pelvisRz'
  | 'spineRx'
  | 'spineRy'
  | 'spineRz'
  | 'chestRx'
  | 'chestRy'
  | 'chestRz'
  | 'headRx'
  | 'headRy'
  | 'headRz'
  | 'lClavRz'
  | 'rClavRz'
  | 'lArmSx'
  | 'lArmSy'
  | 'lArmSz'
  | 'lArmEx'
  | 'lArmHx'
  | 'rArmSx'
  | 'rArmSy'
  | 'rArmSz'
  | 'rArmEx'
  | 'rArmHx'
  | 'lLegSx'
  | 'lLegSy'
  | 'lLegSz'
  | 'lLegEx'
  | 'lLegHx'
  | 'rLegSx'
  | 'rLegSy'
  | 'rLegSz'
  | 'rLegEx'
  | 'rLegHx';

const BONE_KEYS: BoneKey[] = [
  'pelvisY',
  'pelvisRx',
  'pelvisRy',
  'pelvisRz',
  'spineRx',
  'spineRy',
  'spineRz',
  'chestRx',
  'chestRy',
  'chestRz',
  'headRx',
  'headRy',
  'headRz',
  'lClavRz',
  'rClavRz',
  'lArmSx',
  'lArmSy',
  'lArmSz',
  'lArmEx',
  'lArmHx',
  'rArmSx',
  'rArmSy',
  'rArmSz',
  'rArmEx',
  'rArmHx',
  'lLegSx',
  'lLegSy',
  'lLegSz',
  'lLegEx',
  'lLegHx',
  'rLegSx',
  'rLegSy',
  'rLegSz',
  'rLegEx',
  'rLegHx',
];

const BONE_COUNT = BONE_KEYS.length;
const IDX_PELVIS_Y = 0;
const IDX_PELVIS_RX = 1;
const IDX_PELVIS_RY = 2;
const IDX_PELVIS_RZ = 3;
const IDX_SPINE_RX = 4;
const IDX_SPINE_RY = 5;
const IDX_SPINE_RZ = 6;
const IDX_CHEST_RX = 7;
const IDX_CHEST_RY = 8;
const IDX_CHEST_RZ = 9;
const IDX_HEAD_RX = 10;
const IDX_HEAD_RY = 11;
const IDX_HEAD_RZ = 12;
const IDX_LCLAV_RZ = 13;
const IDX_RCLAV_RZ = 14;
const IDX_LARM_SX = 15;
const IDX_LARM_SY = 16;
const IDX_LARM_SZ = 17;
const IDX_LARM_EX = 18;
const IDX_LARM_HX = 19;
const IDX_RARM_SX = 20;
const IDX_RARM_SY = 21;
const IDX_RARM_SZ = 22;
const IDX_RARM_EX = 23;
const IDX_RARM_HX = 24;
const IDX_LLEG_SX = 25;
const IDX_LLEG_SY = 26;
const IDX_LLEG_SZ = 27;
const IDX_LLEG_EX = 28;
const IDX_LLEG_HX = 29;
const IDX_RLEG_SX = 30;
const IDX_RLEG_SY = 31;
const IDX_RLEG_SZ = 32;
const IDX_RLEG_EX = 33;
const IDX_RLEG_HX = 34;

// Exact bone segment lengths from src/game/humanoid.ts
const PELVIS_REST_Y = 0.98;
const HIP_OFFSET_X = 0.114;
const HIP_OFFSET_Y = -0.04;
const L_THIGH = 0.455;
const L_SHIN = 0.405;
const SOLE_BELOW_ANKLE = 0.095;
const L_UPPER_ARM = 0.305;
const L_FOREARM = 0.275;
const ARENA_GRAVITY = 34;

export interface FighterAnimState {
  mode: FighterAnimMode;
  prevMode: FighterAnimMode;
  action: FighterActionKind;
  comboParity: number; // toggles left/right lead punch

  // Locomotion & Stride Warping
  gaitPhase: number;
  lastSpeed: number;
  prevVelX: number;
  prevVelZ: number;
  accelX: number;
  accelZ: number;
  prevYaw: number;
  turnRate: number;
  leanForward: number;
  leanSide: number;

  // Foot Locking (world/arena-local space foot targets)
  lFootLocked: boolean;
  rFootLocked: boolean;
  lFootLockPos: THREE.Vector3;
  rFootLockPos: THREE.Vector3;
  lFootLiftStart: THREE.Vector3;
  rFootLiftStart: THREE.Vector3;
  lFootCurPos: THREE.Vector3;
  rFootCurPos: THREE.Vector3;
  lWasStance: boolean;
  rWasStance: boolean;

  // Jump, Anticipation, Flip, Hang Time, Landing Recovery
  jumpAnticTimer: number;
  jumpAnticQueued: boolean;
  jumpQueuedFlip: boolean;
  wasGrounded: boolean;
  airTime: number;
  lastAirVy: number;
  flipActive: boolean;
  flipProgress: number;
  flipDuration: number;
  flipDir: 1 | -1; // +1 frontflip, -1 backflip
  flipSideRoll: number; // -1..1 twist/side-flip tilt
  landingTimer: number;
  landingMaxDur: number;
  landingStrength: number; // 0..1 scaled by impact velocity

  // Motion Warping (smooth strike lunge to target)
  warpActive: boolean;
  warpElapsed: number;
  warpDuration: number;
  warpStartPos: THREE.Vector3;
  warpGoalPos: THREE.Vector3;
  warpTargetPos: THREE.Vector3; // exact hand/foot IK aim target in arena-local coords
  warpStrikeOffset: number;

  // Overlapping Action (secondary springs)
  headLagYaw: number;
  headLagPitch: number;
  headLagYawVel: number;
  headLagPitchVel: number;
  cloakAngle: number;
  cloakVel: number;
  clavicleLag: number;
  clavicleLagVel: number;

  // Active Ragdoll (PD controller & KO tumble)
  hitStaggerTimer: number;
  hitStaggerMax: number;
  ragdollKO: boolean;
  ragdollSettleTimer: number;
  muscleStrength: number; // 1 = crisp athletic pose, 0.08 = limp KO ragdoll
  rootPitch: number;
  rootRoll: number;
  rootPitchVel: number;
  rootRollVel: number;
  ragdollBounceY: number;
  ragdollBounceVy: number;
  ragdollGroundYawSpin: number;

  // Pose arrays (target, current PD state, PD vel, inertialization offsets)
  targetPose: Float32Array;
  currPose: Float32Array;
  poseVel: Float32Array;
  inertPosOff: Float32Array;
  inertVelOff: Float32Array;
  inertTimer: number;
  inertOmega: number;
  prevTargetPose: Float32Array;
  prevTargetVel: Float32Array;
  initialized: boolean;
}

export interface FighterStepInput {
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  facingYaw: number;
  attackAnim: number;
  attackMaxAnim: number;
  attackKind: 'punch' | 'kick' | 'special';
  hitFlash: number;
  actorId: CharacterId | VillainId;
  time: number;
  dt: number;
  lookTargetPos: THREE.Vector3 | null;
  handIkTargetPos: THREE.Vector3 | null; // arena-local target world position for strike/guard
  hasCloak: boolean;
  isPlayer: boolean;
  onJumpLaunch?: () => void;
  onLand?: (impactSpeed: number) => void;
}

// ------------------------------------------------------------------
// Zero-GC module-scope math scratch buffers
// ------------------------------------------------------------------
const _vA = new THREE.Vector3();
const _vB = new THREE.Vector3();
const _vC = new THREE.Vector3();
const _vD = new THREE.Vector3();
const _xAxis = new THREE.Vector3();
const _yAxis = new THREE.Vector3();
const _zAxis = new THREE.Vector3();
const _mat4 = new THREE.Matrix4();
const _quat = new THREE.Quaternion();
const _euler = new THREE.Euler(0, 0, 0, 'XYZ');
const _hipWorld = new THREE.Vector3();
const _footRel = new THREE.Vector3();
const _invPelvisQuat = new THREE.Quaternion();
const _invChestQuat = new THREE.Quaternion();
const _ikResult = { sx: 0, sy: 0, sz: 0, ex: 0 };
const _footGroundPos = new THREE.Vector3();
const _shoulderLocal = new THREE.Vector3();
const _shoulderWorld = new THREE.Vector3();
const _targetInChest = new THREE.Vector3();
const _rootQuat = new THREE.Quaternion();
const _pelvisQuat = new THREE.Quaternion();
const _spineQuat = new THREE.Quaternion();
const _chestQuat = new THREE.Quaternion();
const _totalChestQ = new THREE.Quaternion();
const _armPole = new THREE.Vector3();
const _legPole = new THREE.Vector3(0, 0.12, 1);
const _guardTarget = new THREE.Vector3();

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

function wrapAngle(a: number): number {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

/** Staggered proximal-to-distal kinetic chain envelope (0..1) */
function kineticWave(t: number, start: number, peak: number, end: number): number {
  if (t <= start || t >= end) return 0;
  if (t < peak) {
    const u = (t - start) / Math.max(0.001, peak - start);
    return u * u * (3 - 2 * u);
  }
  const u = (t - peak) / Math.max(0.001, end - peak);
  return 1 - u * u * (3 - 2 * u);
}

/** Exact analytical 2-bone IK solver with pole-vector hint (zero GC).
 *  Rest limb points down along (0, -1, 0).
 *  hingeSign: +1 for knee (bends backward toward -Z), -1 for elbow (bends forward toward +Z).
 */
function solveTwoBoneIK(
  targetRel: THREE.Vector3,
  l1: number,
  l2: number,
  poleDir: THREE.Vector3,
  hingeSign: 1 | -1,
  out: { sx: number; sy: number; sz: number; ex: number },
) {
  const maxReach = l1 + l2 - 0.008;
  const minReach = Math.abs(l1 - l2) + 0.045;
  const rawDist = targetRel.length();
  const d = clamp(rawDist, minReach, maxReach);

  if (rawDist < 1e-4) {
    out.sx = 0;
    out.sy = 0;
    out.sz = 0;
    out.ex = 0.08 * hingeSign;
    return;
  }

  // Unit vector from socket toward target
  _vA.copy(targetRel).divideScalar(rawDist);

  // Law of cosines: upper-bone angle offset alpha & hinge flexion beta
  const cosAlpha = clamp((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), -1, 1);
  const alpha = Math.acos(cosAlpha);
  const cosBeta = clamp((l1 * l1 + l2 * l2 - d * d) / (2 * l1 * l2), -1, 1);
  const beta = Math.PI - Math.acos(cosBeta);

  // Bend plane perpendicular to _vA toward poleDir
  const poleDot = poleDir.dot(_vA);
  _vB.copy(poleDir).addScaledVector(_vA, -poleDot);
  if (_vB.lengthSq() < 1e-5) {
    _vB.set(0, 0, hingeSign > 0 ? 1 : -1);
    const pd2 = _vB.dot(_vA);
    _vB.addScaledVector(_vA, -pd2);
  }
  _vB.normalize();

  // Mid-joint (knee/elbow) direction: pointing along upper limb (l1)
  _vC.copy(_vA).multiplyScalar(Math.cos(alpha)).addScaledVector(_vB, Math.sin(alpha)).normalize();

  // Construct exact orthonormal basis for upper bone where local -Y = _vC (so +Y = -_vC)
  _yAxis.copy(_vC).negate();
  // Local +Z should point toward the outward side of the hinge:
  // Knee (hingeSign=+1) bends toward -Z so knee cap faces +Z (same side as bend dir _vB).
  // Elbow (hingeSign=-1) bends toward +Z so elbow cap faces -Z (opposite side of bend dir _vB -> actually forearm folds along +Z).
  // More cleanly: determine Z directly from forearm vector so the hinge axis X is perpendicular to the bend plane!
  _vD.copy(_vA).multiplyScalar(d).addScaledVector(_vC, -l1).normalize(); // lower bone direction
  // Hinge axis X = lower × upper for hingeSign=+1, so positive X rotates -Y toward -Z
  // Check rest: upper = (0,-1,0), knee bends +rx -> lower = (0, -cos, -sin).
  // lower × upper = (0,-c,-s) × (0,-1,0) = (-s, 0, 0) -> opposite of +X!
  // So upper × lower points along +X when hingeSign = +1, and along -X when hingeSign = -1.
  _xAxis.crossVectors(_vC, _vD);
  if (_xAxis.lengthSq() < 1e-6) {
    _xAxis.crossVectors(_vB, _yAxis);
  }
  _xAxis.normalize();
  if (hingeSign < 0) _xAxis.negate();
  _zAxis.crossVectors(_xAxis, _yAxis).normalize();
  _xAxis.crossVectors(_yAxis, _zAxis).normalize();

  _mat4.makeBasis(_xAxis, _yAxis, _zAxis);
  _euler.setFromRotationMatrix(_mat4, 'XYZ');
  out.sx = _euler.x;
  out.sy = _euler.y;
  out.sz = _euler.z;
  out.ex = clamp(beta * hingeSign, -2.5, 2.5);
}

/** Exact Gears 5 / UE5 critically damped spring inertialization decay */
function evalInertializer(x0: number, v0: number, omega: number, t: number): number {
  const e = Math.exp(-omega * t);
  return (x0 + (v0 + omega * x0) * t) * e;
}

export function createFighterAnimState(initialPos: THREE.Vector3, initialYaw: number): FighterAnimState {
  const lPos = new THREE.Vector3(initialPos.x - 0.14, SOLE_BELOW_ANKLE, initialPos.z);
  const rPos = new THREE.Vector3(initialPos.x + 0.14, SOLE_BELOW_ANKLE, initialPos.z);
  return {
    mode: 'idle',
    prevMode: 'idle',
    action: 'none',
    comboParity: 0,
    gaitPhase: 0,
    lastSpeed: 0,
    prevVelX: 0,
    prevVelZ: 0,
    accelX: 0,
    accelZ: 0,
    prevYaw: initialYaw,
    turnRate: 0,
    leanForward: 0,
    leanSide: 0,
    lFootLocked: true,
    rFootLocked: true,
    lFootLockPos: lPos.clone(),
    rFootLockPos: rPos.clone(),
    lFootLiftStart: lPos.clone(),
    rFootLiftStart: rPos.clone(),
    lFootCurPos: lPos.clone(),
    rFootCurPos: rPos.clone(),
    lWasStance: true,
    rWasStance: true,
    jumpAnticTimer: 0,
    jumpAnticQueued: false,
    jumpQueuedFlip: false,
    wasGrounded: true,
    airTime: 0,
    lastAirVy: 0,
    flipActive: false,
    flipProgress: 0,
    flipDuration: 0.56,
    flipDir: 1,
    flipSideRoll: 0,
    landingTimer: 0,
    landingMaxDur: 0.28,
    landingStrength: 0,
    warpActive: false,
    warpElapsed: 0,
    warpDuration: 0.2,
    warpStartPos: initialPos.clone(),
    warpGoalPos: initialPos.clone(),
    warpTargetPos: initialPos.clone(),
    warpStrikeOffset: 2.0,
    headLagYaw: 0,
    headLagPitch: 0,
    headLagYawVel: 0,
    headLagPitchVel: 0,
    cloakAngle: 0.14,
    cloakVel: 0,
    clavicleLag: 0,
    clavicleLagVel: 0,
    hitStaggerTimer: 0,
    hitStaggerMax: 0.42,
    ragdollKO: false,
    ragdollSettleTimer: 0,
    muscleStrength: 1,
    rootPitch: 0,
    rootRoll: 0,
    rootPitchVel: 0,
    rootRollVel: 0,
    ragdollBounceY: 0,
    ragdollBounceVy: 0,
    ragdollGroundYawSpin: 0,
    targetPose: new Float32Array(BONE_COUNT),
    currPose: new Float32Array(BONE_COUNT),
    poseVel: new Float32Array(BONE_COUNT),
    inertPosOff: new Float32Array(BONE_COUNT),
    inertVelOff: new Float32Array(BONE_COUNT),
    inertTimer: 1,
    inertOmega: 18,
    prevTargetPose: new Float32Array(BONE_COUNT),
    prevTargetVel: new Float32Array(BONE_COUNT),
    initialized: false,
  };
}

/** Capture current pose delta into inertializer when switching animation states */
function captureInertialization(state: FighterAnimState, omega = 18) {
  for (let i = 0; i < BONE_COUNT; i++) {
    state.inertPosOff[i] = state.currPose[i] - state.targetPose[i];
    state.inertVelOff[i] = state.poseVel[i];
  }
  state.inertTimer = 0;
  state.inertOmega = omega;
}

/** Queue a jump with snappy anticipation dip (or mid-air flip if airborne!) */
export function triggerFighterJump(
  state: FighterAnimState,
  pos: THREE.Vector3,
  vel: THREE.Vector3,
  facingYaw: number,
  moveX: number,
  moveZ: number,
): 'antic' | 'flip' | 'none' {
  if (state.ragdollKO) return 'none';
  if (pos.y > 0.14) {
    // Already airborne -> double-tap jump triggers acrobatic Flip!
    if (!state.flipActive) {
      return triggerFighterFlip(state, pos, vel, facingYaw, moveX, moveZ) ? 'flip' : 'none';
    }
    return 'none';
  }
  if (state.jumpAnticQueued) return 'none';
  state.jumpAnticQueued = true;
  state.jumpAnticTimer = 0.068; // crisp ~68ms crouch coil anticipation!
  state.jumpQueuedFlip = false;
  state.lFootLocked = true;
  state.rFootLocked = true;
  return 'antic';
}

/** Trigger an acrobatic 360° Front / Back / Side Flip (ground-launch or mid-air) */
export function triggerFighterFlip(
  state: FighterAnimState,
  pos: THREE.Vector3,
  vel: THREE.Vector3,
  facingYaw: number,
  moveX: number,
  moveZ: number,
): boolean {
  if (state.ragdollKO || state.flipActive) return false;
  const fwdX = Math.sin(facingYaw);
  const fwdZ = Math.cos(facingYaw);
  const rightX = Math.cos(facingYaw);
  const rightZ = -Math.sin(facingYaw);
  const inputLen = Math.hypot(moveX, moveZ);
  const dotFwd = inputLen > 0.1 ? (moveX * fwdX + moveZ * fwdZ) / inputLen : 1;
  const dotRight = inputLen > 0.1 ? (moveX * rightX + moveZ * rightZ) / inputLen : 0;

  if (pos.y <= 0.14) {
    // Launch straight into a flipping tuck jump!
    vel.y = 15.8;
    if (dotFwd < -0.3) {
      vel.x -= fwdX * 6.5;
      vel.z -= fwdZ * 6.5;
    } else if (inputLen > 0.1) {
      vel.x += (moveX / inputLen) * 5.2;
      vel.z += (moveZ / inputLen) * 5.2;
    }
    state.jumpAnticQueued = false;
    state.jumpAnticTimer = 0;
  } else {
    // Mid-air boost for crisp apex hang-time flip
    vel.y = Math.max(vel.y, 8.8);
  }
  state.flipActive = true;
  state.flipProgress = 0;
  state.flipDuration = 0.56;
  state.flipDir = dotFwd < -0.35 ? -1 : 1; // backflip when retreating, frontflip otherwise
  state.flipSideRoll = clamp(dotRight * 0.55, -0.55, 0.55);
  state.lFootLocked = false;
  state.rFootLocked = false;
  return true;
}

/** Configure motion warping + anticipation + kinetic chain attack */
export function triggerFighterAttack(
  state: FighterAnimState,
  kind: Exclude<ArenaAttackKind, 'flip'>,
  attackerPos: THREE.Vector3,
  targetPos: THREE.Vector3 | null,
  maxAnimDur: number,
) {
  if (state.ragdollKO) return;
  state.action = kind;
  if (kind === 'punch') {
    state.comboParity = (state.comboParity + 1) % 2;
  }
  state.landingTimer = 0;
  if (targetPos) {
    const dx = targetPos.x - attackerPos.x;
    const dz = targetPos.z - attackerPos.z;
    const dist = Math.hypot(dx, dz);
    const idealDist = kind === 'punch' ? 1.85 : kind === 'kick' ? 2.35 : 5.2;
    const maxWarpStep = kind === 'punch' ? 4.8 : kind === 'kick' ? 5.6 : 2.8;
    if (dist > idealDist && dist < 14.5) {
      const step = Math.min(maxWarpStep, dist - idealDist);
      const nx = dx / Math.max(0.001, dist);
      const nz = dz / Math.max(0.001, dist);
      state.warpActive = true;
      state.warpElapsed = 0;
      state.warpDuration = maxAnimDur * 0.44;
      state.warpStartPos.copy(attackerPos);
      state.warpGoalPos.set(attackerPos.x + nx * step, attackerPos.y, attackerPos.z + nz * step);
    } else {
      state.warpActive = false;
    }
    state.warpTargetPos.copy(targetPos);
  } else {
    state.warpActive = false;
  }
}

/** Apply directional Active Ragdoll impulse on hit (head/chest/limb whip + muscle slump) */
export function applyFighterImpulse(
  state: FighterAnimState,
  hitDir: THREE.Vector3,
  facingYaw: number,
  strength: number, // 0.3..1.8
  zone: 'head' | 'torso' | 'low' = 'torso',
) {
  if (state.ragdollKO) return;
  const fwdX = Math.sin(facingYaw);
  const fwdZ = Math.cos(facingYaw);
  const rightX = Math.cos(facingYaw);
  const rightZ = -Math.sin(facingYaw);
  const hitFromFront = hitDir.x * fwdX + hitDir.z * fwdZ; // negative = struck in chest/face
  const hitFromSide = hitDir.x * rightX + hitDir.z * rightZ;

  // Drop PD muscle strength briefly so limbs react loosely like an active ragdoll!
  state.muscleStrength = Math.min(state.muscleStrength, clamp(0.58 - strength * 0.24, 0.22, 0.58));
  state.hitStaggerTimer = Math.max(state.hitStaggerTimer, clamp(0.26 + strength * 0.22, 0.26, 0.62));
  state.hitStaggerMax = state.hitStaggerTimer;

  // Inject angular velocity directly into anatomical joints (inverse direction = push away)
  const backSign = hitFromFront < 0 ? -1 : 1; // negative hitDir·fwd => pushed backward (spine pitches -X)
  const sideSign = hitFromSide >= 0 ? -1 : 1;

  if (zone === 'head') {
    state.poseVel[IDX_HEAD_RX] += backSign * 14 * strength;
    state.poseVel[IDX_HEAD_RY] += sideSign * 10 * strength;
    state.poseVel[IDX_CHEST_RX] += backSign * 7 * strength;
    state.poseVel[IDX_SPINE_RX] += backSign * 5 * strength;
  } else if (zone === 'low') {
    state.poseVel[IDX_PELVIS_RX] += backSign * -5 * strength;
    state.poseVel[IDX_SPINE_RX] += backSign * -7 * strength;
    state.poseVel[IDX_LLEG_SX] += backSign * 9 * strength;
    state.poseVel[IDX_RLEG_SX] -= backSign * 7 * strength;
  } else {
    state.poseVel[IDX_SPINE_RX] += backSign * 9.5 * strength;
    state.poseVel[IDX_CHEST_RX] += backSign * 10.5 * strength;
    state.poseVel[IDX_CHEST_RY] += sideSign * 8 * strength;
    state.poseVel[IDX_HEAD_RX] += backSign * 8 * strength;
  }

  // Arms fly outward instinctively to catch balance (protective active ragdoll reflex)
  state.poseVel[IDX_LARM_SZ] -= 6.5 * strength;
  state.poseVel[IDX_RARM_SZ] += 6.5 * strength;
  state.poseVel[IDX_LARM_SX] -= 5.2 * strength;
  state.poseVel[IDX_RARM_SX] -= 4.8 * strength;
  state.poseVel[IDX_LARM_EX] -= 5.0 * strength;
  state.poseVel[IDX_RARM_EX] -= 4.5 * strength;

  state.rootPitchVel += backSign * 1.45 * strength;
  state.rootRollVel += sideSign * 1.1 * strength;
  state.lFootLocked = false;
  state.rFootLocked = false;
}

/** Trigger full KO Active Ragdoll collapse with ground bounce & tumbling limb flop */
export function triggerFighterRagdollKO(
  state: FighterAnimState,
  hitDir: THREE.Vector3,
  vel: THREE.Vector3,
  facingYaw: number,
) {
  if (state.ragdollKO) return;
  state.ragdollKO = true;
  state.ragdollSettleTimer = 0;
  state.muscleStrength = 0.09; // mostly limp with tiny residual joint damping
  state.flipActive = false;
  state.warpActive = false;
  state.jumpAnticQueued = false;
  state.lFootLocked = false;
  state.rFootLocked = false;

  const fwdX = Math.sin(facingYaw);
  const fwdZ = Math.cos(facingYaw);
  const rightX = Math.cos(facingYaw);
  const rightZ = -Math.sin(facingYaw);
  const fromFront = hitDir.x * fwdX + hitDir.z * fwdZ < 0;
  const fromRight = hitDir.x * rightX + hitDir.z * rightZ >= 0;

  // Launch body back & slightly up so KO tumbles visibly across the stone arena
  vel.x = hitDir.x * 11.5;
  vel.z = hitDir.z * 11.5;
  vel.y = 6.2;

  state.rootPitchVel = (fromFront ? -1 : 1) * (5.4 + Math.random() * 2.2);
  state.rootRollVel = (fromRight ? -1 : 1) * (1.8 + Math.random() * 1.6);
  state.ragdollGroundYawSpin = (fromRight ? 1 : -1) * (1.4 + Math.random() * 1.5);
  state.ragdollBounceY = 0;
  state.ragdollBounceVy = 0;

  // Flail limbs wildly during launch
  state.poseVel[IDX_LARM_SX] = -9 - Math.random() * 5;
  state.poseVel[IDX_RARM_SX] = -7 - Math.random() * 6;
  state.poseVel[IDX_LARM_SZ] = -7 - Math.random() * 4;
  state.poseVel[IDX_RARM_SZ] = 7 + Math.random() * 4;
  state.poseVel[IDX_LLEG_SX] = -6 - Math.random() * 5;
  state.poseVel[IDX_RLEG_SX] = 4 + Math.random() * 5;
  state.poseVel[IDX_LLEG_EX] = 8 + Math.random() * 4;
  state.poseVel[IDX_RLEG_EX] = 6 + Math.random() * 4;
  state.poseVel[IDX_HEAD_RX] = (fromFront ? -1 : 1) * 12;
  state.poseVel[IDX_SPINE_RX] = (fromFront ? -1 : 1) * 8;
}

/** Step all 17 fighting animation & physics systems for one arena fighter */
export function stepFighterAnim(
  rig: HumanSkeletonRig,
  state: FighterAnimState,
  input: FighterStepInput,
) {
  const { pos, vel, facingYaw, time, attackAnim, attackMaxAnim, attackKind, actorId } = input;
  const dt = Math.min(0.05, Math.max(0.001, input.dt));
  const pose = state.targetPose;

  // ------------------------------------------------------------------
  // 1. KO ACTIVE RAGDOLL BRANCH (Physics tumble, ground bounce, settle)
  // ------------------------------------------------------------------
  if (state.ragdollKO) {
    state.mode = 'ragdoll';
    state.ragdollSettleTimer += dt;
    // Ground friction & air physics
    const grounded = pos.y <= 0.16;
    if (grounded) {
      if (vel.y < -2.6) {
        vel.y = -vel.y * 0.28; // stone floor bounce!
        state.rootRollVel *= 0.65;
        state.poseVel[IDX_LARM_SX] += (Math.random() - 0.5) * 4;
        state.poseVel[IDX_RARM_SX] += (Math.random() - 0.5) * 4;
      } else {
        vel.y = 0;
        pos.y = 0.14;
      }
      const fric = Math.exp(-7.5 * dt);
      vel.x *= fric;
      vel.z *= fric;
      state.ragdollGroundYawSpin *= Math.exp(-5.0 * dt);
    } else {
      vel.y -= ARENA_GRAVITY * 0.85 * dt;
    }
    pos.addScaledVector(vel, dt);
    if (pos.y < 0.14) {
      pos.y = 0.14;
      if (vel.y < -2.2) vel.y = -vel.y * 0.26;
      else vel.y = 0;
    }

    // Clamp inside arena radius
    const pr = Math.hypot(pos.x, pos.z);
    if (pr > 28.5) {
      pos.x *= 28.5 / pr;
      pos.z *= 28.5 / pr;
      vel.x *= -0.35;
      vel.z *= -0.35;
    }

    // Tumble root toward flat on ground (±PI/2 pitch)
    const targetFlatPitch = state.rootPitch < 0 ? -Math.PI * 0.48 : Math.PI * 0.48;
    const pitchDiff = targetFlatPitch - state.rootPitch;
    state.rootPitchVel += (pitchDiff * (grounded ? 26 : 3.2) - state.rootPitchVel * (grounded ? 6.5 : 1.2)) * dt;
    state.rootPitch += state.rootPitchVel * dt;
    state.rootRollVel += (-state.rootRoll * (grounded ? 18 : 2.5) - state.rootRollVel * 5.2) * dt;
    state.rootRoll += state.rootRollVel * dt;

    // Limp sprawled target pose for PD ragdoll
    pose.fill(0);
    pose[IDX_PELVIS_Y] = 0.94;
    pose[IDX_SPINE_RX] = state.rootPitch < 0 ? -0.14 : 0.16;
    pose[IDX_HEAD_RX] = state.rootPitch < 0 ? -0.28 : 0.22;
    pose[IDX_HEAD_RY] = Math.sin(actorId.length * 1.9) * 0.35;
    pose[IDX_LARM_SX] = -0.35;
    pose[IDX_LARM_SZ] = -0.82;
    pose[IDX_LARM_EX] = -0.38;
    pose[IDX_RARM_SX] = -0.18;
    pose[IDX_RARM_SZ] = 0.74;
    pose[IDX_RARM_EX] = -0.46;
    pose[IDX_LLEG_SX] = -0.18;
    pose[IDX_LLEG_SZ] = -0.22;
    pose[IDX_LLEG_EX] = 0.34;
    pose[IDX_RLEG_SX] = 0.08;
    pose[IDX_RLEG_SZ] = 0.26;
    pose[IDX_RLEG_EX] = 0.48;

    // Soft PD ragdoll joint integration (very low muscle strength -> floppy settle!)
    for (let i = 0; i < BONE_COUNT; i++) {
      const kp = i === IDX_PELVIS_Y ? 120 : 18;
      const kd = i === IDX_PELVIS_Y ? 18 : 4.2;
      const acc = kp * (pose[i] - state.currPose[i]) - kd * state.poseVel[i];
      state.poseVel[i] += acc * dt;
      state.currPose[i] += state.poseVel[i] * dt;
    }

    // Apply transform grounded neatly on stone floor
    rig.root.position.set(pos.x, pos.y + Math.sin(Math.abs(state.rootPitch)) * 0.14, pos.z);
    rig.root.rotation.order = 'YXZ';
    rig.root.rotation.set(state.rootPitch, facingYaw + state.ragdollGroundYawSpin * 0.15, state.rootRoll);
    applyPoseArrayToRig(rig, state.currPose);
    rig.auraRing.visible = false;
    (rig.weaponGlow.material as THREE.MeshBasicMaterial).opacity = 0;
    if (rig.cloak) {
      rig.cloak.rotation.x = 0.08;
    }
    return;
  }

  rig.auraRing.visible = true;

  // ------------------------------------------------------------------
  // 2. JUMP ANTICIPATION, HANG TIME, LANDING RECOVERY & MOTION WARPING
  // ------------------------------------------------------------------
  if (state.jumpAnticQueued) {
    state.jumpAnticTimer -= dt;
    if (state.jumpAnticTimer <= 0) {
      state.jumpAnticQueued = false;
      state.jumpAnticTimer = 0;
      vel.y = 14.8; // launch after coil dip!
      state.lFootLocked = false;
      state.rFootLocked = false;
      input.onJumpLaunch?.();
    }
  }

  const grounded = pos.y <= 0.06 && vel.y <= 0.2;
  if (!grounded) {
    state.airTime += dt;
    state.lastAirVy = vel.y;
    // HANG TIME: soften gravity near jump apex for crisp readable aerial arc
    if (Math.abs(vel.y) < 4.2 && !state.flipActive) {
      vel.y += ARENA_GRAVITY * 0.34 * dt; // offsets part of engine's gravity
    }
  } else {
    if (!state.wasGrounded && state.airTime > 0.08) {
      // LANDING RECOVERY scaled by impact vertical speed!
      const impact = clamp(Math.abs(state.lastAirVy) / 17.0, 0.28, 1.0);
      state.landingStrength = impact;
      state.landingMaxDur = 0.18 + impact * 0.22;
      state.landingTimer = state.landingMaxDur;
      state.flipActive = false;
      state.flipProgress = 0;
      // Re-anchor foot locks on touchdown
      state.lFootLockPos.set(pos.x - Math.cos(facingYaw) * 0.14, SOLE_BELOW_ANKLE, pos.z + Math.sin(facingYaw) * 0.14);
      state.rFootLockPos.set(pos.x + Math.cos(facingYaw) * 0.14, SOLE_BELOW_ANKLE, pos.z - Math.sin(facingYaw) * 0.14);
      state.lFootLocked = true;
      state.rFootLocked = true;
      input.onLand?.(Math.abs(state.lastAirVy));
    }
    state.airTime = 0;
    state.flipActive = false;
    state.flipProgress = 0;
  }
  state.wasGrounded = grounded;

  if (state.landingTimer > 0) {
    state.landingTimer = Math.max(0, state.landingTimer - dt);
  }

  // Advance Flip rotation
  if (state.flipActive) {
    state.flipProgress += dt / Math.max(0.25, state.flipDuration);
    if (state.flipProgress >= 1) {
      state.flipProgress = 1;
      state.flipActive = false;
    }
  }

  // Motion Warping: smoothly pull attacker into ideal strike range during attack windup->impact
  if (state.warpActive && attackAnim > 0) {
    state.warpElapsed += dt;
    const wt = clamp(state.warpElapsed / Math.max(0.05, state.warpDuration), 0, 1);
    const eased = 1 - Math.pow(1 - wt, 3);
    pos.x = THREE.MathUtils.lerp(state.warpStartPos.x, state.warpGoalPos.x, eased * 0.92 + wt * 0.08);
    pos.z = THREE.MathUtils.lerp(state.warpStartPos.z, state.warpGoalPos.z, eased * 0.92 + wt * 0.08);
    if (wt >= 1) state.warpActive = false;
  } else if (attackAnim <= 0) {
    state.warpActive = false;
  }

  // ------------------------------------------------------------------
  // 3. VELOCITY DECOMPOSITION, ACCELERATION, TURN RATE & ADDITIVE LEAN
  // ------------------------------------------------------------------
  const horizSpeed = Math.hypot(vel.x, vel.z);
  const moveAmt = clamp(horizSpeed / 11.5, 0, 1.35);
  const fwdX = Math.sin(facingYaw);
  const fwdZ = Math.cos(facingYaw);
  const rightX = Math.cos(facingYaw);
  const rightZ = -Math.sin(facingYaw);

  const fwdSpeed = vel.x * fwdX + vel.z * fwdZ;
  const sideSpeed = vel.x * rightX + vel.z * rightZ;
  const gaitSign = fwdSpeed < -1.2 ? -1 : 1; // backward walk / retreat gait

  const rawAx = (vel.x - state.prevVelX) / dt;
  const rawAz = (vel.z - state.prevVelZ) / dt;
  state.prevVelX = vel.x;
  state.prevVelZ = vel.z;
  state.accelX = THREE.MathUtils.damp(state.accelX, clamp(rawAx, -60, 60), 10, dt);
  state.accelZ = THREE.MathUtils.damp(state.accelZ, clamp(rawAz, -60, 60), 10, dt);

  const dYaw = wrapAngle(facingYaw - state.prevYaw);
  state.prevYaw = facingYaw;
  state.turnRate = THREE.MathUtils.damp(state.turnRate, clamp(dYaw / dt, -14, 14), 10, dt);

  // Additive lean (acceleration surge + lateral strafe + centrifugal banking)
  const localAccelFwd = state.accelX * fwdX + state.accelZ * fwdZ;
  const localAccelRight = state.accelX * rightX + state.accelZ * rightZ;
  const targetLeanFwd = clamp(moveAmt * 0.16 + localAccelFwd * 0.0052, -0.22, 0.34);
  const targetLeanSide = clamp(-localAccelRight * 0.0046 - state.turnRate * moveAmt * 0.028 - sideSpeed * 0.012, -0.28, 0.28);
  state.leanForward = THREE.MathUtils.damp(state.leanForward, targetLeanFwd, 12, dt);
  state.leanSide = THREE.MathUtils.damp(state.leanSide, targetLeanSide, 12, dt);

  // Stride Warping: advance gait phase strictly proportional to ground speed / stride length!
  const strideLen = 1.65 + moveAmt * 1.15; // longer strides when sprinting
  const cycleSpeed = horizSpeed / strideLen;
  if (grounded && horizSpeed > 0.35) {
    state.gaitPhase += cycleSpeed * Math.PI * 2 * dt * gaitSign;
  } else if (grounded) {
    // Gently rest toward neutral stance
    state.gaitPhase = THREE.MathUtils.damp(state.gaitPhase, Math.round(state.gaitPhase / Math.PI) * Math.PI, 4, dt);
  }
  state.lastSpeed = horizSpeed;

  // Hit stagger / Active Ragdoll muscle recovery
  if (state.hitStaggerTimer > 0) {
    state.hitStaggerTimer = Math.max(0, state.hitStaggerTimer - dt);
  }
  state.muscleStrength = THREE.MathUtils.damp(state.muscleStrength, 1.0, state.hitStaggerTimer > 0 ? 1.8 : 7.5, dt);
  state.rootPitchVel += (-state.rootPitch * 42 - state.rootPitchVel * 8.5) * dt;
  state.rootPitch += state.rootPitchVel * dt;
  state.rootRollVel += (-state.rootRoll * 42 - state.rootRollVel * 8.5) * dt;
  state.rootRoll += state.rootRollVel * dt;

  // ------------------------------------------------------------------
  // 4. DETERMINE CURRENT ANIMATION MODE & TRIGGER INERTIALIZATION
  // ------------------------------------------------------------------
  let newMode: FighterAnimMode = 'idle';
  if (state.hitStaggerTimer > 0.08 && attackAnim <= 0) newMode = 'hit';
  else if (attackAnim > 0) newMode = 'attack';
  else if (state.flipActive) newMode = 'flip';
  else if (state.jumpAnticQueued) newMode = 'jump_antic';
  else if (!grounded) newMode = 'air';
  else if (state.landingTimer > 0.04) newMode = 'land';
  else if (horizSpeed > 0.75) newMode = 'run';
  else newMode = 'idle';

  if (state.initialized && newMode !== state.mode) {
    const omega =
      newMode === 'attack' ? 24 :
      newMode === 'flip' ? 20 :
      newMode === 'hit' ? 28 :
      newMode === 'jump_antic' ? 26 :
      newMode === 'land' ? 22 :
      16;
    captureInertialization(state, omega);
    state.prevMode = state.mode;
    state.mode = newMode;
  } else {
    state.mode = newMode;
  }

  // ------------------------------------------------------------------
  // 5. BUILD TARGET POSE (Gait, Counter-Rotation, Anticipation, Flip,
  //    Hang Time, Landing Recovery, Kinetic Chain Attacks)
  // ------------------------------------------------------------------
  const breath = Math.sin(time * 2.4 + actorId.length) * 0.022;
  const sinG = Math.sin(state.gaitPhase);
  const cosG = Math.cos(state.gaitPhase);
  const runW = grounded ? clamp(moveAmt, 0, 1) : 0;

  pose.fill(0);
  pose[IDX_PELVIS_Y] = PELVIS_REST_Y - 0.02 + Math.abs(Math.sin(time * 2.2)) * 0.008;

  // Athletic combat guard idle base
  pose[IDX_SPINE_RX] = 0.08;
  pose[IDX_SPINE_RY] = -0.18;
  pose[IDX_CHEST_RY] = 0.08;
  pose[IDX_HEAD_RY] = 0.1;
  pose[IDX_LARM_SX] = -0.68;
  pose[IDX_LARM_SY] = -0.18;
  pose[IDX_LARM_SZ] = -0.22;
  pose[IDX_LARM_EX] = -1.18 + breath * 1.4;
  pose[IDX_RARM_SX] = -0.82;
  pose[IDX_RARM_SY] = 0.16;
  pose[IDX_RARM_SZ] = 0.24;
  pose[IDX_RARM_EX] = -1.32 - breath * 1.4;

  // Gait + Counter Rotation (opposing pelvis/spine/chest/head torsion!)
  if (runW > 0.02 && !state.flipActive) {
    const bounce = Math.abs(cosG) * 0.055 * runW;
    pose[IDX_PELVIS_Y] = PELVIS_REST_Y - 0.035 * runW + bounce;
    // Pelvic obliquity (dip toward swing leg) + yaw driving the stride
    pose[IDX_PELVIS_RY] = -sinG * 0.16 * runW;
    pose[IDX_PELVIS_RZ] = sinG * 0.045 * runW;

    // Counter-rotation up the torso to stabilize head & eyes on target!
    pose[IDX_SPINE_RX] = 0.08 + runW * 0.14;
    pose[IDX_SPINE_RY] = sinG * 0.18 * runW;
    pose[IDX_SPINE_RZ] = -sinG * 0.035 * runW;
    pose[IDX_CHEST_RY] = sinG * 0.14 * runW;
    pose[IDX_HEAD_RX] = -0.08 * runW;
    pose[IDX_HEAD_RY] = -sinG * 0.16 * runW;

    // Arm pumping opposite legs (with sprint drive when fast!)
    const pump = sinG * (0.62 + 0.32 * runW) * runW;
    pose[IDX_LARM_SX] = THREE.MathUtils.lerp(pose[IDX_LARM_SX], pump - 0.16 * runW, runW);
    pose[IDX_LARM_EX] = THREE.MathUtils.lerp(pose[IDX_LARM_EX], -0.95 - Math.max(0, -sinG) * 0.52 * runW, runW);
    pose[IDX_LARM_SZ] = -0.22 - 0.08 * runW;
    pose[IDX_RARM_SX] = THREE.MathUtils.lerp(pose[IDX_RARM_SX], -pump - 0.16 * runW, runW);
    pose[IDX_RARM_EX] = THREE.MathUtils.lerp(pose[IDX_RARM_EX], -0.95 - Math.max(0, sinG) * 0.52 * runW, runW);
    pose[IDX_RARM_SZ] = 0.22 + 0.08 * runW;

    // Fallback FK leg angles (overridden smoothly by Foot-Lock IK below when grounded)
    pose[IDX_LLEG_SX] = -sinG * 0.72 * runW;
    pose[IDX_LLEG_EX] = Math.max(0.05, sinG * 0.85 + 0.18 * runW);
    pose[IDX_RLEG_SX] = sinG * 0.72 * runW;
    pose[IDX_RLEG_EX] = Math.max(0.05, -sinG * 0.85 + 0.18 * runW);
  }

  // Additive Lean layered smoothly across pelvis/spine/chest
  pose[IDX_SPINE_RX] += state.leanForward * 0.58;
  pose[IDX_CHEST_RX] += state.leanForward * 0.42;
  pose[IDX_PELVIS_RZ] += state.leanSide * 0.4;
  pose[IDX_SPINE_RZ] += state.leanSide * 0.45;
  pose[IDX_CHEST_RZ] += state.leanSide * 0.25;
  pose[IDX_HEAD_RX] -= state.leanForward * 0.52;

  // Jump Anticipation crouch dip (squash & coil!)
  if (state.jumpAnticQueued) {
    const u = 1 - state.jumpAnticTimer / 0.068;
    const dip = Math.sin(u * Math.PI * 0.75);
    pose[IDX_PELVIS_Y] -= dip * 0.26;
    pose[IDX_SPINE_RX] += dip * 0.36;
    pose[IDX_CHEST_RX] += dip * 0.16;
    pose[IDX_HEAD_RX] -= dip * 0.28;
    pose[IDX_LARM_SX] = 0.48 * dip;
    pose[IDX_RARM_SX] = 0.48 * dip;
    pose[IDX_LARM_EX] = -0.35;
    pose[IDX_RARM_EX] = -0.35;
    pose[IDX_LLEG_SX] = -0.68 * dip;
    pose[IDX_LLEG_EX] = 1.24 * dip;
    pose[IDX_LLEG_HX] = -0.45 * dip;
    pose[IDX_RLEG_SX] = -0.68 * dip;
    pose[IDX_RLEG_EX] = 1.24 * dip;
    pose[IDX_RLEG_HX] = -0.45 * dip;
  }

  // Airborne & Hang Time pose (dynamic launch stretch -> apex balance -> descent tuck!)
  if (!grounded && !state.flipActive) {
    const apexAmt = clamp(1 - Math.abs(vel.y) / 9.5, 0, 1); // peaks at hang time!
    const rising = vel.y > 1.5;
    pose[IDX_PELVIS_Y] = PELVIS_REST_Y + apexAmt * 0.04;
    pose[IDX_SPINE_RX] = rising ? 0.16 : -0.06;
    pose[IDX_LLEG_SX] = rising ? -0.92 : -0.34 - apexAmt * 0.28;
    pose[IDX_LLEG_EX] = rising ? 1.48 : 0.46 + apexAmt * 0.42;
    pose[IDX_LLEG_HX] = rising ? 0.38 : -0.18;
    pose[IDX_RLEG_SX] = rising ? -0.22 : -0.58;
    pose[IDX_RLEG_EX] = rising ? 0.62 : 0.72 + apexAmt * 0.25;
    pose[IDX_RLEG_HX] = 0.22;
    pose[IDX_LARM_SX] = -0.75 - apexAmt * 0.65;
    pose[IDX_LARM_SZ] = -0.58 - apexAmt * 0.45;
    pose[IDX_LARM_EX] = -0.55;
    pose[IDX_RARM_SX] = -0.42 - apexAmt * 0.65;
    pose[IDX_RARM_SZ] = 0.62 + apexAmt * 0.45;
    pose[IDX_RARM_EX] = -0.62;
  }

  // Acrobatic 360° Front / Back Flip tuck pose!
  let flipPitchAdd = 0;
  let flipRollAdd = 0;
  if (state.flipActive) {
    const p = state.flipProgress;
    // Ease-in-out with slight apex pause for dramatic comic-book hang time!
    const smoothP = p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2;
    flipPitchAdd = state.flipDir * smoothP * Math.PI * 2;
    flipRollAdd = state.flipSideRoll * Math.sin(p * Math.PI);
    const tuck = Math.sin(Math.pow(p, 0.8) * Math.PI); // tight tuck mid-flip, opens before landing!
    pose[IDX_PELVIS_Y] = PELVIS_REST_Y + tuck * 0.08;
    pose[IDX_SPINE_RX] = tuck * 0.58 * state.flipDir;
    pose[IDX_CHEST_RX] = tuck * 0.38 * state.flipDir;
    pose[IDX_HEAD_RX] = tuck * 0.42 * state.flipDir;
    pose[IDX_LLEG_SX] = -1.65 * tuck - 0.15;
    pose[IDX_LLEG_EX] = 2.05 * tuck + 0.15;
    pose[IDX_RLEG_SX] = -1.55 * tuck - 0.15;
    pose[IDX_RLEG_EX] = 1.98 * tuck + 0.15;
    pose[IDX_LARM_SX] = -1.35 * tuck;
    pose[IDX_LARM_SZ] = -0.25;
    pose[IDX_LARM_EX] = -1.45 * tuck;
    pose[IDX_RARM_SX] = -1.35 * tuck;
    pose[IDX_RARM_SZ] = 0.25;
    pose[IDX_RARM_EX] = -1.45 * tuck;
  }

  // Landing Recovery (impact-scaled crouch absorbing kinetic energy!)
  if (state.landingTimer > 0 && grounded) {
    const lt = 1 - state.landingTimer / Math.max(0.08, state.landingMaxDur);
    // Sharp drop then damped spring rise
    const comp = Math.sin(lt * Math.PI) * (1 - lt * 0.45) * state.landingStrength;
    pose[IDX_PELVIS_Y] -= comp * 0.32;
    pose[IDX_SPINE_RX] += comp * 0.34;
    pose[IDX_CHEST_RX] += comp * 0.18;
    pose[IDX_HEAD_RX] -= comp * 0.24;
    pose[IDX_LARM_SZ] -= comp * 0.46;
    pose[IDX_RARM_SZ] += comp * 0.46;
    pose[IDX_LARM_SX] -= comp * 0.22;
    pose[IDX_RARM_SX] -= comp * 0.22;
    pose[IDX_LLEG_SX] = Math.min(pose[IDX_LLEG_SX], -comp * 0.72);
    pose[IDX_LLEG_EX] = Math.max(pose[IDX_LLEG_EX], comp * 1.28);
    pose[IDX_RLEG_SX] = Math.min(pose[IDX_RLEG_SX], -comp * 0.72);
    pose[IDX_RLEG_EX] = Math.max(pose[IDX_RLEG_EX], comp * 1.28);
  }

  // Combat Attacks with ANTICIPATION + KINETIC CHAIN wave (ground -> pelvis -> spine -> chest -> clavicle -> arm -> fist!)
  let activeAtkHand: 'left' | 'right' | 'both' | 'none' = 'none';
  if (attackAnim > 0) {
    const t = clamp(1 - attackAnim / Math.max(0.05, attackMaxAnim), 0, 1);

    if (attackKind === 'punch') {
      const isLeft = state.comboParity === 1;
      const sgn = isLeft ? 1 : -1;
      activeAtkHand = isLeft ? 'left' : 'right';

      // Anticipation coil (0..0.24)
      const antic = kineticWave(t, 0.0, 0.14, 0.28);
      // Staggered proximal-to-distal kinetic chain!
      const wPelvis = kineticWave(t, 0.14, 0.34, 0.85);
      const wSpine = kineticWave(t, 0.19, 0.40, 0.90);
      const wChest = kineticWave(t, 0.24, 0.45, 0.94);
      const wClav = kineticWave(t, 0.28, 0.48, 0.96);
      const wArm = kineticWave(t, 0.30, 0.50, 0.98);

      pose[IDX_PELVIS_Y] = PELVIS_REST_Y - 0.06 - wPelvis * 0.04;
      pose[IDX_PELVIS_RY] = sgn * (-0.28 * antic + 0.36 * wPelvis);
      pose[IDX_SPINE_RX] = 0.06 + wSpine * 0.18 - antic * 0.08;
      pose[IDX_SPINE_RY] = sgn * (-0.34 * antic + 0.42 * wSpine);
      pose[IDX_CHEST_RY] = sgn * (-0.22 * antic + 0.34 * wChest);
      pose[IDX_HEAD_RX] = -0.08 * wChest;
      pose[IDX_HEAD_RY] = -sgn * (0.48 * wChest - 0.28 * antic); // eyes stay locked on foe!

      // Rear-foot power drive stance
      pose[IDX_LLEG_SX] = isLeft ? 0.34 * wPelvis : -0.42 * wPelvis;
      pose[IDX_LLEG_EX] = 0.24 + wPelvis * 0.14;
      pose[IDX_RLEG_SX] = isLeft ? -0.42 * wPelvis : 0.34 * wPelvis;
      pose[IDX_RLEG_EX] = 0.24 + wPelvis * 0.14;

      if (isLeft) {
        pose[IDX_LCLAV_RZ] = -0.18 * wClav;
        pose[IDX_LARM_SX] = -0.35 + antic * 0.65 - wArm * 1.48;
        pose[IDX_LARM_SY] = 0.12 * wArm;
        pose[IDX_LARM_SZ] = -0.22 * antic - 0.04;
        pose[IDX_LARM_EX] = -1.35 * antic - 0.12 * (1 - antic) - (1 - wArm) * 0.85;
        // Guard hand tucked tight to jaw
        pose[IDX_RARM_SX] = -1.05;
        pose[IDX_RARM_SY] = 0.35;
        pose[IDX_RARM_SZ] = 0.28;
        pose[IDX_RARM_EX] = -1.62;
      } else {
        pose[IDX_RCLAV_RZ] = 0.18 * wClav;
        pose[IDX_RARM_SX] = -0.35 + antic * 0.65 - wArm * 1.48;
        pose[IDX_RARM_SY] = -0.12 * wArm;
        pose[IDX_RARM_SZ] = 0.22 * antic + 0.04;
        pose[IDX_RARM_EX] = -1.35 * antic - 0.12 * (1 - antic) - (1 - wArm) * 0.85;
        // Guard hand tucked tight to jaw
        pose[IDX_LARM_SX] = -1.05;
        pose[IDX_LARM_SY] = -0.35;
        pose[IDX_LARM_SZ] = -0.28;
        pose[IDX_LARM_EX] = -1.62;
      }
      (rig.weaponGlow.material as THREE.MeshBasicMaterial).opacity = 0.65 * wArm;
      rig.weaponGlow.scale.setScalar(0.95 + wArm * 0.55);
    } else if (attackKind === 'kick') {
      // Roundhouse Kick: pivot foot -> open hip -> chamber knee -> whip shin!
      const antic = kineticWave(t, 0.0, 0.18, 0.32);
      const wHip = kineticWave(t, 0.18, 0.42, 0.90);
      const wWhip = kineticWave(t, 0.26, 0.50, 0.86);

      pose[IDX_PELVIS_Y] = PELVIS_REST_Y + wHip * 0.06 - antic * 0.06;
      pose[IDX_PELVIS_RY] = -0.52 * wHip + 0.22 * antic;
      pose[IDX_PELVIS_RZ] = -0.24 * wHip;
      pose[IDX_SPINE_RX] = -0.30 * wHip + 0.14 * antic;
      pose[IDX_SPINE_RY] = 0.26 * wHip;
      pose[IDX_CHEST_RY] = 0.28 * wHip;
      pose[IDX_CHEST_RZ] = -0.16 * wHip;
      pose[IDX_HEAD_RX] = 0.18 * wHip;
      pose[IDX_HEAD_RY] = -0.36 * wHip;

      // Planted left leg pivots & locks
      pose[IDX_LLEG_SX] = 0.16 * wHip;
      pose[IDX_LLEG_SY] = -0.38 * wHip;
      pose[IDX_LLEG_SZ] = -0.06;
      pose[IDX_LLEG_EX] = 0.12 + antic * 0.22;

      // Kicking right leg: chamber tight during anticipation, snap straight on whip!
      pose[IDX_RLEG_SX] = -0.78 * antic - 1.82 * wHip;
      pose[IDX_RLEG_SY] = 0.22 * wHip;
      pose[IDX_RLEG_SZ] = 0.34 * wHip;
      pose[IDX_RLEG_EX] = 1.65 * antic + 0.14 * wWhip + (1 - wWhip) * 0.92;
      pose[IDX_RLEG_HX] = 0.35 * wWhip;

      // Dynamic boxing guard counterbalancing the kick
      pose[IDX_LARM_SX] = -0.95;
      pose[IDX_LARM_SZ] = -0.48;
      pose[IDX_LARM_EX] = -1.25;
      pose[IDX_RARM_SX] = 0.22 * wHip - 0.38;
      pose[IDX_RARM_SZ] = 0.56 * wHip + 0.2;
      pose[IDX_RARM_EX] = -0.82;
      (rig.weaponGlow.material as THREE.MeshBasicMaterial).opacity = 0.32 * wWhip;
      rig.weaponGlow.scale.setScalar(0.88 + wWhip * 0.25);
    } else {
      // Signature Special / Ultimate Power pose with charge anticipation & kinetic blast!
      const antic = kineticWave(t, 0.0, 0.18, 0.30);
      const wPower = kineticWave(t, 0.18, 0.44, 0.96);
      activeAtkHand = actorId === 'cap' || actorId === 'thor' ? 'right' : 'both';

      pose[IDX_PELVIS_Y] = PELVIS_REST_Y - 0.07 * (antic + wPower * 0.6);
      pose[IDX_SPINE_RX] = -0.18 * antic + 0.22 * wPower;
      pose[IDX_CHEST_RX] = -0.12 * antic + 0.10 * wPower;
      pose[IDX_LLEG_SX] = -0.44 * wPower;
      pose[IDX_LLEG_EX] = 0.38 * wPower;
      pose[IDX_RLEG_SX] = 0.34 * wPower;
      pose[IDX_RLEG_EX] = 0.26 * wPower;

      if (actorId === 'thor') {
        pose[IDX_RARM_SX] = -2.65 * wPower - 0.35 * antic;
        pose[IDX_RARM_SZ] = 0.26;
        pose[IDX_RARM_EX] = -0.14;
        pose[IDX_LARM_SX] = -0.65 * wPower;
        pose[IDX_LARM_SZ] = -0.35;
        pose[IDX_LARM_EX] = -0.85;
      } else if (actorId === 'cap') {
        pose[IDX_SPINE_RY] = -0.45 * antic + 0.72 * wPower;
        pose[IDX_CHEST_RY] = -0.28 * antic + 0.45 * wPower;
        pose[IDX_RARM_SX] = -1.46 * wPower;
        pose[IDX_RARM_SY] = -0.5 + t * 1.1;
        pose[IDX_RARM_SZ] = 0.28;
        pose[IDX_RARM_EX] = -0.12;
        pose[IDX_LARM_SX] = 0.25 * wPower;
        pose[IDX_LARM_SZ] = -0.38;
        pose[IDX_LARM_EX] = -0.85;
      } else {
        // Twin repulsor / web-shoot / plasma lance charge -> forward thrust!
        pose[IDX_LARM_SX] = -0.3 + antic * 0.48 - 1.48 * wPower;
        pose[IDX_LARM_EX] = -1.3 * antic - 0.12 * wPower;
        pose[IDX_RARM_SX] = -0.3 + antic * 0.48 - 1.48 * wPower;
        pose[IDX_RARM_EX] = -1.3 * antic - 0.12 * wPower;
      }
      (rig.weaponGlow.material as THREE.MeshBasicMaterial).opacity = 0.95 * Math.max(antic * 0.6, wPower);
      rig.weaponGlow.scale.setScalar(1.1 + wPower * 0.6 + Math.sin(time * 32) * 0.22);
    }
  } else {
    (rig.weaponGlow.material as THREE.MeshBasicMaterial).opacity = 0.28 + Math.sin(time * 6) * 0.12;
    rig.weaponGlow.scale.setScalar(0.82);
  }

  // ------------------------------------------------------------------
  // 6. WORLD-SPACE FOOT LOCKING + ANALYTICAL 2-BONE LEG IK
  // ------------------------------------------------------------------
  const allowLegIK = grounded && !state.flipActive && attackKind !== 'kick';
  const attackSuppressKick = attackAnim > 0 && attackKind === 'kick';
  if (allowLegIK && !attackSuppressKick) {
    // Determine stance vs swing from gait phase (only when walking/running)
    const isMoving = horizSpeed > 0.65 && attackAnim <= 0;
    const lStance = !isMoving || sinG >= -0.05;
    const rStance = !isMoving || sinG <= 0.05;

    const hipLX = pos.x - rightX * HIP_OFFSET_X;
    const hipLZ = pos.z - rightZ * HIP_OFFSET_X;
    const hipRX = pos.x + rightX * HIP_OFFSET_X;
    const hipRZ = pos.z + rightZ * HIP_OFFSET_X;

    // Update foot locks for Left & Right feet
    const updateFoot = (
      sideSign: -1 | 1,
      isStance: boolean,
      wasStance: boolean,
      lockPos: THREE.Vector3,
      liftStart: THREE.Vector3,
      curPos: THREE.Vector3,
      hipX: number,
      hipZ: number,
      swingPhase: number, // 0..1 when swinging
    ): boolean => {
      const restX = pos.x + rightX * sideSign * (HIP_OFFSET_X + 0.025) + fwdX * (attackAnim > 0 ? (sideSign < 0 ? 0.24 : -0.22) : 0);
      const restZ = pos.z + rightZ * sideSign * (HIP_OFFSET_X + 0.025) + fwdZ * (attackAnim > 0 ? (sideSign < 0 ? 0.24 : -0.22) : 0);
      const distFromHip = Math.hypot(lockPos.x - hipX, lockPos.z - hipZ);

      if (isStance) {
        if (!wasStance || !state.lFootLocked && sideSign < 0 || !state.rFootLocked && sideSign > 0) {
          // Lock foot at landing spot (clamped near hip so no rubber stretch)
          const predX = isMoving ? restX + vel.x * 0.05 : restX;
          const predZ = isMoving ? restZ + vel.z * 0.05 : restZ;
          lockPos.set(predX, SOLE_BELOW_ANKLE, predZ);
        } else if (distFromHip > 0.68 || (!isMoving && distFromHip > 0.36)) {
          // Smoothly step lock forward if overstretched
          lockPos.x = THREE.MathUtils.damp(lockPos.x, restX, 14, dt);
          lockPos.z = THREE.MathUtils.damp(lockPos.z, restZ, 14, dt);
        }
        curPos.copy(lockPos);
        curPos.y = SOLE_BELOW_ANKLE;
        return true;
      } else {
        if (wasStance) liftStart.copy(curPos);
        const stepPredict = clamp(0.18 + moveAmt * 0.16, 0.14, 0.36);
        const goalX = restX + vel.x * stepPredict * 0.42;
        const goalZ = restZ + vel.z * stepPredict * 0.42;
        const u = clamp(swingPhase, 0, 1);
        const su = u * u * (3 - 2 * u);
        curPos.x = THREE.MathUtils.lerp(liftStart.x, goalX, su);
        curPos.z = THREE.MathUtils.lerp(liftStart.z, goalZ, su);
        curPos.y = SOLE_BELOW_ANKLE + Math.sin(u * Math.PI) * (0.14 + 0.16 * runW);
        return false;
      }
    };

    const lSwingU = clamp((-sinG + 0.05) / 1.05, 0, 1);
    const rSwingU = clamp((sinG + 0.05) / 1.05, 0, 1);

    state.lFootLocked = updateFoot(-1, lStance, state.lWasStance, state.lFootLockPos, state.lFootLiftStart, state.lFootCurPos, hipLX, hipLZ, lSwingU);
    state.rFootLocked = updateFoot(1, rStance, state.rWasStance, state.rFootLockPos, state.rFootLiftStart, state.rFootCurPos, hipRX, hipRZ, rSwingU);
    state.lWasStance = lStance;
    state.rWasStance = rStance;

    // Solve pelvis-local 2-bone IK for both legs!
    _rootQuat.setFromAxisAngle(_vD.set(0, 1, 0), facingYaw);
    _euler.set(pose[IDX_PELVIS_RX], pose[IDX_PELVIS_RY], pose[IDX_PELVIS_RZ], 'XYZ');
    _pelvisQuat.setFromEuler(_euler);
    _invPelvisQuat.copy(_rootQuat).multiply(_pelvisQuat).invert();

    // Left Leg IK
    _footGroundPos.copy(state.lFootCurPos);
    _hipWorld.set(-HIP_OFFSET_X, HIP_OFFSET_Y, 0).applyQuaternion(_pelvisQuat).add(_vD.set(0, pose[IDX_PELVIS_Y], 0)).applyQuaternion(_rootQuat).add(_vC.set(pos.x, pos.y, pos.z));
    _footRel.subVectors(_footGroundPos, _hipWorld).applyQuaternion(_invPelvisQuat);
    solveTwoBoneIK(_footRel, L_THIGH, L_SHIN, _legPole, 1, _ikResult);
    pose[IDX_LLEG_SX] = _ikResult.sx;
    pose[IDX_LLEG_SY] = _ikResult.sy;
    pose[IDX_LLEG_SZ] = _ikResult.sz;
    pose[IDX_LLEG_EX] = _ikResult.ex;
    pose[IDX_LLEG_HX] = -(pose[IDX_LLEG_SX] + pose[IDX_LLEG_EX]) * 0.85; // keep boot sole level with arena floor!

    // Right Leg IK
    _footGroundPos.copy(state.rFootCurPos);
    _hipWorld.set(HIP_OFFSET_X, HIP_OFFSET_Y, 0).applyQuaternion(_pelvisQuat).add(_vD.set(0, pose[IDX_PELVIS_Y], 0)).applyQuaternion(_rootQuat).add(_vC.set(pos.x, pos.y, pos.z));
    _footRel.subVectors(_footGroundPos, _hipWorld).applyQuaternion(_invPelvisQuat);
    solveTwoBoneIK(_footRel, L_THIGH, L_SHIN, _legPole, 1, _ikResult);
    pose[IDX_RLEG_SX] = _ikResult.sx;
    pose[IDX_RLEG_SY] = _ikResult.sy;
    pose[IDX_RLEG_SZ] = _ikResult.sz;
    pose[IDX_RLEG_EX] = _ikResult.ex;
    pose[IDX_RLEG_HX] = -(pose[IDX_RLEG_SX] + pose[IDX_RLEG_EX]) * 0.85;
  }

  // ------------------------------------------------------------------
  // 7. ANALYTICAL 2-BONE HAND IK (strike contact target + chin guard)
  // ------------------------------------------------------------------
  if (activeAtkHand !== 'none' && input.handIkTargetPos && attackAnim > 0) {
    const t = clamp(1 - attackAnim / Math.max(0.05, attackMaxAnim), 0, 1);
    const ikWeight = kineticWave(t, 0.24, 0.48, 0.78);
    if (ikWeight > 0.05) {
      _rootQuat.setFromAxisAngle(_vD.set(0, 1, 0), facingYaw);
      _euler.set(pose[IDX_PELVIS_RX], pose[IDX_PELVIS_RY], pose[IDX_PELVIS_RZ], 'XYZ');
      _pelvisQuat.setFromEuler(_euler);
      _euler.set(pose[IDX_SPINE_RX], pose[IDX_SPINE_RY], pose[IDX_SPINE_RZ], 'XYZ');
      _spineQuat.setFromEuler(_euler);
      _euler.set(pose[IDX_CHEST_RX], pose[IDX_CHEST_RY], pose[IDX_CHEST_RZ], 'XYZ');
      _chestQuat.setFromEuler(_euler);

      _totalChestQ.copy(_rootQuat).multiply(_pelvisQuat).multiply(_spineQuat).multiply(_chestQuat);
      _invChestQuat.copy(_totalChestQ).invert();

      const solveArmToWorld = (side: -1 | 1, worldTarget: THREE.Vector3, weight: number) => {
        // Exact pelvis -> spine -> chest -> clavicle -> shoulder transform (zero-GC)
        _shoulderLocal.set(side * 0.253, 0.332, 0).applyQuaternion(_chestQuat);
        _shoulderLocal.y += 0.21;
        _shoulderLocal.applyQuaternion(_spineQuat);
        _shoulderLocal.y += 0.12;
        _shoulderLocal.applyQuaternion(_pelvisQuat);
        _shoulderLocal.y += pose[IDX_PELVIS_Y];
        _shoulderWorld.copy(_shoulderLocal).applyQuaternion(_rootQuat).add(pos);

        _targetInChest.subVectors(worldTarget, _shoulderWorld).applyQuaternion(_invChestQuat);
        _armPole.set(side * 0.65, -0.65, -0.35).normalize();
        solveTwoBoneIK(_targetInChest, L_UPPER_ARM, L_FOREARM, _armPole, -1, _ikResult);
        if (side < 0) {
          pose[IDX_LARM_SX] = THREE.MathUtils.lerp(pose[IDX_LARM_SX], _ikResult.sx, weight);
          pose[IDX_LARM_SY] = THREE.MathUtils.lerp(pose[IDX_LARM_SY], _ikResult.sy, weight);
          pose[IDX_LARM_SZ] = THREE.MathUtils.lerp(pose[IDX_LARM_SZ], _ikResult.sz, weight);
          pose[IDX_LARM_EX] = THREE.MathUtils.lerp(pose[IDX_LARM_EX], _ikResult.ex, weight);
        } else {
          pose[IDX_RARM_SX] = THREE.MathUtils.lerp(pose[IDX_RARM_SX], _ikResult.sx, weight);
          pose[IDX_RARM_SY] = THREE.MathUtils.lerp(pose[IDX_RARM_SY], _ikResult.sy, weight);
          pose[IDX_RARM_SZ] = THREE.MathUtils.lerp(pose[IDX_RARM_SZ], _ikResult.sz, weight);
          pose[IDX_RARM_EX] = THREE.MathUtils.lerp(pose[IDX_RARM_EX], _ikResult.ex, weight);
        }
      };

      if (activeAtkHand === 'left' || activeAtkHand === 'both') {
        _guardTarget.copy(input.handIkTargetPos);
        if (activeAtkHand === 'both') _guardTarget.x -= rightX * 0.24;
        solveArmToWorld(-1, _guardTarget, ikWeight * 0.85);
      }
      if (activeAtkHand === 'right' || activeAtkHand === 'both') {
        _guardTarget.copy(input.handIkTargetPos);
        if (activeAtkHand === 'both') _guardTarget.x += rightX * 0.24;
        solveArmToWorld(1, _guardTarget, ikWeight * 0.85);
      }
    }
  }

  // ------------------------------------------------------------------
  // 8. OVERLAPPING ACTION (Head tracking lag, clavicle & cloak springs)
  // ------------------------------------------------------------------
  let targetLookYaw = 0;
  let targetLookPitch = 0;
  if (input.lookTargetPos) {
    const dx = input.lookTargetPos.x - pos.x;
    const dz = input.lookTargetPos.z - pos.z;
    const dy = (input.lookTargetPos.y + 1.5) - (pos.y + 1.55);
    const desiredYaw = Math.atan2(dx, dz);
    targetLookYaw = clamp(wrapAngle(desiredYaw - facingYaw), -0.85, 0.85);
    targetLookPitch = clamp(-Math.atan2(dy, Math.max(0.5, Math.hypot(dx, dz))), -0.45, 0.35);
  }
  state.headLagYawVel += ((targetLookYaw - state.headLagYaw) * 95 - state.headLagYawVel * 14) * dt;
  state.headLagYaw += state.headLagYawVel * dt;
  state.headLagPitchVel += ((targetLookPitch - state.headLagPitch) * 90 - state.headLagPitchVel * 14) * dt;
  state.headLagPitch += state.headLagPitchVel * dt;
  pose[IDX_HEAD_RY] += state.headLagYaw * 0.65;
  pose[IDX_HEAD_RX] += state.headLagPitch * 0.5;

  const targetClavLag = clamp((localAccelFwd * 0.002 + moveAmt * 0.04), -0.08, 0.09);
  state.clavicleLagVel += ((targetClavLag - state.clavicleLag) * 65 - state.clavicleLagVel * 11) * dt;
  state.clavicleLag += state.clavicleLagVel * dt;
  pose[IDX_LCLAV_RZ] += state.clavicleLag;
  pose[IDX_RCLAV_RZ] -= state.clavicleLag;

  if (input.hasCloak && rig.cloak) {
    const cloakTarget = 0.14 + runW * 0.42 + Math.max(0, -vel.y) * 0.05 + (state.flipActive ? 0.65 : 0) + Math.sin(time * 7.5) * (0.04 + runW * 0.08);
    state.cloakVel += ((cloakTarget - state.cloakAngle) * 58 - state.cloakVel * 8.2) * dt;
    state.cloakAngle += state.cloakVel * dt;
    rig.cloak.rotation.x = clamp(state.cloakAngle, 0.04, 1.35);
    rig.cloak.rotation.z = clamp(state.leanSide * 0.8 + Math.sin(time * 5.2) * 0.06, -0.42, 0.42);
  }

  // ------------------------------------------------------------------
  // 9. PD ACTIVE RAGDOLL INTEGRATION + CRITICALLY DAMPED INERTIALIZATION
  // ------------------------------------------------------------------
  if (!state.initialized) {
    state.currPose.set(pose);
    state.prevTargetPose.set(pose);
    state.poseVel.fill(0);
    state.inertPosOff.fill(0);
    state.inertVelOff.fill(0);
    state.initialized = true;
  } else {
    state.inertTimer += dt;
    const ms = state.muscleStrength; // 1 = crisp athletic, ~0.25..0.55 = hit stagger active ragdoll
    const baseKp = 280 * ms;
    const baseKd = 26 * Math.sqrt(Math.max(0.1, ms));

    for (let i = 0; i < BONE_COUNT; i++) {
      // PD spring pulls currPose toward targetPose (softens dynamically when hit!)
      const target = pose[i];
      const kp = i === IDX_PELVIS_Y ? baseKp * 1.1 : baseKp;
      const kd = i === IDX_PELVIS_Y ? baseKd * 1.1 : baseKd;
      const acc = kp * (target - state.currPose[i]) - kd * state.poseVel[i];
      state.poseVel[i] += acc * dt;
      state.currPose[i] += state.poseVel[i] * dt;
    }
  }

  // Apply inertialization offset on top so transitions NEVER pop!
  const inertT = state.inertTimer;
  const omega = state.inertOmega;
  const applyInert = inertT < 0.42;

  // Apply root position + flip spin + active ragdoll pitch/roll wobble
  rig.root.position.copy(pos);
  if (state.flipActive) {
    // Rotate cleanly around body center of mass (~y=0.95m above feet!)
    const comOffset = 0.95;
    rig.root.position.y = pos.y + comOffset * (1 - Math.cos(flipPitchAdd));
    rig.root.position.z += comOffset * Math.sin(flipPitchAdd) * Math.cos(facingYaw) * 0.12;
    rig.root.position.x += comOffset * Math.sin(flipPitchAdd) * Math.sin(facingYaw) * 0.12;
  }
  rig.root.rotation.order = 'YXZ';
  rig.root.rotation.set(flipPitchAdd + state.rootPitch, facingYaw, flipRollAdd + state.rootRoll);

  if (applyInert) {
    const tmpPose = _inertScratch;
    for (let i = 0; i < BONE_COUNT; i++) {
      tmpPose[i] = state.currPose[i] + evalInertializer(state.inertPosOff[i], state.inertVelOff[i], omega, inertT);
    }
    applyPoseArrayToRig(rig, tmpPose);
  } else {
    applyPoseArrayToRig(rig, state.currPose);
  }

  // Jaw intensity on strikes & hits
  rig.jaw.rotation.x = attackAnim > 0 ? 0.2 : state.hitStaggerTimer > 0 ? 0.28 : 0.02;
}

const _inertScratch = new Float32Array(BONE_COUNT);

function applyPoseArrayToRig(rig: HumanSkeletonRig, p: Float32Array) {
  rig.pelvis.position.y = p[IDX_PELVIS_Y];
  rig.pelvis.rotation.set(p[IDX_PELVIS_RX], p[IDX_PELVIS_RY], p[IDX_PELVIS_RZ], 'XYZ');
  rig.spine.rotation.set(p[IDX_SPINE_RX], p[IDX_SPINE_RY], p[IDX_SPINE_RZ], 'XYZ');
  rig.chest.rotation.set(p[IDX_CHEST_RX], p[IDX_CHEST_RY], p[IDX_CHEST_RZ], 'XYZ');
  rig.head.rotation.set(p[IDX_HEAD_RX], p[IDX_HEAD_RY], p[IDX_HEAD_RZ], 'XYZ');

  rig.leftClavicle.rotation.z = p[IDX_LCLAV_RZ];
  rig.rightClavicle.rotation.z = p[IDX_RCLAV_RZ];

  setLimbPose(rig.leftArm, p[IDX_LARM_SX], p[IDX_LARM_SY], p[IDX_LARM_SZ], p[IDX_LARM_EX], p[IDX_LARM_HX]);
  setLimbPose(rig.rightArm, p[IDX_RARM_SX], p[IDX_RARM_SY], p[IDX_RARM_SZ], p[IDX_RARM_EX], p[IDX_RARM_HX]);
  setLimbPose(rig.leftLeg, p[IDX_LLEG_SX], p[IDX_LLEG_SY], p[IDX_LLEG_SZ], p[IDX_LLEG_EX], p[IDX_LLEG_HX]);
  setLimbPose(rig.rightLeg, p[IDX_RLEG_SX], p[IDX_RLEG_SY], p[IDX_RLEG_SZ], p[IDX_RLEG_EX], p[IDX_RLEG_HX]);
}

function setLimbPose(limb: LimbRig, sx: number, sy: number, sz: number, ex: number, hx: number) {
  limb.shoulder.rotation.set(sx, sy, sz, 'XYZ');
  limb.elbow.rotation.set(ex, 0, 0, 'XYZ');
  limb.hand.rotation.set(hx, 0, 0, 'XYZ');
}

export function getFighterAnimDebugState(state: FighterAnimState) {
  return {
    mode: state.mode,
    footLocked: state.lFootLocked || state.rFootLocked,
    muscleStrength: state.muscleStrength,
    isFlipping: state.flipActive,
    isRagdollKO: state.ragdollKO,
  };
}

// Keep unused reference check clean
void BONE_KEYS;
void _quat;
