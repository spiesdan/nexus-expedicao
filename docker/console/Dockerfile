# Modificado/adicionado pela Expedição Nexus em 2026-12-30 (P3.0, ver MODIFICATIONS.md).
# Console Ember Fleet-Ops da zona AGPL: build multi-arch no CI da zona, bases
# fixadas por digest, sem registry/update/hosted defaults, CSP/headers estritos.
# O console NÃO é publicado ao browser pelo ingress da zona; em P3.1 fica atrás
# do BFF/SSO Nexus (console same-origin no BFF). Nenhum token/segredo no bundle.

FROM node:22-alpine@sha256:83d923b3c7447fd998cbada9d918d67f64efc7375a104f4ce681f0e8cd496400 AS builder

ARG APP_VERSION=0.0.0-dev
ARG APP_COMMIT=unknown
ARG APP_SOURCE_URL=https://github.com/spiesdan/nexus-expedicao
ARG API_HOST=
ARG API_NAMESPACE=api/v1/expedicao/console
# Prefixo same-origin do console. Default '/' preserva o build sem prefixo;
# produção (via BFF do Nexus) constrói com /app/expedicao/console/.
ARG ROOT_URL=/

ENV PNPM_HOME=/pnpm \
    PATH=/pnpm:$PATH \
    NODE_ENV=production \
    DISABLE_RUNTIME_CONFIG=true \
    API_HOST=${API_HOST} \
    API_NAMESPACE=${API_NAMESPACE} \
    ROOT_URL=${ROOT_URL} \
    DISABLE_FLEETBASE_ATTRIBUTION=true

WORKDIR /console

# pnpm fixado pela versão do package.json (packageManager) via corepack.
RUN corepack enable && corepack prepare pnpm@11.0.9 --activate

# Instala dependências somente do lockfile fixado (pnpm-lock.yaml). Os patches
# declarados em pnpm-workspace.yaml (patchedDependencies) são lidos pelo pnpm
# durante o install e precisam estar no contexto antes desta camada.
COPY console/package.json console/pnpm-lock.yaml console/pnpm-workspace.yaml ./
COPY console/patches ./patches
RUN pnpm install --frozen-lockfile --ignore-scripts

COPY console/ ./

RUN APP_VERSION="${APP_VERSION}" APP_COMMIT="${APP_COMMIT}" APP_SOURCE_URL="${APP_SOURCE_URL}" \
    ROOT_URL="${ROOT_URL}" \
    pnpm build --environment production \
    && node scripts/sanitize-dist-hosts.mjs dist \
    && node scripts/precompress-assets.mjs dist

FROM nginx:stable-alpine@sha256:83cc137be6094da4a311e2882a048eb15d463ff06250f4c05dd611d27468bdce AS runtime

ARG APP_VERSION=0.0.0-dev
ARG APP_COMMIT=unknown
ARG APP_SOURCE_URL=https://github.com/spiesdan/nexus-expedicao

LABEL org.opencontainers.image.title="Nexus Expedição — Console AGPL" \
      org.opencontainers.image.description="Console Ember Fleet-Ops da zona AGPL (derivado de Fleetbase/Fleet-Ops, não afiliado nem endossado)" \
      org.opencontainers.image.source="${APP_SOURCE_URL}" \
      org.opencontainers.image.version="${APP_VERSION}" \
      org.opencontainers.image.revision="${APP_COMMIT}" \
      org.opencontainers.image.licenses="AGPL-3.0-or-later" \
      org.opencontainers.image.vendor="Nexus (modificações); Fleetbase Pte Ltd. (upstream)"

RUN rm -rf /usr/share/nginx/html/* \
    && mkdir -p /usr/share/nginx/html /fleetbase/licenses

COPY --from=builder /console/dist /usr/share/nginx/html
COPY LICENSE NOTICE THIRD_PARTY_NOTICES.md MODIFICATIONS.md UPSTREAM.md /fleetbase/licenses/
COPY docker/console/nginx.conf /etc/nginx/conf.d/default.conf

EXPOSE 4200
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD wget -q -T 4 -O /dev/null http://127.0.0.1:4200/healthz || exit 1

CMD ["nginx", "-g", "daemon off;"]
