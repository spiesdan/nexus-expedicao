#!/usr/bin/env bash
# Adicionado pela Expedição Nexus em 2026-12-27 (ver MODIFICATIONS.md).
# C-09/F-Z6/D-09: trava a saída à internet da rede `edge` do staging no firewall
# do host (iptables DOCKER-USER), para que o ingress publicado em loopback não
# tenha rota de egress. O backend já fica em rede `internal` (sem gateway).
#
# Sub-rede fixa do compose: edge 172.31.238.0/24 -> internal 172.31.237.0/24.
# Regras (topo de DOCKER-USER):
#   1) ACCEPT  -s 172.31.238.0/24 -m conntrack --ctstate ESTABLISHED,RELATED
#   2) ACCEPT  -s 172.31.238.0/24 -d 172.31.237.0/24   (ingress -> application:8000)
#   3) DROP    -s 172.31.238.0/24                       (qualquer outro egress NOVO)
#
# Funciona em Linux (iptables do host, via sudo se não-root) e em Docker
# Desktop/macOS (nsenter privilegiado na VM do Docker; imagem alpine pinada por
# digest). Rode `apply` ANTES de subir o compose; reaplique após reiniciar o
# Docker/host. Uso: scripts/egress-lockdown.sh apply|status|remove|clear
set -euo pipefail

SUBNET="${EDGE_SUBNET:-172.31.238.0/24}"
INTERNAL_SUBNET="${INTERNAL_SUBNET:-172.31.237.0/24}"
ALPINE="alpine:3.20@sha256:d9e853e87e55526f6b2917df91a2115c36dd7c696a35be12163d44e6e2a4b6bc"
ACTION="${1:-status}"

run_in_docker_host() {
  local body="$1"
  if [ "$(uname -s)" = "Darwin" ]; then
    docker run --rm --privileged --pid=host "$ALPINE" nsenter -t 1 -m -u -n -i sh -c "$body"
  elif [ "$(id -u)" -eq 0 ]; then
    sh -c "$body"
  else
    sudo sh -c "$body"
  fi
}

case "$ACTION" in
  apply)
    body=$(cat <<EOF
set -eu
SUBNET="$SUBNET"
INTERNAL="$INTERNAL_SUBNET"
if ! iptables -C DOCKER-USER -s "\$SUBNET" -j DROP 2>/dev/null; then
  iptables -I DOCKER-USER 1 -s "\$SUBNET" -m conntrack --ctstate ESTABLISHED,RELATED -j ACCEPT
  iptables -I DOCKER-USER 2 -s "\$SUBNET" -d "\$INTERNAL" -j ACCEPT
  iptables -I DOCKER-USER 3 -s "\$SUBNET" -j DROP
fi
iptables -S DOCKER-USER | head -n 8
EOF
)
    run_in_docker_host "$body"
    echo "EGRESS DENY aplicado para $SUBNET (egress só para $INTERNAL_SUBNET; internet/metadata bloqueada)"
    ;;
  remove|clear)
    body=$(cat <<EOF
set -eu
SUBNET="$SUBNET"
INTERNAL="$INTERNAL_SUBNET"
while iptables -C DOCKER-USER -s "\$SUBNET" -d "\$INTERNAL" -j ACCEPT 2>/dev/null; do
  iptables -D DOCKER-USER -s "\$SUBNET" -d "\$INTERNAL" -j ACCEPT
done
while iptables -C DOCKER-USER -s "\$SUBNET" -m conntrack --ctstate ESTABLISHED,RELATED -j ACCEPT 2>/dev/null; do
  iptables -D DOCKER-USER -s "\$SUBNET" -m conntrack --ctstate ESTABLISHED,RELATED -j ACCEPT
done
while iptables -C DOCKER-USER -s "\$SUBNET" -j DROP 2>/dev/null; do
  iptables -D DOCKER-USER -s "\$SUBNET" -j DROP
done
iptables -S DOCKER-USER | head -n 8
EOF
)
    run_in_docker_host "$body"
    echo "EGRESS DENY removido para $SUBNET"
    ;;
  status)
    body=$(cat <<EOF
iptables -S DOCKER-USER | head -n 12
if iptables -C DOCKER-USER -s "$SUBNET" -j DROP 2>/dev/null; then
  echo "RULE_PRESENT=yes"
else
  echo "RULE_PRESENT=no"
fi
EOF
)
    run_in_docker_host "$body"
    ;;
  *)
    echo "uso: $0 apply|status|remove|clear" >&2
    exit 2
    ;;
esac
