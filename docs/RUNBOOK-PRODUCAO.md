# Runbook — Zona AGPL Nexus Expedição em produção

Operação da stack de produção self-host real (uso próprio do controlador) com
`compose/production`: API + fila + scheduler + console + socket + MySQL 8.4 +
Valkey 8.1 + ingress Caddy + `zona-tls` + `ca-export`, integrada ao BFF do
Nexus. Complementa [`SELF-HOST.md`](SELF-HOST.md),
[`BACKUP-RESTORE.md`](BACKUP-RESTORE.md) e [`SOURCE-OFFER.md`](SOURCE-OFFER.md);
para staging sintético use `compose/staging` e [`STAGING-SYNTHETIC.md`](STAGING-SYNTHETIC.md).

> **Regra de ouro:** nada de segredo em log, PR, issue ou evidência; `.env` e
> backups de configuração ficam `chmod 600`/diretório `700` no servidor.

## 1. Pré-condições

- Host Linux com Docker Engine 24+ e Compose v2; `curl`, `openssl`, `python3`.
- **Imagens por digest** do `release-map` da tag alvo (`vX.Y.Z`):
  `ghcr.io/spiesdan/nexus-expedicao-{api,socket,console}@sha256:…`. Nunca
  construa imagem na VPS nem use `:latest`.
- DNS `A` do host público apontando para a VPS e o Caddy do host (o mesmo que
  serve o Nexus) com o bloco de site do ingress. No kit Nexus, os overlays
  `docker-compose.expedicao.yml`, `docker-compose.expedicao-caddy.yml` e
  `caddy-sites/expedicao.caddyfile` cuidam do site, da rede externa
  `nexus-expedicao_expedicao-public-edge`, da rede
  `nexus-expedicao_expedicao-bff`, do volume `nexus-expedicao_expedicao_ca` e
  do `NODE_EXTRA_CA_CERTS`/`extra_hosts` do `app`/`worker`/`scheduler`. **Não
  edite o `Caddyfile` base à mão.**
- Identidade legal real (L1): `LEGAL_CONTROLLER_NAME`, `LEGAL_DPO_CONTACT`,
  `LEGAL_PRIVACY_URL`, `LEGAL_TERMS_URL` (URLs `http(s)` absolutas) e
  `EXPEDICAO_SYNTHETIC_STAGING=false`.
- Segredos gerados no servidor (`openssl rand`), sem reutilizar staging:
  `APP_KEY` (`base64:` + 32 bytes), `DB_PASSWORD`, `REDIS_PASSWORD`,
  `SOCKETCLUSTER_AUTH_KEY`, `EXPEDICAO_GATE_SECRET`, pares P4.2-04/P4.2-08 e
  `EXPEDICAO_BFF_ORIGINS` (origem exata do BFF, sem wildcard).

## 2. Arquivos e nomes fixos

Copie `compose/production/{docker-compose.yml,Caddyfile,Caddyfile.zona}` para
um diretório root-only no servidor (ex.: `/opt/nexus-expedicao`, `chmod 700`) e
`.env.production.example` para `.env.production` (`chmod 600`), preenchendo os
placeholders. O compose fixa nomes para preservar dados entre updates e casar
com o kit Nexus:

| Recurso | Nome fixo |
|---|---|
| Projeto Compose | `nexus-expedicao` |
| Redes | `nexus-expedicao_internal` (172.31.237.0/24, interna), `nexus-expedicao_edge` (172.31.238.0/24, só porta do ingress), `nexus-expedicao_expedicao-bff` (198.41.0.0/24, interna), `nexus-expedicao_expedicao-public-edge` (172.31.239.0/24, interna) |
| Volumes | `nexus-expedicao_expedicao_{db,cache,storage,caddy_tls,ca}` |
| Serviços | `database`, `cache`, `application`, `queue`, `scheduler`, `console`, `socket`, `ingress`, `zona-tls`, `ca-export` |

