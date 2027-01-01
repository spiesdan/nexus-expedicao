# Expedição P4.2-08 — Rastreio / portal (Live Operations + tracking público)

**Data UTC:** 31/12/2026 (atualizado 01/01/2027) · **Repo:** `spiesdan/nexus-expedicao` · **Branch:** `feat/p4-2-08-rastreio` (base `45b827c8`, pós #18 P4.2-09 e #19 P4.1 UI/F2) · **Status:** **CONTRATO APROVADO PELO CTO COM AJUSTES (`a6c3ae36`, 01/01/2027), PARECER DE SEGURANÇA DE CONTRATO (`d306914c`, `gates/parecer-seguranca-contrato-p4208-rastreio-d306914c-20261231.md`) APROVADO COM CONDIÇÕES E ADENDO DE SEGURANÇA (`a82a07b3`, `gates/adendo-seguranca-contrato-p4208-hmac-proxy-20261231.md`) — C-01..C-09 e adendo incorporados abaixo e na implementação/testes; backend implementado atrás de flag default `false`; PR draft #20 entra como código desligado por flag — ativação em produção BLOQUEADA até L4/L6 + parecer Jurídico/DPO no SHA + L10 + ratificação D-4/D-5 pelo controlador/DPO.**
**Escopo:** backend do P4.2-08 (checklist "Expedição 100% Fleetbase" §4, linha P4.2-08): console **Live Operations** e **tracking público** (`public/track`, B-10), com token/URL assinada, prazo/expiração, anti-enumeração, rate limit, auditoria, retenção e LGPD. UI (console e página pública) é do Frontend; BFF de tracker/positions em `spiesdan/nexus` é do Backend, alinhado a este contrato.
**Nasce desligado:** tudo depende da flag de organização **`p4_2_08_rastreio`** (já existente no catálogo P4.2-09, **default `false`**). Com a flag `false`, todas as rotas novas respondem **404 uniforme `modulo_desativado`**. Nenhuma flag é ativada em produção por este PR; ativação exige **L10** (decisão de negócio escrita + adendo LGPD) e, para rastreio público, **L4** (LIA/RIPD), **L6** (aviso destinatário/público) e **L7** (rate limit/URL assinada) — ver §9. **Gate de merge/ativação (CTO, `a6c3ae36`):** o parecer Jurídico/DPO no SHA é exigido **antes de qualquer ativação**; sem parecer, o PR entra **somente como código desligado por flag** (`p4_2_08_rastreio=false`, `EXPEDICAO_P4208_PROVAS_PUBLICAS=false`). D-1 (LIA/RIPD), D-2 (textos L6) e a ratificação de D-4/D-5 pelo controlador/DPO ficam **PENDENTE/NAO_MEDIDO** e bloqueiam ativação em produção.

## 1. Princípios não negociáveis

1. **Tenant único por sessão:** `company_uuid` vem **sempre** de `session('company')` (API key da organização no grupo `fleetbase.api`; token pessoal → 403) nas rotas de console. Nunca de body/query/header. Cross-tenant, inexistente, fora de rota e (no público) token inválido/expirado/revogado → **mesmo 404 uniforme** (status, headers e corpo idênticos).
2. **Posição só em rota:** Live Operations e timeline de posições só expõem pedidos em status de rota ativo (allowlist `EXPEDICAO_P4208_STATUS_EM_ROTA`, default `dispatched,started`) e **posições capturadas enquanto o pedido estava em rota**. Pedido `created`, `completed`, `canceled`/`cancelled` ou sem motorista/posição não aparece no `live`; `/posicoes` responde o mesmo 404 uniforme.
3. **Tracking público sem vazamento:** o payload público é uma **allowlist fechada** (§4.2): status, instruções públicas controladas, janela/expiração, eventos e marca white-label. **Nunca** PII (nome/telefone/e-mail/documento/endereço completo do destinatário, motorista, cliente ou remetente), GPS cru, ids internos (`uuid`/`company_uuid`/`order_uuid`), notas, meta, payload, storage/bucket ou marca Fleetbase. Um link só enxerga **o próprio pedido** (`links.order_uuid`), nunca lista outros pedidos.
4. **Token forte, hash em repouso:** token aleatório de 256 bits (≥ 128 bits exigidos pelo CTO; base64url, 43 chars), armazenado só como SHA-256; PIN (quando exigido) só como KDF lento **bcrypt** (cost 12, salt por hash; `password_hash`/`password_verify`, C-03/adendo §3) com hash dummy contra enumeração por tempo quando o link não existe/inativo ou o PIN é ausente/malformado; PIN ausente/malformado/errado em link que exige PIN responde o mesmo 404 uniforme (nunca 422). Token/PIN/token-hash nunca aparecem em log, auditoria, resposta posterior à criação ou tabela de auditoria. Chaves de bucket de rate limit são HMAC-SHA256 com segredo do servidor (C-04), nunca `sha256` puro de número/IP. `Cache-Control: no-store` em todas as respostas; sem `Referer` nem PII em logs.
5. **Fail-closed:** cache compartilhado (rate limit/anti-replay) indisponível → 503; config inválida/ausente → 503/404 sem fallback inseguro; DB fora → 503; nenhum erro devolve stack/PII.
6. **Reaproveitar sem quebrar:** `GET /v1/expedicao/orders/{id}/tracker` (SSO A-03b, PAT de Contact customer, `{numero,status,atualizado_em,eventos:[]}`, rate 240/600/2000 por 60 s, 401/404) **não muda** de contrato, rota, auth nem resposta. O P4.2-08 adiciona superfícies novas; código comum de sanitização/rate limit/cache pode ser extraído, sem alterar o comportamento do tracker existente.
7. **Sem dado real, sem produção:** backend + testes em staging sintético; sem tag/release/deploy; sem chamadas a serviços externos de mapa/notificação.

## 2. Superfícies e fluxo (contrato `p4208-v1`)

```
Frontend console ──► BFF (spiesdan/nexus) ──► zona (spiesdan/nexus-expedicao)
                     sessão+CSRF+org           /v1/expedicao/rastreio/**  (API key da org)
Frontend público ──► BFF /public/tracking/:numero(/verify)
                     rate limit público          └─► zona /int/v1/expedicao/rastreio/publico/consultar
```

- **Rotas de console (zona):** grupo `fleetbase.api` (API key da organização), 8 rotas de console abaixo (mais 2 rotas internas em §4.1/§4.1.1); o BFF chama a zona server-side com a credencial da org (nunca no browser). Se o console usar SSO/PAT em vez de API key, a allowlist `EscopoTokenSso::REGRAS` precisaria de entrada explícita — **não está incluída neste contrato** (decisão do Backend/TL; por ora, API key da org como no P4.2-09).
- **Rota interna pública (zona):** `POST /int/v1/expedicao/rastreio/publico/consultar` e `POST /int/v1/expedicao/rastreio/publico/verificar-pin` (rede interna, fora de `/v1`, chamadas só pelo BFF; não aparecem no browser; a página pública é servida pelo Nexus/BFF e nunca expõe a zona direto). **C-01:** `/int/v1/*` foi **removido de `api/config/cors.php` `paths`** (restam só `v1/*` e `sanctum/csrf-cookie`; não há CORS de browser nas internas), o **edge/proxy deve negar `/int/v1/*` vindo de fora** (requisito de deploy/compose, documentado aqui), e sem sessão/cookie (`StripApiSessionCookie` cobre `/int/v1/*`). **Autenticação interna (CTO `a6c3ae36`, implementada em `InternoAuth`):** HMAC-SHA256 fail-closed no header `X-Expedicao-P4208: t=<unix>,n=<nonce>,v1=<hex64>`, canonical `POST\n<path>\n<sha256(body)>\n<timestamp>\n<nonce>`, nonce aleatório ≥ 16 bytes (base64url/hex) com anti-replay `Cache::add` SET NX no cache compartilhado (`hash_hmac('sha256', nonce, secret)`, TTL 2×skew; cache indisponível → 503), segredo `EXPEDICAO_P4208_BFF_SECRET` (≥ 32 chars) + `EXPEDICAO_P4208_BFF_SECRET_PREVIOUS` opcional para rotação, skew máximo **60 s** (`EXPEDICAO_P4208_BFF_MAX_SKEW_SECONDS`); segredo ausente/inválido no ambiente → **503 `indisponivel`** (fail-closed); header ausente/inválido/fora da janela → **401 uniforme `nao_autorizado`** sem detalhe e sem ecoar corpo/assinatura; nenhum log de assinatura/segredo. Contrato de transporte estrito: `Content-Type: application/json` (415), corpo ≤ 4 KiB (413), chaves exatas (sem extras → 422), sem log de corpo/token/PIN. O BFF mantém as páginas/rotas públicas já existentes (`/public/tracking/:numero` e `/public/tracking/:numero/verify`) e o rate limit de primeira camada; a zona aplica a segunda camada e a decisão de negócio.
- **Envelopes:** sucesso `{"data": ..., "meta": {...}}` (201 na criação, 200 nas leituras, 204 na revogação); erro `{"error": "<mensagem PT-BR>", "codigo": "<slug>", "erros"?: {"<campo>": "<motivo>"}}`. Todas as respostas com `Cache-Control: no-store, private`, `Pragma: no-cache`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`.

## 3. Rotas de console — Live Operations (`fleetbase.api`, API key da org)

Todas exigem a flag `p4_2_08_rastreio=true` na org; caso contrário **404 `modulo_desativado`** (uniforme para GET/POST/DELETE e para categoria/flag inexistente, sem criar nada). Escritas exigem `Content-Type: application/json` (415), corpo ≤ 16 KiB (413), JSON objeto válido (400/422). `company_uuid` de `session('company')`.

### 3.1 `GET /v1/expedicao/rastreio/live`

Lista os pedidos **em rota** da organização com a posição mais recente do motorista.

| Query | Tipo | Default / regra |
|---|---|---|
| `status` | csv ⊆ `{dispatched,started}` | ambos; outro valor → 422 `filtro_invalido` |
| `motorista` | uuid do driver/usuário | opcional; formato inválido → 422 `filtro_invalido` |
| `desde` / `ate` | ISO-8601 (UTC ou com offset) | janela da última posição; default últimos 15 min; máximo 24 h; `desde > ate` ou janela > 24 h → 422 `janela_invalida` |
| `limite` | inteiro 1..200 | 50 |
| `cursor` | opaco base64url | paginação por `(capturada_em desc, order_uuid)`; cursor inválido → 422 `cursor_invalido` |

Resposta 200:

```json
{"data":[
  {"pedido":{"numero":"PED-0001","status":"dispatched","atualizado_em":"2026-12-31T12:00:00+00:00"},
   "motorista":{"uuid":"…","nome":"Motorista Exemplo"},
   "posicao":{"latitude":-23.55,"longitude":-46.63,"direcao_graus":135,"velocidade_kmh":42,
              "capturada_em":"2026-12-31T12:00:05+00:00","idade_s":12,"desatualizada":false},
   "sem_posicao":false}
],
 "meta":{"proximo_cursor":"…","gerado_em":"2026-12-31T12:00:17+00:00","janela_s":900,"limite":50}}
```

- `posicao` é a última posição do pedido na janela (`positions.coordinates` via `ST_Latitude`/`ST_Longitude`, arredondada a 5 casas ≈ 1 m; `speed`/`heading` normalizados para `velocidade_kmh`/`direcao_graus`, ausentes quando nulos); `desatualizada=true` quando `capturada_em` > 5 min; `sem_posicao=true` com `posicao=null` quando não há posição na janela (pedido continua listado porque está em rota).
- **Sem PII de cliente/destinatário**: sem endereço, nome, telefone, e-mail ou notas. Motorista aparece só com `uuid` e nome de exibição (equipe autorizada da própria org); sem telefone/e-mail/CNH/documento. `numero` é `internal_id ?? public_id` sanitizado (sem `uuid`/`company_uuid`).
- Ordenação: `posicao.capturada_em desc`, empate por `order_uuid` asc; itens sem posição vão ao fim.
- `ETag` fraco opcional (hash do corpo) com `If-None-Match` → 304 sem corpo (ajuda polling); `Cache-Control: no-store` sempre.

### 3.2 `GET /v1/expedicao/rastreio/live/{pedido}/posicoes`

Timeline de posições de **um** pedido em rota. `{pedido}` aceita `public_id`, `internal_id` ou `uuid` do pedido, **sempre** filtrado por `company_uuid` da sessão; outro tenant, inexistente ou fora de rota → 404 uniforme `{"error":"Pedido não encontrado.","codigo":"nao_encontrado"}`.

| Query | Tipo | Default / regra |
|---|---|---|
| `desde` / `ate` | ISO-8601 | opcionais; janela máxima 24 h; inválido → 422 `janela_invalida` |
| `limite` | 1..500 | 200 |
| `cursor` | opaco | paginação por `(capturada_em desc, position_uuid)` |

Resposta 200: `{"data":{"pedido":{"numero":"PED-0001","status":"dispatched"},"posicoes":[{"latitude":…,"longitude":…,"direcao_graus":…,"velocidade_kmh":…,"capturada_em":"…"}]},"meta":{"proximo_cursor":"…","limite":200}}`. Sem `uuid` de posição/driver/company, sem endereço. Posições só são retornadas enquanto o pedido está em rota e apenas do período em que esteve em rota (interseção com a janela de rota); após concluir/cancelar, a rota deixa de responder 200 (mesmo 404 uniforme) e o histórico segue a retenção L5.

### 3.3 `POST /v1/expedicao/rastreio/pedidos/{pedido}/links`

Cria um link público de rastreio para um pedido **em rota** da organização. Corpo JSON estrito (sem chaves extras):

| Campo | Tipo | Regra |
|---|---|---|
| `validade_minutos` | inteiro | 15..10080 (máx. 7 dias); default 1440 (24 h) |
| `exigir_pin` | booleano | default `false` |
| `pin` | string de exatamente 6 dígitos (`^\d{6}$`) | obrigatório se `exigir_pin=true`; proibido se `false`; nunca retornado depois |
| `expor_provas` | booleano | default `false`; quando `true`, o payload público inclui a seção `provas` conforme §4.2 (sujeito a **L6/L4 — lacuna D-3**) |

- Pedido de outra org/inexistente → 404 uniforme; pedido da org fora de rota → **409 `pedido_fora_de_rota`** (só depois de provar que o pedido é da org; não vaza existência cross-tenant).
- Resposta 201 (com `no-store`, **única vez** em que o token aparece):

```json
{"data":{"id":"…","numero":"PED-0001","url":"https://<origem-publica>/public/tracking/PED-0001?token=<token>",
         "token":"<token>","expira_em":"2027-01-01T12:00:00+00:00","exigir_pin":false,"expor_provas":false},
 "meta":{"versao":"p4208-v1"}}
```

- `token`: 256 bits aleatórios (`random_bytes(32)` base64url sem padding); só o SHA-256 é gravado. `pin` só como hash com salt. A `url` é montada com `EXPEDICAO_P4208_ORIGEM_PUBLICA` (https validada, sem userinfo/query — mesma regra SEG-02 do P4.2-09); sem a env válida → 503 `indisponivel` (fail-closed, não inventa domínio).
- Limite de links ativos por pedido: 3 (os mais antigos precisam ser revogados) → 409 `limite_de_links`; por org: 500 ativos.
- Rate limit de criação: por API key 10/min e por org 30/h; revogação/criação auditadas.
- `POST` repetido com o mesmo corpo cria novo link (não idempotente); a idempotência de rede do BFF é do BFF.

### 3.4 `GET /v1/expedicao/rastreio/links`

Lista metadados de links da organização (nunca token, PIN ou hashes). Filtros: `pedido` (`public_id`/`internal_id`/`uuid` da org), `status` ∈ `{ativo,expirado,revogado}` (default todos), `limite` 1..200 (50), `cursor` por `(criado_em desc, id)`. Resposta: `{"data":[{"id","numero","status","exigir_pin","expor_provas","expira_em","criado_em","revogado_em","consultas","ultima_consulta_em"}],"meta":{"proximo_cursor","gerado_em"}}`. `consultas` é contador agregado (sem IP); `ultima_consulta_em` só data/hora.

### 3.5 `DELETE /v1/expedicao/rastreio/links/{id}`

Revoga o link da organização (204 sem corpo; revogar de novo é 204 idempotente; link de outra org/inexistente → 404 uniforme). Revogação tem efeito imediato: a próxima consulta pública → 404 uniforme. Audita `link.revogado`.

### 3.6 `GET /v1/expedicao/rastreio/auditoria`

Trilha **append-only** da organização (`company_uuid` da sessão; ator `api_key`/`usuario` resolvido no servidor, nunca do corpo). Query `limite` 1..200 (50), `cursor`; resposta `{"data":[{"id","acao","recurso","recurso_id","ator_tipo","ator_uuid","criado_em","detalhes_redigidos"}],"meta":{"proximo_cursor","total"}}`. Ações: `link.criado`, `link.revogado`, `live.consultado` (agregado por requisição de `live`/`posicoes/live`), `publico.consultado` (sem token/PIN/IP em claro; no máximo hash curto de IP descartável? — **lacuna D-6**). `detalhes_redigidos` contém só metadados (ex.: `expira_em`, `exigir_pin`), nunca token/PIN. Model bloqueia update/delete (`LogicException`), como no P4.2-09.

## 4. Tracking público (rota interna BFF → zona)

### 4.1 `POST /int/v1/expedicao/rastreio/publico/consultar`

- **Rede interna apenas, autenticada e fail-closed** (C-01: `int/v1/*` fora de `api/config/cors.php`, sem CORS de browser; deny externo de `/int/v1/*` no edge/proxy; header HMAC `X-Expedicao-P4208` da §2; secret ausente → 503; assinatura inválida/expirada → 401 uniforme); não é rota do browser. O BFF só chama esta rota depois de validar a primeira camada (origem, número, token, PIN, rate limit público). Contrato estrito: `Content-Type: application/json` (415), corpo ≤ 4 KiB (413), JSON objeto (400/422), chaves exatas:
  `{"numero":"<numero exibido no link>","token":"<token da URL>","pin":"<6 dígitos, se exigido>","comprovante_pin":"<opaco, ver 4.1.1>","ip_hmac":"<HMAC-SHA256 hex 32..64 de HMAC(EXPEDICAO_P4208_IP_HMAC_SECRET, ip_normalizado) calculado no BFF; nunca IP cru>","ip_key_id":"<opcional para rotação>"}` — `pin`/`comprovante_pin`/`ip_hmac`/`ip_key_id` opcionais; chave extra/inválida ou ausência de `numero`/`token` → 422 `payload_invalido` (só forma). A zona ignora `X-Forwarded-For`/`X-Real-IP`/`Forwarded` e não usa `$request->ip()` como bucket; sem `ip_hmac` → bucket `desconhecido` (ainda limitado). **C-03:** `pin`/`comprovante_pin` ausente ou malformado (não-string, comprimento errado) **não é 422**; com token de link que exige PIN responde o mesmo 404 uniforme.
- **Decisão (uniforme):**
  - flag `p4_2_08_rastreio=false` na org, link inexistente, token errado, `numero` que não casa com o link, link expirado (`agora >= expira_em`), link revogado, pedido fora de rota (concluído/cancelado), PIN ausente/malformado/errado/comprovante inválido → **o mesmo 404 uniforme** `{"error":"Rastreamento não encontrado.","codigo":"nao_encontrado"}`, mesmos headers (`no-store`, `no-referrer`, `nosniff`) e (na medida do possível) mesmo custo (hash SHA-256 sempre calculado e comparação em tempo constante `hash_equals`; lookup por `token_hash` único não revela existência).
  - Sem `token`/formato inválido de `numero`/`token`/chave extra → 422 `payload_invalido` (validação de forma, não de existência). Cache/DB/config indisponível → 503 `indisponivel` (fail-closed; cache `file`/`null` → 503, `array` só em teste).
  - Rate limit: **1ª camada no BFF** (teto prático: global POST 5000/min; GET da página global 5000/min + credencial número 60/min + IP 120/min; POST `/verify` global 5000/min + IP 10/60 s + número 15/min). **2ª camada na zona** (backstop, cache compartilhado fail-closed → 503): por bucket HMAC de token 60/60 s, de número 30/60 s, de `ip_hmac` 120/60 s e global 5000/60 s; estouro → **429** `{"error":"Muitas requisições.","codigo":"muitas_requisicoes"}` + `Retry-After` inteiro ≥ 1. **C-04:** as chaves de bucket são sempre `HMAC-SHA256(segredo_do_servidor, tipo:valor)` truncado (segredo `EXPEDICAO_P4208_RATE_SECRET` ≥ 32 chars, fallback `EXPEDICAO_P4208_BFF_SECRET` e depois `APP_KEY`; sem segredo → 503), nunca `sha256` puro de número/IP previsível nem valor cru. `ip_hmac` é o HMAC-SHA256 hexadecimal (32..64 chars) do IP normalizado calculado **no BFF** com o segredo dedicado `EXPEDICAO_P4208_IP_HMAC_SECRET` (+ `_PREVIOUS`/`ip_key_id` para rotação), enviado no corpo; a zona nunca recebe IP cru nem XFF confiável e ainda aplica HMAC próprio no bucket (segredo dedicado `ip_hmac.secret`, sem fallback para o do rate; ausente → 503). A mesma janela/headers valem para existente e inexistente (anti-enumeração). O **GET público também é coberto pela zona** (o GET do BFF chama `consultar`; a zona é a camada de rate do GET enquanto o BFF não adicionar a sua). O limite por link/PIN (10 tentativas/15 min por link, hash do link) também → 429; PIN errado antes do limite → 404 uniforme.
  - Requisição bem-sucedida atualiza contador `consultas`/`ultima_consulta_em` do link e grava auditoria resumida (sem token/PIN/IP em claro).

### 4.1.1 PIN e compatibilidade com `POST /public/tracking/:numero/verify` do BFF

- O BFF mantém a rota pública existente `POST /public/tracking/:numero/verify` (corpo compatível `{pin}`, resposta `{data:{numero}}`), passando a aceitar também o `token` da página (corpo `{pin,token}` ou query `?token=`); o Frontend deve enviar o token junto do PIN quando o link exigir PIN.
- O BFF encaminha ao novo endpoint interno `POST /int/v1/expedicao/rastreio/publico/verificar-pin` (mesmas regras de transporte/limite da §4.1): corpo estrito `{"numero","token","pin","ip_hmac?"}`. Validação idêntica (token/numero/expiração/revogação/rota/uniformidade 404; PIN só dígitos 6, KDF lento com salt por link e comparação em tempo constante). **C-03:** PIN ausente/malformado em link que exige PIN → mesmo 404 uniforme (nunca 422; 422 só para chave extra/forma de `numero`/`token`). Alinhar o `/verify` do BFF: PIN de 6 dígitos (`PIN_RE`), 10/60 s por IP + 15/min por número na 1ª camada, e backstop da zona de 10 tentativas/15 min por link (hash do link). Sucesso 200: `{"data":{"comprovante_pin":"<opaco 256 bits>","expira_em":"<ISO-8601>"}}`, TTL ≤ 10 min; a zona guarda só o hash do comprovante em cache compartilhado, vinculado ao link (`token_hash`), e o devolve ao BFF. O BFF grava o comprovante em cookie `HttpOnly; Secure; SameSite=Lax; Path=/public/tracking` (nunca em localStorage/JS) e o Frontend apenas recarrega/consulta a página; o BFF envia `comprovante_pin` no corpo da consulta à zona. Link sem PIN ignora `/verify` (comprovante desnecessário).
- O comprovante vale enquanto o link estiver ativo e o pedido em rota (máx. TTL de 10 min, renovável por novo `/verify`), é de uso único por consulta? — não: reutilizável dentro do TTL/limite; revogar o link invalida. Cache indisponível → 503 fail-closed (sem fallback para PIN em claro).
- Sem mudança de contrato no corpo de sucesso do `/verify` do BFF (`{data:{numero}}`); o cookie é detalhe interno BFF/zona e não aparece em JSON/log.

### 4.2 Resposta 200 (allowlist fechada, `no-store`)

```json
{"data":{
  "numero":"PED-0001",
  "status":"dispatched",
  "status_rotulo":"Em rota",
  "atualizado_em":"2026-12-31T12:00:00+00:00",
  "em_rota":true,
  "expira_em":"2027-01-01T12:00:00+00:00",
  "janela":{"inicio":"2026-12-31T09:00:00+00:00","fim":"2026-12-31T15:00:00+00:00"},
  "instrucoes":[{"codigo":"entrega_em_rota","texto":"Seu pedido está em rota de entrega."}],
  "eventos":[{"descricao":"Saiu para entrega","criado_em":"2026-12-31T11:45:00+00:00"}],
  "provas":[],
  "marca":{"nome":"<nome de exibição da org>","logo_url":"https://…","cor_primaria":"#RRGGBB","rodape_legal":"<texto legal literal L1>"}
}}
```

- **Campos permitidos (allowlist aprovada pelo CTO `a6c3ae36`):** `numero`, `status` (vocabulário existente do BFF/Frontend: `preparando|em_rota|entregue|cancelado`; mapeamento de status FleetOps para o vocabulário público; status não mapeável → 404 uniforme), `status_rotulo` (PT-BR controlado), `atualizado_em`, `em_rota`, `expira_em`, `janela` (prevista/início/fim, só se existir no pedido; nunca endereço), `instrucoes[]` (códigos controlados + texto público; sem nome/endereço/telefone), `eventos[]` no formato existente do BFF `TrackingPublico`: `[{"descricao":"<rótulo PT-BR controlado>","criado_em":"<ISO-8601>"}]` (até 50 últimos, sem coordenadas), `provas[]` (vazio por padrão — ver abaixo) e `marca` (white-label). **Nada de PII, GPS, ids internos, IP ou company.**
- **Campos condicionais (somente quando L1/L6 existirem e forem aprovados):** `controlador`, `dpo`, `politica` — previstos na allowlist para os valores legais reais (identidade do controlador, contato do DPO/encarregado e URL da política de privacidade) quando L1/L6 saírem de PENDENTE; **hoje ausentes** (não inventar valores) e só entram se configurados/aprovados pelo controlador/DPO.
- **Provas (C-05):** só quando `expor_provas=true` no link **e** `EXPEDICAO_P4208_PROVAS_PUBLICAS=true` **e** decisão DPO/Jurídico (L4/L6) e houver comprovante de entrega (POD) vinculado ao pedido; itens `{tipo:"foto_entrega"|"assinatura", criado_em, url_assinada, expira_em}` com URL assinada curta (TTL ≤ 300 s, `no-store`, via BFF/storage privado; nunca bucket público), **sem** nome do recebedor, documento, assinatura em claro, coordenadas, `file_uuid`/nome de arquivo. `expor_provas=true` fica condicionado ao parecer L6/L4 (**lacuna D-3**); até o parecer, o campo existe no contrato mas a criação com `true` responde 422 `provas_desabilitadas` (config `EXPEDICAO_P4208_PROVAS_PUBLICAS=false` default) e o payload público sempre traz `provas: []`. **Regra proposta (C-05, implementada defensivamente):** `expor_provas=true` exige `exigir_pin=true` (sem PIN → 422 `payload_invalido`), e a URL de prova nunca é logada.
- **White-label (C-05):** `marca` vem da configuração da organização (P4.2-09/P3.2: nome de exibição, `logo_url`, `cor_primaria` `#RRGGBB`, `rodape_legal` literal aprovado L1). `logo_url` só pode ser **relativa/same-origin** à `EXPEDICAO_P4208_ORIGEM_PUBLICA` (`/caminho`) ou `https` de host em **allowlist explícita** (`EXPEDICAO_P4208_LOGO_HOSTS`, lista separada por vírgula), sem userinfo/query/fragmento e sem `//host`/`..`; imagem de terceiro arbitrário é descartada (`logo_url=null`) porque `<img>` externo vaza IP/Referer do titular (subprocessador L8). `rodape_legal` é **texto literal sem HTML/markup** (`strip_tags` + remoção de `<`/`>`/`script`/`style`, máx. 300 chars). Fallback sem configuração: nome Nexus, sem logo, cor padrão, rodapé legal L1 do ambiente; **nunca** "Fleetbase" nem marca de terceiros. `status` interno desconhecido → 404 uniforme / `indisponivel` sem ecoar valor cru; `eventos`/`instrucoes` só com rótulos/códigos controlados, nunca texto livre de notas.
- **Nunca expõe:** GPS/posições, nome/telefone/e-mail/documento/endereço de destinatário, remetente, motorista ou cliente; `uuid`/`company_uuid`/`order_uuid`/`waypoint_uuid`/`place_uuid`; notas/meta/payload/instrução interna; nome de arquivo/bucket; IP do titular; token/PIN; marca Fleetbase.
- `eventos` derivam de marcos controlados do pedido (criação, despacho/em rota, tentativa de entrega sem PII, entrega concluída, cancelamento), sem copiar texto livre de notas, no shape `{descricao,criado_em}` já consumido por `TrackingPublico` do BFF. `status` mapeia o status interno para o vocabulário público `{preparando,em_rota,entregue,cancelado}`; status desconhecido/não mapeável → 404 uniforme (nunca ecoa o valor interno cru).
- **Polling/realtime:** v1 usa **polling** (sem WebSocket): página pública recomenda intervalo ≥ 30 s (BFF/pages), console Live Operations 10 s (mínimo 5 s), ambos com `no-store`; `ETag` fraco opcional no console para 304. Realtime push (SSE/WebSocket) fica para onda posterior (depende de infraestrutura/socket e L4/L7) e não faz parte deste contrato.

### 4.3 Coexistência com o tracking público legado (G2 `publico`) e marca

- **Fonte de dados:** o BFF continua servindo as linhas legadas da tabela `expedicao_tracking_publico` (G2 `publico` existente, sem quebrar nenhum teste/seed). Na consulta pública o BFF tenta primeiro a **zona** (`POST /int/v1/expedicao/rastreio/publico/consultar`); se a zona responder o 404 uniforme, o BFF cai no caminho legado Supabase (linhas G2 existentes seguem respondendo igual). `429`/`503` da zona propagam sem fallback silencioso. Com a flag `p4_2_08_rastreio=false`, a zona responde 404 uniforme e o legado segue normal — a substituição é por link/organização habilitada (L10), nunca big-bang.
- **Marca:** a zona envia `marca` da organização no payload público (fonte canônica do white-label da org: `nome`, `logo_url`, `cor_primaria`, `rodape_legal`). O BFF usa `tracking.marca ?? marcaDaSaida(null)` — o fallback atual de instalação/produto/L1 permanece para linhas legadas/G2 e para org sem branding configurado; a página pública do Frontend continua renderizando `marcaDaSaida`/marca recebida, nunca "Fleetbase".
- **BFF (mapeamento):** `TrackingPublico` atual `{numero,status,atualizado_em,eventos:[{descricao,criado_em}]}` continua válido e é o shape mínimo garantido; os extras (`em_rota`, `expira_em`, `instrucoes`, `provas`, `marca`) são opcionais e o BFF os repassa quando o Frontend evoluir a página. Quem mapeia/encaminha é o BFF (a zona não conhece tipos TypeScript do BFF).

## 5. Erros, paginação e limites

| HTTP | `codigo` | Quando |
|---|---|---|
| 400 | `json_invalido` | corpo não é JSON |
| 401 | `credencial_invalida` | console sem API key / credencial inválida (mensagem genérica) |
| 403 | `credencial_nao_permitida` | token pessoal/PAT no grupo de console |
| 404 | `modulo_desativado` | flag `p4_2_08_rastreio=false` (console) — no público vira 404 `nao_encontrado` uniforme |
| 404 | `nao_encontrado` | cross-tenant/inexistente/fora de rota/público inválido (uniforme) |
| 409 | `pedido_fora_de_rota` / `limite_de_links` | pedido da própria org sem estar em rota / teto de links |
| 413 | `payload_muito_grande` | corpo > 16 KiB (console) / 4 KiB (público) |
| 415 | `content_type_invalido` | `Content-Type` ≠ `application/json` |
| 422 | `payload_invalido` / `filtro_invalido` / `janela_invalida` / `cursor_invalido` / `provas_desabilitadas` | validação de forma estrita, sem eco de valores sensíveis; PIN/comprovante ausente/malformado em link com PIN **não** é 422 → 404 uniforme (C-03) |
| 429 | `muitas_requisicoes` | rate limit + `Retry-After` (segundos) |
| 503 | `indisponivel` | cache/DB/config indisponível (fail-closed) |

Paginação por cursor opaco (base64url de `capturada_em|uuid` ou `criado_em|id`), sem offset; `limite` fora da faixa → 422; respostas sempre `no-store`; erros nunca incluem stack, SQL, token, PIN, corpo de terceiros.

## 6. Rate limit e anti-enumeração (L7)

- **Console (por API key + org):** janela 60 s: leituras `live`/`posicoes`/`links`/`auditoria` 240/min por API key e 600/min por org; criação de link 10/min por API key e 30/h por org; revogação 60/min. Cache compartilhado obrigatório; indisponível → 503.
- **Público — BFF (1ª camada, existente):** global POST 5000/min; GET página global 5000/min + credencial número 60/min + IP 120/min; POST `/verify` global 5000/min + IP 10/60 s + número 15/min.
- **Público — zona (2ª camada/backstop, cobre também o GET público):** §4.1 — por bucket **HMAC-SHA256** de token 60/60 s, de número 30/60 s, de `ip_hmac`/`ip_key_id` (HMAC calculado no BFF; nunca IP cru) 120/60 s, global único **5000/60 s** (igual ao BFF); PIN: 10 tentativas/15 min por link (hash do link), depois 429 mesmo com PIN correto até a janela. Chaves de bucket com segredo do servidor (`EXPEDICAO_P4208_RATE_SECRET` ≥ 32, fallback `EXPEDICAO_P4208_BFF_SECRET`/`APP_KEY`; ausente → 503), nunca `sha256` puro de número/IP previsível nem valor cru em Redis/log. Tudo com `RateLimiter` sobre cache compartilhado (`redis`/`memcached`/`database`; `array` só em teste; `file`/`null` → 503 fail-closed). `429` sempre com `Retry-After` inteiro ≥ 1 e mesma janela/headers para existente/inexistente.
- **Anti-enumeração:** 404 uniforme (corpo/headers/tamanho iguais) para todas as causas públicas; `token_hash` único indexado; comparação de hash de token/PIN em tempo constante (`hash_equals`); mensagens e códigos jamais distinguem "existe mas expirou" de "nunca existiu"; número público não é sequencial previsível? — `numero` é o id de exibição do pedido (já público ao cliente); o segredo é o token. Limites de taxa não dependem de o token ser válido.
- **Cabeçalhos:** 429 sempre com `Retry-After` inteiro ≥ 1; `Cache-Control: no-store` também nos erros.

## 7. Dados, auditoria e migration (a implementar após aprovação do contrato)

Migration nova `2027_01_01_000001_create_expedicao_p4208_tables.php` (a confirmar nome/data com a main do PR):

- `expedicao_p4208_links`: `id` (uuid, PK), `company_uuid` (uuid, index), `order_uuid` (uuid, index), `numero` (string 64), `token_hash` (char 64, **unique**), `pin_hash` (string nullable, formato bcrypt `$2y$12$...` — cost 12, salt embutido por hash; C-03/adendo §3), `exigir_pin` (bool default 0), `expor_provas` (bool default 0), `expira_em` (datetime), `revogado_em` (datetime nullable), `criado_por_tipo`/`criado_por_uuid` (resolvidos no servidor), `consultas` (unsigned int default 0), `ultima_consulta_em` (datetime nullable), `criado_em`/`atualizado_em`. Índices `(company_uuid, order_uuid)`, `(company_uuid, criado_em)`, `(company_uuid, expira_em)`, `(order_uuid)`; `token_hash`/`pin_hash` nunca aparecem em resposta/log/auditoria (exceto o `token` em claro na única resposta 201 de criação).
- `expedicao_p4208_auditoria`: `id` (uuid), `company_uuid`, `acao` (`link.criado|link.revogado|live.consultado|publico.consultado`), `recurso`, `recurso_id`, `ator_tipo` (`api_key|usuario|bff|publico`), `ator_uuid` nullable, `detalhes` JSON redigido, `criado_em`; **append-only** (model lança `LogicException` em update/delete, como `AuditoriaConfiguracao` do P4.2-09).
- **Sem cópia de posições/PII:** Live Operations lê `positions` e `orders` existentes por `company_uuid` (nenhuma tabela nova guarda GPS); nenhum dado novo de contato/cliente é persistido. `actions` de leitura de `live` gravam auditoria resumida (sem IP/PII).
- Toda query filtra `company_uuid`; `order_uuid` é sempre resolvido dentro da company da sessão; `public` resolve por `token_hash` e confirma `numero` e `company_uuid` do próprio link.
- `project`/baseline/MANIFEST: se o repo usar baseline/MANIFEST para MySQL (ver migration P4.2-09/`MODIFICATIONS.md`), atualizar no mesmo PR; seed sintético G2 (links/posições sintéticas A/B/SUSPENSA) entra no `expedicao:seed-g2` sem valores sensíveis.

## 8. Retenção (L5) — defaults técnicos do contrato, PENDENTES de ratificação pelo controlador/DPO

**Status (CTO `a6c3ae36`):** estes valores entram como **defaults técnicos do contrato** — posições 90 dias, link até `expira_em` + 30 dias, auditoria 180 dias, URL assinada ≤ 300 s, TTL máximo de link 7 dias com default 24 h, PIN default `false`. **Não são ratificação do CTO:** a ratificação é do controlador/DPO (D-4/D-5); até ela, a ativação em produção segue bloqueada (PENDENTE/NAO_MEDIDO). Valores configuráveis por organização (categoria `retencao` do P4.2-09, teto do controlador; L5 ainda não implementa job de expurgo):

| Dado | Default proposto | Observação |
|---|---|---|
| Posições (`positions`) | 90 dias após conclusão (N1 / `retencao.posicao_dias`) | já previsto no P4.2-09; expurgo é L5 (pendente) |
| Links públicos (`expedicao_p4208_links`) | metadados + token_hash até `expira_em` + 30 dias; depois eliminar (ou anonimizar) | revogado também conta prazo; links ativos nunca passam de `expira_em` |
| Auditoria (`expedicao_p4208_auditoria`) | 180 dias | sem token/PIN/IP em claro |
| Contadores por link (`consultas`, `ultima_consulta_em`) | junto com o link | sem série histórica |
| URLs assinadas de prova | ≤ 300 s (TTL) | stateless; nenhum arquivo copiado |

Fail-closed sem prazo: se o controlador não tiver configurado retenção no ambiente real, a flag não pode ser ativada (L5/L10 gate). Nenhum dado vencido migra (L11).

## 9. LGPD — base legal, aviso e lacunas para CTO/DPO/Jurídico (**não inventar**)

**Estado (CTO `a6c3ae36`, 01/01/2027):** D-1, D-2 e a ratificação de D-4/D-5 pelo controlador/DPO estão **PENDENTE/NAO_MEDIDO** e bloqueiam ativação em produção; D-3/D-6/D-7/D-8 decididos como abaixo; D-9 a validar com Design/Frontend. O parecer Jurídico/DPO no SHA é exigido antes de qualquer ativação; sem parecer, o PR entra só como código desligado por flag. Bloqueiam ativação em produção (L10) e, para dado real, L4/L6/L7:

- **D-1 (L4 — LIA/RIPD):** LIA do rastreio do motorista e RIPD do tracking público (risco alto) — **PENDENTE/NAO_MEDIDO** (controlador/DPO); o PR não ativa a flag.
- **D-2 (L6 — aviso/transparência):** texto do aviso ao destinatário no comprovante/assinatura e avisos nas páginas públicas (`controlador`/`dpo`/`politica`, "Entendi e continuar" como ciência local com versão/data/hora, sem "Fleetbase") — **PENDENTE/NAO_MEDIDO** (redação/aprovação do controlador/DPO); o contrato prevê `rodape_legal` e `instrucoes[].texto` controlados e os campos condicionais `controlador`/`dpo`/`politica` (§4.2), mas o conteúdo literal é do controlador/DPO (não inventar).
- **D-3 (L4/L6 — provas):** expor foto de entrega/assinatura na página pública (mesmo via URL assinada curta) é PII de terceiro (recebedor) — **D-3 confirmado pelo CTO como default técnico**: `expor_provas=false` por padrão e `EXPEDICAO_P4208_PROVAS_PUBLICAS=false` → criar com `expor_provas=true` responde 422 `provas_desabilitadas`; payload público nasce com `provas: []`. Habilitação futura continua dependendo de decisão explícita do DPO/Jurídico (D-1/D-2).
- **D-4 (L5 — retenção):** prazos da §8 (posições 90 d, link até `expira_em` + 30 d, auditoria 180 d) entram como **defaults técnicos do contrato**; **ratificação pelo controlador/DPO PENDENTE/NAO_MEDIDO**; job de expurgo (L5) pendente; até a ratificação, sem ativação.
- **D-5 (L7 — URLs assinadas):** TTL máximo de link 7 dias / default 24 h, URL assinada ≤ 300 s e PIN opcional por link com default `false` entram como **defaults técnicos do contrato**; **ratificação pelo controlador/DPO PENDENTE/NAO_MEDIDO** (inclusive se PIN pode ser obrigatório por política da org).
- **D-6 (auditoria pública):** **OK (CTO)** — auditoria pública apenas agregada/redigida (contador `consultas`/`ultima_consulta_em` por link e evento `publico.consultado` sem token/PIN/IP em claro; nenhum IP/PII armazenado).
- **D-7 (white-label/L1):** **OK (CTO)** — `marca` vem da configuração da org (`nome`, `logo_url`, `cor_primaria`, `rodape_legal`) com fallback Nexus + L1 do ambiente; não inventar textos legais literais.
- **D-8 (L8):** **OK (CTO)** — provedores externos de mapa/notificação não são chamados por este backend; qualquer uso pelo Frontend/BFF segue a regra de subprocessadores (L8) e a chave Google server-side já decidida (P4.1).
- **D-9 (status público):** mapeamento status interno → vocabulário público (`preparando|em_rota|entregue|cancelado`) e rótulos PT-BR/eventos a **validar com Design/Frontend** — pendente de confirmação.

## 10. Flag, config e fail-closed

- Flag: `p4_2_08_rastreio` (tabela `expedicao_p4209_flags`, default `false`; `GET/PUT /v1/expedicao/flags/{flag}` já existente). Sem flag `true` na org: console → 404 `modulo_desativado`; público → 404 `nao_encontrado` uniforme (não revela que o módulo existe).
- Config `api/config/expedicao_p4208.php`: `EXPEDICAO_P4208_ORIGEM_PUBLICA` (https, sem userinfo/query, fail-closed 503 se ausente/inválida), `EXPEDICAO_P4208_PROVAS_PUBLICAS` (default `false`), `EXPEDICAO_P4208_STATUS_EM_ROTA` (default `dispatched,started`), **`EXPEDICAO_P4208_BFF_SECRET` (≥ 32 chars, obrigatório para as rotas internas; ausente → 503 fail-closed) e `EXPEDICAO_P4208_BFF_SECRET_PREVIOUS` (opcional, rotação)**, `EXPEDICAO_P4208_BFF_MAX_SKEW_SECONDS` (default **60**), **`EXPEDICAO_P4208_RATE_SECRET` (C-04, ≥ 32 chars; fallback `EXPEDICAO_P4208_BFF_SECRET`/`APP_KEY`; bucket de IP usa `EXPEDICAO_P4208_IP_HMAC_SECRET`/`_PREVIOUS` dedicado sem fallback; ausente → 503)**, **`EXPEDICAO_P4208_IP_HMAC_SECRET` + `EXPEDICAO_P4208_IP_HMAC_SECRET_PREVIOUS` + `EXPEDICAO_P4208_IP_KEY_ID` (C-04/adendo §2: HMAC do IP no BFF; rotação por `ip_key_id`)**, **`EXPEDICAO_P4208_LOGO_HOSTS` (C-05, allowlist de hosts de logo separada por vírgula; same-origin já é aceito)**, além de TTL/prazo do link (15..10080 min, default 1440), comprovante de PIN (≤ 600 s, default 600) e limites de rate no mesmo config. Segredos nunca em resposta/log; `api/.env.example` lista só nomes vazios/comentados para segredos: `EXPEDICAO_P4208_ORIGEM_PUBLICA=`, `EXPEDICAO_P4208_PROVAS_PUBLICAS=false`, `EXPEDICAO_P4208_BFF_SECRET=`, `EXPEDICAO_P4208_BFF_SECRET_PREVIOUS=`, `EXPEDICAO_P4208_BFF_MAX_SKEW_SECONDS=60`, `EXPEDICAO_P4208_RATE_SECRET=`, `EXPEDICAO_P4208_IP_HMAC_SECRET=`, `EXPEDICAO_P4208_IP_HMAC_SECRET_PREVIOUS=`, `EXPEDICAO_P4208_IP_KEY_ID=`, `EXPEDICAO_P4208_LOGO_HOSTS=` (regra gitleaks/SEG-01/02).
- Log de API (`ExpedicaoLogApiRequests`, C-06): escritas `/v1/expedicao/*` (incluindo `POST .../links` **201 com token na resposta**) têm `request_body`/`request_raw_body`/`query_params`/`request_headers`/`response_body`/`response_raw_body` zerados (SEG-01 do P4.2-09); a rota `/int/v1/expedicao/rastreio/publico/*` está em `/int/v1` (não é logada pelo upstream, `isInternalRequest`) e o wrapper também zera qualquer `/int/v1/expedicao/*` se algum dia passar pelo log; o controller não loga corpo/token/PIN; auditoria/detalhes só com metadados redigidos. Token nunca no `Location`/HTML meta; página pública não loga query string.
- CORS (C-01): rotas `/v1/expedicao/rastreio/**` herdam o grupo `fleetbase.api` (CORS restrito à origem do BFF via `EXPEDICAO_BFF_ORIGINS`); **`/int/v1/*` removido de `api/config/cors.php` `paths`** (sem CORS de browser) e **deny externo de `/int/v1/*` no edge/proxy** (requisito de deploy); `StripApiSessionCookie` cobre `/int/v1/*`; páginas públicas e CORS continuam no BFF/Frontend.

## 11. Plano de implementação e gate (após aprovação)

1. Migration + models (`LinkRastreio`, `AuditoriaRastreio` append-only) + config + rotas (`api/routes/expedicao-p4208.php` carregada no `RouteServiceProvider`, allowlist estreita `ROTAS_APP_P4208` no `scripts/ci/g2-rota-caso.mjs` com self-test de vizinhos).
2. Serviços: emissão/validação de token/PIN (hash, tempo constante), resolução pública com 404 uniforme e rate limit, consulta Live Operations (posição só em rota, cursor, allowlist), auditoria.
3. Middleware/controller fail-closed (415/413/400/422/404/409/429/503, `no-store`), `ExpedicaoLogApiRequests` já cobre escritas; rota interna sem log de corpo.
4. Testes (**C-09** — matriz explícita): unit (token/PIN bcrypt cost 12 + dummy/tempo, HMAC interno com nonce/replay/skew 60s, logo same-origin/allowlist, texto literal sem HTML, chave de bucket HMAC ≠ sha256 e bucket de IP com segredo dedicado, cursor, em rota), feature no-DB (rotas, envelopes, 401/403, CORS sem `int/v1/*`, contrato JSON fail-closed, log C-06 de `POST .../links` 201 e rota interna sem token/PIN/cabeçalho, auditoria append-only) e MySQL limpo no job `seed-mysql` (flag default false, isolamento A↔B, cross-tenant 404 uniforme em todas as rotas, expiração/revogação, PIN malformado→404, rate limit 2 camadas com bucket HMAC + cache `file`→503 fail-closed + 429 `Retry-After`, auditoria pública sem token/PIN/IP e append-only, link só do próprio pedido, payload público sem PII/GPS/ids/chaves proibidas, posição só em rota, provas desligadas por default e PIN obrigatório quando `expor_provas=true`, logo/rodapé C-05). Reuso do tracker A-03b com regressão garantida (`ExpedicaoPedidoTrackerTest` inalterado).
5. Docs (`docs/EXPEDICAO-P4-2-08-RASTREIO-PORTAL.md` atualizado com o aprovado, `MODIFICATIONS.md`, `api/.env.example` só nomes vazios) + `g2-rota-caso` + gates locais (`structure_gate`, `license_gate`, `notices --check`, `validar_suite_g2 --self-test`).
6. PR draft contra `spiesdan/nexus-expedicao` main **com flag default `false` e provas desligadas**; CI 6/6 + CLEAN; **gate G5 + QA + Segurança + RQA no SHA exato**. O parecer Jurídico/DPO no SHA é exigido **antes de qualquer ativação**; sem parecer, o PR entra **somente como código desligado por flag** (CTO `a6c3ae36`). Ativação (`p4_2_08_rastreio=true`) continua bloqueada por L4/L6 + parecer Jurídico/DPO + L10 + ratificação D-4/D-5; sem tag/release/deploy; sem dado real; P5 HOLD.
7. Alinhamento com Backend (`spiesdan/nexus`): rotas BFF `/api/v1/expedicao/rastreio/**` (console) e `/public/tracking/:numero(/verify)` + `/api/v1/expedicao/public/tracking/...` (público) chamando as rotas acima; contrato de resposta do BFF = §3/§4 (o BFF é dono da sessão/cookie/CSRF e da primeira camada de rate limit; a zona é dona do token/prazo/posição/ordem/auditoria).

## 12. Conciliação com BFF (`spiesdan/nexus` 049b449b) e Frontend — **Frontend confirmado formalmente (msg `655e8285`); Backend pendente** (CTO aprovou em `a6c3ae36`)

**Confirmação formal do Frontend (01/01/2027, msg `655e8285`, sem objeções):** `?token=` em `/public/tracking/:numero`; shape `TrackingPublico {numero,status,atualizado_em,eventos:[{descricao,criado_em}]}` + extras opcionais `{em_rota,expira_em,janela,instrucoes,provas,marca[,controlador/dpo/politica]}`; status público `{preparando,em_rota,entregue,cancelado}`; polling 30 s no público / 10 s no console; `POST /verify {pin}` + token → cookie `comprovante_pin` HttpOnly → `consultar`; `marca` da zona com fallback `marcaDaSaida`. P4.2-08 UI não iniciada agora (prioridade `feat/p4-2-09-ui`); contrato registrado para quando abrir.

Levantadas pelo TL a partir do BFF atual (`app/public/tracking/[numero]/route.ts`, `verify/route.ts`, `lib/expedicao-bff/publico.ts`) e já refletidas nas §3–4:

1. **Query do token:** manter `?token=` (não `?t=`); a URL emitida pela zona usa `?token=<token>`.
2. **Shape público:** `TrackingPublico` do BFF (`{numero,status,atualizado_em,eventos:[{descricao,criado_em}]}`) é o mínimo garantido; status `{preparando,em_rota,entregue,cancelado}`; PIN exatamente 6 dígitos; extras opcionais repassados pelo BFF.
3. **Rate limits:** 1ª camada BFF existente (teto prático); 2ª camada zona (backstop) com buckets por **HMAC-SHA256** no servidor (`EXPEDICAO_P4208_RATE_SECRET`; C-04) e `ip_hmac` = **HMAC-SHA256 hex do IP calculado no BFF com segredo do servidor** (nunca SHA-256 puro enumerável nem IP cru no corpo); a zona é também a camada de rate do GET público enquanto o BFF não adicionar a sua.
4. **Marca:** zona envia `marca` da org; BFF usa `tracking.marca ?? marcaDaSaida(null)` (fallback instalação/produto/L1).
5. **Fonte de dados:** BFF tenta zona primeiro e cai no legado Supabase/G2 quando a zona responde 404 uniforme; 429/503 propagam; flag false na org mantém legado.
6. **PIN/verify:** BFF mantém `POST /public/tracking/:numero/verify` (`{pin}` + `token`), chama `verificar-pin` na zona, guarda `comprovante_pin` em cookie HttpOnly e o envia no `consultar`.
7. **Autenticação interna BFF→zona:** rotas `/int/v1/expedicao/rastreio/publico/{consultar,verificar-pin}` autenticadas por HMAC-SHA256 fail-closed (header `X-Expedicao-P4208`, secret interno `EXPEDICAO_P4208_BFF_SECRET` ≥ 32 chars + `_PREVIOUS` opcional, canonical da §2 inclui `nonce` anti-replay, skew ≤ 60 s; implementado na zona em `InternoAuth`; sem secret → 503, assinatura inválida/expirada/replay → 401 uniforme; `ip_hmac` + `ip_key_id` calculados no BFF com `EXPEDICAO_P4208_IP_HMAC_SECRET`). Proposta enviada ao Backend para confirmação formal — não usa API key de org (o público não tem org/sessão) nem JWT SSO de usuário.

## 13. Decisões e pontos abertos (pós-CTO `a6c3ae36`)

**Decidido pelo CTO (01/01/2027):**
- Console em `fleetbase.api` com API key da organização (SSO/PAT fora do escopo deste PR).
- Rota interna BFF→zona `POST /int/v1/expedicao/rastreio/publico/{consultar,verificar-pin}` só rede interna, autenticada fail-closed por HMAC (implementada em `InternoAuth`; esquema na §2; C-01: `int/v1/*` removido de `cors.php`, deny externo no edge/proxy).
- Allowlist pública aprovada (§4.2), com campos condicionais `controlador`/`dpo`/`politica` quando L1/L6 existirem (hoje ausentes; não inventar).
- Token ≥ 128 bits (implementado 256 bits), só hash em repouso, comparação em tempo constante, 404 uniforme, anti-enumeração com rate limit por token e por IP hash, `Cache-Control: no-store`, sem Referer/PII em logs, auditoria pública só agregada (D-6 OK).
- D-3 provas default off; D-7 marca + fallback Nexus/L1 OK; D-8 sem provedor externo OK; D-4/D-5 defaults técnicos pendentes de ratificação do controlador/DPO.
- PR draft entra como código desligado por flag (`p4_2_08_rastreio=false`); ativação bloqueada por L4/L6 + parecer Jurídico/DPO no SHA + L10 + ratificação D-4/D-5.

**Parecer de Segurança de contrato (`d306914c`) — APROVADO COM CONDIÇÕES; C-01..C-09 incorporadas no contrato/código/testes:**
- **C-01 (fronteira BFF→zona, adendo `a82a07b3`):** `/int/v1/*` removido de `api/config/cors.php`; deny externo de `/int/v1/*` exigido no edge/proxy (deploy/compose); HMAC-SHA256 fail-closed `InternoAuth` (`X-Expedicao-P4208: t=,n=,v1=`, canonical com `nonce`), `hash_equals`, secret dedicado `EXPEDICAO_P4208_BFF_SECRET` ≥ 32 + `_PREVIOUS`, skew 60 s, nonce anti-replay SET NX no cache compartilhado (cache fora → 503), sem secret 503, header inválido/expirado/replay 401 uniforme; sem sessão/cookie; Content-Type estrito, corpo ≤ 4 KiB, chaves exatas; sem log de corpo/token/PIN/assinatura/nonce; falha de auth só contador agregado.
- **C-02 (alinhamento BFF):** `?token=`; PIN 6 dígitos `^\d{6}$`; shape mínimo `TrackingPublico` (`{numero,status,atualizado_em,eventos:[{descricao,criado_em}]}`) com extras opcionais; 404 uniforme; `no-store` + `Referrer-Policy: no-referrer`.
- **C-03 (PIN):** bcrypt cost 12 (`password_hash`/`password_verify`, salt por hash) + hash dummy contra enumeração por tempo quando link inexistente/inativo ou PIN ausente/malformado; PIN ausente/malformado/errado em link que exige PIN → mesmo 404 uniforme (nunca 422); 10 tentativas/15 min por link (hash do link); `/verify` do BFF alinhado (6 dígitos, 10/60 s IP + 15/min número).
- **C-04 (rate, adendo §2/§4):** 1ª camada BFF (teto prático) + 2ª camada zona (backstop: token 60/60 s, número 30/60 s, IP 120/60 s, **global único 5000/60 s**, PIN 10/15 min/link); buckets por HMAC-SHA256 com segredo dedicado (`EXPEDICAO_P4208_RATE_SECRET` para token/número; `EXPEDICAO_P4208_IP_HMAC_SECRET` para bucket de IP, sem fallback; ausente → 503); `ip_hmac` = HMAC-SHA256(IP normalizado) calculado no BFF com `EXPEDICAO_P4208_IP_HMAC_SECRET` + `ip_key_id` opcional; a zona ignora XFF/X-Real-IP e nunca recebe IP cru; GET público coberto pela zona; cache compartilhado fail-closed 503; 429 + `Retry-After` igual para existente/inexistente.
- **C-05 (marca/provas):** `logo_url` relativa/same-origin ou host em `EXPEDICAO_P4208_LOGO_HOSTS` (sem terceiro arbitrário); `rodape_legal` literal sem HTML; provas default off + condicionadas a `expor_provas` + `EXPEDICAO_P4208_PROVAS_PUBLICAS` + L4/L6; URL assinada ≤ 300 s `no-store`; regra proposta PIN obrigatório quando `expor_provas=true` (implementada defensivamente: 422 sem PIN).
- **C-06 (token em log):** `ExpedicaoLogApiRequests` zera corpo/query/headers/response de escritas `/v1/expedicao/*` (inclui 201 de `POST .../links` com token) e de `/int/v1/expedicao/*`; teste C-06 cobre o 201 e a rota interna sem token/PIN/cabeçalho no log; auditoria sem token/PIN; token nunca em `Location`/meta.
- **C-07 (auditoria):** `publico.consultado` sem token/PIN/IP em claro; contador agregado `consultas`/`ultima_consulta_em` por link (D-6); `detalhes_redigidos` por allowlist (`exigir_pin`, `expor_provas`, `numero`, `expira_em`); `token_hash`/`pin_hash` nunca em resposta; append-only via model.
- **C-08 (defaults fail-closed):** flag `p4_2_08_rastreio` false default; `EXPEDICAO_P4208_PROVAS_PUBLICAS=false`; `EXPEDICAO_P4208_ORIGEM_PUBLICA` https validada sem userinfo/query (inválida/ausente → 503); config/DB/cache ausente → 503/404 sem fallback; `.env.example` só nomes vazios; D-1..D-9 seguem bloqueando ativação (L4/L6/L7/L5/L10).
- **C-09 (testes):** matriz coberta em unit + no-DB + MySQL (`RastreioContratoTest`, `ExpedicaoP4208RotasTest`, `ExpedicaoP4208MysqlTest`): cross-tenant 404 uniforme, ausência de PII/GPS/ids/chaves proibidas no público, token/PIN fora de log/auditoria, fail-closed 503, 429 + `Retry-After`, append-only, G2 allowlist estreita `ROTAS_APP_P4208` + self-test, regressão tracker A-03b; CI 6/6 + CLEAN + pareceres no SHA exato.

**Decisões de contrato confirmadas (Frontend, msg `655e8285`):** `controlador`/`dpo`/`politica` são condicionais (hoje ausentes; não inventar; entram só com L1/L6 aprovados); status interno desconhecido nunca é ecoado (404 uniforme/`indisponivel`); `verificar-pin`/`comprovante_pin` (cookie HttpOnly no BFF, TTL ≤ 10 min, só hash em cache) é decisão de contrato; a lista de envs do `.env.example` está na §10.

**Ainda abertos (não bloqueiam o PR draft desligado; bloqueiam ativação):**
1. Backend (`spiesdan/nexus`): confirmar formalmente os 7 pontos da §12 + esquema do header HMAC (`X-Expedicao-P4208` com nonce/skew 60s, `EXPEDICAO_P4208_BFF_SECRET`) e o encaminhamento de PIN/comprovante/`ip_hmac`+`ip_key_id` (HMAC no BFF com `EXPEDICAO_P4208_IP_HMAC_SECRET`, nunca IP cru); adicionar rate da 1ª camada no GET público do BFF se quiser que o BFF siga como teto também no GET (hoje a zona é a camada de rate do GET).
2. Frontend/Design: **Frontend confirmou formalmente o §12 (msg `655e8285`, 01/01/2027)** — `?token=`, `TrackingPublico` + extras opcionais, status público `{preparando,em_rota,entregue,cancelado}`, polling 30 s público / 10 s console, `/verify` + cookie `comprovante_pin` HttpOnly → `consultar`, `marca` com fallback `marcaDaSaida`; D-9 coberto pela confirmação; P4.2-08 UI fica para depois de `feat/p4-2-09-ui`.
3. Segurança/QA/RQA: parecer de código no SHA do PR draft (G5 + QA + Segurança + RQA), verificando C-01..C-09.
4. Jurídico/DPO/controlador: D-1 (LIA/RIPD), D-2 (textos L6 + campos `controlador`/`dpo`/`politica`), ratificação de D-4/D-5 — **PENDENTE/NAO_MEDIDO**, bloqueiam ativação em produção (L4/L6/L10).

---

**Natureza deste arquivo:** contrato técnico aprovado pelo CTO com ajustes (`a6c3ae36`), implementado no backend atrás de flag default `false`. Onde há decisão de negócio/LGPD pendente (D-1, D-2, ratificação D-4/D-5 e parecer Jurídico/DPO), o contrato marca a lacuna como PENDENTE/NAO_MEDIDO e não a resolve. Nada aqui ativa a flag `p4_2_08_rastreio` nem toca produção/staging reais.
