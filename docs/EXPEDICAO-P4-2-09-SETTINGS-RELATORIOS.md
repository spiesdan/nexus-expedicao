# Expedição P4.2-09 — Settings/flags por organização e relatórios sob demanda

Backend técnico do módulo P4.2-09 (checklist "Expedição 100% Fleetbase" §4):
**settings por organização**, **flags de módulo (P7) desligadas por padrão**,
**auditoria append-only**, **cache com tenant key** e **relatórios sob demanda
sem PII desnecessária**. A entrega nasce **desligada por padrão**: nenhuma
flag é ativada em produção e a ativação de cada módulo exige **L10** (decisão
de negócio escrita + adendo LGPD próprio; L5 retenção, L8 subprocessadores).
As telas de Configurações/Análises no console tematizado entram pelo Frontend
(sobre o contrato abaixo); este PR é somente backend.

## Rotas (todas em `fleetbase.api`, API key da organização)

`company_uuid` vem **sempre** de `session('company')` (API key autenticada);
nunca do corpo/query. Token pessoal (driver/customer/PAT comum) responde 403 —
só API key da organização. Respostas de settings/flags/relatórios usam
`Cache-Control: no-store, private`, `Pragma: no-cache` e
`X-Content-Type-Options: nosniff`.

| Método | Rota | Descrição |
|---|---|---|
| GET | `/v1/expedicao/settings` | Todas as categorias efetivas da organização + `versao` do contrato (`p4209-v1`) |
| GET | `/v1/expedicao/settings/auditoria?limite=50` | Últimas alterações de settings/flags da organização (append-only, limite 1..200) |
| GET | `/v1/expedicao/settings/{categoria}` | Valores efetivos da categoria + `sobrescritos` (chaves com override) |
| PUT | `/v1/expedicao/settings/{categoria}` | Atualização parcial (allowlist estrita); grava só o que mudou, audita antes/depois |
| GET | `/v1/expedicao/flags` | Todas as flags conhecidas da organização (default `false`) |
| PUT | `/v1/expedicao/flags/{flag}` | Liga/desliga a flag (`{"habilitada": true\|false}`); audita e invalida cache |
| GET | `/v1/expedicao/relatorios/resumo?de=YYYY-MM-DD&ate=YYYY-MM-DD` | Pedidos por status + agregado de tentativas de entrega |
| GET | `/v1/expedicao/relatorios/tentativas-entrega?de&ate` | Delivery Attempts agregados (status, motivo, resultado) |
| GET | `/v1/expedicao/relatorios/widgets-home?de&ate` | Widgets da home (contagens agregadas para os cartões) |

A vitrine `GET /v1/expedicao/settings` tem formato
`{"data": {"versao": "p4209-v1", "categorias": {"mapa": {"categoria","rotulo","valores","sobrescritos"}, ...}}, "meta": {"gerado_em": ...}}`.
`GET /v1/expedicao/settings/{categoria}` devolve `{"data": {...}}`. O `PUT`
devolve `{"data": {...}, "meta": {"alteracoes": {"<chave>": {"antes","depois"}}, "alterado": bool}}`.

## Categorias do catálogo fechado (config `expedicao_p4209.categorias`)