O `database` sobe com `mysqld --skip-log-bin --log-bin-trust-function-creators=1`
(triggers da P4.2-04 no `migrate`/restore sem binlog; o backup é dump lógico).
O `console` fica só nas redes `internal` e `expedicao-bff` (alias fixo
`expedicao-console`, porta 4200, sem porta publicada no host; nunca em `edge`
nem em `expedicao-public-edge`). O `ingress` publica só
`127.0.0.1:${INGRESS_PORT:-18088}`: serve a oferta AGPL em `/source*`,
`/licenses*`, `/legal/privacy|terms` (`reverse_proxy application:8000`) e
responde **302 fixo** para `https://crm.billhigiene.tech/app/expedicao/console`
em `/`, `/console`, `/console/*`, `/app`, `/app/*` (alvo literal, sem
`{uri}`/query — sem open redirect); `/v1/*`, `/int/v1/*`, `/api`, `/health`,
`/socket` e o resto respondem **404**. Nada de login/console/sessão no host da
zona (cookie fica host-only em `crm.billhigiene.tech`). `zona-tls` serve
`https://zona.expedicao.invalid:443` com `tls internal` na rede
`expedicao-bff` (IP fixo `198.41.0.10`); `ca-export` copia a CA raiz para o
volume `expedicao_ca`.

## 3. Subida inicial

```bash
cd /opt/nexus-expedicao
cp compose/production/.env.production.example .env   # preencha no servidor; chmod 600
# Firewall de egress do host antes do up: fecha tráfego novo saindo de
# 172.31.238.0/24 (edge) e mantém só respostas ESTABLISHED,RELATED.
bash /root/scripts-nexus-expedicao/egress-lockdown.sh apply
docker compose --env-file .env config >/dev/null
docker compose --env-file .env pull
docker compose --env-file .env up -d database cache
# aguarde database/cache healthy (docker compose ps)
docker compose --env-file .env up -d application queue scheduler console socket ingress zona-tls ca-export
docker compose --env-file .env exec -T application php artisan migrate --force
docker compose --env-file .env ps
```

`migrate --force` roda depois de `application` healthy; `queue`, `scheduler` e
`console` sobem em seguida (ou use `up -d --wait` na ordem). Antes de qualquer
`migrate --force` em instalação existente, faça backup extra (§6).

## 4. Verificação (canário read-only, 2 passes ≥60 s)

Sem credencial de usuário; salve a saída em `gates/evidencias-…` sem segredos:

1. `docker compose --env-file .env ps`: `database`, `cache`, `application`,
   `console`, `socket`, `queue`, `scheduler` healthy; `ingress` e `zona-tls`
   up; `ca-export` exited 0.
2. Público (via Caddy/TLS do host `<host-publico>`):
   - `GET /source.json` **200** com `version`/`commit` do release-map,
     `synthetic_staging:false`, `legal_mode:"real"`, `controller`/`dpo`/
     `privacy_url`/`terms_url` esperados;
   - `/source`, `/licenses`, `/source/license`, `/source/notice`,
     `/source/third-party` **200**;
   - `/legal/privacy` e `/legal/terms` **302** para a origem do BFF;
   - `/`, `/console`, `/console/*`, `/app`, `/app/*` → **302** com
     `Location: https://crm.billhigiene.tech/app/expedicao/console` (fixo,
     mesmo com path/query no request);
   - `/v1/version`, `/int/v1/health`, `/api`, `/health`, `/socket` **404**.
3. Local no host: `curl -sS -o /dev/null -w '%{http_code} %{redirect_url}' http://127.0.0.1:18088/source.json`
   → **200**; `.../legal/privacy` → `302` para a URL do BFF; `.../` e
   `.../console` → `302 https://crm.billhigiene.tech/app/expedicao/console`;
   `docker compose --env-file .env exec -T application curl -fsS http://127.0.0.1:8000/health`
   → **200**; `php artisan migrate:status` sem pendências.
