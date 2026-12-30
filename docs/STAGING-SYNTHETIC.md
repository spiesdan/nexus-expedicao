# Staging sintético isolado da Zona AGPL

Objetivo: subir a zona AGPL (API, fila, scheduler, socket, MySQL, Valkey (compatível com Redis),
ingress) **isolada**, só em `127.0.0.1`, **somente com dado sintético** e sem
qualquer credencial live, para validar build, healthchecks, oferta de fonte,
defaults desligados, portas fechadas e egress.

## Regras invioláveis

- **Nenhum dado real** de tenant/cliente/motorista e **nenhuma credencial live**
  (produção, Fleetbase, Google, S3 real, SMTP real). Seed/fixtures G2 são
  sintéticos e entram só na integração com o stack Nexus/BFF.
- Portas **só em loopback** (`127.0.0.1:${INGRESS_PORT}:8080`); `database`,
  `cache`, `application`, `queue`, `scheduler` e `socket` ficam só na rede
  `internal` (`internal: true`, sem rota para a internet).
- `.env.staging` é local e ignorado pelo git (`.gitignore`); o exemplo
  versionado só tem placeholders.
- Placeholders de controlador/DPO só valem aqui, porque o compose fixa
  `EXPEDICAO_SYNTHETIC_STAGING=true`. Em modo real a guarda L1 bloqueia.

## Passo a passo

```bash
cp compose/staging/.env.staging.example compose/staging/.env.staging
# preencha (arquivo local, nunca versionado):
#   APP_KEY=base64:$(openssl rand -base64 32)
#   DB_PASSWORD=$(openssl rand -hex 24)
#   REDIS_PASSWORD=$(openssl rand -hex 24)
#   SOCKETCLUSTER_AUTH_KEY=$(openssl rand -hex 32)
#   EXPEDICAO_GATE_SECRET=$(openssl rand -hex 32)   # >=32 chars
#   NEXUS_EXPEDICAO_API_IMAGE=ghcr.io/spiesdan/nexus-expedicao-api@sha256:<digest>
#   NEXUS_EXPEDICAO_SOCKET_IMAGE=ghcr.io/spiesdan/nexus-expedicao-socket@sha256:<digest>
#   NEXUS_EXPEDICAO_CONSOLE_IMAGE=ghcr.io/spiesdan/nexus-expedicao-console@sha256:<digest>
#   NEXUS_EXPEDICAO_VERSION=v0.1.0 (ou sha-<commit>)  NEXUS_EXPEDICAO_COMMIT=<commit completo>
bash scripts/egress-lockdown.sh apply   # firewall do host (rede edge 172.31.238.0/24); rode antes do up
docker compose -f compose/staging/docker-compose.yml --env-file compose/staging/.env.staging config >/dev/null
docker compose -f compose/staging/docker-compose.yml --env-file compose/staging/.env.staging up -d --wait
```

O digest de cada imagem vem do run verde do CI (resumo/artefato
`release-map-<commit>` e branch `release-map`; tags imutáveis `vX.Y.Z` e
`sha-<commit>`). O compose referencia MySQL 8.4, Valkey 8.1 (BSD-3, compatível
com Redis) e Caddy 2.10 por digest fixo; as imagens da API/socket também são
sempre `@sha256:`.

## Checks de aceite (executar de fora, no host)

```bash
BASE=http://127.0.0.1:8088
# 1) oferta de fonte/legal: 200
for p in /source /source.json /source/license /source/notice /source/third-party /licenses /legal/privacy /legal/terms; do
  printf '%-22s %s\n' "$p" "$(curl -s -o /dev/null -w '%{http_code}' "$BASE$p")"
done
# 2) superfícies fechadas no ingress: 404
for p in / /health /v1 /v1/organizations /int/v1 /oauth/authorize /oauth/register /sanctum/csrf-cookie /console; do
  printf '%-22s %s\n' "$p" "$(curl -s -o /dev/null -w '%{http_code}' "$BASE$p")"
done
# 3) saúde dos containers e portas publicadas
docker compose -f compose/staging/docker-compose.yml --env-file compose/staging/.env.staging ps
docker compose -f compose/staging/docker-compose.yml --env-file compose/staging/.env.staging images
docker port nexus-expedicao-staging-ingress-1 2>/dev/null || docker compose -f compose/staging/docker-compose.yml --env-file compose/staging/.env.staging port ingress 8080
# 4) egress do app (deve falhar ao tentar sair para a internet)
docker compose -f compose/staging/docker-compose.yml --env-file compose/staging/.env.staging exec -T application \
  curl -sS -m 5 -o /dev/null -w '%{http_code}\n' https://api.fleetbase.io/ || echo "egress bloqueado (esperado)"
# 5) logs sem segredo/PII
docker compose -f compose/staging/docker-compose.yml --env-file compose/staging/.env.staging logs --tail=100
```

O TLS do ingress e o firewall de egress do container `ingress` (`edge`) são do
host/controlador: ver `docs/EGRESS-ALLOWLIST.md`. `scripts/egress-lockdown.sh
apply` fecha a saída da rede `edge` (sub-rede fixa 172.31.238.0/24) em Linux e
também em Docker Desktop/macOS (via `nsenter` privilegiado na VM do Docker);
rode `status` e guarde a saída (`RULE_PRESENT=yes`) na evidência.

## Seed sintético G2 (P3) e gate rota→caso (C-07)

Depois do `up -d` e das migrations (`docker compose ... exec -T application php
artisan migrate --force`), rode o seed idempotente das fixtures sintéticas do QA
(A/B/SUSPENSA) e prove a idempotência (2× → manifesto byte a byte idêntico):

