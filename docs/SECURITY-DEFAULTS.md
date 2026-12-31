# Defaults de segurança da Zona AGPL

Inventário do que a zona faz por padrão (P1) e do que ainda depende de G2.
Config efetiva = `compose/staging/docker-compose.yml` + `api/config/*.php` +
`api/config/expedicao.php`. Testes correspondentes ficam em `api/tests/`.

## Superfície e ingress

| Controle | Default na zona | Onde |
|---|---|---|
| Ingress público | só `127.0.0.1:${INGRESS_PORT:-8088}:8080`; só `/source*`, `/licenses`, `/legal/*`; resto 404 | `compose/staging/docker-compose.yml`, `compose/staging/Caddyfile` |
| API base (`/v1`, `/int/v1`), console (P3.0, imagem interna), `/health`, OAuth | sem porta pública; ficam na rede `internal` (console sem porta publicada) | compose |
| Redes | `internal: true` para app/fila/scheduler/socket/DB/Valkey (cache); `edge` só para publicar o loopback do ingress | compose, `docs/EGRESS-ALLOWLIST.md` |
| Debug/Sentry/Telescope | `APP_DEBUG=false`, `SENTRY_LARAVEL_DSN=""`, `TELESCOPE_ENABLED=false` | compose |
| Sessão/cookies | `SESSION_SECURE_COOKIE=true`, `SESSION_HTTP_ONLY=true`, `SESSION_SAME_SITE=lax` | compose |

## Identidade, OAuth e onboard (C-01/C-02/C-03/C-06)

- OAuth/registro/social/IdP **desligados** por default: `OAUTH_ENABLED=false`,
  `OAUTH_ALLOW_REGISTRATION=false`, `OAUTH_SERVER_ENABLED=false`,
  `OAUTH_SERVER_REGISTRATION_ENABLED=false`, `OAUTH_{GOOGLE,MICROSOFT,GITHUB,APPLE}_ENABLED=false`
  (`api/config/oauth.php`, `api/config/oauth-server.php`, compose).
- Console Ember (P3.0) é construído em imagem interna separada, sem porta
  pública e sem login/signup/onboarding/join/social próprios; `router.js` não
  expõe `install`/`onboard`/`invite`/`oauth`/`oauth-callback`, o login não
  carrega provedores sociais nem onboarding e o runtime engines/registry não
  busca manifesto hospedado. Ele só será exposto same-origin atrás do BFF/SSO
  Nexus em P3.1, após parecer de Segurança (`gates/desenho-p3-1-sso-bff-console-20261230.md`
  e ajustes obrigatórios do parecer). Registry de extensões, installer worker e
  `REGISTRY_SERVICE_URL` seguem removidos/desligados (`MODIFICATIONS.md`).
- Console/P3.0: scripts/CSS do boot externalizados como assets same-origin com hash
  (`assets/nexus-boot-*-<hash>.{js,css}`), sem `<script>/<style>` inline;
  `ember-simple-auth` em store efêmero e boot sem sessão/opções em localStorage nem
  `Authorization: Bearer`; `boot-requests` só chama o contexto same-origin do BFF;
  Links legais/AGPL no HTML inicial (`/source`, `/licenses`, `/legal/privacy|terms`);
  engines fora do escopo (ai/customer-portal/dev/pallet/registry-bridge/storefront)
  removidos do package/lock/build; `console/licenses-inventory.json` + SBOM CycloneDX
  no job `console`; `docker/console/nginx.conf` serve `/fleetbase/licenses/` e `/licenses`;
  `console/config/environment.js` sem `flb-assets`/OSRM público,
  `DISABLE_FLEETBASE_ATTRIBUTION=true`, marca visível trocada por
  "Expedição"/placeholder; o `dist` passa por `console/scripts/sanitize-dist-hosts.mjs`
  para remover origens `flb-assets`/S3, API/registry Fleetbase e OSRM público
  herdadas dos pacotes Ember/engines; `docker/console/nginx.conf` aplica CSP restritiva
  (`default-src 'self'`, `frame-ancestors 'none'`, `base-uri 'none'`,
  `script-src 'self'`, sem `unsafe-eval`), `nosniff`, `X-Frame-Options DENY`,
  `Referrer-Policy no-referrer`, `Permissions-Policy`, COOP/CORP e
  `server_tokens off`. Sem token/segredo no bundle; `LICENSE`/`NOTICE`/
  `THIRD_PARTY_NOTICES.md` entram em `/fleetbase/licenses/` na imagem.
