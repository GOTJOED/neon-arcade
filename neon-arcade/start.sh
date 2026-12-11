#!/usr/bin/env bash
cd "$(dirname "$0")" || exit 1

case "$(uname -s)" in
  Linux)  plat=linux ;;
  Darwin) plat=darwin ;;
  *)      plat=unknown ;;
esac
case "$(uname -m)" in
  x86_64|amd64)  arch=x64 ;;
  aarch64|arm64) arch=arm64 ;;
  *)             arch=$(uname -m) ;;
esac

NODE=""
pick() {
  local cand="runtime/$1/node"
  [ -f "$cand" ] || return 1
  [ "$plat" = darwin ] && xattr -d com.apple.quarantine "$cand" 2>/dev/null
  chmod +x "$cand" 2>/dev/null
  if [ -x "$cand" ] && "./$cand" -v >/dev/null 2>&1; then
    NODE="./$cand"; return 0
  fi
  # USB sticks are often mounted noexec: run a temp copy instead
  local tmp="${TMPDIR:-/tmp}/neon-arcade-node-$1"
  cp "$cand" "$tmp" 2>/dev/null && chmod +x "$tmp" && "$tmp" -v >/dev/null 2>&1 && { NODE="$tmp"; return 0; }
  return 1
}

# 1) Bundled portable runtime
pick "$plat-$arch" || { [ "$plat" = darwin ] && [ "$arch" = arm64 ] && pick darwin-x64; }
# 2) Fall back to a system-wide Node.js
[ -z "$NODE" ] && command -v node >/dev/null && NODE=node

if [ -z "$NODE" ]; then
  echo
  echo " No Node runtime found for $plat-$arch."
  echo " Fix: on any machine WITH internet, run ./get-runtime.sh (or get-runtime.bat) once,"
  echo " then copy this whole folder to the offline machines."
  exit 1
fi

read -r -p "Port to run on [7500]: " PORT
"$NODE" server.js "${PORT:-7500}"
