@echo off
set ROOT=%~dp0..
if not exist "%~dp0Assets\Models" mkdir "%~dp0Assets\Models"
if not exist "%~dp0Assets\Icons" mkdir "%~dp0Assets\Icons"
copy /Y "%ROOT%\public\models\*.glb" "%~dp0Assets\Models\"
copy /Y "%ROOT%\public\pwa-512x512.png" "%~dp0Assets\Icons\app_icon.png"
echo Synced 4 GLB models and app icon into unity-project\Assets\.
pause
