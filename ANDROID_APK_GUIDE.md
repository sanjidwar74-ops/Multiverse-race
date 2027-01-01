# Multiverse GP — MagicOS / Android APK Build Guide

This project includes both:
1. **Installable Fullscreen PWA** (works immediately on Honor MagicOS Chrome / Honor Browser with offline caching).
2. **Pre-configured Capacitor Android Project (`android/`)** tuned for Honor MagicOS 7, 8, and 9 (Android 7.0–15 / API 24–35):
   - Landscape orientation lock (`sensorLandscape`)
   - Edge-to-edge display cutout / Magic Capsule support (`LAYOUT_IN_DISPLAY_CUTOUT_MODE_ALWAYS`)
   - Immersive sticky fullscreen hiding status bar and gesture bar
   - Hardware-accelerated WebGL2 + `largeHeap="true"` for 3D `.glb` models
   - Screen wake lock during gameplay & automatic input reset on app switch
   - Multi-touch controls (steering, gas, brake, drift, guns, missiles, climb/dive, arena combat)
   - Branded launcher icons & dark splash screens for all Android densities

## Option 1: Build `.apk` Automatically on GitHub (No PC Setup)
1. Push this project to GitHub.
2. Open the **Actions** tab and run **Build Multiverse GP Android APK**.
3. Download **`MultiverseGP-Android-APK`** (`MultiverseGP-Android.apk`).
4. Transfer the `.apk` to your Honor phone/tablet and install it (enable *Install unknown apps* if prompted by MagicOS).

This packages the playable React/Three.js game with Capacitor. The Unity folder is a separate prototype kit and does not contain a complete playable Unity scene.

## Option 2: Build `.apk` Locally (Android Studio / Gradle)
```bash
npm install --legacy-peer-deps
npm run cap:sync
cd android && ./gradlew assembleDebug
```
Output APK: `android/app/build/outputs/apk/debug/app-debug.apk`
