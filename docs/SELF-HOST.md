# Self-host da Zona AGPL — Nexus Expedição

Guia para operar a zona AGPL da Expedição (API + fila + scheduler + socket +
MySQL + Valkey (compatível com Redis) + ingress) em instância própria. Em P1 a única finalidade
homologada é **staging sintético**; instância real exige identidade legal real
(L1) e os gates de G2 antes de qualquer dado real.

## Requisitos

- Docker Engine 24+ com Compose v2 (ou Docker Desktop recente) e `curl`.
- Host Linux recomendado para instância real (firewall de egress do ingress,
  ver `docs/EGRESS-ALLOWLIST.md`).
- **Imagens por digest** publicadas pelo CI deste repositório
  (`.github/workflows/ci.yml`) no push da `main` (`sha-<commit>`). O run de tag
  `vX.Y.Z` só verifica o digest da `main` e gera `release-map/vX.Y.Z.json` (sem
  rebuild e sem reescrever `sha-<commit>`). **Não construa na VPS do cliente.**
  O mapa `tag ↔ commit ↔ digest` sai no resumo/artefato do run e no branch
  `release-map` (`sha-<commit>.json` e `vX.Y.Z.json`).
- Nenhuma credencial da Fleetbase, nenhum platform token e nenhum dado real.

## Arquivos

| Arquivo | Papel |
|---|---|
| `compose/staging/docker-compose.yml` | stack da zona (7 serviços, rede `internal` + `edge` só para o ingress em loopback) |
| `compose/staging/.env.staging.example` | exemplo **só com placeholders**; copie para `.env.staging` (ignorado pelo git) |
| `compose/staging/Caddyfile` | ingress: só `/source*`, `/licenses`, `/legal/*`; resto 404 |
| `docker/Dockerfile` | imagem da API (alvos `app`, `queue`, `scheduler`), bases por digest |
| `socket/Dockerfile` | imagem do socket, base por digest |

## Subida (staging sintético)

```bash
cp compose/staging/.env.staging.example compose/staging/.env.staging
# edite .env.staging: APP_KEY, DB_PASSWORD, REDIS_PASSWORD (senha do Valkey),
# SOCKETCLUSTER_AUTH_KEY, EXPEDICAO_GATE_SECRET (>=32 chars) e as imagens
# ghcr.io/spiesdan/nexus-expedicao-{api,socket,console}@sha256:<digest do CI>
bash scripts/egress-lockdown.sh apply   # firewall do host fecha egress da rede edge (antes do up)
docker compose -f compose/staging/docker-compose.yml --env-file compose/staging/.env.staging config >/dev/null
docker compose -f compose/staging/docker-compose.yml --env-file compose/staging/.env.staging up -d --wait
docker compose -f compose/staging/docker-compose.yml --env-file compose/staging/.env.staging ps
curl -fsS http://127.0.0.1:8088/source.json | head
```

Detalhe dos checks de aceite e do modo sintético em `docs/STAGING-SYNTHETIC.md`.
Gere segredos locais com `openssl rand -base64 32` (APP_KEY: `base64:` +
32 bytes) e `openssl rand -hex 32`; nunca reutilize segredos de produção.

## Modo real (fora do staging sintético)

`compose/staging` liga `EXPEDICAO_SYNTHETIC_STAGING=true` e usa placeholders de
controlador/DPO. Para instância real:

1. `EXPEDICAO_SYNTHETIC_STAGING=false` (ou ausente) e
   `LEGAL_CONTROLLER_NAME`, `LEGAL_DPO_CONTACT` (e-mail ou URL),
   `LEGAL_PRIVACY_URL` e `LEGAL_TERMS_URL` reais (URLs `http(s)` absolutas).
   Sem isso o boot falha e `/health`, `/source*`, `/legal/*` respondem 503
   (L1 fail-closed).
2. `EXPEDICAO_GATE_SECRET` (>=32 chars) e `EXPEDICAO_BFF_ORIGINS` (origem do
   BFF, sem wildcard) configurados; `EGRESS_ALLOWLIST` só com hosts internos
   aprovados; storage em `s3` privado ou `local` (disco `public` não existe).
3. Ingress atrás de TLS do controlador; a zona só publica source offer/legal.
4. API base (`/v1`, `/int/v1`, console, `/health`, OAuth) **não** é exposta
   pelo ingress. O BFF acessa a API pela rede interna.

Para a stack completa de produção (compose próprio, rede `expedicao-bff`,
TLS interno, `Caddyfile.zona`, backup/canário/rollback e ativação de flags),
use [`RUNBOOK-PRODUCAO.md`](RUNBOOK-PRODUCAO.md) e `compose/production/`.

## Atualização e rollback (por digest)

1. O CI constrói `linux/amd64` + `linux/arm64` e publica
   `ghcr.io/spiesdan/nexus-expedicao-api`, `...-socket` e `...-console` com a tag imutável de
   versão (`vX.Y.Z`, para tag git) e a de commit (`sha-<commit completo>`); o
   digest imutável é `@sha256:…` no mapa (`release-map`/artefato do run).
   Tags nunca são movidas: nova versão = nova tag + novo digest.
2. Troque `NEXUS_EXPEDICAO_API_IMAGE` / `NEXUS_EXPEDICAO_SOCKET_IMAGE` /
   `NEXUS_EXPEDICAO_CONSOLE_IMAGE` no `.env` local pelo novo `@sha256:…`, rode `docker compose pull` e
   `up -d`. Nunca use `:latest` nem tag móvel.
3. Rollback: volte os valores anteriores de digest no `.env` e rode `up -d`.
4. Não há GitHub Release nem auto-update nesta fase; existem apenas tags git
   imutáveis por versão (`vX.Y.Z`) e o repositório não contata serviços da
   Fleetbase.

## Obrigações AGPL (§13)

Servir a zona pela rede exige oferecer a Corresponding Source desta versão
(ofertada em `/source`, `/licenses` e `/source.json`). Modificações devem ser
marcadas (ver `MODIFICATIONS.md`) e o texto da licença preservado. Detalhe em
`docs/SOURCE-OFFER.md`.

## Fora do escopo deste guia

A pilha Nexus/BFF/SSO (rede interna dedicada, exchange SSO, seed sintético
G2, C-05/C-10/C-11) e backup/restore ensaiado de produção ficam nos gates G2;
para backup da zona use `docs/BACKUP-RESTORE.md`.
