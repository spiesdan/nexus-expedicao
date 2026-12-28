# SSO A-03b — exchange de asserção Nexus e tracker de cliente (zona v0.1.7)

**Data (UTC):** 28/12/2026 · **Repo:** `spiesdan/nexus-expedicao` (AGPL-3.0-or-later) · **Origem:** decisões TL/CTO do caminho mínimo 144/144 (a zona não tinha `POST /int/v1/expedicao/sso/exchange` nem leitura de tracker escopada a cliente). Sem dado real; sem tag/deploy neste PR draft.

## `POST /int/v1/expedicao/sso/exchange`

Rota interna (rede `internal`, fora do `/v1` público, sem CORS, só `POST`), chamada apenas pelo servidor do BFF Nexus (`lib/expedicao-bff/token-fleetbase.ts`).

- **Pedido:** `Content-Type: application/json`, corpo estrito `{"assertion":"<JWS compacto>"}` (≤ 16384 bytes; `assertion` 20..8192). Campo extra → 422; `text/plain` → 415; corpo grande → 413; JSON inválido → 400. Tenant/papel/escopo nunca vêm do corpo.
- **Resposta 200:** exatamente `{"token":"<Sanctum plainTextToken>","expires_in":1200}` (sem campos extras; o BFF valida com Zod `.strict()`), `Cache-Control: no-store`, `Pragma: no-cache`, `X-Content-Type-Options: nosniff`. TTL configurável em 900..1800 s (`EXPEDICAO_SSO_TOKEN_TTL`, default 1200).
- **Falhas:** 401 uniforme (mesmo corpo/headers, sem detalhe e sem ecoar a asserção) para asserção/claim/tenant/`jti` inválido/replay; 503 fail-closed para chaves ausentes/inválidas, TTL fora da faixa ou cache/rate-limit indisponível; 429 + `Retry-After` para excesso. Nunca loga asserção/token/segredo; logger só com metadados (`org_id`, `company_uuid`, `sub`, `role`, `jti`, `kid`).

### Validação da asserção (espelha `lib/expedicao-bff/sso.ts`)

- JWS compacto de 3 partes base64url; header estrito `{alg, kid, typ?: "JWT"}`. Allowlist **só** `EdDSA` (Ed25519) e `ES256` (P-256/SHA-256, assinatura raw `r||s` convertida para DER). `alg: none`, HMAC e `kid` desconhecido → 401 antes de verificar.
- Chave pública por `kid` em `EXPEDICAO_SSO_JWT_PUBLIC_KEYS`: JSON fechado `{ "<kid>": { "alg": "EdDSA"|"ES256", "public_key_pem": "-----BEGIN PUBLIC KEY-----..." } }`. `EXPEDICAO_SSO_JWT_KID` (default `v1`) é o `kid` ativo (prontidão/rotação) e precisa estar no mapa; o mapa é a única fonte de confiança. Sem chave válida → 503.
- Claims estritos (sem extras): `iss="nexus"`, `aud="expedicao"`, `sub`/`company_uuid`/`org_id`/`jti` UUID, `role ∈ {viewer, agent, manager}`, `scope` fechado e exatamente igual ao mapa do papel (`viewer: read`; `agent: read+write+dispatch`; `manager: read+write+dispatch+manage`), `iat`/`nbf`/`exp` inteiros. `exp - iat <= 60`, `exp > agora` sem carência, `nbf/iat <= agora + 30`, `nbf <= iat + 30`.

### Anti-replay, rate limit e cache

- `jti` one-time atômico via `Cache::add` (no Redis/Valkey é `SET NX`), consumido antes de emitir token; segundo uso (inclusive concorrente) → 401.
- Rate limit com `RateLimiter` antes do banco: balde pré por IP, baldes de inválido por IP/global e balde do chamador válido por `org_id:sub`.
- Cache precisa ser compartilhado (`redis`, `memcached`, `database`, `dynamodb`; `array` só em teste). `null`/`file` → 503 fail-closed, sem fallback em memória do processo.

### Identidade Nexus → Fleetbase

