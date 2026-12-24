#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")"

RAM="${KVANT_RAM:-4G}"

if ! command -v java >/dev/null 2>&1; then
  echo "[KvantCore] ERROR: Java not found. Install JDK 21 (for 1.21.x) or JDK 25 (for 26.x)."
  exit 1
fi

JAVA_MAJOR="$(java -version 2>&1 | awk -F'["\\.]' '/version/ {print ($2 == "1" ? $3 : $2); exit}')"

SERVER_JAR=""
for f in folia-*.jar paper-*.jar *.jar; do
  [[ -f "$f" ]] || continue
  case "$f" in
    kvant-agent-*.jar|kvantcore.jar) continue ;;
  esac
  SERVER_JAR="$f"
  break
done

if [[ -z "$SERVER_JAR" ]]; then
  echo "[KvantCore] ERROR: Server JAR not found in $(pwd)"
  exit 1
fi

if [[ ! -f eula.txt ]]; then
  echo "eula=true" > eula.txt
fi

JVM_FLAGS=(
  "-Xms${RAM}"
  "-Xmx${RAM}"
  "-XX:+UseZGC"
  "-XX:+AlwaysPreTouch"
  "-XX:+DisableExplicitGC"
  "-XX:+PerfDisableSharedMem"
  "-Dfile.encoding=UTF-8"
  "-Dusing.aikars.flags=https://kvantcore.local"
)

if [[ "${JAVA_MAJOR:-0}" -ge 21 && "${JAVA_MAJOR:-0}" -le 22 ]]; then
  JVM_FLAGS+=("-XX:+ZGenerational")
fi

if [[ -f kvant-agent-1.0.0.jar ]]; then
  JVM_FLAGS+=("-javaagent:kvant-agent-1.0.0.jar")
fi

echo "[KvantCore] Starting ${SERVER_JAR} (Java ${JAVA_MAJOR:-?}, RAM ${RAM})..."
exec java "${JVM_FLAGS[@]}" -jar "$SERVER_JAR" --nogui
