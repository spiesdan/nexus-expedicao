# Egress allowlist e isolamento de rede (C-09 / F-Z6 / D-09)

A zona AGPL não deve falar com serviços externos por padrão: nada de
`*.fleetbase.io`, routing hospedado, registry de extensões, update check ou
telemetria. O bloqueio é feito em três camadas.

## 1. Rede do compose

- `internal` (`internal: true`, sub-rede fixa `172.31.237.0/24`, **sem
  gateway**): `application`, `queue`, `scheduler`, `socket`, `database`,
  `cache` (Valkey) e o ingress só têm esta rede; qualquer chamada de saída do
  app falha no nível de rede.
- `edge` (`driver: bridge`, sub-rede fixa `172.31.238.0/24`, `enable_ip_masquerade=false`):
  existe **apenas** para o ingress publicar `127.0.0.1:${INGRESS_PORT:-8088}:8080`
  (o Docker não publica porta de rede `internal`). O `Caddyfile` do ingress só
  faz `reverse_proxy` estático para `application:8000` e não tem rota de saída
  dinâmica.
- Em Linux o `enable_ip_masquerade=false` já tira o NAT de saída do ingress;
  em Docker Desktop (macOS/Windows) esse ajuste é ignorado, então o bloqueio
  efetivo é o firewall do host abaixo, que funciona nos dois ambientes.

## 2. Firewall do host — `scripts/egress-lockdown.sh`

Script idempotente que insere regras no topo da chain `DOCKER-USER` para a
sub-rede fixa da `edge` (`172.31.238.0/24`):

1. `ACCEPT -s 172.31.238.0/24 -m conntrack --ctstate ESTABLISHED,RELATED`
   (respostas de conexões aceitas, inclusive a porta publicada em loopback);
2. `ACCEPT -s 172.31.238.0/24 -d 172.31.237.0/24` (ingress → `application:8000`
   na rede interna da zona);
3. `DROP -s 172.31.238.0/24` (qualquer outra conexão NOVA: internet, metadata,
   outros containers).

```bash
scripts/egress-lockdown.sh apply    # Linux: usa sudo se não-root; macOS: nsenter na VM do Docker
scripts/egress-lockdown.sh status   # mostra DOCKER-USER e RULE_PRESENT=yes
scripts/egress-lockdown.sh remove   # (alias: clear) remove as três regras
```

Rode `apply` **antes** de subir o compose (a regra é por sub-rede fixa, não
depende do bridge existir) e reaplique após reiniciar Docker/host. Em Docker
Desktop/macOS o script usa `docker run --privileged --pid=host` com `nsenter`
na VM do Docker (imagem `alpine:3.20` pinada por digest). Guarde a saída de
`status` e dos testes negativos na evidência (`staging-g1/egress/`).

## 3. Allowlist do cliente HTTP na aplicação (default-deny)

`App\Support\EgressAllowlist` + middleware global em
`AppServiceProvider::configureEgressAllowlist()` bloqueiam toda requisição HTTP
de saída cujo host não esteja em `EGRESS_ALLOWLIST` (vírgula; aceita `host`,
`host:porta`, `https://host/...` e `.sufixo`) **antes** de o handler ser
chamado. O job de webhook (`App\Webhook\ExpedicaoCallWebhookJob`, configurado
em `webhook-server.webhook_job`) usa cliente Guzzle próprio com
`allow_redirects=false` e `App\Support\WebhookEgress::handlerStack()`, que
aplica a mesma allowlist no handler do job cobrindo host, IP literal e DNS
resolvido (nome interno só resolve para loopback/RFC1918/ULA; link-local,
metadata, multicast e falha de DNS são recusados). Os dois dispatches de
webhook do core-api (`SendResourceLifecycleWebhook` e
`WebhookRequestLogController`) passam por `WebhookCall::create()`, que usa
`webhook-server.webhook_job`; o app da zona não chama webhook por Guzzle/Http
direto. Testes (incluindo dispatch real por `WebhookCall` e mutação negativa
sem a correção): `api/tests/Unit/Webhook/ExpedicaoCallWebhookJobTest.php`. Defaults: `localhost,127.0.0.1,::1,application,database,cache,socket,valhalla,vroom,osrm`.
Sufixos `fleetbase.io` e `fleetbase.com` são **sempre** negados, mesmo que
alguém tente adicioná-los à lista. Desligar só por decisão explícita
(`EGRESS_ALLOWLIST_ENABLED=false`) e nunca em instância real.