- `sub` = `users.uuid` na zona; exige usuário ativo (`status=active`, não deletado), `users.company_uuid = company_uuid` do claim, membership `company_users` ativa e company `status=active` (não suspensa). Fixtures A/B/SUSPENSA usam os mesmos UUIDs de usuário do Nexus; removido (`…a4`, suspended) e SUSPENSA falham.
- `role`/`scope` vêm da asserção assinada (Nexus é o IdP). A zona valida a coerência interna papel↔escopo. Não existe tabela org→company na zona: `org_id` é validado como UUID e viaja nas habilidades do token, sem conferência contra mapa local (ponto sinalizado para ack de Segurança/CTO; se exigido, entra em migration/config seguintes).
- Token emitido = Sanctum `PersonalAccessToken` do usuário Fleetbase, TTL 1200 s, apenas SHA-256 no banco; habilidades fechadas `nexus-sso`, `nexus-org:<org>`, `nexus-company:<company>`, `nexus-role:<role>`, `nexus-scope:<scope>` (uma por escopo) e `nexus-jti:<jti>`.
- **Sem papel persistido (SEG-ZONA-01):** o exchange NÃO cria nem atribui `Administrator`/papel em `company_users`/`model_has_roles`; o usuário mantém exatamente o papel que já tinha (viewer/agent continuam não-Administrator). O alcance do PAT `nexus-sso` é o middleware próprio + allowlist; o gate upstream `GatePersonalAccessToken` é substituído nos grupos `fleetbase.api`/`fleetbase.api-or-platform` por `ExpedicaoGatePersonalAccessToken`, que só dispensa o gate para o PAT já validado pelo `RestrictNexusSsoToken` (atributo `expedicao.sso.validada`); todo outro PAT pessoa continua delegado ao gate upstream sem mudança.
- O middleware global `RestrictNexusSsoToken` age só em PAT com ability `nexus-sso`: confere tokenable `User` staff ativo, company/membership ativos, company atual igual à do token e aplica **allowlist explícita e ancorada de método+rota por escopo** (`EscopoTokenSso::REGRAS`, SEG-ZONA-02): somente `GET /v1/orders`, `GET /v1/orders/{id}` (`read`), `POST /v1/orders`, `PUT|PATCH /v1/orders/{id}` (`write`), `DELETE /v1/orders/{id}` e `POST /v1/orders/{id}/publish` (`manage`) e `POST /v1/orders/{id}/dispatch` (`dispatch`) — exatamente o que o BFF de console chama. Default-deny: todo o resto do `/v1` público (drivers, contacts, customers, vehicles, places, issues, fuel-reports, devices, sensors, chat-channels, work-orders, `start/complete/decline`, tracker, reports/proofs/positions/documents, etc.), `/int/**`, health, source/legal, oauth e socket → 403 `no-store`. O caminho é normalizado antes da decisão; `..`, `//`, `%`, barra invertida e controle negam.
- **SEG-ZONA-04 (QA):** exchange/tracker ficam fora do catálogo selado 144 por decisão CTO (isenção estreita `ROTAS_APP_V017` no gate rota→caso); mapear as duas rotas em revisão futura do catálogo QA.
- **SEG-ZONA-05 (risco residual declarado):** o token SSO vale até o TTL (900–1800 s) mesmo após logout/rebaixamento no Nexus; não há revogação por `jti` a cada requisição. Mitigação: TTL curto, vínculo user/company/membership revalidado em toda requisição (suspensão/remoção no Fleetbase corta na hora) e allowlist mínima de rotas. Risco residual aceito para a tag, registrado no relatório do selo.

## `GET /v1/expedicao/orders/{id}/tracker`

