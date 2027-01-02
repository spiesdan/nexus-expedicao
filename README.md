# Nexus Expedição — Zona AGPL

Zona self-hosted da nova aba **Expedição** do Nexus, derivada de
**Fleetbase/Fleet-Ops** (atribuição nominativa; **não afiliada nem endossada**
pela Fleetbase) e licenciada em **AGPL-3.0-or-later**.

- **Código-fonte e licença:** veja `LICENSE`, `NOTICE`, `UPSTREAM.md`,
  `MODIFICATIONS.md` e `THIRD_PARTY_NOTICES.md`.
- **Oferta de fonte (AGPL §13):** a zona expõe `/source`, `/licenses` e
  `/source.json` com versão, commit, licença, copyright, terceiros e link para
  o commit/tag exato da build. O console Ember upstream **não** é servido.
- **Estado atual:** P1 + **P3.0 base do console Ember** (imagem interna, sem
  porta pública; SSO/BFF será P3.1), **staging isolado somente com dados
  sintéticos**. Não há dado real de cliente/tenant, migração, deploy de
  produção, tag ou release nesta fase. Produção do Nexus segue intocada (v5.6.0).

## O que está desligado por padrão (C-01/C-02/C-03/C-06/C-09/C-10)

- API base (`v1`/`int/v1`) e console **não** têm porta pública; a única entrada
  pública da zona é o ingress de webhook/BFF e a rota de fonte/legal. Em
  staging tudo escuta apenas em `127.0.0.1`/rede interna. O console Ember
  (P3.0) é uma imagem interna atrás do BFF/SSO Nexus (P3.1), sem login/signup/
  onboarding/join/social próprios e com CSP/headers estritos. Em produção ele
  fica só nas redes `internal` + `expedicao-bff` (alias `expedicao-console`,
  `:4200`) e é servido same-origin pelo Nexus em
  `https://crm.billhigiene.tech/app/expedicao/console` (build com
  `ROOT_URL=/app/expedicao/console/`); o ingress da zona em `/`, `/console*` e
  `/app*` só responde 302 fixo para essa entrada, preservando `/source*`,
  `/licenses*` e `/legal/*` (ver `docs/RUNBOOK-PRODUCAO.md`).
- OAuth server/registro/social/onboarding/join de motorista desligados
  (`OAUTH_SERVER_ENABLED=false`, `OAUTH_SERVER_REGISTRATION_ENABLED=false`,
  `OAUTH_ENABLED=false`, `OAUTH_ALLOW_REGISTRATION=false`); as rotas de
  onboarding/join/request-code também respondem 404 fail-closed no próprio app
  (`EXPEDICAO_ONBOARDING_ENABLED=false`, middleware `BlockDisabledOnboarding`).
- Registry/marketplace/extensões dinâmicas e auto-update Fleetbase removidos
  ou desligados (`REGISTRY_SERVICE_URL` ausente, `UPDATE_CHECK_ENABLED=false`,
  `ROUTING_AUTO_REGISTER=false`, `FILE_RESOLVER_ALLOW_REMOTE_URLS=false`).
- Routing/engines devem apontar para Valhalla/VROOM/OSRM/Google internos
  próprios (`ROUTING_API_HOST`), nunca para `valhalla.routing.fleetbase.io`.
- `APP_ENV=production`, `APP_DEBUG=false`, sample data/telemetria/Sentry off,
  `SMS_AUTH_BYPASS_CODE` ausente, impersonation desligada, admin da zona fora
  da internet, 2FA obrigatório sem carência.
- Storage privado (`FILESYSTEM_DRIVER=local`/`s3` privado; disco público
  removido); `UploadPolicy` aplica allowlist de disco/MIME, limite de 8 MiB,
  reencode de imagens sem EXIF/GPS e expurgo diário por retenção (C-04).
- Gate fail-closed de publicação/despacho/transição (`X-Expedicao-Gate` HMAC)
  bloqueia chamada direta à API base sem o comprovante do gate (C-08; ver
  `docs/GATE-C08.md`).
- CORS só para as origens explícitas do BFF (`EXPEDICAO_BFF_ORIGINS`);
  allowlist de egress default-deny no cliente HTTP (`EGRESS_ALLOWLIST`);
  L1 fail-closed: instância real sem controlador/DPO/políticas reais não sobe
  nem serve placeholders (`EXPEDICAO_SYNTHETIC_STAGING=true` só no staging).

## Build e execução (somente pelo CI)

