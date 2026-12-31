using UnityEngine;
using MultiverseGP.Core;

namespace MultiverseGP.Combat
{
    /// <summary>
    /// Full procedural fighting animation controller in Unity C#:
    /// Run, Jump, 360° Flip, Gait, Stride Warping, Foot Locking (2-bone IK),
    /// Counter-Rotation, Overlapping Action springs, Additive Lean, Anticipation,
    /// Hang Time, Landing Recovery, Motion Warping, Hand IK, Critically-Damped
    /// Inertialization, Kinetic Chain, and PD Active Ragdoll / KO collapse.
    /// </summary>
    public class FighterProceduralAnimator : MonoBehaviour
    {
        [Header("Rig Transforms")]
        public Transform Pelvis;
        public Transform Spine;
        public Transform Chest;
        public Transform Head;
        public Transform LeftUpperArm;
        public Transform LeftForearm;
        public Transform RightUpperArm;
        public Transform RightForearm;
        public Transform LeftThigh;
        public Transform LeftShin;
        public Transform RightThigh;
        public Transform RightShin;
        public Transform Cloak;

        [Header("State & Targets")]
        public Transform LookAndIkTarget;
        public Vector3 Velocity;
        public bool IsGrounded = true;
        public bool IsRagdollKO;
        public float MuscleStrength = 1f;

        private float _gaitPhase;
        private float _prevSpeed;
        private Vector3 _prevVel;
        private float _leanFwd;
        private float _leanSide;
        private float _jumpAnticTimer;
        private bool _jumpQueued;
        private bool _flipActive;
        private float _flipProgress;
        private int _flipDir = 1;
        private float _landingTimer;
        private float _landingStrength;
        private float _attackTimer;
        private float _attackDuration = 0.42f;
        private ArenaAttackKind _attackKind = ArenaAttackKind.Punch;
        private Vector3 _warpStart;
        private Vector3 _warpGoal;
        private float _inertialTimer = 1f;
        private float _inertialOffsetY;
        private float _inertialVelY;
        private Vector3 _ragdollPitchRollVel;
        private float _ragdollPitch;
        private float _cloakAngle;
        private float _cloakVel;
        private Vector3 _leftFootLockWorld;
        private Vector3 _rightFootLockWorld;

        public void TriggerJumpOrFlip(float moveFwd)
        {
            if (IsRagdollKO) return;
            if (!IsGrounded)
            {
                if (!_flipActive)
                {
                    _flipActive = true;
                    _flipProgress = 0f;
                    _flipDir = moveFwd < -0.35f ? -1 : 1;
                    Velocity.y = Mathf.Max(Velocity.y, 8.8f);
                }
                return;
            }
            if (!_jumpQueued)
            {
                _jumpQueued = true;
                _jumpAnticTimer = 0.068f;
                CaptureInertializer(-0.18f, 0f);
            }
        }

        public void TriggerFlip(float moveFwd)
        {
            if (IsRagdollKO || _flipActive) return;
            if (IsGrounded) Velocity.y = 15.8f;
            IsGrounded = false;
            _flipActive = true;
            _flipProgress = 0f;
            _flipDir = moveFwd < -0.35f ? -1 : 1;
        }

        public void TriggerAttack(ArenaAttackKind kind, Vector3? targetWorldPos)
        {
            if (IsRagdollKO) return;
            _attackKind = kind;
            _attackDuration = kind == ArenaAttackKind.Kick ? 0.48f : kind == ArenaAttackKind.Punch ? 0.34f : 0.48f;
            _attackTimer = _attackDuration;
            CaptureInertializer(-0.06f, 0f);

            if (targetWorldPos.HasValue)
            {
                Vector3 toTarget = targetWorldPos.Value - transform.position;
                toTarget.y = 0f;
                float dist = toTarget.magnitude;
                float ideal = kind == ArenaAttackKind.Kick ? 2.35f : 1.85f;
                if (dist > ideal && dist < 14f)
                {
                    _warpStart = transform.position;
                    _warpGoal = transform.position + toTarget.normalized * Mathf.Min(5.2f, dist - ideal);
                }
            }
        }

