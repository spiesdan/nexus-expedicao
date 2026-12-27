# Gate fail-closed C-08 — publicação, despacho e transição

## Problema

As rotas de publicação/despacho/transição da API base (FleetOps) aceitam
credencial de tenant. Sem um gate no servidor, uma chamada direta à API base
(com API key do tenant, sem passar pelo BFF/UI nem satisfazer as regras de
negócio) publicaria uma carga. O C-08 exige que a zona recuse essa chamada
**antes do controller**, mantendo o estado do manifest inalterado.

## Desenho na zona (este repositório)

1. **Middleware global** `App\Http\Middleware\EnforcePublicationGate`
   registrado em `api/app/Http/Kernel.php`. Ele só age em métodos de escrita
   (`POST`, `PUT`, `PATCH`, `DELETE`) cujo caminho (`ltrim(path,'/')`) casa com
   `expedicao.gate.protected_routes` (`Str::is`, `*` cobre segmentos).
2. **Rotas protegidas por padrão** (derivadas de `fleetbase/fleetops` no commit
   fixado `2a3f4214c397ed9978c8714888b3044866ced628`, `server/src/routes.php`):
   - `v1/fleet-ops/manifests/*` — cobre `publish` (publishMany), `{id}/publish`,
     `{id}/orders`, `{id}/cancel`, `{id}` (destroy), `{id}/sequence`,
     `{id}/optimize`, `{id}/stops*` e `{id}/stops/{stop}/lock`;
   - `v1/orders/*/dispatch` e `int/v1/orders/*/dispatch`.
   Leituras (`GET`/`HEAD`/`OPTIONS`) e demais escritas (ex.: criar pedido)
   passam sem gate. Ops podem sobrescrever a lista com
   `EXPEDICAO_GATE_PROTECTED_ROUTES` (padrões separados por vírgula).
3. **Comprovante assinado** `X-Expedicao-Gate`, emitido pelo serviço de gate
   (BFF/extensão) depois de avaliar as regras de negócio:
   `t=<unix>,v1=<hex64>,decision=<approve|deny>,ref=<id>[,reason=<código>]`.
   - `v1 = HMAC-SHA256(segredo, canônico)` em hex, com
     `canônico = MÉTODO\n/caminho\nsha256(corpo_bruto)\ntimestamp\ndecision\nref\nreason`.
   - Segredo: `EXPEDICAO_GATE_SECRET` (>=32 chars); rotação aceita
     `EXPEDICAO_GATE_SECRET_PREVIOUS` (>=32 chars) na janela de transição.
   - Janela de timestamp: ±300 s (`EXPEDICAO_GATE_MAX_SKEW_SECONDS`).
   - `ref` e `reason`: `[A-Za-z0-9][A-Za-z0-9._:-]{0,127}` (sem PII).
   - Assinatura em tempo constante (`hash_equals`).
4. **Respostas fail-closed** (JSON, `Cache-Control: no-store`,
   `X-Content-Type-Options: nosniff`):
   - segredo não configurado/curto → **503** `{error:"gate_unavailable", code:"GATE_NOT_CONFIGURED"}`;
   - sem header → **403** `GATE_REQUIRED`; header/assinatura/timestamp/decision
     inválidos → **403** (`GATE_MALFORMED`, `GATE_INVALID_SIGNATURE`,
     `GATE_EXPIRED`, `GATE_INVALID_DECISION`);
   - `decision=deny` assinado → **422** `{error:"gate_blocked", code:"GATE_DENIED", decision:"deny", ref, reason}`;
   - somente `decision=approve` com assinatura válida chama o controller.
5. **API key do tenant não burla**: o segredo HMAC só existe no serviço de
   gate/BFF; uma credencial de tenant, mesmo válida na API base, chega ao
   middleware sem `X-Expedicao-Gate` válido e recebe 403. O body é vinculado
   pelo hash, então trocar o corpo invalida a assinatura.

## Exemplo de emissão (lado BFF/gate)

```php
$ts = time();
$ref = 'gate-'.$eventId;
$reason = '';
$canonical = "POST\n/v1/fleet-ops/manifests/abc/publish\n".hash('sha256', $body)."\n{$ts}\napprove\n{$ref}\n{$reason}";
$sig = hash_hmac('sha256', $canonical, $gateSecret);
$header = "t={$ts},v1={$sig},decision=approve,ref={$ref}";
// envie POST com corpo bruto $body e header X-Expedicao-Gate: $header
```

Para negar (ex.: pendência de Google check), assine `decision=deny` com
`reason=<código>`; a zona responde 422 estruturado e não publica.

## Testes (autoteste no CI)

`api/tests/Feature/GateFailClosedTest.php` cobre: chamada direta com Bearer de
tenant sem gate → 403 e handler não executa; dispatch → 403; segredo ausente/
curto → 503; approve válido → 200; rotação com `_PREVIOUS` → 200; corpo
adulterado → 403; segredo errado → 403; timestamp ±301 s → 403; header
malformado → 403; `deny` assinado → 422 com `reason`/`ref` e sem publicar;
GET e escrita não protegida passam; padrões default cobrem manifests e
dispatch.

## O que ainda é G2 (fora deste repositório)

- As **regras de negócio** do gate (Google check pendente/divergente/erro,
  separação de carga, limite 200, equipe, papel, versão/CAS 409) e o serviço
  que emite o comprovante ficam no BFF/extensão assinada; a zona apenas exige
  e verifica o comprovante.
- O **teste positivo de publicação** (resolver a pendência e publicar) e o
  teste de indisponibilidade/timeout do complemento (estado do manifest
  inalterado no banco) pertencem à rodada G2 com banco real e seed sintético.
- Rotas protegidas além das padrões devem ser adicionadas em
  `EXPEDICAO_GATE_PROTECTED_ROUTES` (ou no default de `config/expedicao.php`)
  quando o domínio G2 as definir; o CI pode exigir inventário rota→teste.
