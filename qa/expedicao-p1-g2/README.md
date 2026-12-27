# Catálogo e gate G2 (C-07) na Zona AGPL

`catalogo/` é cópia fiel do catálogo adversarial G2 do QA (**errata v1.9**,
144 registros = 129 negativos + 14 controles positivos + 1 readiness
`T2-READY-01`; fixtures v1.6), com hashes conferidos contra
`catalogo/PROVENIENCIA.json` no CI. A fonte canônica é
`Shared/nexus-expedicao/qa/expedicao-p1-g2/`; atualizar só junto com o QA.

## Gate de CI `g2-rota-caso` (`.github/workflows/ci.yml`)

`scripts/ci/g2-rota-caso.mjs` exporta o **manifesto real de rotas da zona** a
partir do head exato:

- rotas de zona do contrato P1 verificadas por evidência literal nos submódulos
  fixados (`packages/fleetops/server/src/routes.php`,
  `packages/core-api/src/routes.php`);
- `WS /socket` (SocketCluster em `socket/`) e `JOB queue:default` /
  `SCHEDULE scheduler:*` (worker e scheduler próprios);
- rotas declaradas pelo próprio app (`api/app/Providers/RouteServiceProvider.php`
  e `api/routes/*.php`): a allowlist G1/Z3 (`/health`, `/source*`, `/licenses`,
  `/legal/*`) é aceita fora do catálogo G2; qualquer rota nova sem caso no
  catálogo/mapa reprova;
- comando agendado novo no `Console/Kernel.php` também reprova até ser mapeado.

O mapa real é o subset do mapa planejado do QA para as chaves do manifesto; o
validador oficial `catalogo/validar_suite_g2.mjs` (v1.2) roda em modo estático
e o passo executa ainda `--self-test` (15 mutações) e o autoteste do gate (rota
nova sem caso adversarial = CI vermelho). O manifesto e o mapa gerados são
publicados como artefato do run (`g2-rotas-reais-<sha>`).

Isto **não é PASS de G2**: o PASS exige a rodada adversarial completa no mesmo
head tríplice (zona/Nexus/base) com 144/144 PASS, evidência íntegra e parecer
coassinado QA + Segurança (`validar_suite_g2.mjs --gate --rodada`).

## Seed sintético (P3)

O staging isolado (`compose/staging`) monta `catalogo/fixtures-g2.json` só no
serviço `application` (read-only) e o comando
`php artisan expedicao:seed-g2 --fixtures=/fleetbase/seed/fixtures-g2.json`
semeia A/B/SUSPENSA de forma idempotente (rodar 2× gera o mesmo manifesto de
contagens/checksums por company). Só roda com `EXPEDICAO_SYNTHETIC_STAGING=true`.
Script de ensaio: `scripts/staging/g2-seed.sh <out-dir>`.
