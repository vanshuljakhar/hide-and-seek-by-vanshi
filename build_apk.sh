#!/usr/bin/env bash
# Build & sign the standalone Android APK for Hide and Seek by Vanshi
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ANDROID_DIR="$ROOT_DIR/android"
BUILD_DIR="$ROOT_DIR/build-apk"
OUT_APK="$ROOT_DIR/HideAndSeekByVanshi.apk"

PREFIX_DIR="${PREFIX:-/data/user/0/com.agy/files/usr}"
if [ -d "$PREFIX_DIR/lib/jvm/java-21-openjdk/bin" ]; then
  export JAVA_HOME="$PREFIX_DIR/lib/jvm/java-21-openjdk"
  export PATH="$JAVA_HOME/bin:$PATH"
fi

ANDROID_JAR=""
for cand in \
  "$PREFIX_DIR/share/aapt/android.jar" \
  "$PREFIX_DIR/share/java/android.jar" \
  "$ANDROID_DIR/android.jar"; do
  if [ -f "$cand" ]; then
    ANDROID_JAR="$cand"
    break
  fi
done

if [ -z "$ANDROID_JAR" ]; then
  echo "ERROR: android.jar not found!"
  exit 1
fi

echo "==> Using android.jar: $ANDROID_JAR"
rm -rf "$BUILD_DIR"
mkdir -p "$BUILD_DIR/gen" "$BUILD_DIR/classes" "$BUILD_DIR/dex" "$BUILD_DIR/res-compiled" "$BUILD_DIR/assets/public"

echo "==> Copying web app assets into APK assets/public..."
cp -r "$ROOT_DIR/public/." "$BUILD_DIR/assets/public/"

echo "==> Compiling Android resources with aapt2..."
aapt2 compile --dir "$ANDROID_DIR/res" -o "$BUILD_DIR/res.zip"

echo "==> Linking resources and manifest..."
aapt2 link \
  -I "$ANDROID_JAR" \
  --manifest "$ANDROID_DIR/AndroidManifest.xml" \
  -A "$BUILD_DIR/assets" \
  --java "$BUILD_DIR/gen" \
  -o "$BUILD_DIR/unsigned.apk" \
  "$BUILD_DIR/res.zip"

echo "==> Compiling Java sources with javac..."
javac \
  -source 1.8 -target 1.8 \
  -Xlint:-options \
  -cp "$ANDROID_JAR" \
  -d "$BUILD_DIR/classes" \
  "$BUILD_DIR/gen/com/vanshi/hideandseek/R.java" \
  "$ANDROID_DIR/src/com/vanshi/hideandseek/LocalGameServer.java" \
  "$ANDROID_DIR/src/com/vanshi/hideandseek/MainActivity.java"

echo "==> Converting bytecode to classes.dex with d8..."
CLASS_FILES=()
while IFS= read -r -d '' f; do
  CLASS_FILES+=("$f")
done < <(find "$BUILD_DIR/classes" -name '*.class' -print0)

d8 \
  --min-api 24 \
  --lib "$ANDROID_JAR" \
  --output "$BUILD_DIR/dex" \
  "${CLASS_FILES[@]}"

echo "==> Packaging classes.dex into APK..."
python -c "
import zipfile, pathlib
apk = pathlib.Path('$BUILD_DIR/unsigned.apk')
dex = pathlib.Path('$BUILD_DIR/dex/classes.dex')
with zipfile.ZipFile(apk, 'a', compression=zipfile.ZIP_DEFLATED) as zf:
    zf.write(dex, 'classes.dex')
"

KEYSTORE="$ROOT_DIR/vanshi-release.keystore"
if [ ! -f "$KEYSTORE" ]; then
  echo "==> Generating signing keystore..."
  keytool -genkeypair -v \
    -keystore "$KEYSTORE" \
    -storetype PKCS12 \
    -alias vanshi \
    -keyalg RSA \
    -keysize 2048 \
    -validity 10000 \
    -storepass vanshi2026 \
    -keypass vanshi2026 \
    -dname "CN=Vanshi, OU=Games, O=HideAndSeekByVanshi, C=IN"
fi

echo "==> Signing APK with apksigner..."
apksigner sign \
  --ks "$KEYSTORE" \
  --ks-key-alias vanshi \
  --ks-pass pass:vanshi2026 \
  --key-pass pass:vanshi2026 \
  --out "$OUT_APK" \
  "$BUILD_DIR/unsigned.apk"

apksigner verify --verbose "$OUT_APK"

echo "==> SUCCESS! Signed APK created at: $OUT_APK"
ls -lh "$OUT_APK"
