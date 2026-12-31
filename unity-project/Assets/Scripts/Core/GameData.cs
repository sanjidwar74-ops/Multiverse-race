using System;
using UnityEngine;

namespace MultiverseGP.Core
{
    public enum VehicleMode { Drive, Fly, Water }
    public enum SteeringMode { Arrows, Wheel, Tilt }
    public enum GraphicsQualityTier { Smooth, Balanced, Ultra4K }
    public enum BiomeId { City, Village, Forest, Desert, Mountains, Iceberg, Ancient, Space }
    public enum ArenaAttackKind { Punch, Kick, Special, Ultimate, Flip }

    [Serializable]
    public struct GerstnerWaveParams
    {
        public Vector2 Direction; // (dirX, dirZ)
        public float Steepness;
        public float Wavelength;
        public float Speed;

        public GerstnerWaveParams(float dx, float dz, float steepness, float wavelength, float speed)
        {
            Direction = new Vector2(dx, dz).normalized;
            Steepness = steepness;
            Wavelength = wavelength;
            Speed = speed;
        }
    }

    [Serializable]
    public class LevelDefinition
    {
        public int Id;
        public int Act;
        public string Title;
        public BiomeId BiomeStart;
        public VehicleMode Mode;
        public bool IsArenaCombat;
        public bool HasFlood;
        public float TargetDistanceMeters;
        public float EnemyHpMultiplier = 1f;
    }

    [Serializable]
    public class RacerProfile
    {
        public string Id;
        public string DisplayName;
        public Color PrimaryColor = Color.white;
        public Color AccentColor = new Color(0.96f, 0.62f, 0.04f);
        public bool IsVillain;
    }

    public static class MultiverseConstants
    {
        public const string AndroidPackageId = "com.multiversegp.earth2";
        public const float BoatWaterDepthMeters = 1.45f; // Always >= 1m deep above submerged road deck
        public const float ArenaRadiusMeters = 29.0f;
        public const float ArenaGravity = 34.0f;
    }
}