- Onboarding/join/request-code bloqueados **fail-closed no app** (C-06):
  `EXPEDICAO_ONBOARDING_ENABLED=false` (default) + middleware global
  `App\Http\Middleware\BlockDisabledOnboarding` responde **404** sem chegar ao
  controller para `/int/v1/onboard/*`, `/v1/onboard/*` (driver, join,
  request-code, driver-onboard-settings), `/v1/customers/request-code`,
  `/int/v1/auth/sign-up` e `/int/v1/auth/join-organization`, mesmo chamando
  direto a API interna; o ingress já responde 404 para o resto. Teste:
  `tests/Feature/OnboardingDisabledTest.php`.
- `SMS_AUTH_BYPASS_CODE` ausente; sem platform token no repositório.

## Serviços externos e egress (C-09)

- `UPDATE_CHECK_ENABLED=false`, `ROUTING_AUTO_REGISTER=false`,
  `FILE_RESOLVER_ALLOW_REMOTE_URLS=false`, `ROUTING_API_HOST=http://valhalla:8002`
  (interno), `REGISTRY_SERVICE_URL=""` (compose, `api/config/fleetbase.php`).
- **Allowlist de egress no cliente HTTP** (default-deny):
  `App\Support\EgressAllowlist` + middleware global registrado em
  `AppServiceProvider::configureEgressAllowlist()`; defaults só com nomes
  internos e loopback; sufixos `fleetbase.io`/`fleetbase.com` sempre negados;
  ajuste por `EGRESS_ALLOWLIST` (lista separada por vírgula) e
  `EGRESS_ALLOWLIST_ENABLED`. Testes: `tests/Unit/Support/EgressAllowlistTest.php`.
- Webhooks com `verify_ssl=true` e job próprio (`api/config/webhook-server.php` → `App\Webhook\ExpedicaoCallWebhookJob`): `allow_redirects=false` e allowlist C-09 aplicada no handler Guzzle do job (host/IP/DNS resolvido, sem seguir 3xx, sem entregar a host fora da allowlist). Testes: `api/tests/Unit/Webhook/ExpedicaoCallWebhookJobTest.php`.
- Firewall do ingress (`edge`) no host (Linux e Docker Desktop/macOS):
  `scripts/egress-lockdown.sh apply` (sub-rede fixa `172.31.238.0/24`; só
  `ESTABLISHED,RELATED` e tráfego para `172.31.237.0/24`; resto `DROP`)
  - cache/fila em Valkey 8.1 (BSD-3-Clause), sem Redis 7.4 (RSALv2/SSPLv1)
  - `go-crond` (GPL-2.0) e `pnpm` removidos do build; agendador próprio
    `docker/scripts/run-scheduler.sh`
  (ver `docs/EGRESS-ALLOWLIST.md`; Docker Desktop não aplica `DOCKER-INPUT`).

## CORS (C-10 / F-Z6c)

- `api/config/cors.php` só aceita as origens explícitas de
  `EXPEDICAO_BFF_ORIGINS` (lista separada por vírgula, sem `*`); vazio = nenhuma
  origem cross-origin e `supports_credentials=false`. `localhost:4200`,
  `CONSOLE_HOST` e `FRONTEND_HOSTS` foram removidos; métodos/headers são
  allowlist explícita. Teste: `tests/Unit/CorsConfigTest.php`.

## Identidade legal L1 (F-Z5)

- `App\Support\LegalIdentity` + `config/expedicao.php`: instância real
  (`EXPEDICAO_SYNTHETIC_STAGING=false`, default) sem
  `LEGAL_CONTROLLER_NAME`, `LEGAL_DPO_CONTACT`, `LEGAL_PRIVACY_URL` e
  `LEGAL_TERMS_URL` reais (sem marcadores de placeholder, URLs absolutas)
  **falha no boot** (`AppServiceProvider::assertLegalIdentityForBoot`) e
  responde **503** em `/health`, `/source*`, `/licenses` e `/legal/*` sem servir
  placeholder. Placeholders só com `EXPEDICAO_SYNTHETIC_STAGING=true` (ligado
  apenas no `compose/staging`). Em modo real, `/legal/privacy` e `/legal/terms`
  redirecionam para as URLs reais configuradas.
- Testes: `tests/Unit/Support/LegalIdentityTest.php`,
  `tests/Feature/LegalFailClosedTest.php`.

## Gate fail-closed de publicação/despacho/transição (C-08 / F-Z6a)

