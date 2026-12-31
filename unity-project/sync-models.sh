#!/usr/bin/env bash
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
mkdir -p "$ROOT/unity-project/Assets/Models" "$ROOT/unity-project/Assets/Icons"
cp -f "$ROOT/public/models/"*.glb "$ROOT/unity-project/Assets/Models/"
cp -f "$ROOT/public/pwa-512x512.png" "$ROOT/unity-project/Assets/Icons/app_icon.png"
echo "Synced 4 GLB models and app icon into unity-project/Assets/."
