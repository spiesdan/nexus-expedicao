#!/bin/sh
# Modificado pela Expedição Nexus em 2026-12-26 (ver MODIFICATIONS.md):
# remove sync/fetch de extensões do registry e installer worker; sobe somente Octane.
set -eu

exec php artisan octane:frankenphp --max-requests=1000 --port=8000 --host=0.0.0.0 "$@"
