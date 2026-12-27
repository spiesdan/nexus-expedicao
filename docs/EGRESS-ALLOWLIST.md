# Egress allowlist e isolamento de rede (C-09)

A zona AGPL não deve falar com serviços externos por padrão: nada de
`*.fleetbase.io`, routing hospedado, registry de extensões, update check ou
telemetria. O bloqueio é feito em três camadas.

## 1. Rede do compose

- `internal` (`internal: true`): `application`, `queue`, `scheduler`,
  `socket`, `database`, `cache` e o ingress só têm esta rede; **sem gateway
  para a internet**. Qualquer chamada de saída do app falha no nível de rede.
- `edge` (`driver: bridge`, `com.docker.network.bridge.enable_ip_masquerade:
  "false"`): existe **apenas** para o ingress publicar
  `127.0.0.1:${INGRESS_PORT:-8088}:8080` (o Docker não publica porta de rede
  `internal`). O `Caddyfile` do ingress só faz `reverse_proxy` estático para
  `application:8000` e não tem rota de saída dinâmica.
- **Limite conhecido:** em hosts Linux o `enable_ip_masquerade=false` tira o
  NAT de saída do ingress. No Docker Desktop (macOS/Windows) o ajuste é
  ignorado e o ingress ainda alcança a internet; nesse host, valide o egress
  do app (bloqueado por `internal` + allowlist) e, para instância real, use
  host Linux com o firewall abaixo.

## 2. Firewall do host (Linux) — `scripts/egress-lockdown.sh`

Script idempotente que insere regras na chain `DOCKER-USER` (comentário
`expedicao-c09`) para o bridge da rede `edge` do projeto:

- permite respostas de conexões estabelecidas (porta publicada em loopback);
- permite destinos em redes Docker privadas (`172.16.0.0/12`, `10.0.0.0/8`)
  para o ingress alcançar `application:8000`;
- **descarta** qualquer outra saída nova do ingress.

```bash
sudo scripts/egress-lockdown.sh apply
sudo scripts/egress-lockdown.sh status
sudo scripts/egress-lockdown.sh remove
```

Suba o compose antes do `apply` (o script descobre o bridge da rede
`nexus-expedicao-staging_edge`). Registre a saída de `status` na evidência da
instância real. Em Docker Desktop esse caminho não se aplica (não há
`DOCKER-USER`); marque como NÃO-MEDIDO no host.

## 3. Allowlist do cliente HTTP na aplicação (default-deny)

`App\Support\EgressAllowlist` + middleware global em
`AppServiceProvider::configureEgressAllowlist()` bloqueiam toda requisição HTTP
de saída cujo host não esteja em `EGRESS_ALLOWLIST` (vírgula; aceita `host`,
`host:porta`, `https://host/...` e `.sufixo`) **antes** de o handler ser
chamado. Defaults: `localhost,127.0.0.1,::1,application,database,cache,socket,valhalla,vroom,osrm`.
Sufixos `fleetbase.io` e `fleetbase.com` são **sempre** negados, mesmo que
alguém tente adicioná-los à lista. Desligar só por decisão explícita
(`EGRESS_ALLOWLIST_ENABLED=false`) e nunca em instância real.

Defaults externos que permanecem desligados (defesa em profundidade):
`UPDATE_CHECK_ENABLED=false`, `ROUTING_AUTO_REGISTER=false`,
`ROUTING_API_HOST=http://valhalla:8002`, `FILE_RESOLVER_ALLOW_REMOTE_URLS=false`,
`REGISTRY_SERVICE_URL=""`, `REGISTRY_INSTALLER_WORKER=false`,
`SENTRY_LARAVEL_DSN=""`. O registry de extensões foi removido do código
(`MODIFICATIONS.md`).

## Como verificar

```bash
# 1) app não sai para a internet (rede internal)
docker compose -f compose/staging/docker-compose.yml --env-file compose/staging/.env.staging \
  exec -T application curl -sS -m 5 https://api.fleetbase.io/ ; echo "rc=$?"   # deve falhar
# 2) app alcança o motor interno
docker compose ... exec -T application curl -sS -m 5 http://valhalla:8002/status ; echo "rc=$?"
# 3) ingress em Linux: regras ativas
sudo scripts/egress-lockdown.sh status
# 4) log de bloqueio da allowlist (quando houver tentativa): stdout do container
docker compose ... logs application | grep -i "Egress bloqueado" || true
```

Testes automatizados: `api/tests/Unit/Support/EgressAllowlistTest.php`
(hosts internos permitidos; Fleetbase/Google/metadata negados; middleware não
chama o handler quando bloqueia). No CI, o job `gates` também confere que o
compose mantém `internal: true`, portas só em loopback e a allowlist presentes.

## Não medido / pendências

- Captura de tráfego real (tcpdump/proxy) do ingress em host Linux dedicado:
  depende do host de instância real; em Docker Desktop registrar o limite.
- Engines Valhalla/VROOM/OSRM reais respondendo: não há containers de engine
  no `compose/staging` do P1; entram na integração interna do stack Nexus/BFF.
- TLS/redirect/DNS rebinding do webhook (C-05): critério G2 do BFF/ingress.
