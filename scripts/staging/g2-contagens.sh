#!/usr/bin/env bash
# Adicionado pela Expedição Nexus em 2026-12-27 (ver MODIFICATIONS.md).
# P5/G2: fonte viva de contagens/checksums por company A/B/SUSPENSA da zona
# (expedicao:contagens-g2) para o runner consumir via G2_CONTAGENS_CMD.
# Imprime SOMENTE JSON no stdout; logs do Laravel vao para stderr. Nunca
# imprime segredo/PII (o comando devolve so contagens, booleanos e hashes).
#
# Uso: scripts/staging/g2-contagens.sh [env-file]
# Env opcionais para o stack integrado:
#   G2_COMPOSE_FILE (default compose/staging/docker-compose.yml)
#   G2_COMPOSE_ENV_FILE (default compose/staging/.env.staging; [env-file] vence)
#   G2_ZONA_SERVICE (default application)
#
# Exemplo para o runner:
#   G2_CONTAGENS_CMD='bash scripts/staging/g2-contagens.sh'
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
cd "$ROOT"
COMPOSE_FILE="${G2_COMPOSE_FILE:-compose/staging/docker-compose.yml}"
ENV_FILE="${1:-${G2_COMPOSE_ENV_FILE:-compose/staging/.env.staging}}"
SERVICE="${G2_ZONA_SERVICE:-application}"

exec docker compose -f "$COMPOSE_FILE" --env-file "$ENV_FILE" exec -T -e LOG_CHANNEL=stderr "$SERVICE" \
  php artisan expedicao:contagens-g2
