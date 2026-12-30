# UPSTREAM — origem e pinos da Zona AGPL Expedição

**Data do snapshot:** 2026-12-26/2026-12-30 (UTC)
**Repositório desta zona:** https://github.com/spiesdan/nexus-expedicao
**Licença:** AGPL-3.0-or-later (LICENSE).

Este repositório é uma cópia modificada do monorepo público `fleetbase/fleetbase`
(commit `bf22d4315b424a21f9eaea20916e96309162c832`, 2026-12-24) com os módulos
abaixo fixados por commit. O console Ember e os módulos fora do núcleo P1 foram
omitidos desta árvore (ver MODIFICATIONS.md); o console não é servido.

## Submódulos fixados (gitlinks neste repositório)

| Path | Repositório público | Commit fixado | Papel |
|---|---|---|---|
| `packages/core-api` | https://github.com/fleetbase/core-api.git | `6c16207c4578a42ba16a2a7ed39754919be90bbb` | identidade, company scoping, API/arquivos/webhooks |
| `packages/fleetops` | https://github.com/fleetbase/fleetops.git | `2a3f4214c397ed9978c8714888b3044866ced628` | domínio logístico (Orders/Manifests/Proofs/frota) |
| `packages/fleetops-data` | https://github.com/fleetbase/fleetops-data.git | `30ac97c7ed6e1f7c535e0dfff894fbe7b46aba55` | dados/modelos auxiliares upstream |
| `packages/iam-engine` | https://github.com/fleetbase/iam-engine.git | `adc550f8ef6053c32f9fc6096641b28f73d6a6b9` | UI Ember de IAM |
| `packages/ember-core` | https://github.com/fleetbase/ember-core.git | `0d9d86aa420f4e8b5563df6a77e08cb212ff9f16` | base Ember do console (P3.0) |
| `packages/ember-ui` | https://github.com/fleetbase/ember-ui.git | `49c9046ced410abfc7cc9206e8cd7ec3a12102ea` | UI Ember do console (P3.0) |
| `packages/fleetbase-extensions-indexer` | https://github.com/fleetbase/fleetbase-extensions-indexer.git | `db26b8add36a53345997fe6263ef5b6a151c712f` | indexer de extensões (P3.0) |
| `packages/valhalla` | https://github.com/fleetbase/valhalla.git | `e6c74f7b2f5ec4e9422e49877212903f9e23f00d` | extensão de roteamento Valhalla |
| `packages/vroom` | https://github.com/fleetbase/vroom.git | `e90892054b4c32ad7f453624e03bd32bd07f7b27` | extensão de otimização VROOM |
| `packages/ledger` | https://github.com/fleetbase/ledger.git | `d1e30f194250758d9f5f0388e726211f227b7368` | extensão contábil/caixa (A-06) |

Submódulos do upstream **removidos** desta árvore (fora do escopo ou desligados
por Z6/A-01): `ai`, `customer-portal`, `dev-engine`, `pallet`, `registry-bridge`,
`storefront`.
Nenhum submódulo privado ou sem fonte pública é usado.

## Pacotes Composer Fleetbase (fixados em `api/composer.lock`)

| Pacote | Origem | Commit fixado no lock |
|---|---|---|
| `fleetbase/core-api` | fleetbase/core-api | `6c16207c4578a42ba16a2a7ed39754919be90bbb` |
| `fleetbase/fleetops-api` | fleetbase/fleetops | `2a3f4214c397ed9978c8714888b3044866ced628` |
| `fleetbase/ledger-api` | fleetbase/ledger | `d1e30f194250758d9f5f0388e726211f227b7368` |
| `fleetbase/valhalla-api` | fleetbase/valhalla | `e6c74f7b2f5ec4e9422e49877212903f9e23f00d` |
| `fleetbase/vroom-api` | fleetbase/vroom | `e90892054b4c32ad7f453624e03bd32bd07f7b27` |

Removidos de `api/composer.json` em 2026-12-26: `fleetbase/ai`,
`fleetbase/registry-bridge`, `fleetbase/customer-portal-api`,
`fleetbase/storefront-api`, `fleetbase/pallet-api`.

## Como rebasear uma atualização upstream

1. Atualize o clone do upstream no mesmo commit para `api/` e arquivos raiz (sem
   trazer `.gitmodules`, console ou módulos fora do escopo).
2. Reaplique os patches da Expedição (ver `MODIFICATIONS.md`; em especial
   `docker/Dockerfile`, `Caddyfile`, `docker/scripts/start-api.sh`,
   `api/composer.json`, `api/config/mail.php`, `api/app/Providers/RouteServiceProvider.php`
   e `api/app/Support/SourceOffer.php`).
3. Atualize os gitlinks dos submódulos e regenere `api/composer.lock` fixando os
   SHAs correspondentes; revise licenças/SBOM e o gate de licença do CI.
4. Rode o CI completo (licença, secret scan, build multi-arch, SBOM) e valide em
   staging isolado com dados sintéticos antes de qualquer nova tag imutável.

**Aviso:** o `upstream` é apenas referência de origem; o repositório não realiza
auto-update nem contata serviços da Fleetbase.

## Console Ember (P3.0 — 2026-12-30)

| Item | Origem fixada |
|---|---|
| Código do console | `fleetbase/fleetbase @ bf22d4315b424a21f9eaea20916e96309162c832`, diretório `console/` (1009 arquivos) |
| Dependências JS/Ember | `console/pnpm-lock.yaml` (lockfileVersion 9.0; integridade fixada) e `packageManager` `pnpm@11.0.9` |
| Submódulos Ember | `packages/ember-core @ 0d9d86aa420f4e8b5563df6a77e08cb212ff9f16`, `packages/ember-ui @ 49c9046ced410abfc7cc9206e8cd7ec3a12102ea` |
| Indexer | `packages/fleetbase-extensions-indexer @ db26b8add36a53345997fe6263ef5b6a151c712f` |
| Build/imagem | `docker/console/Dockerfile` (node:22-alpine e nginx:stable-alpine por digest), `docker/console/nginx.conf`; CI multi-arch + SBOM CycloneDX `sbom-console.cyclonedx.json` |

Modificações P3.0 (rotas self-service/social desligadas, defaults hospedados/registry
removidos, marca visível trocada, CSP/headers, imagem interna) estão em
`MODIFICATIONS.md`.