- Middleware global `App\Http\Middleware\EnforcePublicationGate` verifica o
  header `X-Expedicao-Gate` (HMAC-SHA256 com `EXPEDICAO_GATE_SECRET` >= 32
  chars, vínculo a método/caminho/corpo/timestamp <= 300 s/decisão).
  Sem segredo válido = 503; sem comprovante/assinatura inválida/expirada =
  403; `decision=deny` = 422 estruturado; só `approve` assinado chega ao
  controller. Rotas protegidas default: `v1/fleet-ops/manifests/*`,
  `v1/orders/*/dispatch`, `int/v1/orders/*/dispatch` (ajuste por
  `EXPEDICAO_GATE_PROTECTED_ROUTES`). Desenho e formato em `docs/GATE-C08.md`;
  testes em `tests/Feature/GateFailClosedTest.php`.

## Storage e uploads (C-04 / F-Z6b)

- Disco default `local` privado (`storage/app`), disco `public` e link
  simbólico público removidos; `s3` com `visibility=private`
  (`api/config/filesystems.php`). Não há rota de upload pública na zona em P1.
- `App\Support\UploadPolicy`: allowlist de disco (`local`, `s3`; `public`
  recusado), allowlist de MIME (JPEG/PNG/WebP/PDF) coerente com a extensão
  (SVG/HTML/JS/PHP/binário/octet-stream e extensão trocada recusados), limite
  8 MiB (`EXPEDICAO_UPLOAD_MAX_BYTES`), limite de pixels, reencode de imagens
  via GD para remover EXIF/GPS (sem GD = fail-closed) e cabeçalhos de download
  `attachment`/`nosniff`/`private, no-store`.
- Expurgo: comando `php artisan expedicao:purge-uploads` agendado diariamente
  em `App\Console\Kernel` (`uploads.retention_days`, default 30).
- Testes: `tests/Unit/Support/UploadPolicyTest.php` (fixture
  `tests/Fixtures/exif-gps.jpg`).

## Limites desta entrega (G2 pendente)

- O gate C-08 garante o ponto de aplicação fail-closed na zona; as regras de
  negócio do gate (Google check pendente/divergente, separação, limite 200,
  equipe, papel, CAS 409) e o teste positivo de publicação pertencem ao
  serviço de gate/BFF e à rodada G2.
- C-04 cobre a política da zona e a biblioteca de upload; os endpoints de
  upload/provas do domínio Fleetbase e o bucket privado `expedicao-provas`
  ficam no BFF/Nexus (G2).
- C-05 (TLS/redirect/rebinding), C-10 (2FA/admin allowlist/impersonation) e
  C-11 (credencial por org) não são implementados neste repositório; ver
  critérios em `docs/SELF-HOST.md` e no parecer de Segurança.

## SSO A-03b e tracker de cliente (v0.1.7, draft)

- `POST /int/v1/expedicao/sso/exchange` (rota interna, só BFF): asserção JWT curta Nexus validada por chaves públicas `EXPEDICAO_SSO_JWT_PUBLIC_KEYS` (EdDSA/ES256, `kid` fechado, claims/papel/escopo estritos, `exp<=60s`), `jti` one-time em cache compartilhado, rate limit e token sanctum curto (15–30 min) preso a org/company/usuário/papel/escopo; sem chave/cache → 503 fail-closed; sem logar token/segredo. Nenhum papel é persistido no Fleetbase: `RestrictNexusSsoToken` valida identidade/company/membership e allowlist explícita método+rota (só `/v1/orders*` que o BFF chama; default-deny para o resto, inclusive `/int/**`/health/source/legal/oauth/socket/tracker) e `ExpedicaoGatePersonalAccessToken` só dispensa o gate upstream para o PAT já validado. Risco residual declarado (SEG-ZONA-05): token vale até o TTL (900–1800 s) após logout/rebaixamento no Nexus; vínculo revalidado a cada request. `TRUSTED_PROXIES` padrão só faixas privadas/loopback (nunca `*`, SEG-ZONA-06). Ver `docs/EXPEDICAO-SSO-EXCHANGE.md`.
- `GET /v1/expedicao/orders/{id}/tracker`: só PAT Sanctum de cliente, com `contact.user_uuid = tokenable.uuid` obrigatório no caso de User customer/contact (SEG-ZONA-03); 200 sanitizado com `numero`; outro/inexistente → 404 uniforme; inválido → 401; `no-store`/`nosniff`/`no-referrer`; rate limit por token(`240`)/IP(`600`)/global(`2000`) por 60 s (inclui inválidos no global — monitorar).
- Seed `expedicao:seed-g2`: OrderConfig transport A/B, usuários driver/customer e credenciais não-BFF (env ou `--credenciais-arquivo`, só hashes no banco, manifesto sem valores).

