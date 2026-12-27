#!/usr/bin/env bash
# Adicionado pela Expedição Nexus em 2026-12-27 (ver MODIFICATIONS.md).
# C-09: trava egress do ingress no firewall do host Linux (iptables DOCKER-USER).
# O compose já isola o backend em rede `internal` e o app tem allowlist própria;
# este script fecha a saída do container `ingress` (rede `edge`) em hosts Linux.
# No Docker Desktop (macOS/Windows) o DOCKER-USER não existe: use o compose e a
# allowlist do app; o teste de egress do ingress fica NAO-MEDIDO nesses hosts.
#
# Uso (root):
#   scripts/egress-lockdown.sh apply     # aplica as regras (idempotente)
#   scripts/egress-lockdown.sh remove    # remove as regras
#   scripts/egress-lockdown.sh status    # mostra as regras expedicao-c09
set -euo pipefail

PROJECT="${COMPOSE_PROJECT_NAME:-nexus-expedicao-staging}"
NETWORK="${PROJECT}_edge"
TAG="expedicao-c09"

need_root() {
  if [ "$(id -u)" -ne 0 ]; then
    echo "rode como root (sudo $0 $*)" >&2
    exit 1
  fi
}

command -v iptables >/dev/null 2>&1 || { echo "iptables não encontrado" >&2; exit 1; }
command -v docker >/dev/null 2>&1 || { echo "docker não encontrado" >&2; exit 1; }

bridge_of() {
  docker network inspect "$1" --format '{{index .Options "com.docker.network.bridge.name"}}' 2>/dev/null || true
}

apply() {
  need_root apply
  local iface
  iface="$(bridge_of "$NETWORK")"
  if [ -z "$iface" ]; then
    echo "rede $NETWORK não existe; suba o compose de staging antes" >&2
    exit 1
  fi

  # Permite respostas de conexões já aceitas (ex.: porta publicada em loopback).
  iptables -C DOCKER-USER -i "$iface" -m conntrack --ctstate ESTABLISHED,RELATED -m comment --comment "$TAG" -j RETURN 2>/dev/null \
    || iptables -I DOCKER-USER 1 -i "$iface" -m conntrack --ctstate ESTABLISHED,RELATED -m comment --comment "$TAG" -j RETURN
  # Permite tráfego para redes Docker privadas (ex.: ingress -> application:8000).
  iptables -C DOCKER-USER -i "$iface" -d 172.16.0.0/12 -m comment --comment "$TAG" -j RETURN 2>/dev/null \
    || iptables -I DOCKER-USER 2 -i "$iface" -d 172.16.0.0/12 -m comment --comment "$TAG" -j RETURN
  iptables -C DOCKER-USER -i "$iface" -d 10.0.0.0/8 -m comment --comment "$TAG" -j RETURN 2>/dev/null \
    || iptables -I DOCKER-USER 3 -i "$iface" -d 10.0.0.0/8 -m comment --comment "$TAG" -j RETURN
  # Nega qualquer outra saída nova originada no ingress (internet, metadata etc).
  iptables -C DOCKER-USER -i "$iface" -m comment --comment "$TAG" -j DROP 2>/dev/null \
    || iptables -I DOCKER-USER 4 -i "$iface" -m comment --comment "$TAG" -j DROP
  echo "egress do ingress ($iface) bloqueado; regras com comentário $TAG aplicadas."
}

remove() {
  need_root remove
  local lines
  lines="$(iptables -S DOCKER-USER | grep -- "--comment $TAG" || true)"
  if [ -z "$lines" ]; then
    echo "nenhuma regra $TAG encontrada."
    return 0
  fi
  while IFS= read -r line; do
    [ -n "$line" ] || continue
    # shellcheck disable=SC2086
    iptables ${line/-A /-D } || true
  done <<< "$lines"
  echo "regras $TAG removidas."
}

status() {
  iptables -S DOCKER-USER | grep -- "--comment $TAG" || echo "nenhuma regra $TAG aplicada."
}

case "${1:-}" in
  apply) apply ;;
  remove) remove ;;
  status) status ;;
  *) echo "uso: $0 {apply|remove|status}" >&2; exit 2 ;;
esac
