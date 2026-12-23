#!/usr/bin/env bash
# Monta o .exe de teste: bash scripts/desktop/montar.sh [pasta de saída]. Precisa de Node, Go e ffmpeg.
set -euo pipefail
cd "$(dirname "$0")/../.."
OUT="$(realpath -m "${1:-dist-desktop}")"; SITE=scripts/desktop/site
mkdir -p "$OUT"; rm -rf "$SITE"
VITE_ALLOW_GUESTS=true VITE_PRIMARY_SERVER_URL=off npx vite build --outDir "$SITE" --emptyOutDir --logLevel warn
for f in "$SITE"/music/*.wav; do
  ffmpeg -v error -y -i "$f" -c:a libopus -b:a 192k "${f%.wav}.ogg" && rm "$f" &
done; wait
cd scripts/desktop
V="$(node -p "require('../../package.json').version")"
go run github.com/tc-hib/go-winres@v0.3.3 simply --arch amd64 --icon ../../public/icons/icon-512.png --manifest gui \
  --product-name "Nations Commander" --file-description "Nations Commander (teste)" --product-version "$V.0" --file-version "$V.0" --original-filename NationsCommander-Teste.exe
GOOS=windows GOARCH=amd64 CGO_ENABLED=0 go build -trimpath -ldflags "-s -w -H=windowsgui" -o "$OUT/NationsCommander-Teste.exe" .
ls -la "$OUT"
