#!/usr/bin/env bash
# Publica no R2 a versão que o montar.sh deixou em desktop/game. Precisa de CLOUDFLARE_API_TOKEN (permissão de escrita no R2).
set -euo pipefail
cd "$(dirname "$0")"
[ -f game/.manifest.json ] || { echo "rode antes: bash desktop/montar.sh"; exit 1; }
NODE_USE_ENV_PROXY=1 node publicar.mjs "$@"
