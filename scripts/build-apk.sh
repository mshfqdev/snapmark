#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
ANDROID_DIR="${ROOT_DIR}/android"
PUBLIC_DIR="${ROOT_DIR}/public"
BUILD_DIR="${ROOT_DIR}/build/android"
OUT_APK="${ROOT_DIR}/build/SnapMark.apk"

ANDROID_SDK="${ANDROID_HOME:-${ANDROID_SDK_ROOT:-/opt/android-sdk}}"
PLATFORM_JAR="${ANDROID_SDK}/platforms/android-35/android.jar"
BUILD_TOOLS="${ANDROID_SDK}/build-tools/35.0.0"

if [[ ! -f "${PLATFORM_JAR}" ]]; then
  echo "ERROR: Missing ${PLATFORM_JAR}. Set ANDROID_HOME to an SDK containing android-35." >&2
  exit 1
fi
if [[ ! -x "${BUILD_TOOLS}/aapt2" ]]; then
  echo "ERROR: Missing build-tools 35.0.0 at ${BUILD_TOOLS}." >&2
  exit 1
fi

echo "==> Preparing clean build workspace..."
rm -rf "${BUILD_DIR}"
mkdir -p "${BUILD_DIR}/compiled" "${BUILD_DIR}/gen" "${BUILD_DIR}/classes" "${BUILD_DIR}/dex" "${BUILD_DIR}/assets/www"

echo "==> Syncing web assets from public/..."
cp -R "${PUBLIC_DIR}/." "${BUILD_DIR}/assets/www/"

echo "==> Generating launcher icons if missing..."
if [[ ! -f "${ANDROID_DIR}/res/mipmap-xxxhdpi/ic_launcher.png" ]]; then
  python3 "${ROOT_DIR}/scripts/generate-icons.py"
fi

echo "==> Compiling Android resources (aapt2)..."
"${BUILD_TOOLS}/aapt2" compile \
  --dir "${ANDROID_DIR}/res" \
  -o "${BUILD_DIR}/compiled/resources.zip"

echo "==> Linking resources & assets (aapt2)..."
"${BUILD_TOOLS}/aapt2" link \
  -o "${BUILD_DIR}/base.apk" \
  -I "${PLATFORM_JAR}" \
  --manifest "${ANDROID_DIR}/AndroidManifest.xml" \
  -A "${BUILD_DIR}/assets" \
  --java "${BUILD_DIR}/gen" \
  --auto-add-overlay \
  "${BUILD_DIR}/compiled/resources.zip"

echo "==> Compiling Java sources (javac)..."
find "${ANDROID_DIR}/src" "${BUILD_DIR}/gen" -name '*.java' > "${BUILD_DIR}/sources.txt"
javac \
  -source 8 -target 8 -Xlint:-options \
  -bootclasspath "${PLATFORM_JAR}:${BUILD_TOOLS}/core-lambda-stubs.jar" \
  -classpath "${PLATFORM_JAR}" \
  -d "${BUILD_DIR}/classes" \
  @"${BUILD_DIR}/sources.txt"

echo "==> Converting bytecode to DEX (d8)..."
find "${BUILD_DIR}/classes" -name '*.class' > "${BUILD_DIR}/classes.txt"
"${BUILD_TOOLS}/d8" \
  --lib "${PLATFORM_JAR}" \
  --min-api 24 \
  --output "${BUILD_DIR}/dex" \
  $(cat "${BUILD_DIR}/classes.txt")

echo "==> Adding classes.dex into APK..."
cp "${BUILD_DIR}/base.apk" "${BUILD_DIR}/unsigned.apk"
(cd "${BUILD_DIR}/dex" && zip -q -u "${BUILD_DIR}/unsigned.apk" classes.dex)

echo "==> Aligning APK (zipalign)..."
"${BUILD_TOOLS}/zipalign" -f -p 4 \
  "${BUILD_DIR}/unsigned.apk" \
  "${BUILD_DIR}/aligned.apk"

KEYSTORE="${ANDROID_KEYSTORE_PATH:-${ROOT_DIR}/build/snapmark-debug.keystore}"
KS_PASS="${ANDROID_KEYSTORE_PASS:-snapmark}"
KEY_ALIAS="${ANDROID_KEY_ALIAS:-snapmark}"

if [[ ! -f "${KEYSTORE}" ]]; then
  echo "==> Creating signing keystore..."
  mkdir -p "$(dirname "${KEYSTORE}")"
  keytool -genkeypair \
    -keystore "${KEYSTORE}" \
    -storepass "${KS_PASS}" \
    -keypass "${KS_PASS}" \
    -alias "${KEY_ALIAS}" \
    -keyalg RSA \
    -keysize 2048 \
    -validity 10000 \
    -dname "CN=SnapMark,O=SnapMark,C=MY" >/dev/null 2>&1
fi

echo "==> Signing APK (apksigner)..."
mkdir -p "$(dirname "${OUT_APK}")"
"${BUILD_TOOLS}/apksigner" sign \
  --ks "${KEYSTORE}" \
  --ks-pass "pass:${KS_PASS}" \
  --key-pass "pass:${KS_PASS}" \
  --ks-key-alias "${KEY_ALIAS}" \
  --v1-signing-enabled true \
  --v2-signing-enabled true \
  --v3-signing-enabled true \
  --out "${OUT_APK}" \
  "${BUILD_DIR}/aligned.apk"

echo "==> Verifying APK signature..."
"${BUILD_TOOLS}/apksigner" verify --verbose "${OUT_APK}" | head -n 10
ls -lh "${OUT_APK}"
echo "==> Done: ${OUT_APK}"
