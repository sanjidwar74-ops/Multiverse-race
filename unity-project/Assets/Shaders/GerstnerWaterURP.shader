Shader "MultiverseGP/GerstnerWaterURP"
{
    Properties
    {
        _ShallowColor ("Shallow Turquoise", Color) = (0.04, 0.44, 0.56, 0.86)
        _DeepColor ("Deep Ocean Blue", Color) = (0.01, 0.11, 0.24, 0.96)
        _FoamColor ("Crest Foam Color", Color) = (0.90, 0.96, 1.0, 1.0)
        _SunColor ("Sun Color", Color) = (1.0, 0.93, 0.78, 1.0)
        _SunDir ("Sun Direction", Vector) = (0.45, 0.55, -0.7, 0)
        _WaterDepth ("Water Depth (m)", Float) = 1.45
        _WaveTime ("Wave Time", Float) = 0
        _BoatPos ("Boat World Pos", Vector) = (0, 0, 0, 0)
        _BoatSpeed ("Boat Speed", Float) = 0
    }

    SubShader
    {
        Tags { "RenderType"="Transparent" "Queue"="Transparent" "RenderPipeline"="UniversalPipeline" }
        Blend SrcAlpha OneMinusSrcAlpha
        ZWrite Off

        Pass
        {
            HLSLPROGRAM
            #pragma vertex vert
            #pragma fragment frag
            #include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/Core.hlsl"

            CBUFFER_START(UnityPerMaterial)
                float4 _ShallowColor;
                float4 _DeepColor;
                float4 _FoamColor;
                float4 _SunColor;
                float4 _SunDir;
                float _WaterDepth;
                float _WaveTime;
                float4 _BoatPos;
                float _BoatSpeed;
            CBUFFER_END

            struct Attributes
            {
                float4 positionOS : POSITION;
            };

            struct Varyings
            {
                float4 positionCS : SV_POSITION;
                float3 worldPos   : TEXCOORD0;
                float3 worldNorm  : TEXCOORD1;
                float  crest      : TEXCOORD2;
            };

            float3 GerstnerWave(float2 dir, float steepness, float wavelength, float speed, float3 p, float t, inout float3 tangent, inout float3 binormal)
            {
                float k = 6.2831853 / wavelength;
                float c = sqrt(9.8 / k) * speed;
                float2 d = normalize(dir);
                float f = k * (dot(d, p.xz) - c * t);
                float a = steepness / k;
                float sf = sin(f);
                float cf = cos(f);

                tangent += float3(-d.x * d.x * (steepness * sf), d.x * (steepness * cf), -d.x * d.y * (steepness * sf));
                binormal += float3(-d.x * d.y * (steepness * sf), d.y * (steepness * cf), -d.y * d.y * (steepness * sf));

                return float3(d.x * (a * cf), a * sf, d.y * (a * cf));
            }

            Varyings vert(Attributes IN)
            {
                Varyings OUT;
                float3 worldBase = TransformObjectToWorld(IN.positionOS.xyz);
                float3 tangent = float3(1, 0, 0);
                float3 binormal = float3(0, 0, 1);
                float3 disp = float3(0, 0, 0);

                disp += GerstnerWave(float2(0.86, 0.51), 0.19, 38.0, 1.05, worldBase, _WaveTime, tangent, binormal);
                disp += GerstnerWave(float2(-0.45, 0.89), 0.15, 24.0, 1.25, worldBase, _WaveTime, tangent, binormal);
                disp += GerstnerWave(float2(0.31, -0.95), 0.12, 15.0, 1.50, worldBase, _WaveTime, tangent, binormal);
                disp += GerstnerWave(float2(-0.92, -0.39), 0.09, 9.5, 1.85, worldBase, _WaveTime, tangent, binormal);

                OUT.worldPos = worldBase + disp;
                OUT.worldNorm = normalize(cross(binormal, tangent));
                OUT.crest = saturate((disp.y + 0.35) / 1.4);
                OUT.positionCS = TransformWorldToHClip(OUT.worldPos);
                return OUT;
            }

            half4 frag(Varyings IN) : SV_Target
            {
                float3 N = normalize(IN.worldNorm);
                float3 V = normalize(_WorldSpaceCameraPos - IN.worldPos);
                float3 L = normalize(_SunDir.xyz);
                float3 H = normalize(L + V);

                // Beer-Lambert depth absorption (>= 1.45m boat water clarity)
                float depthFactor = 1.0 - exp(-max(1.0, _WaterDepth) * 0.65);
                float3 waterCol = lerp(_ShallowColor.rgb, _DeepColor.rgb, depthFactor);

                // Subsurface turquoise glow on backlit wave crests
                float sss = pow(saturate(dot(V, -L + N * 0.55)), 3.0) * IN.crest;
                waterCol += float3(0.06, 0.58, 0.62) * sss * 0.45;

                // Physical Schlick Fresnel sky reflection + dual solar glints
                float fresnel = 0.02 + 0.98 * pow(1.0 - saturate(dot(N, V)), 5.0);
                float3 skyRefl = lerp(float3(0.28, 0.52, 0.78), float3(0.88, 0.94, 1.0), saturate(reflect(-V, N).y * 1.4));
                waterCol = lerp(waterCol, skyRefl, fresnel * 0.72);
                float specTight = pow(saturate(dot(N, H)), 240.0) * 1.9;
                float specBroad = pow(saturate(dot(N, H)), 24.0) * 0.22;
                waterCol += _SunColor.rgb * (specTight + specBroad);

                // Crest foam & boat wake ring
                float wakeDist = length(IN.worldPos.xz - _BoatPos.xz);
                float boatWake = saturate(1.0 - abs(wakeDist - 3.2) / 2.2) * saturate(_BoatSpeed * 0.08);
                float foam = smoothstep(0.68, 0.96, IN.crest) * 0.65 + boatWake * 0.75;
                waterCol = lerp(waterCol, _FoamColor.rgb, saturate(foam));

                float alpha = lerp(_ShallowColor.a, _DeepColor.a, fresnel);
                return half4(waterCol, saturate(alpha + foam * 0.25));
            }
            ENDHLSL
        }
    }
}
