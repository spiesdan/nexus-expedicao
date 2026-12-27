# Modificado pela Expedição Nexus em 2026-12-26 (ver MODIFICATIONS.md):
# - remove instalador do registry/extensões, console e auth GitHub de build;
# - copia LICENSE/NOTICE/THIRD_PARTY_NOTICES para a imagem e injeta OCI labels;
# - corrige go-crond para multi-arch (amd64/arm64) e healthcheck interno.
# Derivado de Fleetbase (AGPL-3.0-or-later). Veja NOTICE e UPSTREAM.md.
# syntax=docker/dockerfile:1.2

FROM dunglas/frankenphp:1.14.2-php8.4.29-bookworm@sha256:984d856f4e0e356d60a1e0f62f54dd41c06abc65613ddda809ad0d7258599f50 AS base

ARG TARGETARCH
ARG APP_VERSION=0.0.0-dev
ARG APP_COMMIT=unknown
ARG APP_SOURCE_URL=https://github.com/spiesdan/nexus-expedicao

LABEL org.opencontainers.image.title="Nexus Expedição — Zona AGPL" \
      org.opencontainers.image.description="Zona AGPL da Expedição Nexus (derivada de Fleetbase/Fleet-Ops, não afiliada nem endossada)" \
      org.opencontainers.image.source="${APP_SOURCE_URL}" \
      org.opencontainers.image.version="${APP_VERSION}" \
      org.opencontainers.image.revision="${APP_COMMIT}" \
      org.opencontainers.image.licenses="AGPL-3.0-or-later" \
      org.opencontainers.image.vendor="Nexus (modificações); Fleetbase Pte Ltd. (upstream)"

RUN apt-get update && apt-get install -y --no-install-recommends git bind9-utils mycli default-mysql-client nodejs npm nano uuid-runtime curl ca-certificates \
  && rm -rf /var/lib/apt/lists/*

RUN set -u; \
  for attempt in 1 2 3 4; do \
    if install-php-extensions \
      pdo_mysql gd bcmath redis-6.3.0 intl zip gmp apcu opcache memcached imagick sockets pcntl @composer; then \
      exit 0; \
    fi; \
    if [ "$attempt" -eq 4 ]; then echo "install-php-extensions failed after $attempt attempts" >&2; exit 1; fi; \
    delay=$((attempt * 20)); echo "install-php-extensions failed (attempt $attempt of 4); retrying in ${delay}s" >&2; sleep "$delay"; \
  done

RUN apt-get update \
    && apt-get install -y --no-install-recommends pkg-config libgeos-dev libgeos++-dev autoconf build-essential unzip \
    && rm -rf /var/lib/apt/lists/* \
    && curl -fsSL -o php-geos.zip https://github.com/libgeos/php-geos/archive/dfe1ab17b0f155cc315bc13c75689371676e02e1.zip \
    && echo "b04ad8d16e17e4d04ce7f03ee99a8849281ab367913f515bd75454bed3d46984  php-geos.zip" | sha256sum -c - \
    && unzip php-geos.zip && rm php-geos.zip && cd php-geos-* \
    && ./autogen.sh && ./configure && make -j"$(nproc)" install && docker-php-ext-enable geos \
    && cd .. && rm -rf php-geos-*

RUN sed -e 's/^expose_php.*/expose_php = Off/' "$PHP_INI_DIR/php.ini-production" > "$PHP_INI_DIR/php.ini" \
  && sed -i -e 's/^upload_max_filesize.*/upload_max_filesize = 50M/' -e 's/^post_max_size.*/post_max_size = 60M/' \
  -e 's/^memory_limit.*/memory_limit = 512M/' "$PHP_INI_DIR/php.ini" \
  && printf 'session.upload_progress.enabled = 0\n' > "$PHP_INI_DIR/conf.d/zz-expedicao-security.ini" \
  && php -r 'if (version_compare(PHP_VERSION, "8.4.29", "<")) { fwrite(STDERR, "PHP " . PHP_VERSION . " misses security fixes; need 8.4.29+\n"); exit(1); }' \
  && php -r 'if (ini_get("session.upload_progress.enabled")) { fwrite(STDERR, "session.upload_progress.enabled is still on\n"); exit(1); }'

