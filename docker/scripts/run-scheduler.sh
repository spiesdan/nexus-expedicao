#!/bin/sh
# Adicionado pela Expedição Nexus em 2026-12-27 (ver MODIFICATIONS.md).
# Agendador interno da zona: executa `php artisan schedule:run` a cada minuto.
# Substitui o binário go-crond (GPL-2.0) por loop próprio, sem download de
# terceiros no build e sem dependência de serviços externos.
set -eu

trap 'exit 0' TERM INT

while true; do
    php /fleetbase/api/artisan schedule:run --no-interaction || \
        echo "[scheduler] schedule:run falhou; nova tentativa em 60s" >&2
    sleep 60 &
    wait $!
done