```bash
bash scripts/staging/g2-seed.sh <out-dir>
# grava g2-seed-run1.json, g2-seed-run2.json, g2-seed-manifest.json e hashes
```

O comando `php artisan expedicao:seed-g2 --fixtures=/fleetbase/seed/fixtures-g2.json`
só roda com `EXPEDICAO_SYNTHETIC_STAGING=true`; a fixture é montada read-only no
`application` pelo próprio compose de staging. O manifesto traz contagens,
checksums por tabela/company (A/B/SUSPENSA), objetos de storage e hashes dos
arquivos (`sha256_arquivos_bucket`), `linhas_audit`, notificações e timestamps.

O CI (`job g2-rota-caso`) exporta o manifesto real de rotas da zona do head e
reprova rota nova sem caso adversarial negativo no catálogo/mapa QA v1.9; ver
`qa/expedicao-p1-g2/README.md`. Este gate é estático: **não** é PASS de G2.

## Fonte viva de contagens G2 (P5) e refs G2_* (P6)

A zona expõe uma **fonte viva** (lida do MySQL e do storage privado no momento
da chamada) em `php artisan expedicao:contagens-g2`, que devolve somente JSON
com `companies.{A,B,SUSPENSA}` (contagens/checksums por tabela, storage,
`linhas_audit`, eventos/notificações e timestamps; nunca PII ou segredo).
O comando é fail-closed: exige `EXPEDICAO_SYNTHETIC_STAGING=true` e a ref
`G2_CONTAGENS_FIXTURES` apontando para o `fixtures-g2.json` sintético
(read-only); no compose de staging o caminho é
`/fleetbase/seed/fixtures-g2.json`.

O runner consome a fonte por **`G2_CONTAGENS_CMD`** (precedência do runner:
`G2_CONTAGENS_URL` > `G2_CONTAGENS_CMD` > `G2_CONTAGENS_ARQUIVO`; a zona não
expõe rota HTTP nova no P1):

```bash
# no host do staging, dentro do worktree da zona:
G2_CONTAGENS_CMD='bash scripts/staging/g2-contagens.sh' node qa/expedicao-p1-g2/runner/cli.mjs ...
# ou manualmente (stdout = JSON puro, logs em stderr):
bash scripts/staging/g2-contagens.sh
```

Para o stack integrado do G2, `scripts/staging/g2-contagens.sh` e
`scripts/staging/g2-seed.sh` aceitam `G2_COMPOSE_FILE`, `G2_COMPOSE_ENV_FILE`
(ou o argumento `[env-file]` do seed) e `G2_ZONA_SERVICE` (default
`application`) para apontar ao compose do ambiente integrado sem tocar o
compose padrão da zona. O seed (`g2-seed.sh`) continua aceitando
`G2_SEED_FIXTURES_PATH` (default `/fleetbase/seed/fixtures-g2.json`).

Checklist P6 (somente nomes/booleanos, nunca valores):

```bash
docker compose ... exec -T application php artisan expedicao:refs-g2
# {"schema":"g2-refs-v1","escopo":"zona AGPL","refs":[{"nome":"G2_CONTAGENS_FIXTURES",...}]}
```

As demais refs `G2_*` de fixture/sessão (`G2_EXPEDICAO_BFF_SESSION_*`,
`G2_API_KEY_*`, etc.) são de outros componentes (Nexus/BFF/SSO/runner) e não
são consumidas pela zona; ver `compose/staging` e os handoffs P2/P6.

## Limites conhecidos do P1

- P3.0 entrega o console Ember como imagem/serviço interno (`console`, porta
  4200 apenas na rede `internal`, sem publicação no ingress) com build próprio
  multi-arch/SBOM; ainda não há SSO/BFF do console nem exposição ao browser
  (P3.1). O ingress continua só com oferta de fonte/legal, seed sintético G2 e
  gate estático rota→caso.
- `/health` responde 200 na API interna (healthcheck do compose), mas o
  ingress nega `/health` com 404.
- Backups/restore e rotação: procedimento em `docs/BACKUP-RESTORE.md`; o ensaio
  de restore é registrar comando e saída no relatório de evidência.
- `docker compose down -v` apaga os volumes sintéticos e recomeça do zero.

## v0.1.7 — seed de credenciais não-BFF, OrderConfig e SSO/tracker

O `expedicao:seed-g2` passa a criar `OrderConfig` transport default das companies A/B, usuários driver/customer e, quando recebidas, as credenciais sintéticas não-BFF (`G2_API_KEY_*`, `G2_DRIVER_TOKEN_*`, `G2_CUSTOMER_TOKEN_*`, `G2_PERSONAL_TOKEN_*`, `G2_EXPIRED_TOKEN`, `G2_REVOKED_TOKEN`). Para o seed com credenciais, rode com o JSON local (chmod 600, fora do git):

```bash
G2_SEED_CREDENCIAIS_ARQUIVO=/caminho/credenciais-sinteticas.json bash scripts/staging/g2-seed.sh <out-dir>
```

O script envia o JSON por stdin para `/tmp/g2-credenciais-sinteticas.json` no container (umask 077), roda `--credenciais-arquivo` + `--exigir-credenciais` e apaga o arquivo ao final; nenhum valor vai para log/manifesto. `EXPEDICAO_SSO_JWT_PUBLIC_KEYS`/`EXPEDICAO_SSO_JWT_KID`/`EXPEDICAO_SSO_TOKEN_TTL` configuram o exchange (`docs/EXPEDICAO-SSO-EXCHANGE.md`).