- Só `GET`; fora do grupo `fleetbase.api` (que recusaria PAT de cliente); guarda própria fail-closed. Usada pelo BFF `GET /api/v1/expedicao/orders/:id/tracker` quando `/v1/orders/:id` responde 403 ao PAT de cliente.
- Autenticação: somente `Authorization: Bearer <PAT Sanctum>` que resolva um `Contact` customer ativo. Para PAT de `User` type `customer`/`contact`, o Contact resolvido (por `name` = UUID do Contact, convenção `CustomerController`, ou por `user_uuid` quando o nome não é UUID) **sempre precisa ter `user_uuid = tokenable.uuid`** e pertencer à company do tokenable (SEG-ZONA-03), então um `name` adulterado não lê pedido de outro cliente da mesma company. API key `flb_*`, credencial de org, sessão/cookie, query token, PAT de staff/driver, token `nexus-sso` no tracker → 401/403 uniforme.
- Autorização em objeto: `Order` com `company_uuid` do contact e `customer_uuid = contact.uuid` (aceita `uuid`/`public_id`/`internal_id`); outro cliente, outra company ou inexistente → **404 uniforme**, zero escrita; tenant de header/query/body nunca é aceito.
- Resposta allowlist `{numero, status, atualizado_em, eventos: []}` (sem GPS cru, PII, payload/meta/notas, ids internos/company, storage ou marca Fleetbase); `Cache-Control: no-store`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`.
- Rate limit por hash do token (`240`), IP (`600`) e global (`2000`) por 60 s (429 + `Retry-After`; valores QA para suportar os probes de uniformidade com 112+ requisições), cache compartilhado fail-closed.
- **SEG-ZONA-06 (proxy/IP):** `config/trustedproxy.php` confia só em faixas privadas/loopback (nunca `*`); no compose o `application` só é alcançado pela rede interna/Caddy, que reescreve `X-Forwarded-For` (o Caddy de staging não preserva XFF de cliente). O balde global do tracker inclui tokens inválidos (DoS leve por volume) — monitorar no staging; o limite por token/IP continua por hash público.

## Seed sintético (`expedicao:seed-g2`)

- **OrderConfig transport default A/B** via `OrderConfigTemplates::create('transport', $company)` (`namespace=system:order-config:transport`, idempotente). Sem ele `POST /v1/orders` devolve 400 e `ADV-API-18` quebra.
- **Usuários driver/customer** (uuid determinístico) e vínculos `drivers.user_uuid`/`contacts.user_uuid`, para PATs driver/customer autenticarem como `User` (o cliente recebe 403 no `/v1/orders/:id` upstream e o BFF cai no tracker; driver segue regras FleetOps).
- **Credenciais não-BFF** lidas de env do processo ou `--credenciais-arquivo=<json>` (nunca logadas; manifesto só contagens/booleanos/refs): `G2_API_KEY_A/B/SUSPENSA` → `api_credentials`; `G2_DRIVER_TOKEN_A1/A2/B1/SUSPENSA` e `G2_CUSTOMER_TOKEN_A1/B1` e `G2_PERSONAL_TOKEN_A_MANAGER/B_MANAGER/SUSPENSA` → `personal_access_tokens` (tokenável User; `name` = driver/contact UUID ou `nexus-g2-personal-*`; `expires_at` 30 dias preservado em reexecução; formato `id|segredo` ou texto puro, só SHA-256 no banco); `G2_EXPIRED_TOKEN` e `G2_REVOKED_TOKEN` → PAT da company A com `expires_at` fixo no passado (401 uniforme). `--exigir-credenciais` falha rc=2 se faltar ref. Dono/owner das companies é definido a partir dos usuários de console (necessário para `AuthenticateOnceWithBasicAuth`).
- `scripts/staging/g2-seed.sh` aceita `G2_SEED_CREDENCIAIS_ARQUIVO=<arquivo local 600>`: copia via stdin para `/tmp/g2-credenciais-sinteticas.json` no container (umask 077), roda o seed com `--credenciais-arquivo` e `--exigir-credenciais`, e remove o arquivo no fim. Sem a variável, o seed roda como antes (só fixtures).
- `fixtures v1.7` (`dc9d168e…`) e catálogo v1.16 continuam no PR `#4` (branch próprio); o seed lê a versão/sha dinamicamente e o manifesto emitirá `fixtures_versao=1.7` quando o PR `#4` estiver na base da tag.

## Limites não medidos no CI da zona

O job `php` roda sem MySQL/Redis: os testes cobrem verificação JWT (EdDSA/ES256/claims/tempo/alg/kid), decisão de escopo/allowlist (positivos e negativos), ausência de persistência de papel no emissor e troca do gate nos grupos da API, controller com emissor/contrato fake (200/401/404/503/429/body/headers), allowlist da resposta do tracker e registro das rotas. Emissão real (Sanctum/DB), anti-replay concorrente no Redis real, seed das credenciais/OrderConfig e o tracker com banco são medidos no staging/G2 (b6) e devem constar no relatório do selo (SEG-ZONA-07).
