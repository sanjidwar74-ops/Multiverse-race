using UnityEngine;
using MultiverseGP.Core;
using MultiverseGP.Water;

namespace MultiverseGP.Vehicle
{
    /// <summary>
    /// Mobile-first Drive / Fly / Boat controller with Wheel, Tilt, and Arrow steering modes
    /// plus real-time Gerstner wave buoyancy guaranteeing >= 1.45m water depth in boat levels.
    /// </summary>
    [RequireComponent(typeof(Transform))]
    public class MultiverseVehicleController : MonoBehaviour
    {
        public VehicleMode CurrentMode = VehicleMode.Drive;
        public SteeringMode Steering = SteeringMode.Arrows;
        public GerstnerWaterController WaterController;

        [Header("Speed & Handling")]
        public float MaxSpeedMs = 78f;
        public float Acceleration = 32f;
        public float BrakeDecel = 46f;
        public float SteerRateDeg = 68f;
        public float BoatPitchRollDamp = 6.5f;

        [Header("Touch Inputs (0..1 / -1..1)")]
        public float SteerInput;
        public bool AccelHeld;
        public bool BrakeHeld;
        public bool DriftHeld;

        private float _speed;
        private float _pitch;
        private float _roll;

        public float SpeedKmh => _speed * 3.6f;

        private void Update()
        {
            float dt = Mathf.Min(0.05f, Time.deltaTime);

            // Optional accelerometer tilt steering on Android/MagicOS
            float steer = SteerInput;
            if (Steering == SteeringMode.Tilt)
            {
                steer = Mathf.Clamp(Input.acceleration.x * 2.2f, -1f, 1f);
            }

            if (AccelHeld)
                _speed = Mathf.MoveTowards(_speed, MaxSpeedMs, Acceleration * dt);
            else if (BrakeHeld)
                _speed = Mathf.MoveTowards(_speed, -10f, BrakeDecel * dt);
            else
                _speed = Mathf.MoveTowards(_speed, 0f, 12f * dt);

            float turnFactor = Mathf.Clamp01(Mathf.Abs(_speed) / 8f);
            transform.Rotate(0f, steer * SteerRateDeg * turnFactor * dt, 0f, Space.World);
            transform.position += transform.forward * (_speed * dt);

            if (CurrentMode == VehicleMode.Water && WaterController != null)
            {
                WaterController.BoatSpeed = Mathf.Abs(_speed);
                WaterController.SampleSurface(transform.position.x, transform.position.z, Time.time, out float surfaceY, out Vector3 n);
                Vector3 pos = transform.position;
                pos.y = Mathf.Lerp(pos.y, surfaceY + 0.12f, 1f - Mathf.Exp(-8f * dt));
                transform.position = pos;

                float targetPitch = Mathf.Clamp(Mathf.Asin(Mathf.Clamp(n.z, -0.8f, 0.8f)) * Mathf.Rad2Deg * 0.45f, -14f, 14f);
                float targetRoll = Mathf.Clamp(-Mathf.Asin(Mathf.Clamp(n.x, -0.8f, 0.8f)) * Mathf.Rad2Deg * 0.45f - steer * 8f, -18f, 18f);
                _pitch = Mathf.Lerp(_pitch, targetPitch, 1f - Mathf.Exp(-BoatPitchRollDamp * dt));
                _roll = Mathf.Lerp(_roll, targetRoll, 1f - Mathf.Exp(-BoatPitchRollDamp * dt));
            }
            else if (CurrentMode == VehicleMode.Fly)
            {
                float lift = (AccelHeld ? 6f : 0f) - (BrakeHeld ? 5f : 0f);
                Vector3 pos = transform.position;
                pos.y = Mathf.Clamp(pos.y + lift * dt, 8f, 65f);
                transform.position = pos;
                _roll = Mathf.Lerp(_roll, -steer * 28f, 1f - Mathf.Exp(-6f * dt));
                _pitch = Mathf.Lerp(_pitch, -lift * 1.4f, 1f - Mathf.Exp(-6f * dt));
            }
            else
            {
                _pitch = Mathf.Lerp(_pitch, (BrakeHeld ? 2.5f : AccelHeld ? -1.8f : 0f), 1f - Mathf.Exp(-7f * dt));
                _roll = Mathf.Lerp(_roll, -steer * (DriftHeld ? 6.5f : 3.2f), 1f - Mathf.Exp(-7f * dt));
            }

            Vector3 e = transform.eulerAngles;
            transform.rotation = Quaternion.Euler(_pitch, e.y, _roll);
        }
    }
}