| Categoria | Campos (padrão) |
|---|---|
| `mapa` | `provedor` (`openstreetmap`\|openfreemap\|google\|interno; padrão `openstreetmap`), `tiles_url` (http/https ou vazio), `geocodificador` (`osm`\|google\|interno\|desligado), `exibir_precisao` (`true`), `distancia_max_km` (1..2000; `500`) |
| `notificacoes` | `email_ativo` (`false`), `sms_ativo` (`false`), `push_ativo` (`false`), `resumo_diario` (`false`), `eventos` (lista de `pedido_publicado`, `pedido_despachado`, `entrega_concluida`, `tentativa_falha`, `atraso`; padrão `[]`) |
| `push` | `provedor` (`desligado`\|fcm\|apns; `desligado`), `prioridade` (`normal`\|alta), `som` (`true`), `silencio_inicio` (`22:00`), `silencio_fim` (`07:00`) |
| `routing` | `motor` (`valhalla`\|vroom\|osrm\|google\|interno; `valhalla`), `velocidade_media_kmh` (5..120; `40`), `considerar_trafego` (`false`), `max_paradas` (1..200; `50`) |
| `dispatch` | `modo` (`manual`\|automatico; `manual`), `tentativas_maximas` (1..10; `3`), `timeout_s` (30..3600; `300`), `raio_busca_km` (1..500; `50`) |
| `orchestrator` | `habilitado` (`false`), `intervalo_min` (5..1440; `15`), `lote_max` (1..200; `25`), `respeitar_janela_motorista` (`true`) |
| `custom_fields` | `habilitado` (`false`), `max_campos` (0..50; `0`), `tipos_permitidos` (lista de `texto`,`numero`,`data`,`booleano`,`selecao`; padrão `texto,numero,data`), `pii_permitida` (`false`) |
| `retencao` (L5) | `posicao_dias` (90..3650; `90`), `credencial_dias` (30..3650; `30`), `ip_dias` (90..3650; `90`), `idempotencia_dias` (7..365; `7`), `uploads_dias` (1..365; `30`) |
| `provedores` | `google_maps_ativo`, `fcm_ativo`, `apns_ativo`, `whatsapp_ativo`, `smtp_ativo` (todos `false`) — **segredo só via ambiente** |
| `expedicao` | `limite_selecao` (1..200; `200`), `tipo_transporte_padrao` (carro/moto/van/caminhao/bicicleta; `carro`), `exigir_confirmacao_motorista` (`true`), `fuso_horario` (IANA; `America/Sao_Paulo`) |

Validação fail-closed: chave fora do catálogo → 422; tipo/limite/opção errada →
422; **chave com cara de segredo** (`*secret*`, `*segredo*`, `*senha*`,
`*password*`, `*token*`, `*api_key*`, `*credencial*`, `*private_key*`) fora do
catálogo → 422 `codigo=chave_secreta_proibida`; corpo vazio/lista → 422
`payload_invalido`; `Content-Type` diferente de `application/json` → 415; corpo
acima de 16 KiB → 413; JSON inválido → 400. Categoria/flag desconhecida → 404.
Configs do provedor (`provedores`) expõem apenas `segredo_configurado: bool`
calculado no servidor a partir de `EXPEDICAO_P4209_<PROVEDOR>_SECRET`
(`GOOGLE_MAPS`, `FCM`, `APNS`, `WHATSAPP`, `SMTP`); o valor do secret nunca é
persistido em tabela/auditoria nem devolvido em resposta/log.

- **SEG-01 (log de escritas P4209):** `ExpedicaoLogApiRequests` reconhece
  qualquer escrita (`POST`/`PUT`/`PATCH`/`DELETE`) em `/v1/expedicao/*` e, em
  **todos os status** (200, 400, 415, 422, ...), zera `request_body`,
  `request_raw_body`, `query_params`, `request_headers`, `response_body` e
  `response_raw_body` antes de despachar o job de `api_request_logs`; o log
  guarda só método, rota, status, company, credencial, duração e IP. Assim
  `google_maps_secret`, `senha_smtp`, `tiles_url` com token na query ou um
  segredo em corpo rejeitado nunca ficam em texto claro no log (o
  `CredentialRedactor` upstream só redige nomes exatos). Escritas fora do
  módulo seguem o log upstream normal.
- **SEG-02 (`mapa.tiles_url`):** além de http/https com host, a URL é recusada
  com 422 se tiver **userinfo** (`user:pass@host`) ou parâmetro de query com
  cara de segredo (`token`, `access_token`, `key`, `api_key`, `apikey`,
  `signature`, `secret`, `auth`, `senha`, `credencial`, `private_key` etc.,
  inclusive aninhado `a[token]=...`); URL https limpa com query comum
  (`lang`, `v`) é aceita.

## Flags por organização (P7) — desligadas por padrão

`GET /v1/expedicao/flags` devolve `{"data": [{"flag","rotulo","habilitada","padrao","atualizada_em"}], "meta": {"versao"}}`.
Todas nascem `habilitada=false`: `p4_2_02_manutencao`, `p4_2_03_combustivel`,
`p4_2_04_turnos`, `p4_2_05_financeiro`, `p4_2_06_tarifas`, `p4_2_07_chat`,
`p4_2_08_rastreio`, `p4_2_09_relatorios_settings`, `p4_2_10_telemetria`,
`p4_2_11_adjacentes`. `PUT /v1/expedicao/flags/{flag}` aceita **somente**
`{"habilitada": true|false}` (qualquer outra chave/tipo → 422). Flag
desconhecida → 404. Reenviar o valor atual é no-op (não grava nem audita).
`p4_2_09_relatorios_settings=false` faz os três endpoints de relatórios
responderem **404 uniforme** `{"error","codigo":"modulo_desativado"}`.

