#!/usr/bin/env bash
# Usage: ./start.sh [dev|prod] [port]
#   dev  : Vite (rechargement à chaud) + API sur port+1
#   prod : build puis un seul serveur Node (site + API)
# Variables utiles :
#   BASE_PATH=/advent/   préfixe d'URL (défaut /advent/ ; mettre BASE_PATH=/ pour la racine)
#   ADVENT_OPEN_DAY=5    forcer le jour ouvert (tests)
#   DATA_DIR=/chemin     dossier des données joueurs
set -euo pipefail

cd "$(dirname "$0")"

MODE="${1:-dev}"
PORT="${2:-5173}"
export BASE_PATH="${BASE_PATH:-/advent/}"

if [ ! -d node_modules ]; then
  echo "📦 Installation des dépendances..."
  npm install
fi

case "$MODE" in
  dev)
    API_PORT=$((PORT + 1))
    echo "🎄 Dev : http://localhost:$PORT$BASE_PATH (API sur $API_PORT)"
    PORT="$API_PORT" node --watch-path=server server/index.js &
    API_PID=$!
    trap 'kill "$API_PID" 2>/dev/null' EXIT INT TERM
    API_PORT="$API_PORT" npx vite --host 0.0.0.0 --port "$PORT"
    ;;
  prod)
    echo "🔨 Build de production..."
    npm run build
    echo "🎄 Prod : http://localhost:$PORT$BASE_PATH"
    NODE_ENV=production PORT="$PORT" exec node server/index.js
    ;;
  *)
    echo "Usage: $0 [dev|prod] [port]" >&2
    exit 1
    ;;
esac