4. Banco: `SELECT @@GLOBAL.log_bin, @@GLOBAL.log_bin_trust_function_creators`
   → `0`, `1`; `SELECT COUNT(*) FROM information_schema.TRIGGERS WHERE
   TRIGGER_SCHEMA='expedicao'` → **2** (auditoria P4.2-04); tabelas
   `expedicao_p4209_*`/`expedicao_p4208_*`/`expedicao_p4204_*` presentes.
5. Egress: `bash scripts/egress-lockdown.sh status` → `RULE_PRESENT=yes`;
   teste negativo (`application`/`ingress` não alcançam `example.com`); nenhum
   segredo aparece em `docker compose logs` (compare por script, sem imprimir).
6. Integração (com sessão autenticada do console): `GET
   /api/v1/expedicao-bff/settings` → **200** `versao:"p4209-v1"`; `GET
   /api/v1/expedicao-bff/flags` → 10 flags `habilitada:false`/`padrao:false`.
   O canário sem credencial só confirma que as rotas existem e negam sem
   sessão (401/405).
7. Repita o bloco público/local após ≥60 s e exija resultado idêntico.

## 5. Integração com o BFF do Nexus

- No `.env` do Nexus (backup prévio `chmod 600`), configure os segredos
  `EXPEDICAO_*` correspondentes (mesmos valores dos pares HMAC/SSO), a chave
  AES de credenciais (`EXPEDICAO_CRED_AES_KEYS`/`KID`), `EXPEDICAO_BFF_ORIGEM`
  e, opcionalmente, `EXPEDICAO_ZONA_ORIGEM_PADRAO=https://zona.expedicao.invalid`.
- Insira/atualize a conexão em `expedicao_conexoes` (Postgres do Nexus) com
  `organization_id`, `company_uuid` da zona, `origem_url` HTTPS e a credencial
  API da zona **cifrada** em AES-256-GCM com AAD = `organization_id`
  (`EXPEDICAO_CRED_AES_KEYS`); nunca grave plaintext nem logue o valor.
- Aplique os overlays do kit Nexus (`docker-compose.expedicao.yml` em
  `app`/`worker`/`scheduler`: rede externa `nexus-expedicao_expedicao-bff`,
  volume `nexus-expedicao_expedicao_ca:/caddy-ca:ro`,
  `NODE_EXTRA_CA_CERTS=/caddy-ca/root.crt`, `extra_hosts
  zona.expedicao.invalid:198.41.0.10`). Prova: de dentro do `crm-app-1`,
  `https://zona.expedicao.invalid:443/health` → **200** com a CA validada.
- Saiba que `update.sh --to vX.Y.Z` do Nexus recria `app`/`worker`/`scheduler`
  e o Caddy; os overlays versionados no kit (PR do kit) devem ser reaplicados
  automaticamente. Enquanto o kit não estiver mergeado, reaplique-os após cada
  update e valide o site público e `/health` da zona.

### Console Ember same-origin via Nexus

- **Entrada canônica:** `https://crm.billhigiene.tech/app/expedicao/console`
  (Nexus). O console não tem porta pública nem é servido em
  `expedicao.billhigiene.tech`: o ingress da zona só faz o 302 fixo de `/`,
  `/console*` e `/app*` para esse endereço (§2), preservando `/source*`,
  `/licenses*` e `/legal/*`. Sessão/cookie (`nexus_session`) ficam host-only no
  `crm.billhigiene.tech`; nada de cookie `.billhigiene.tech` nem login na zona.
- **Rede/porta:** no `compose/production/docker-compose.yml`, o serviço
  `console` está em `internal` + `expedicao-bff` (interna 198.41.0.0/24, sem
  rota à internet) com o alias fixo `expedicao-console`, escutando `:4200`
  (nginx interno; healthcheck `/healthz`). Não entra em `edge` nem em
  `expedicao-public-edge` e não publica porta no host. O BFF do Nexus
  (`app`/`worker`/`scheduler`, na rede `nexus-expedicao_expedicao-bff`) alcança
  `http://expedicao-console:4200`; a página do Nexus (PR-N) faz proxy interno
  e serve sob o prefixo same-origin.
