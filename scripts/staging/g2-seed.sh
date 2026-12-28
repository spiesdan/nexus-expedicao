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
# P3/G2 no stack integrado: permite apontar para o compose do ambiente
# integrado sem alterar o caminho padrao do staging isolado da zona.
COMPOSE_FILE="${G2_COMPOSE_FILE:-compose/staging/docker-compose.yml}"
ENV_FILE="${2:-${G2_COMPOSE_ENV_FILE:-compose/staging/.env.staging}}"
SERVICE="${G2_ZONA_SERVICE:-application}"
FIXTURES="${G2_SEED_FIXTURES_PATH:-/fleetbase/seed/fixtures-g2.json}"
DC=(docker compose -f "$COMPOSE_FILE" --env-file "$ENV_FILE")
# Opcional (v0.1.7): arquivo JSON local chmod 600 com as refs G2_* sinteticas
# nao-BFF ({ "G2_API_KEY_A": "...", ... }). Nunca vai para log/argv do host:
# e enviado por stdin ao container, usado com umask 077 e apagado no fim.
CREDENCIAIS_ARQ="${G2_SEED_CREDENCIAIS_ARQUIVO:-}"
CRED_REMOTO="/tmp/g2-credenciais-sinteticas.json"
SEED_EXTRA=()

cleanup_credenciais() {
  if [ -n "$CREDENCIAIS_ARQ" ]; then
    "${DC[@]}" exec -T "$SERVICE" rm -f "$CRED_REMOTO" >/dev/null 2>&1 || true
  fi
}
trap cleanup_credenciais EXIT

mkdir -p "$OUT"

if [ -n "$CREDENCIAIS_ARQ" ]; then
  if [ ! -r "$CREDENCIAIS_ARQ" ]; then
    echo "FALHOU: G2_SEED_CREDENCIAIS_ARQUIVO ilegivel" >&2
    exit 2
  fi
  "${DC[@]}" exec -T "$SERVICE" sh -c "umask 077; cat > '$CRED_REMOTO'" < "$CREDENCIAIS_ARQ"
  SEED_EXTRA=(--credenciais-arquivo="$CRED_REMOTO" --exigir-credenciais)
fi

run_seed() {
  local dest="$1"
  "${DC[@]}" exec -T -e LOG_CHANNEL=stderr "$SERVICE" \
    php artisan expedicao:seed-g2 --fixtures="$FIXTURES" "${SEED_EXTRA[@]}" > "$dest"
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