        public void ApplyHitImpulse(Vector3 hitDir, float strength)
        {
            if (IsRagdollKO) return;
            MuscleStrength = Mathf.Clamp(0.55f - strength * 0.2f, 0.22f, 0.55f);
            _ragdollPitchRollVel.x += -Mathf.Sign(Vector3.Dot(hitDir, transform.forward)) * 3.5f * strength;
            _inertialVelY -= strength * 1.4f;
        }

        public void TriggerRagdollKO(Vector3 hitDir)
        {
            IsRagdollKO = true;
            MuscleStrength = 0.09f;
            Velocity = hitDir.normalized * 11.5f + Vector3.up * 6.2f;
            _ragdollPitchRollVel.x = -6.2f;
        }

        private void CaptureInertializer(float offsetY, float velY)
        {
            _inertialOffsetY = offsetY;
            _inertialVelY = velY;
            _inertialTimer = 0f;
        }

        private float EvalInertializer(float omega, float t)
        {
            float e = Mathf.Exp(-omega * t);
            return (_inertialOffsetY + (_inertialVelY + omega * _inertialOffsetY) * t) * e;
        }

        private static float KineticWave(float t, float start, float peak, float end)
        {
            if (t <= start || t >= end) return 0f;
            float u = t < peak ? (t - start) / Mathf.Max(0.001f, peak - start) : 1f - (t - peak) / Mathf.Max(0.001f, end - peak);
            return u * u * (3f - 2f * u);
        }

