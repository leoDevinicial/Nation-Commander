#!/usr/bin/env bash
# Monta o Nations Commander para computador: bash desktop/montar.sh [linux|win|mac|todos]. Ver docs/VERSAO_DESKTOP.md.
# Precisa de Node e ffmpeg. Sai em desktop/out/ (zip do Windows, AppImage do Linux e as pastas *-unpacked para o butler).
set -euo pipefail
cd "$(dirname "$0")"
ALVO="${1:-todos}"
VERSAO="$(sed -nE "s/.*GAME_VERSION = '([0-9.]+)'.*/\1/p" ../shared/version.ts)"
[ -n "$VERSAO" ] || { echo "versão não encontrada em shared/version.ts"; exit 1; }

# 1. o jogo, com as mesmas variáveis do site publicado (servidor de reserva = Render)
rm -rf game
( cd .. && VITE_GAME_SERVER_URL="${VITE_GAME_SERVER_URL:-wss://nation-commander-server.onrender.com}" \
  npx vite build --outDir desktop/game --emptyOutDir --logLevel warn )

# 2. trilha em WAV vira Opus 192 kbps (o pacote cai de ~360 MB de música para algumas dezenas); o app troca .wav por .ogg
find game/music -maxdepth 1 -name '*.wav' -print0 | xargs -0 -P "$(nproc)" -I{} sh -c \
  'ffmpeg -v error -y -i "$1" -c:a libopus -b:a 192k "${1%.wav}.ogg" && rm "$1"' _ {}

# 3. empacota
[ -d node_modules ] || npm ci --no-audit --no-fund
case "$ALVO" in
  linux) ALVOS=(--linux) ;;
  win) ALVOS=(--win) ;;
  mac) ALVOS=(--mac) ;;
  todos) ALVOS=(--linux --win) ;;
  *) echo "alvo desconhecido: $ALVO"; exit 1 ;;
esac
rm -rf out
npx electron-builder "${ALVOS[@]}" --publish never -c.extraMetadata.version="$VERSAO"
ls -la out
