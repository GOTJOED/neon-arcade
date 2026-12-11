#!/usr/bin/env bash
# NEON//ARCADE - one-time portable Node.js download.
# Run on any machine WITH internet. Afterwards the folder runs fully offline anywhere.
set -e
cd "$(dirname "$0")"
V=v22.22.2
BASE="https://nodejs.org/dist/$V"
TMP="$(mktemp -d)"; trap 'rm -rf "$TMP"' EXIT

dl() { if command -v curl >/dev/null; then curl -fsSL "$1" -o "$2"; else wget -q "$1" -O "$2"; fi; }
sha() { if command -v sha256sum >/dev/null; then sha256sum "$1"; else shasum -a 256 "$1"; fi | cut -d' ' -f1; }

echo "NEON//ARCADE runtime fetch (Node $V)"
dl "$BASE/SHASUMS256.txt" "$TMP/SHASUMS256.txt"

fetch() {
  echo "  downloading $1 ..."
  dl "$BASE/$1" "$TMP/$1"
  want=$(awk -v f="$1" '$2==f{print $1}' "$TMP/SHASUMS256.txt")
  [ "$(sha "$TMP/$1")" = "$want" ] || { echo "  checksum mismatch for $1"; exit 1; }
  echo "    checksum OK"
}

nix() {
  [ -f "runtime/$1/node" ] && { echo "  $1 already present"; return; }
  fetch "node-$V-$1.tar.gz"
  tar -xzf "$TMP/node-$V-$1.tar.gz" -C "$TMP" "node-$V-$1/bin/node"
  mkdir -p "runtime/$1" && mv "$TMP/node-$V-$1/bin/node" "runtime/$1/node" && chmod +x "runtime/$1/node"
  echo "    -> runtime/$1/node"
}

win() {
  [ -f "runtime/win-$1/node.exe" ] && { echo "  win-$1 already present"; return; }
  command -v unzip >/dev/null || { echo "  (skipping win-$1 - needs unzip)"; return; }
  fetch "node-$V-win-$1.zip"
  mkdir -p "runtime/win-$1"
  unzip -p "$TMP/node-$V-win-$1.zip" "node-$V-win-$1/node.exe" > "runtime/win-$1/node.exe"
  echo "    -> runtime/win-$1/node.exe"
}

if [ "$1" = "--all" ]; then all=y; else
  read -r -p "Download runtimes for every OS (Windows, Linux, macOS)? (Y/n) " all; all=${all:-y}
fi
if [[ "$all" =~ ^[yY] ]]; then
  win x64; win arm64
  for p in linux-x64 linux-arm64 darwin-x64 darwin-arm64; do nix "$p"; done
else
  case "$(uname -s)-$(uname -m)" in
    Linux-x86_64) nix linux-x64 ;; Linux-aarch64) nix linux-arm64 ;;
    Darwin-x86_64) nix darwin-x64 ;; Darwin-arm64) nix darwin-arm64 ;;
  esac
  win x64
fi
echo
echo "Done. Copy this whole folder to any offline PC and run start.bat / start.sh."
