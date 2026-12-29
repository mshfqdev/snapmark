# SnapMark

A direct-to-use, privacy-first photo watermarking app available as both a **web app** and a **100% offline Android APK**.

Photos are processed locally on your device at full original resolution and never leave your phone or computer.

## Features
- **Add or snap photos**: Choose one or multiple photos from your gallery, drag & drop (web), or tap **Snap Photo** to capture with the native camera.
- **Instant watermark customisation**:
  - **Text**: Multi-line text with quick dynamic tokens (`©`, `{DATE}`, `{YEAR}`, `{TIME}`)
  - **Placement**: **Tiled** (default, `2.0×` spacing) or **Single** (3×3 corner/center anchor grid)
  - **Orientation**: Symbol-only presets (`0°`, `-35°` default, `+35°`, `-90°`) + fine-tune angle slider
  - **Size & Opacity**: `150%` size / `25%` opacity default, fully adjustable
  - **Colour**: White default + curated swatches and custom colour picker
  - **Static font style**: Bold sans-serif with subtle adaptive shadow
- **Saved defaults & auto-output**: Save your preferred settings once and optionally enable **Auto-download on add / snap**.
- **Native Android features**:
  - Works 100% offline (no `INTERNET` permission required)
  - Saves watermarked photos straight to `Pictures/SnapMark` (and batch `.zip` files to `Download/SnapMark`) so they appear immediately in your Gallery
  - Native **Share** sheet integration and full-resolution native camera capture

## Install the Android APK
1. Open the **Releases** or **Actions** tab on GitHub and download `SnapMark.apk`.
2. Open the downloaded file on your Android phone (allow installing from your browser/Files app if prompted).
3. Launch **SnapMark** from your home screen.

## Build locally

### Android APK
Requires Java 11+ (e.g. OpenJDK 21), `python3`, and the Android SDK (`platforms;android-35` and `build-tools;35.0.0`). No Gradle/Maven downloads are required.

```bash
chmod +x scripts/build-apk.sh
./scripts/build-apk.sh
# Output: build/SnapMark.apk
```

### Web app
```bash
npm start
# Runs at http://localhost:8080
```
