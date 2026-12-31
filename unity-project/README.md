# Multiverse GP — Unity 6 / Unity 2022.3 URP Mobile Project Kit

This folder is a **ready-to-import Unity URP mobile project kit** for **Multiverse GP: 72 Hours to Earth-2** (`com.multiversegp.earth2`).
> Note: The AI Studio web workspace cannot run the Unity Editor or compile a Unity binary directly, so all core C# systems, URP HLSL shaders, package manifest, Android build setup automation, and model-sync scripts are prepared here for you to open and build in **Unity Hub**.

## What Is Included
- **`Packages/manifest.json`** — Universal Render Pipeline (URP), Input System, TextMeshPro, and **`glTFast`** (`com.unity.cloud.gltfast`) so your compressed `.glb` models (`EXT_texture_webp` + Draco) import at full resolution.
- **`Assets/Scripts/Core/GameData.cs`** — Character, villain, biome, graphics preset, and steering-mode definitions matching the game.
- **`Assets/Scripts/Core/MultiverseCampaignCatalog.cs`** — All 8 Acts / 50 Levels index mapping and arena chapter flags matching `src/game/levels.ts`.
- **`Assets/Scripts/Core/TrophyRoomManager.cs`** — Persistent local JSON Trophy Room manager with all 16 Bronze–Platinum milestones (zero-damage finishes, air-time streaks, altitude/speed records, arena flips/combos, act mastery).
- **`Assets/Scripts/Core/LoadingScreenController.cs`** — Async scene loading screen with real progress ring/bar, MB/stage label, asset checklist, rotating mobile tips, smooth fade-out, and skip button.
- **`Assets/Scripts/UI/MotorsportPedalUI.cs`** — Native uGUI animated 3D Accelerator & Brake pedals with pointer-safe leverage modulation, travel fill bar, and damped analog output.
- **`Assets/Scripts/Water/GerstnerWaterController.cs`** — Exact 4-wave directional Gerstner wave sampler on CPU matching the WebGL water & flood levels (`MinWaterDepthMeters = 1.45f`).
- **`Assets/Shaders/GerstnerWaterURP.shader`** — Unity URP HLSL water shader with 4-wave Gerstner displacement, Beer-Lambert depth absorption, Fresnel sky/sun reflection, dual scrolling ripples, subsurface turquoise scattering, and crest foam.
- **`Assets/Scripts/Vehicle/MultiverseVehicleController.cs`** — Drive / Fly / Boat controller with **Wheel / Tilt / Arrow** steering modes, nitro, missiles, and `>= 1.45m` Gerstner boat buoyancy + pitch/roll.
- **`Assets/Scripts/Combat/FighterProceduralAnimator.cs`** — Full C# procedural fighting animation system covering Run, Jump, 360° Flip, Gait, Foot Locking (2-bone IK), Counter-Rotation, Overlapping Action, Additive Lean, Stride Warping, Anticipation, Hang Time, Landing Recovery, Motion Warping, Hand IK, Critically-Damped Inertialization, Kinetic Chain, and Active Ragdoll PD joints / KO collapse.
- **`Assets/Scripts/Editor/MultiverseSceneBuilder.cs`** — One-click Unity menu (`Tools → Multiverse GP → Configure Android URP Build`) setting package ID, ARM64 + IL2CPP, landscape lock, Linear color space, and quality tiers.
- **`.github/workflows/build-unity-native-apk.yml`** — Optional manual GameCI workflow to compile a true native ARM64 IL2CPP Unity Android APK on GitHub Actions (requires your free `UNITY_LICENSE`, `UNITY_EMAIL`, and `UNITY_PASSWORD` repo secrets).
- **`sync-models.sh` / `sync-models.bat`** — Copies your compressed `public/models/*.glb` files and your Spider-Man app icon (`public/pwa-512x512.png`) into `unity-project/Assets/` without duplicating 34 MB inside the AI Studio workspace.

## How to Open & Build Your Android APK in Unity
1. **Install Unity Hub** + **Unity 2022.3 LTS** (or **Unity 6 LTS**) with the **Android Build Support** module (SDK, NDK & OpenJDK included).
2. **Copy your 3D models & app icon** into this folder:
   - Windows: double-click `sync-models.bat`
   - macOS / Linux: run `bash sync-models.sh`
3. **Open `unity-project/` in Unity Hub** → Unity will automatically download URP, Input System, TMP, and `glTFast`.
4. **Run auto-configuration**: In the top menu click **`Tools → Multiverse GP → Configure Android URP Build`**.
   - Optionally assign `Assets/Icons/app_icon.png` in **Player Settings → Icon**.
5. **Create two scenes**:
   - `Assets/Scenes/BootLoading.unity` (Build Index `0`): attach `LoadingScreenController` to a Canvas with your ring `Image`, progress bar `Image`, TMP labels, and your app icon. Set `TargetSceneName = "MainGame"`.
   - `Assets/Scenes/MainGame.unity` (Build Index `1`): place your `aventador_svj.glb`, `cyberpunk_city.glb`, `destroyed_buildings.glb`, and `trees.glb` prefabs, attach `MultiverseVehicleController` to the hero car, assign `GerstnerWaterURP.shader` to a subdivided water plane (200×200 quads) with `GerstnerWaterController`, and attach `FighterProceduralAnimator` to your fighter rigs.
6. **Build APK / AAB**: Go to **File → Build Settings → Android → Switch Platform → Build**!

## Tip for `EXT_texture_webp` + Draco in Unity
Install the Unity package **`com.unity.cloud.draco`** alongside `glTFast` if Unity reports Draco-compressed meshes inside `cyberpunk_city.glb`, `destroyed_buildings.glb`, or `trees.glb`, and ensure **WebP** decoding package support is enabled (or convert textures to PNG/KTX2 when importing via glTFast).