- **Build com prefixo (`ROOT_URL`):** `console/config/environment.js` usa
  `rootURL: getenv('ROOT_URL', '/')` (default `/` preserva staging/CI antigos);
  `console/app/index.html` declara `<meta name="nexus-root-url"
  content="{{rootURL}}" />` e **não** usa tag base (o `HistoryLocation` do
  Ember compõe `baseURL + rootURL + rota`; uma tag base igual ao rootURL
  duplicaria o prefixo em `/app/expedicao/console/app/expedicao/console/auth`).
  O `docker/console/Dockerfile` aceita `ARG ROOT_URL=/` e o CI (job `console`
  e job `images`, build da imagem) constrói com
  `ROOT_URL=/app/expedicao/console/`. O `dist/index.html` sai com assets
  referenciados em `/app/expedicao/console/assets/...` (inclusive boot assets
  `nexus-boot-*`, `socketcluster-client.min.js` do initializer, ícones do
  Leaflet e fallback de favicon; `extensions.json` via patch do
  `@fleetbase/ember-core`); os arquivos continuam em `dist/assets/` e o proxy
  do Nexus/smoke remove o prefixo antes do nginx. No build prefixado o
  `ember-cli-sri` não acha os arquivos; o `sanitize-dist-hosts.mjs` **injeta**
  `integrity` sha256+sha512 em todo `<script src>`/`<link rel="stylesheet">`
  local (inclusive `integrity=""` do template e os boot assets), recalcula os
  hashes após a sanitização e falha fechado se faltar integrity, se o asset
  local estiver fora do rootURL ou ausente. O smoke lê o meta, faz strip do
  prefixo no servidor estático, exige `indexAssetsHaveIntegrity`, zero assets
  JS/CSS com 404 e navega `/app/expedicao/console/auth`. Os asserts do CI usam
  `if grep ...; then exit 1; fi` (nunca `! grep`, que não reprova sob `bash -e`).
  Prova no CI: `pnpm build` + `sanitize-dist-hosts.mjs` + `verify-index-sri.mjs`
  (todo script/stylesheet local com integrity não vazio, algoritmo/digest
  válido e caminho sob o rootURL) + smoke no job `console`,
  `root-url.test.mjs`, `sanitize-dist-hosts.test.mjs` e
  `structure_gate.py` (exige `ROOT_URL`, meta, SRI fail-closed, rootURL nos
  assets de runtime e o alias/rede do console em produção).
- **Validação:** `docker compose --env-file .env ps` mostra `console` healthy;
  `docker exec` de um container da rede (ex.: `application` no Nexus) alcança
  `http://expedicao-console:4200/healthz` → `ok`; de fora da rede não há rota;
  `curl -sS -o /dev/null -w '%{http_code} %{redirect_url}'` em
  `https://expedicao.billhigiene.tech/` → `302 https://crm.billhigiene.tech/app/expedicao/console`;
  `/health` e `/v1/version` → `404`; `https://expedicao.billhigiene.tech/source.json`
  → `200`.
- **Rollback:** (1) porta/console no Nexus: desligar a flag/allowlist do PR-N
  (volta 404 uniforme) — o console da zona continua isolado; (2) exposição do
  redirect/ingress: remover o bloco `@entrada`/`handle @entrada` de
  `compose/production/Caddyfile` e recriar o `ingress` (volta 404 para `/` e
  `/console*`/`/app*`, mantendo fonte/legal); (3) imagem do console: voltar o
  digest em `NEXUS_EXPEDICAO_CONSOLE_IMAGE` no `.env` e `up -d console` (se
  precisar de build sem prefixo, o default `ROOT_URL=/` continua funcionando);
  (4) rede: o console pode voltar a só `internal` no compose (sem alias) e
  `up -d console` — o restante da zona não depende dele. Rollback nunca apaga
  dados (`console` não tem volume); registrar incidente/hashes e avisar
  TL/CTO.

