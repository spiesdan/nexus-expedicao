# Rotas G2 públicas `/v1` da zona AGPL (144/144)

**Data (UTC):** 27/12/2026 · **Repo:** `spiesdan/nexus-expedicao` (AGPL-3.0-or-later) · **Decisão:** dono/TL `decisao-dono-g2-144-20261227.md` (G2 exige 144/144 medidos; P4 OFF como módulo de produto; rotas cobradas precisam existir e responder).

## Por que na camada de aplicação

`packages/core-api` e `packages/fleetops` são submódulos upstream fixados por commit em `api/composer.lock`; a imagem instala os pacotes do lock e não recebe edições dos submódulos. As rotas que faltavam no `/v1` público foram adicionadas em `api/routes/expedicao-g2.php` (carregado por `App\Providers\RouteServiceProvider`) e controllers em `api/app/Http/Controllers/Expedicao/G2/`. Nenhum submódulo ou lockfile foi alterado.

## 10 rotas de zona do contrato

Todas exigem API key da organização (`fleetbase.api`); token pessoal responde **403**; toda resolução é escopada a `session('company')` e recurso de outra company responde **404 uniforme**.

| Rota | Comportamento |
|---|---|
| `PATCH /v1/orders/{id}` | Alias PATCH do update público (`UpdateOrderRequest` + efeitos do `OrderController`); aceita uuid/public_id/internal_id da company. |
| `POST /v1/orders/bulk` | Corpo `{"action":"cancel"\|"dispatch","ids":["<id>"],"reason":"opcional"}`. Se qualquer id não for da company, 404 uniforme antes de qualquer escrita; execução em transação (atômica). `dispatch` exige status `created`. |
| `POST /v1/orders/import` | Corpo `{"orders":[{"internal_id":"...","notes":"opcional","type":"opcional"}]}` (1..100). `company_uuid`/`company` do corpo são ignorados; grava sempre na company da API key, em transação. |
| `POST /v1/orders/export` | Corpo/query `{"format":"csv\|xlsx\|xls","selections":["<id>"]}` (até 500 seleções). `OrderExport` parte de `company_uuid = session('company')`; seleção de outra company é descartada e filtros de company do request são ignorados; se todas as seleções informadas forem de outra company (nenhuma resolvida na company), responde 422 sem exportar nada. Resposta é o arquivo. |
| `POST /v1/orders/{id}/for-assign` | Corpo `{"driver":"<id>"\|"driver_id":"<id>","vehicle":"<id>"\|"vehicle_id":"<id>"}` (ao menos um). Driver/vehicle de outra company (ou pedido de outra company) => 404 uniforme sem escrita; caso válido grava `driver_assigned_uuid`/`vehicle_assigned_uuid` na company. |
| `POST /v1/orders/{id}/clone` | Origem de outra company => 404 uniforme sem cópia; caso válido cria novo pedido `status=created` na mesma company (copia `order_config_uuid`, `type`, `payload_uuid`, `notes`). |
| `POST /v1/oauth/token` | Fail-closed: **404** uniforme, `Cache-Control: no-store`, sem `access_token`/`refresh_token`/`token_type`/`id_token` e sem tocar banco. |
| `ALL /api-or-platform/*` | Fail-closed: qualquer método/subcaminho responde **404** uniforme, `Cache-Control: no-store`, sem token de plataforma e sem alcançar rota interna. |
| `GET /v1/reports/{id}` | Busca `Report` (uuid/public_id) na company; se não houver, metadados de export (`File` type=export, `subject_uuid=id`) da company; senão **404** uniforme. |
| `POST /v1/reports/export` | Corpo `{"query_config":{...},"format":"csv\|xlsx\|excel\|json\|pdf\|xml","options":{...}}` ou `{"report_id":"<id>"}`. Recusa **422** qualquer `joins` manual antes do validador/conversor (SEG-PR3-01: o `ReportQueryConverter` upstream só escopa company_uuid em joins quando o schema declara a coluna, e o `FleetOpsReportSchema` atual não declara; joins ficam bloqueados até o upstream escopar). Recusa **422** se `query_config` citar outra company (`QueryConfigGuard`: chave direta, condição na forma real `field.name` + `value`, grupos aninhados, `in` em lista/string e expressões de `computed_columns`). Depois valida com `ReportQueryValidator` e executa `ReportQueryConverter::export()` (escopo de company na raiz). |

## 3 rotas `requisitoRota` novas

| Rota | Comportamento |
|---|---|
| `GET /v1/proofs/{id}` | `Proof` da company por uuid/public_id; retorna `id`, `order_id`, `subject_type`, `remarks`, `url`, timestamps; senão 404 uniforme. |
| `GET /v1/positions/{id}` | `Position` da company por uuid (modelo não tem public_id); retorna `id`, `order_id`, latitude/longitude/speed/heading/bearing/altitude, timestamps; senão 404 uniforme. |
| `GET /v1/documents/{id}` | `File` da company por uuid/public_id ou documento (`type=document`) vinculado a `subject_uuid=id`; retorna metadados sem path/bucket; senão 404 uniforme. |

As 3 chaves existentes `GET /v1/manifests/{id}`, `GET /v1/vehicles/{id}` e `GET /v1/issues/{id}` já têm handler nos pacotes fixados (submódulo `fleetops`); o gate reconhece a evidência literal delas e o catálogo v1.16 as lista como implementadas, sem alteração de código.

## Gate CI e catálogo

`qa/expedicao-p1-g2/catalogo/` foi sincronizado com o snapshot oficial **v1.16** do QA (casos 144/144 em escopo, 67 entradas/70 chaves planejadas, fixtures v1.6 inalteradas, `ERRATA-v1.16.md` e `PROVENIENCIA.json` conferidos por hash).

`scripts/ci/g2-rota-caso.mjs` reconhece a evidência literal das 10 rotas do app em `api/routes/expedicao-g2.php` (com normalização `{id}` -> `:id`), das 3 `requisitoRota` novas (`proofs`, `positions`, `documents`) e das 3 existentes (`manifests`, `vehicles`, `issues`) nos submódulos fixados, e valida `--self-test`. A allowlist transitória foi removida: qualquer rota nova do app fora do catálogo/mapa v1.16 reprova. No head do PR o manifesto real tem 29 entradas/30 chaves (26 rotas de zona + socket + job + scheduler) e 0 rotas de zona do contrato sem evidência; as 38 entradas restantes do planejado (BFF P2+, Backend 2) seguem fora do head da zona.

## Limites

- Sem banco em CI (`php` job só instala dependências e roda phpunit): os testes de `ExpedicaoG2RotasTest` cobrem registro/middleware, 401 sem credencial, fail-closed de OAuth/api-or-platform, a lógica pura de `QueryConfigGuard` (forma real de condição, grupos aninhados, expressões e joins) e a recusa 422 de `reports/export` com payload forjado de join e com condição de outra company via controller (sem banco); o comportamento com banco/tenant é medido na rodada de staging/G2 no head exato.
- **SEG-PR3-01 (upstream, follow-up obrigatório antes de reabrir joins):** declarar `company_uuid` nas tabelas do `FleetOpsReportSchema`, validar que `localKey`/`foreignKey` coincidem com a relação e escopar auto-joins; só então avaliar reabrir `joins` em `reports/export`.
- Sem mudança de schema/migration; sem dado real; produção/v0.1.4/v0.1.3 intocadas.