## Relatórios sob demanda (sem PII)

- Sempre escopados a `company_uuid = session('company')`; nunca aceitam
  company/tenant do cliente.
- Janela `de`/`ate` em `YYYY-MM-DD`; default últimos 7 dias; máximo 92 dias;
  `de > ate`, data inválida ou período longo → 422 (`periodo_invalido` /
  `periodo_muito_longo`).
- Pedidos: contagem por `orders.status` no período (`created_at`), sem
  `deleted_at`. Tentativas: `delivery_attempts` por `status` (`por_status`),
  `reason` (`por_motivo`) e `outcome` (`por_resultado`), por
  `COALESCE(occurred_at, created_at)`, sem `deleted_at`.
- Resposta contém apenas contagens/chaves normalizadas (`[a-z0-9_.-]`, máx.
  60) e timestamps: **nunca** nome, telefone, endereço, nota, `uuid` de pedido
  ou de motorista. `X-Expedicao-Relatorio: sob-demanda` + `no-store`.
- `resumo`: `{periodo, pedidos:{total,por_status}, tentativas_entrega:{total,por_status,por_motivo,por_resultado}, gerado_em}`.
- `tentativas-entrega`: `{periodo,total,por_status,por_motivo,por_resultado,gerado_em}`.
- `widgets-home`: `{periodo, widgets:{pedidos_no_periodo,pedidos_em_aberto,pedidos_por_status,tentativas_no_periodo,tentativas_por_status,tentativas_por_resultado}, gerado_em}` (em aberto = status fora de `completed/canceled/cancelled/failed`).

## Persistência, RLS por organização e auditoria

Migration `2026_12_31_000001_create_expedicao_p4209_tables.php`:

- `expedicao_p4209_configuracoes` (`company_uuid`, `categoria`, `chave`,
  `valor` JSON, `atualizado_por_uuid`, timestamps; único por org+categoria+chave).
- `expedicao_p4209_flags` (`company_uuid`, `flag`, `habilitada` default 0,
  `atualizado_por_uuid`, timestamps; único por org+flag). Ausência de linha =
  padrão (`false`).
- `expedicao_p4209_auditoria` (`uuid`, `company_uuid`, `ator_tipo`=`api_key` ou
  `usuario` resolvido no servidor, `ator_uuid`, `acao`
  `configuracao.atualizada`/`flag.atualizada`, `recurso`, `antes`/`depois` JSON
  só das chaves alteradas, `criado_em`). Model **append-only**: update/delete
  lançam `LogicException`.

Toda consulta/escrita filtra por `company_uuid`. O `PUT` usa transação com
`lockForUpdate`; valor igual ao padrão remove o override. Cache Laravel com
tenant key explícita `expedicao:p4209:tenant:{company_uuid}:settings:{categoria}`
e `...:flags` (TTL `cache_ttl_s=300`); escrita invalida só a chave daquela
organização/categoria/flag. Auditoria não é cacheada e só lista a própria
organização.

## Limites conhecidos / não medido

- **L10**: nada aqui ativa módulo; flags e settings ficam desligados/padrão até
  decisão de negócio + adendo LGPD por módulo. L5/L8 são decisão do
  controlador (valores de retenção são declarados no catálogo, não aplicados
  automaticamente ao expurgo existente).
- Valores de `mapa.tiles_url`, `routing.motor`, `push.provedor`, etc. são
  armazenados validados e **não** disparam chamadas de rede/provedores neste
  PR; o consumo é do BFF/console/Frontend.
- Sem UI neste PR (Frontend entra depois de P4.1 F2); sem staging real, dado
  real, tag, release ou deploy. `--gate`/selo G2 intocados; as 9 rotas novas
  entram na allowlist estreita `ROTAS_APP_P4209` de `scripts/ci/g2-rota-caso.mjs`.