ENV LOG_CHANNEL=stdout \
    CACHE_DRIVER=null \
    BROADCAST_DRIVER=socketcluster \
    QUEUE_CONNECTION=redis \
    CADDYFILE_PATH=/fleetbase/Caddyfile \
    OCTANE_SERVER=frankenphp \
    XDEBUG_MODE=off \
    APP_ENV=production \
    APP_DEBUG=false \
    APP_VERSION=${APP_VERSION} \
    APP_COMMIT=${APP_COMMIT} \
    APP_SOURCE_URL=${APP_SOURCE_URL}

COPY --chown=www-data:www-data ./Caddyfile $CADDYFILE_PATH
COPY --chown=www-data:www-data LICENSE NOTICE THIRD_PARTY_NOTICES.md /fleetbase/licenses/

RUN mkdir -p /fleetbase/api /fleetbase/console /fleetbase/licenses \
    && chown -R www-data:www-data /fleetbase \
    && uuidgen > /fleetbase/api/.expedicao-id

WORKDIR /fleetbase/api

RUN mkdir -p /var/www/.cache/composer && chown -R www-data:www-data /var/www/.cache/composer

COPY --chown=www-data:www-data ./api/composer.json ./api/composer.lock /fleetbase/api/
RUN su www-data -s /bin/sh -c "composer install --no-scripts --optimize-autoloader --no-dev --no-cache"

RUN --mount=type=bind,source=docker/scripts/assert-frankenphp-version.php,target=/tmp/assert-frankenphp-version.php \
  php /tmp/assert-frankenphp-version.php /fleetbase/api/vendor/autoload.php

COPY --chown=www-data:www-data ./api /fleetbase/api
RUN su www-data -s /bin/sh -c "composer dumpautoload --no-scripts" \
    && mkdir -p /fleetbase/api/storage/logs /fleetbase/api/storage/app/private /fleetbase/api/bootstrap/cache \
    && touch /fleetbase/api/storage/logs/laravel.log \
    && chown -R www-data:www-data /fleetbase/api/storage /fleetbase/api/bootstrap/cache \
    && chmod -R 750 /fleetbase/api/storage

RUN set -e; \
  case "${TARGETARCH}" in amd64) GOCROND=amd64; GOCROND_SHA256=15f3f4cd76d6fbe397eec0ddd3f3f8589d7a98da57e6f5ff54852dec6a49badd ;; arm64) GOCROND=arm64; GOCROND_SHA256=361d5ff5601e5779339be3d0bbdcb878642af6b65feb69b5d3182b72e9cd1c35 ;; *) echo "unsupported arch ${TARGETARCH}" >&2; exit 1 ;; esac; \
  curl -fsSL "https://github.com/webdevops/go-crond/releases/download/23.12.0/go-crond.linux.${GOCROND}" -o /usr/local/bin/go-crond \
  && echo "${GOCROND_SHA256}  /usr/local/bin/go-crond" | sha256sum -c - \
  && chmod +x /usr/local/bin/go-crond \
  && go-crond --version >/dev/null

COPY docker/crontab ./crontab
COPY docker/scripts/start-api.sh ./start-api.sh
RUN chmod 0600 ./crontab && chmod +x ./start-api.sh

HEALTHCHECK --interval=30s --timeout=5s --start-period=30s --retries=3 \
  CMD curl -fsS http://127.0.0.1:8000/health >/dev/null || exit 1

FROM base AS scheduler
ENTRYPOINT []
CMD ["go-crond", "--verbose", "root:./crontab"]

FROM base AS queue
ENTRYPOINT []
CMD ["php", "artisan", "queue:work", "--tries=3", "--timeout=120"]

FROM base AS app
ENTRYPOINT ["docker-php-entrypoint"]
CMD ["sh", "./start-api.sh"]