## 6. Backup, retenção e restore

- Script agendado no servidor (ex.: `/usr/local/sbin/backup-nexus-expedicao.sh`,
  `chmod 700`), cron diário em horário fora da janela do backup do Nexus
  (ex.: `30 4 * * *` UTC), retenção acordada com o controlador (ex.: 30 dias).
- Conteúdo: `mysqldump --single-transaction --routines --triggers
  --no-tablespaces expedicao | gzip -9`; tar do volume
  `nexus-expedicao_expedicao_storage`; cópia do `.env.production` (`600`);
  metadados (timestamp, digests); `sha256sum` em manifesto. Diretório de
  backup `chmod 700`, arquivos `600`.
- **Antes de cada `migrate --force`** rode um backup extra e guarde o sha256.
- **Ensaio de restore obrigatório** em alvo descartável (outro projeto/nomes,
  porta loopback livre, sem tocar produção): restaurar dump + storage, subir a
  stack descartável com os mesmos digests, conferir `migrate:status`, os 2
  triggers, `/health` e `/source.json` 200; registrar comandos, tamanhos,
  sha256 e resultado em `gates/evidencias-…/restore-ensaio.txt` e depois
  remover o alvo descartável.
- **Restore em produção** exige janela e aprovação do controlador: parar
  `application/queue/scheduler/console/socket`; restaurar dump no banco
  (MySQL com `log_bin=0`/`trust=1`); extrair storage; `up -d`; `migrate
  --force` (idempotente); repetir o canário. **Nunca `down -v` em produção.**

## 7. Atualização e rollback

- **Atualizar:** escolha a nova tag no `release-map`; troque os três
  `NEXUS_EXPEDICAO_*_IMAGE` e `NEXUS_EXPEDICAO_VERSION`/`COMMIT` no `.env`;
  backup extra; `docker compose --env-file .env pull`; `up -d`; se houver
  migração nova, `exec -T application php artisan migrate --force`; canário
  2× ≥60 s. Nunca construa imagem na VPS.
- **Rollback de imagem:** restaure os digests anteriores no `.env` e rode
  `up -d`; se o schema foi afetado, restore do dump pré-migração (§6).
- **Rollback de flag/módulo:** `PUT /api/v1/expedicao-bff/flags/<flag>`
  `{"habilitada":false}` → rotas do módulo passam a responder 404
  `modulo_desativado` imediatamente (dados preservados).
- **Exposição pública:** mantém-se só o source offer/legal; se precisar
  desligar, remova o site no override do kit e recrie o Caddy; o ingress
  continua restrito a loopback.

## 8. Flags de módulo (P7)

Todas nascem `false` (`expedicao_p4209_flags` sem linhas = default false).
Ligue uma flag por vez, só depois de contrato + CI + G5/pareceres no SHA e dos
pré-requisitos do plano de ativação: `p4_2_09_relatorios_settings` é a única
candidata da etapa 1 (depende de validação do console autenticado/MFA e
P4.2-01b em staging); `p4_2_04_turnos` exige os PRs de BFF/zona mergeados e
segredos P4.2-04 nos dois lados; `p4_2_08_rastreio` permanece **false**
(superfície pública não aprovada; `EXPEDICAO_P4208_PROVAS_PUBLICAS=false` e
`EXPEDICAO_P4208_ORIGEM_PUBLICA` vazio); Google Maps fica para a etapa 6
(`EXPEDICAO_GOOGLE_MAPS_SERVER_KEY` só depois de billing/quota/chave
restrita). Rollback de qualquer flag é §7.
