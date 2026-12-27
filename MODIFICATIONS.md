# MODIFICATIONS — Zona AGPL Expedição

Todas as modificações são datadas UTC e ficam neste repositório público AGPL
(Corresponding Source). Copyright e avisos upstream foram preservados.

## 2026-12-26 — Abertura da zona (P1, staging sintético)

**Escopo e seleção de módulos**
- Cópia modificada de `fleetbase/fleetbase @ bf22d4315b424a21f9eaea20916e96309162c832`
  (`api/`, `socket/`, `docker/` e arquivos raiz essenciais).
- Removidos desta árvore: `console/` (Ember), `infra/`, `deploy/`, `workflows/`,
  scripts e bake de publicação/cloud, documentação de marca upstream e os
  submódulos `ai`, `customer-portal`, `dev-engine`, `ember-core`, `ember-ui`,
  `fleetbase-extensions-indexer`, `pallet`, `registry-bridge`, `storefront`.
  O console/admin Ember não é construído nem exposto em P1 (A-01/C-10).
- Submódulos mantidos e fixados por commit em `.gitmodules`/`UPSTREAM.md`:
  `core-api`, `fleetops`, `fleetops-data`, `iam-engine`, `valhalla`, `vroom`,
  `ledger`.

**Dependências (`api/composer.json` / `api/composer.lock`)**
- `name`/`description`/`authors` atualizados para a zona Nexus Expedição
  mantendo atribuição/autoria upstream.
- Removidos: `fleetbase/ai`, `fleetbase/registry-bridge`,
  `fleetbase/customer-portal-api`, `fleetbase/storefront-api`,
  `fleetbase/pallet-api`.
- `fleetbase/valhalla-api` e `fleetbase/vroom-api` fixados nos commits
  `e6c74f7b2f5ec4e9422e49877212903f9e23f00d` e
  `e90892054b4c32ad7f453624e03bd32bd07f7b27`; `core-api`, `fleetops-api` e
  `ledger-api` já pinados nos SHAs dos submódulos.
- `config.secure-http` = `true`; scripts de extensão do registry removidos.
- Removidos os comandos `ExtensionsMigrateManifest` e `ExtensionsSync` e seus
  testes (referenciavam `registry.fleetbase.io`/registry de extensões).

**Container e proxy (`docker/Dockerfile`, `Caddyfile`, `docker/scripts/start-api.sh`)**
- Removidos: instalação de `api/extensions`/registry, `REGISTRY_SERVICE_URL`,
  `REGISTRY_FETCH_ENGINES`, `GITHUB_AUTH_KEY` de build, `ssm-parent`, console e
  comentários/URLs de registry default.
- Adicionados: OCI labels (`source`, `version`, `revision`, `licenses`,
  `vendor`), `LICENSE`/`NOTICE`/`THIRD_PARTY_NOTICES.md` em `/fleetbase/licenses/`,
  `APP_VERSION`/`APP_COMMIT`/`APP_SOURCE_URL`, healthcheck interno `/health`,
  `go-crond` multi-arch (amd64/arm64), headers de segurança no Caddy interno,
  limites de upload (`50M`/`60M`) e `session.upload_progress.enabled=0`.
- `start-api.sh` reduzido a subir Octane/FrankenPHP (sem sync/fetch de extensões
  nem installer worker do registry).

**Defaults e superfícies de aplicação**
- `api/config/mail.php`: remetente default `hello@fleetbase.io` trocado por
  `no-reply@expedicao.invalid`.
- `api/app/Support/SourceOffer.php` (novo) e rotas públicas em
  `api/app/Providers/RouteServiceProvider.php`: `/source`, `/licenses`,
  `/source.json`, `/source/license`, `/source/notice`, `/source/third-party`,
  `/legal/privacy`, `/legal/terms` — oferta de fonte AGPL e placeholder de
  controlador/DPO para staging sintético (Z3/L1).
- `docker-compose.yml` e `compose/staging/` substituídos por stack isolada com
  dados sintéticos, portas só em loopback/rede interna e defaults C-01..C-10
  (OAuth/registro/join off, update/hosted routing/file resolver/registry off,
  storage privado, webhook `verify_ssl=true`).

**CI, licenças e documentação**
- Adicionados CI próprio (licença/secret scan/estrutura/links, build multi-arch
  com SBOM e digest), `LICENSE` AGPLv3 íntegro (sha256
  `0d96a4ff68ad6d4b6f1f30f713b18d5184912ba8dd389f86aa7710db079abcb0`),
  `NOTICE`, `UPSTREAM.md`, `THIRD_PARTY_NOTICES.md`, `README.md` e docs de
  self-host/segurança/backup/egress/sizing em `docs/`.
- Nenhuma tag, release, deploy ou dado real foram criados nesta rodada.
