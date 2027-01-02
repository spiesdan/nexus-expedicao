<!-- Modificado/adicionado pela Expedição Nexus em 2026-12-30 (ver MODIFICATIONS.md). -->
# Console Ember da Expedição (zona AGPL)

Derivado do console Fleetbase/Fleetbase-Ops upstream fixado em `UPSTREAM.md`
(`fleetbase/fleetbase @ bf22d4315b424a21f9eaea20916e96309162c832`, AGPL-3.0-or-later).
Este console vive somente na zona AGPL `spiesdan/nexus-expedicao`; não há código
AGPL no repositório MIT do Nexus. Modificações P3.0 (build/imagem própria,
rotas de signup/onboard/join/social desligadas, defaults hospedados/registry
removidos, marca visível trocada por Expedição/placeholder) estão datadas em
`MODIFICATIONS.md` na raiz.

A imagem é construída exclusivamente pelo CI da zona, multi-arch, pinada por
digest; em staging o serviço é interno (sem porta pública) e só é exposto
através do BFF/SSO Nexus. Em produção o console é servido same-origin pelo
Nexus em `https://crm.billhigiene.tech/app/expedicao/console` (rede interna
`expedicao-bff`, alias `expedicao-console`, porta 4200; sem porta pública e sem
`edge`/`expedicao-public-edge`).

O prefixo do Ember vem de `ROOT_URL` (`console/config/environment.js`:
`rootURL: getenv('ROOT_URL', '/')`, default `/` preserva staging/CI sem
prefixo). O CI e a imagem `docker/console/Dockerfile` (`ARG ROOT_URL=/`)
constroem com `ROOT_URL=/app/expedicao/console/`: o `dist/index.html` declara
`<meta name="nexus-root-url" content="/app/expedicao/console/" />` (sem tag
base: o `HistoryLocation` do Ember soma `baseURL + rootURL` e duplicaria o
prefixo) e referencia os assets em `/app/expedicao/console/assets/...`
(inclusive `nexus-boot-*`, `socketcluster-client.min.js`, ícones do Leaflet e
favicon; `extensions.json` vem do patch de `@fleetbase/ember-core`). Os
arquivos ficam em `dist/assets/`; o proxy do Nexus/smoke remove o prefixo. O
`scripts/sanitize-dist-hosts.mjs` injeta/recalcula o SRI sha256+sha512 de todo
script/stylesheet local (mesmo com `integrity=""` ou ausente) e falha fechado
sem integrity; o `scripts/smoke-console-boot.mjs` lê o meta, exige SRI nos
assets do index, zero 404 de JS/CSS e exercita o build prefixado. A suíte
`tests/node/root-url.test.mjs` cobre isso no job `console`.
