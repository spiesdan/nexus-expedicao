#!/usr/bin/env bash
# Adicionado pela Expedição Nexus em 2026-12-27 (ver MODIFICATIONS.md).
# P3/G2: roda o seed sintético idempotente (expedicao:seed-g2) 2x no staging
# isolado e prova que o manifesto sai byte a byte idêntico (mesmo estado,
# contagens, checksums e timestamps). Grava saídas RAW em <out-dir>.
#
# Uso: scripts/staging/g2-seed.sh <out-dir> [env-file]
# Nunca imprime segredo; fixtures só têm refs G2_* e dados sintéticos.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
cd "$ROOT"
OUT="${1:?uso: g2-seed.sh <out-dir> [env-file]}"
ENV_FILE="${2:-compose/staging/.env.staging}"
COMPOSE_FILE="compose/staging/docker-compose.yml"
DC=(docker compose -f "$COMPOSE_FILE" --env-file "$ENV_FILE")
FIXTURES=/fleetbase/seed/fixtures-g2.json

mkdir -p "$OUT"

run_seed() {
  local dest="$1"
  "${DC[@]}" exec -T -e LOG_CHANNEL=stderr application \
    php artisan expedicao:seed-g2 --fixtures="$FIXTURES" > "$dest"
}

run_seed "$OUT/g2-seed-run1.json" 2> "$OUT/g2-seed-run1.err"
run_seed "$OUT/g2-seed-run2.json" 2> "$OUT/g2-seed-run2.err"

if ! cmp -s "$OUT/g2-seed-run1.json" "$OUT/g2-seed-run2.json"; then
  echo "FALHOU: seed não é idempotente (run1 != run2)" >&2
  diff -u "$OUT/g2-seed-run1.json" "$OUT/g2-seed-run2.json" | head -40 >&2 || true
  exit 1
fi

cp "$OUT/g2-seed-run1.json" "$OUT/g2-seed-manifest.json"
{
  echo "data_utc=$(date -u +%FT%TZ)"
  echo "idempotente=run1==run2 (byte a byte)"
  sha256sum "$OUT/g2-seed-run1.json" "$OUT/g2-seed-run2.json" "$OUT/g2-seed-manifest.json"
} > "$OUT/g2-seed-sha256.txt"
cat "$OUT/g2-seed-sha256.txt"
echo "seed G2 2x idempotente: $OUT/g2-seed-manifest.json"
