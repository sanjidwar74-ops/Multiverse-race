using UnityEngine;
using MultiverseGP.Core;

namespace MultiverseGP.Water
{
    /// <summary>
    /// Exact 4-wave directional Gerstner spectrum shared identically between CPU buoyancy
    /// and the GerstnerWaterURP.shader vertex displacement.
    /// Ensures boat-level water is at least 1.45m deep above the submerged track deck.
    /// </summary>
    [ExecuteAlways]
    public class GerstnerWaterController : MonoBehaviour
    {
        [Header("Depth & Shader Binding")]
        public float WaterDepthMeters = MultiverseConstants.BoatWaterDepthMeters;
        public float TrackDeckY = 0f;
        public Material WaterMaterial;
        public Transform BoatTransform;
        public float BoatSpeed;

        public static readonly GerstnerWaveParams[] Waves = new GerstnerWaveParams[]
        {
            new GerstnerWaveParams(0.86f, 0.51f, 0.19f, 38.0f, 1.05f),
            new GerstnerWaveParams(-0.45f, 0.89f, 0.15f, 24.0f, 1.25f),
            new GerstnerWaveParams(0.31f, -0.95f, 0.12f, 15.0f, 1.50f),
            new GerstnerWaveParams(-0.92f, -0.39f, 0.09f, 9.5f, 1.85f),
        };

        private static readonly int PropTime = Shader.PropertyToID("_WaveTime");
        private static readonly int PropDepth = Shader.PropertyToID("_WaterDepth");
        private static readonly int PropBoatPos = Shader.PropertyToID("_BoatPos");
        private static readonly int PropBoatSpeed = Shader.PropertyToID("_BoatSpeed");

        public float BaseSurfaceY => TrackDeckY + Mathf.Max(1.05f, WaterDepthMeters);

        private void Update()
        {
            float t = Application.isPlaying ? Time.time : Time.realtimeSinceStartup;
            transform.position = new Vector3(transform.position.x, BaseSurfaceY, transform.position.z);

            if (WaterMaterial == null) return;
            WaterMaterial.SetFloat(PropTime, t);
            WaterMaterial.SetFloat(PropDepth, Mathf.Max(1.05f, WaterDepthMeters));
            if (BoatTransform != null)
            {
                WaterMaterial.SetVector(PropBoatPos, BoatTransform.position);
                WaterMaterial.SetFloat(PropBoatSpeed, BoatSpeed);
            }
        }

        public float SampleHeight(float worldX, float worldZ, float time)
        {
            float y = BaseSurfaceY;
            for (int i = 0; i < Waves.Length; i++)
            {
                var w = Waves[i];
                float k = (Mathf.PI * 2f) / w.Wavelength;
                float c = Mathf.Sqrt(9.8f / k) * w.Speed;
                float a = w.Steepness / k;
                float f = k * (w.Direction.x * worldX + w.Direction.y * worldZ - c * time);
                y += a * Mathf.Sin(f);
            }
            return y;
        }

        public void SampleSurface(float worldX, float worldZ, float time, out float height, out Vector3 normal)
        {
            float y = BaseSurfaceY;
            float sx = 0f;
            float sz = 0f;
            for (int i = 0; i < Waves.Length; i++)
            {
                var w = Waves[i];
                float k = (Mathf.PI * 2f) / w.Wavelength;
                float c = Mathf.Sqrt(9.8f / k) * w.Speed;
                float a = w.Steepness / k;
                float f = k * (w.Direction.x * worldX + w.Direction.y * worldZ - c * time);
                float sf = Mathf.Sin(f);
                float cf = Mathf.Cos(f);
                y += a * sf;
                float d = w.Steepness * cf;
                sx += w.Direction.x * d;
                sz += w.Direction.y * d;
            }
            height = y;
            normal = new Vector3(-sx, 1f, -sz).normalized;
        }
    }
}