Imagens são construídas **exclusivamente pelo CI deste repositório**
(`.github/workflows/ci.yml`) no push da `main`, para `linux/amd64` e
`linux/arm64`, publicadas por tag de commit imutável (`sha-<commit>`) e
**pinadas por digest**. O run de tag `vX.Y.Z` **não** recompila: confere o
digest publicado pela `main`, falha se divergir e publica
`release-map/vX.Y.Z.json` sem reescrever `sha-<commit>`. **Não construa na VPS
do cliente.** Para staging local, use a imagem por digest publicada pelo CI:

```bash
cp compose/staging/.env.staging.example compose/staging/.env.staging
# preencha os placeholders (segredos locais, nunca no git) e a imagem por digest
bash scripts/egress-lockdown.sh apply   # fecha a saída da rede edge (Linux e Docker Desktop)
docker compose -f compose/staging/docker-compose.yml --env-file compose/staging/.env.staging up -d --wait
```

O build do console no CI (job `console` e job `images`, via
`docker/console/Dockerfile`, default `ARG ROOT_URL=/`) usa
`ROOT_URL=/app/expedicao/console/` para servir o Ember sob o prefixo
same-origin do Nexus; o `index.html` sai com
`<meta name="nexus-root-url" content="/app/expedicao/console/" />` (sem tag
base, que duplicaria o rootURL no HistoryLocation do Ember), os assets — boot
`nexus-boot-*`, `socketcluster-client`, ícones do Leaflet e favicon — sob o
mesmo prefixo, e SRI sha256+sha512 injetado/recalculado pelo
`sanitize-dist-hosts.mjs` (fail-closed).

O mapa `tag ↔ commit ↔ digest` e os SBOMs CycloneDX de cada imagem (incluindo
`sbom-console.cyclonedx.json`) saem no resumo/artefato do run e no branch
`release-map` do repositório
(`release-map/sha-<commit>.json` na main; `release-map/vX.Y.Z.json` na tag,
gerado após verificar o digest da main). Imagens de terceiros (FrankenPHP, MySQL, Valkey, Caddy, Node,
Nginx) e o download de build (`php-geos`) são fixados por digest/sha256;
`go-crond` (GPL-2.0) e `pnpm` foram removidos do build (agendador próprio
`docker/scripts/run-scheduler.sh`).

Guia completo: `docs/SELF-HOST.md`, `docs/STAGING-SYNTHETIC.md`,
`docs/SECURITY-DEFAULTS.md`, `docs/BACKUP-RESTORE.md`, `docs/EGRESS-ALLOWLIST.md`,
`docs/SIZING.md`, `docs/SOURCE-OFFER.md`, `docs/GATE-C08.md`.

## Controlador, DPO e retenção (L1/L5)

Instâncias reais devem configurar `LEGAL_CONTROLLER_NAME`, `LEGAL_DPO_CONTACT`,
`LEGAL_PRIVACY_URL`, `LEGAL_TERMS_URL` e as políticas de retenção do
controlador. Em staging sintético os valores são **placeholders de exemplo**
(exibidos como tal em `/source` e `/legal/*`). O cliente self-host é o
**controlador** dos dados; o Nexus é fornecedor do software (salvo se hospedar
ou acessar em operação, que exige contrato/DPA próprio).

- Retenção mínima N1 (quando houver dado real): posição 90 dias após conclusão,
  credencial 30 dias, IP 90 dias, idempotência/fila 7 dias; novos dados com
  teto do controlador e job de expurgo; backups por rotação documentada
  (`docs/BACKUP-RESTORE.md`). **P1 não contém dado real.**

## Obrigações legais do self-hoster (§13 AGPL)

Se você modificar a zona e servi-la pela rede, deve oferecer a Corresponding
Source desta versão modificada aos usuários do serviço, preservar avisos de
copyright/licença e indicar as modificações. O link “Código-fonte (AGPL)” na
UI da Expedição é responsabilidade da UI (Frontend) e aponta para `/source`.
A licença de código (AGPL-3.0-or-later nesta zona; MIT no Nexus) é separada da
marca: “Fleetbase”, “Fleet-Ops” e “Nexus” não são licenciadas por este
repositório.

## Limites e garantias

Software fornecido “NO ESTADO EM QUE SE ENCONTRA”, sem garantia, na forma da
AGPL-3.0. Não há promessa de SLA, disponibilidade, nem de dados de terceiros
(ex.: Google Maps, background web). Subprocessadores usados (Google Maps,
e-mail/SMS etc.) devem ser listados/configurados pelo controlador e podem ser
desligados por variável de ambiente; provedores não contratados ficam off.