Defaults externos que permanecem desligados (defesa em profundidade):
`UPDATE_CHECK_ENABLED=false`, `ROUTING_AUTO_REGISTER=false`,
`ROUTING_API_HOST=http://valhalla:8002`, `FILE_RESOLVER_ALLOW_REMOTE_URLS=false`,
`REGISTRY_SERVICE_URL=""`, `REGISTRY_INSTALLER_WORKER=false`,
`SENTRY_LARAVEL_DSN=""`. O registry de extensões foi removido do código
(`MODIFICATIONS.md`).

## Como verificar (evidência em `staging-g1/egress/`)

```bash
DC="docker compose -f compose/staging/docker-compose.yml --env-file compose/staging/.env.staging"
scripts/egress-lockdown.sh status
# 1) app não sai para a internet (rede internal sem gateway) — deve falhar
$DC exec -T application curl -sS -m 5 -o /dev/null -w '%{http_code}\n' https://api.fleetbase.io/ ; echo "rc=$?"
$DC exec -T application sh -c 'getent hosts valhalla.routing.fleetbase.io || echo SEM_DNS_FLEETBASE'
# 2) ingress (rede edge fechada pelo firewall) também não sai — deve falhar
$DC exec -T ingress wget -T 3 -q -O - http://example.com >/dev/null 2>&1; echo "rc=$?"
$DC exec -T ingress wget -T 3 -q -O - https://api.fleetbase.io >/dev/null 2>&1; echo "rc=$?"
# 3) rotas internas continuam funcionando
$DC exec -T ingress wget -T 3 -q -O - http://application:8000/source.json | head -c 160; echo
curl -sS -o /dev/null -w '%{http_code}\n' http://127.0.0.1:8088/source   # 200 via loopback
# 4) log de bloqueio da allowlist (quando houver tentativa): stdout do container
$DC logs application | grep -i "Egress bloqueado" || true
```

Testes automatizados: `api/tests/Unit/Support/EgressAllowlistTest.php`
(hosts internos permitidos; Fleetbase/Google/metadata negados; middleware não
chama o handler quando bloqueia). No CI, o job `gates` também confere que o
compose mantém `internal: true`, portas só em loopback e a allowlist presentes.

## Não medido / pendências

- Captura de pacotes (tcpdump) em host Linux dedicado: a prova em P1 é a
  ausência de gateway na rede `internal`, a regra `DOCKER-USER` ativa e os
  testes negativos executados em staging (Docker Desktop/macOS incluído).
- Engines Valhalla/VROOM/OSRM reais: não há containers de engine no
  `compose/staging` do P1; a configuração aponta `ROUTING_API_HOST` para o
  hostname interno `valhalla` e nega os domínios Fleetbase (a prova de engine
  real fica para a integração interna do stack Nexus/BFF).
- TLS/redirect/DNS rebinding do webhook (C-05): TLS inválido rejeitado com
  `verify_ssl=true` e redirect 3xx não seguido pelo job
  (`ExpedicaoCallWebhookJob` + `WebhookEgress`) estão cobertos. A allowlist
  bloqueia host fora da lista e valida os IPs resolvidos (link-local/metadata/
  multicast e nome interno que resolva para IP público são recusados), mas a
  resolução é feita antes da conexão e o Guzzle resolve o host de novo ao
  conectar (janela TOCTOU de DNS rebinding): rebinding real de um hostname
  permitido não é medido pelo b3′/b4′ (o coletor simula alias fora da
  allowlist). Mitigação atual: allowlist default só com loopback/IPs/nomes
  internos da rede `internal` + firewall `DOCKER-USER`; pinagem do IP validado
  (ex.: `CURLOPT_RESOLVE`) é requisito antes de apontar o job para webhooks
  públicos em produção. O critério G2 segue medido pelo adaptador ADV-WH-06 no
  staging.
