# `compose/production` — Zona AGPL Nexus Expedição em produção

Stack self-host real da zona (API + fila + scheduler + console + socket +
MySQL 8.4 + Valkey 8.1 + ingress Caddy + `zona-tls` + `ca-export`), derivada
de `compose/staging` com:

- `EXPEDICAO_SYNTHETIC_STAGING=false` e identidade legal real (`LEGAL_*`);
- imagens da API, socket e console **pinadas por digest** do `release-map`
  ([`docs/SELF-HOST.md`](../../docs/SELF-HOST.md));
- MySQL com `--skip-log-bin` e `--log-bin-trust-function-creators=1` para
  permitir triggers na migração e no restore sem binlog (backup lógico diário);
- nomes fixos de projeto, redes e volumes (`name:`) para preservar os dados
  entre atualizações e casar com os overlays do kit Nexus
  (`nexus-expedicao_expedicao-bff`, `nexus-expedicao_expedicao_ca` e
  `nexus-expedicao_expedicao-public-edge`);
- única porta publicada no host: `127.0.0.1:${INGRESS_PORT:-18088}` do
  `ingress` (source offer/legal; `/v1`, `/int/v1`, `/health`, `/` respondem
  404). O TLS público é terminado pelo Caddy do host, num bloco de site
  carregado por override do kit Nexus — o `Caddyfile` base não é editado.

## Arquivos

| Arquivo | Papel |
|---|---|
| `docker-compose.yml` | stack de produção (projeto `nexus-expedicao`, 11 serviços) |
| `.env.production.example` | exemplo **só com placeholders**; copie para `.env.production` (ignorado pelo git, `chmod 600`) |
| `Caddyfile` | ingress interno `:8080` com allowlist de rotas da zona |
| `Caddyfile.zona` | `zona-tls`: `https://zona.expedicao.invalid:443` com `tls internal` para o BFF |

Passo a passo de instalação, integração, backup/restore, canário e rollback:
[`docs/RUNBOOK-PRODUCAO.md`](../../docs/RUNBOOK-PRODUCAO.md).
