#!/usr/bin/env bash
# Usage: ./delete-player.sh <pseudo>
# Supprime un joueur de la base (avec sauvegarde). Le serveur doit être arrêté,
# sinon il réécrirait le joueur depuis sa mémoire à la prochaine sauvegarde.
set -euo pipefail

cd "$(dirname "$0")"

if [ $# -ne 1 ] || [ -z "$1" ]; then
  echo "Usage: $0 <pseudo>" >&2
  exit 1
fi

NICKNAME="$1"
DB_FILE="${DATA_DIR:-$PWD/data}/db.json"

if [ ! -f "$DB_FILE" ]; then
  echo "❌ Base introuvable : $DB_FILE" >&2
  exit 1
fi

for pid in $(pgrep -f "node server/index.js" || true); do
  if [ "$(readlink "/proc/$pid/cwd" 2>/dev/null)" = "$PWD" ]; then
    echo "❌ Le serveur tourne encore (PID $pid). Arrête-le d'abord, puis relance-le après la suppression." >&2
    exit 1
  fi
done

BACKUP="$DB_FILE.$(date +%Y%m%d-%H%M%S).bak"
cp "$DB_FILE" "$BACKUP"

NICKNAME="$NICKNAME" DB_FILE="$DB_FILE" node --input-type=module -e '
import { readFileSync, renameSync, writeFileSync } from "node:fs"
const { NICKNAME, DB_FILE } = process.env
const db = JSON.parse(readFileSync(DB_FILE, "utf8"))
const ids = Object.keys(db.players).filter((id) => db.players[id].nickname.toLowerCase() === NICKNAME.toLowerCase())
if (ids.length === 0) {
  console.error(`❌ Aucun joueur nommé « ${NICKNAME} ».`)
  process.exit(2)
}
for (const id of ids) {
  const p = db.players[id]
  const stars = Object.values(p.solved).reduce((n, s) => n + s.length, 0)
  console.log(`🗑️  Suppression de « ${p.nickname} » (${stars} étoile(s), ${p.attempts.length} tentative(s))`)
  delete db.players[id]
}
writeFileSync(`${DB_FILE}.tmp`, JSON.stringify(db, null, 2))
renameSync(`${DB_FILE}.tmp`, DB_FILE)
' || { status=$?; rm -f "$BACKUP"; exit "$status"; }

echo "✅ Fait. Sauvegarde : $BACKUP"