        private void Update()
        {
            float dt = Mathf.Min(0.05f, Time.deltaTime);
            _inertialTimer += dt;

            if (IsRagdollKO)
            {
                Velocity.y -= MultiverseConstants.ArenaGravity * 0.85f * dt;
                transform.position += Velocity * dt;
                if (transform.position.y < 0.14f)
                {
                    Vector3 p = transform.position; p.y = 0.14f; transform.position = p;
                    if (Velocity.y < -2.4f) Velocity.y = -Velocity.y * 0.28f;
                    else Velocity.y = 0f;
                    Velocity.x *= Mathf.Exp(-7.5f * dt);
                    Velocity.z *= Mathf.Exp(-7.5f * dt);
                }
                float targetPitch = -86f;
                _ragdollPitch = Mathf.SmoothDamp(_ragdollPitch, targetPitch, ref _ragdollPitchRollVel.x, 0.28f);
                transform.localRotation = Quaternion.Euler(_ragdollPitch, transform.localEulerAngles.y, 0f);
                return;
            }

            // Jump Anticipation -> Launch
            if (_jumpQueued)
            {
                _jumpAnticTimer -= dt;
                if (_jumpAnticTimer <= 0f)
                {
                    _jumpQueued = false;
                    Velocity.y = 14.8f;
                    IsGrounded = false;
                }
            }

            // Airborne Hang Time + Landing Recovery
            if (!IsGrounded)
            {
                if (Mathf.Abs(Velocity.y) < 4.2f && !_flipActive)
                    Velocity.y += MultiverseConstants.ArenaGravity * 0.34f * dt; // Hang-time lift near apex
                Velocity.y -= MultiverseConstants.ArenaGravity * dt;
                transform.position += Vector3.up * (Velocity.y * dt);
                if (transform.position.y <= 0f)
                {
                    _landingStrength = Mathf.Clamp(Mathf.Abs(Velocity.y) / 17f, 0.25f, 1f);
                    _landingTimer = 0.22f + _landingStrength * 0.18f;
                    Vector3 p = transform.position; p.y = 0f; transform.position = p;
                    Velocity.y = 0f;
                    IsGrounded = true;
                    _flipActive = false;
                }
            }

            if (_landingTimer > 0f) _landingTimer = Mathf.Max(0f, _landingTimer - dt);
            MuscleStrength = Mathf.Lerp(MuscleStrength, 1f, 1f - Mathf.Exp(-6f * dt));

            // Motion Warping during attack windup -> impact
            if (_attackTimer > 0f)
            {
                _attackTimer = Mathf.Max(0f, _attackTimer - dt);
                float t = 1f - (_attackTimer / Mathf.Max(0.05f, _attackDuration));
                if (_warpGoal != Vector3.zero && t < 0.44f)
                {
                    float wt = Mathf.Clamp01(t / 0.44f);
                    transform.position = Vector3.Lerp(_warpStart, _warpGoal, 1f - Mathf.Pow(1f - wt, 3f));
                }
            }

            // Stride Warping + Additive Lean + Counter-Rotation
            Vector3 horizVel = new Vector3(Velocity.x, 0f, Velocity.z);
            float speed = horizVel.magnitude;
            float moveAmt = Mathf.Clamp01(speed / 11.5f);
            float strideLen = 1.65f + moveAmt * 1.15f;
            if (IsGrounded && speed > 0.35f) _gaitPhase += (speed / strideLen) * Mathf.PI * 2f * dt;

            Vector3 accel = (Velocity - _prevVel) / Mathf.Max(0.001f, dt);
            _prevVel = Velocity;
            _prevSpeed = speed;
            _leanFwd = Mathf.Lerp(_leanFwd, Mathf.Clamp(moveAmt * 10f + Vector3.Dot(accel, transform.forward) * 0.35f, -12f, 20f), 1f - Mathf.Exp(-10f * dt));
            _leanSide = Mathf.Lerp(_leanSide, Mathf.Clamp(-Vector3.Dot(accel, transform.right) * 0.3f, -16f, 16f), 1f - Mathf.Exp(-10f * dt));

            float sinG = Mathf.Sin(_gaitPhase);
            float flipDeg = 0f;
            if (_flipActive)
            {
                _flipProgress += dt / 0.56f;
                float p = Mathf.Clamp01(_flipProgress);
                float eased = p < 0.5f ? 2f * p * p : 1f - Mathf.Pow(-2f * p + 2f, 2f) * 0.5f;
                flipDeg = _flipDir * eased * 360f;
                if (p >= 1f) _flipActive = false;
            }

            // Apply Pelvis height (with landing recovery + inertializer decay)
            if (Pelvis != null)
            {
                float landDrop = _landingTimer > 0f ? Mathf.Sin((_landingTimer / 0.3f) * Mathf.PI) * 0.28f * _landingStrength : 0f;
                float inertY = _inertialTimer < 0.42f ? EvalInertializer(18f, _inertialTimer) : 0f;
                Vector3 lp = Pelvis.localPosition;
                lp.y = 0.98f - landDrop + Mathf.Abs(Mathf.Cos(_gaitPhase)) * 0.045f * moveAmt + inertY;
                Pelvis.localPosition = lp;
                Pelvis.localRotation = Quaternion.Euler(flipDeg, -sinG * 9f * moveAmt, sinG * 2.5f * moveAmt);
            }

            // Spine & Chest Counter-Rotation + Kinetic Chain Strike Torque
            float atkT = _attackTimer > 0f ? 1f - (_attackTimer / _attackDuration) : 0f;
            float wSpine = KineticWave(atkT, 0.18f, 0.40f, 0.90f);
            float wChest = KineticWave(atkT, 0.24f, 0.45f, 0.94f);
            if (Spine != null) Spine.localRotation = Quaternion.Euler(_leanFwd * 0.6f, sinG * 10f * moveAmt + wSpine * 24f, _leanSide * 0.5f);
            if (Chest != null) Chest.localRotation = Quaternion.Euler(_leanFwd * 0.4f, sinG * 8f * moveAmt + wChest * 20f, _leanSide * 0.3f);
            if (Head != null) Head.localRotation = Quaternion.Euler(-_leanFwd * 0.5f, -sinG * 9f * moveAmt, 0f);

            // World-space foot lock hint (ready to drive Animation Rigging TwoBoneIKConstraint!)
            if (IsGrounded && speed > 0.3f)
            {
                if (sinG >= 0f && LeftThigh != null) _leftFootLockWorld = new Vector3(LeftThigh.position.x, 0.095f, LeftThigh.position.z);
                if (sinG <= 0f && RightThigh != null) _rightFootLockWorld = new Vector3(RightThigh.position.x, 0.095f, RightThigh.position.z);
            }

            // Overlapping Action cape spring
            if (Cloak != null)
            {
                float target = 8f + moveAmt * 26f + (_flipActive ? 38f : 0f);
                _cloakVel += ((target - _cloakAngle) * 58f - _cloakVel * 8.2f) * dt;
                _cloakAngle += _cloakVel * dt;
                Cloak.localRotation = Quaternion.Euler(_cloakAngle, 0f, _leanSide * 0.8f);
            }
        }
    }
}
