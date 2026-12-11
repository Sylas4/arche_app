#!/bin/bash
set -eu
cd "$(dirname "$0")/.."
: "${ANDROID_JAR:?Set ANDROID_JAR to the Android 35 platform jar}"
: "${BUILD_TOOLS:?Set BUILD_TOOLS to the Android 35 build-tools directory}"
: "${JAVA_HOME:?Set JAVA_HOME to JDK 17}"
export PATH="$JAVA_HOME/bin:$PATH"
build=$(mktemp -d)
trap 'rm -rf "$build"' EXIT
mkdir -p "$build/classes" "$build/dex" android/dist
cp -R public "$build/assets"
cp android/reminders.js "$build/assets/reminders.js"
"$BUILD_TOOLS/aapt2" compile --dir android/res -o "$build/resources.zip"
"$BUILD_TOOLS/aapt2" link -I "$ANDROID_JAR" --manifest android/AndroidManifest.xml -A "$build/assets" -o "$build/base.apk" "$build/resources.zip"
javac --release 8 -classpath "$ANDROID_JAR" -d "$build/classes" android/src/*.java
jar cf "$build/classes.jar" -C "$build/classes" .
"$BUILD_TOOLS/d8" --min-api 28 --lib "$ANDROID_JAR" --output "$build/dex" "$build/classes.jar"
(cd "$build/dex" && zip -q "$build/base.apk" classes.dex)
"$BUILD_TOOLS/zipalign" -f -p 4 "$build/base.apk" "$build/aligned.apk"
signing=.arche/android-signing
mkdir -p -m 700 "$signing"
if [ ! -f "$signing/beta.p12" ]; then
  (umask 077; openssl rand -hex 32 > "$signing/password")
  keytool -genkeypair -alias arche -keyalg RSA -keysize 3072 -validity 10000 -dname "CN=Arche beta" -storetype PKCS12 -keystore "$signing/beta.p12" -storepass:file "$signing/password"
fi
"$BUILD_TOOLS/apksigner" sign --ks "$signing/beta.p12" --ks-pass "file:$signing/password" --out "$build/signed.apk" "$build/aligned.apk"
"$BUILD_TOOLS/apksigner" verify --verbose "$build/signed.apk"
"$BUILD_TOOLS/aapt" dump badging "$build/signed.apk" | head -8
cp "$build/signed.apk" android/dist/Arche-beta.apk
