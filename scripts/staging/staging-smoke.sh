#!/usr/bin/env bash
# Smoke reproduzível do staging sintético (D-11/G1): grava saídas RAW em <out-dir>.
# Uso: scripts/staging/staging-smoke.sh <out-dir> [env-file]
# Nunca imprime segredos: só status HTTP, cabeçalhos e dados públicos do /source.
set -uo pipefail

ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
cd "$ROOT"
OUT="${1:?uso: staging-smoke.sh <out-dir> [env-file]}"
ENV_FILE="${2:-compose/staging/.env.staging}"
COMPOSE_FILE="compose/staging/docker-compose.yml"
DC=(docker compose -f "$COMPOSE_FILE" --env-file "$ENV_FILE")
PORT="$(grep -E '^INGRESS_PORT=' "$ENV_FILE" 2>/dev/null | tail -1 | cut -d= -f2 || true)"
PORT="${PORT:-8088}"
BASE="http://127.0.0.1:${PORT}"

mkdir -p "$OUT"

{
  echo "data_utc=$(date -u +%FT%TZ)"
  echo "base=$BASE"
  uname -a
  docker version --format 'docker_server={{.Server.Version}}'
  "${DC[@]}" ps
} > "$OUT/estado.txt" 2>&1

"${DC[@]}" ps --format json > "$OUT/compose-ps.json" 2>&1 || true

# 1) Curls externos (host, via ingress em loopback)
{
  printf 'path\thttp_code\n'
  for p in /source /licenses /source.json /source/license /source/notice /source/third-party /legal/privacy /legal/terms \
           / /health /v1/organizations /v1/ /int/v1/ /int/v1/me /oauth/token /oauth/register /oauth/authorize \
           /int/v1/onboard/create-account /onboard/join/abc /request-code /onboard/driver /console /api/v1/; do
    code="$(curl -sS -m 5 -o /dev/null -w '%{http_code}' "$BASE$p" 2>/dev/null || echo ERR)"
    printf '%s\t%s\n' "$p" "$code"
  done
} > "$OUT/curls-externos.tsv"

curl -sS -m 5 -D "$OUT/source.headers.txt" -o "$OUT/source.html" "$BASE/source" || true
curl -sS -m 5 -D "$OUT/source-json.headers.txt" -o "$OUT/source.json" "$BASE/source.json" || true
curl -sS -m 5 -D "$OUT/third-party.headers.txt" -o "$OUT/third-party.txt" "$BASE/source/third-party" || true
curl -sS -m 5 -D "$OUT/license.headers.txt" -o "$OUT/license.txt" "$BASE/source/license" || true

# CORS: origem antiga do console não pode receber ACAO
{
  echo "== OPTIONS Origin http://localhost:4200 =="
  curl -sS -m 5 -D - -o /dev/null -X OPTIONS -H 'Origin: http://localhost:4200' -H 'Access-Control-Request-Method: POST' "$BASE/source" | grep -i '^access-control' || echo 'sem access-control-allow-origin (ok)'
  echo "== GET Origin http://localhost:4200 =="
  curl -sS -m 5 -D - -o /dev/null -H 'Origin: http://localhost:4200' "$BASE/source" | grep -i '^access-control' || echo 'sem access-control-allow-origin (ok)'
} > "$OUT/cors.txt" 2>&1

# 2) Curls internos (contra a aplicação na rede interna; só a partir do contêiner)
{
  echo "== application /health (interno) =="
  "${DC[@]}" exec -T application curl -sS -m 5 -o /dev/null -w '%{http_code}\n' http://127.0.0.1:8000/health || true
  for p in /v1/organizations /int/v1/me /oauth/token /oauth/register /int/v1/onboard/create-account /onboard/join/abc /request-code /onboard/driver; do
    code="$("${DC[@]}" exec -T application curl -sS -m 5 -o /dev/null -w '%{http_code}' "http://127.0.0.1:8000$p" 2>/dev/null || echo ERR)"
    printf '%s\t%s\n' "$p" "$code"
  done
} > "$OUT/curls-internos.tsv" 2>&1

# 3) Ausência de platform token no bundle/HTML/JSON served
{
  grep -Eio 'flb_platform|platform[_-]?token|api-or-platform|fleetbase\.io' "$OUT/source.html" "$OUT/source.json" "$OUT/third-party.txt" "$OUT/license.txt" 2>/dev/null || echo 'nenhum platform token/URL Fleetbase no material servido (ok)'
} > "$OUT/token-scan.txt" 2>&1

# 4) Egresso: application (rede internal) e ingress (rede edge fechada por firewall)
{
  echo "== application -> example.com =="
  "${DC[@]}" exec -T application sh -c 'curl -sS -m 4 -o /dev/null -w "%{http_code}\n" http://example.com' 2>&1 || echo "rc=$?"
  echo "== application -> api.fleetbase.io =="
  "${DC[@]}" exec -T application sh -c 'curl -sS -m 4 -o /dev/null -w "%{http_code}\n" https://api.fleetbase.io' 2>&1 || echo "rc=$?"
  echo "== application DNS fleetbase =="
  "${DC[@]}" exec -T application sh -c 'getent hosts valhalla.routing.fleetbase.io || echo SEM_DNS_FLEETBASE' 2>&1 || true
  echo "== ingress -> example.com =="
  "${DC[@]}" exec -T ingress sh -c 'wget -T 3 -q -O - http://example.com >/dev/null 2>&1; echo rc=$?' 2>&1 || true
  echo "== ingress -> https://api.fleetbase.io =="
  "${DC[@]}" exec -T ingress sh -c 'wget -T 3 -q -O - https://api.fleetbase.io >/dev/null 2>&1; echo rc=$?' 2>&1 || true
  echo "== ingress -> application /source.json (interno deve funcionar) =="
  "${DC[@]}" exec -T ingress sh -c 'wget -T 3 -q -O - http://application:8000/source.json | head -c 160; echo' 2>&1 || true
  echo "== firewall DOCKER-USER (host) =="
  bash scripts/egress-lockdown.sh status 2>&1 || true
} > "$OUT/egress.txt" 2>&1

# 5) Cadeia de oferta: hashes dos arquivos servidos vs arquivos da imagem
{
  echo "sha256_servido_por_third_party:"; sha256sum "$OUT/third-party.txt" 2>/dev/null || shasum -a 256 "$OUT/third-party.txt"
  echo "sha256_THIRD_PARTY_NOTICES_local:"; sha256sum THIRD_PARTY_NOTICES.md 2>/dev/null || shasum -a 256 THIRD_PARTY_NOTICES.md
  echo "sha256_servido_license:"; sha256sum "$OUT/license.txt" 2>/dev/null || shasum -a 256 "$OUT/license.txt"
  echo "sha256_LICENSE_local:"; sha256sum LICENSE 2>/dev/null || shasum -a 256 LICENSE
} > "$OUT/oferta-hashes.txt" 2>&1

echo "smoke gravado em $OUT"
