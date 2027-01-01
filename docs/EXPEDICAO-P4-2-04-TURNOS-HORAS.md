# P4.2-04 — Turnos / Horas (zona) — contrato `p4204-v1`

Módulo Turnos/Horas na zona (`spiesdan/nexus-expedicao`): 24 rotas de console
`/v1/expedicao/turnos/**` (grupo `fleetbase.api`), atrás da flag
`p4_2_04_turnos` (default `false`, P4.2-09). Contrato normativo em
`spiesdan/nexus` `docs/expedicao/contrato-p4-2-04-turnos-horas.md` (head
`62ec0d76`), C-01..C-14 da Segurança e A–K/L da QA.

## Arquivos
- `api/config/expedicao_p4204.php`: segredos/limits/rate; `EXPEDICAO_P4204_*`.
- `api/routes/expedicao-p4204.php`: 24 rotas; allowlist `ROTAS_APP_P4204` (24)
  em `scripts/ci/g2-rota-caso.mjs` + self-test.
- `api/app/Http/Controllers/Expedicao/P4204/TurnosController.php`: pipeline
  PAT 403 `credencial_nao_permitida` → company da sessão → flag (false 404
  constante `modulo_desativado`, sem consultar tabelas do módulo; erro 503) →
  HMAC+ator (`X-Expedicao-P4204` / `X-Expedicao-P4204-Ator usuario:<uuid>`
  minúsculo, canonical `METODO\n<target cru>\n<sha256(corpo)>\n<t>\n<n>\n<ator>`,
  nonce 16 B base64url `SET NX EX 180`, `_PREVIOUS` só verificação) → rate
  (HMAC-SHA256 com segredo derivado por domínio; 240/600 leitura, 60/120
  escrita por chave/org) → `Idempotency-Key` (mutação; único
  `(company_uuid, key_hash)` com `metodo`/`caminho`/`hash_corpo`; divergência →
  409 `idempotency_conflito`, inclusive em andamento — OBS-1; idêntico em
  andamento → 409 `idempotency_em_andamento`; replay 2xx sem reexecutar/auditar;
  4xx/5xx liberam) → validação → execução/auditoria em transação.
- `api/app/Support/Expedicao/P4204/*`: `AutenticacaoInterna`, `Segredos`
  (domínios `expedicao:p4204:hmac:v1:` / `expedicao:p4204:rate:v1:`, sem
  `app.key`, presente inválido → 503), `Limites`, `Cursor` (HMAC),
  `Entrada` (query allowlisted/case/sem repetição; JSON estrito; chaves exatas;
  tenant/protótipo → 422; L: path → 404 sem banco, corpo → 422, query → 422),
  `Idempotencia`, `AuditoriaRegistro`, `Motor` (domínio; `where company_uuid = ?`
  em toda query/escrita).
- `api/app/Models/Expedicao/P4204/*`: modelos; `Auditoria` append-only
  (`LogicException` em update/delete) + trigger MySQL `BEFORE UPDATE/DELETE`
  `SIGNAL SQLSTATE '45000'`. Requisito de MySQL para criar a trigger: com
  binlog ativo, `log_bin_trust_function_creators=1` (concedido ao usuário da
  app apenas o privilégio `TRIGGER` no schema; staging usa `--skip-log-bin`,
  como em `compose/staging/docker-compose.yml`, e o CI aplica
  `SET GLOBAL log_bin_trust_function_creators=1` antes dos testes MySQL).
- `api/database/migrations/2027_01_01_000002_create_expedicao_p4204_tables.php`:
  `expedicao_p4204_{turnos,jornadas,intervalos,disponibilidade,ausencias,idempotencia,auditoria}`;
  coluna gerada `aberta_chave` (1 aberto por motorista); `pedido_*` = projeção
  do JSON canônico `pedido`; nenhuma seed ativa a flag.
- `ExpedicaoLogApiRequests`: toda a superfície `/v1/expedicao/turnos` (inclusive
  GET) nunca persiste corpo/query/headers/resposta em log (C-07).

## Decisões (contrato)
- Console não aceita `timezone` em nenhuma entrada (query → 400; corpo do PUT →
  422 chave extra); `disponibilidade.timezone` é somente leitura (default =
  fuso da org; `expedicao.fuso_horario` via P4.2-09); `timezone` IANA só app P5.
- Horas: janela `[de 00:00, (ate+1) 00:00)` no fuso da org; `planejado_s` =
  duração inteira dos turnos não cancelados com `inicio_em` na janela;
  `trabalhado_s`/`intervalo_s` = recorte ∩ janela (aberto até `as_of`);
  `situacao="sem_regra"`, `meta.regras=null` (D-10.1).
- `meta.timezone` = fuso da organização (`expedicao.fuso_horario`, default
  `America/Sao_Paulo`) em TODA resposta de lista (GET `/turnos`, `/auditoria`,
  `/intervalos`, `/jornadas`, `/disponibilidade`, `/ausencias`) além de
  `/horas` (OBS QA/TL: a UI lê `meta.timezone` e não pode cair no default para
  org com fuso próprio; campo aditivo ao `meta` do contrato);
- 16 ações de auditoria emitidas em v1; `turno.visto`/`turno.excluido`/
  `escala.recorrente_criada` reservadas; `GET /auditoria` não expõe `ator_uuid`;
  `motivo`/`motivo_recusa`/`titulo`/`notas` nunca vão para auditoria/log.
- Sem rotas de motorista em v1 (app P5 HOLD); sem ativação/tag/deploy.

## Testes
- `api/tests/Unit/Support/Expedicao/P4204/P4204ContratoTest.php` (sem banco)
- `api/tests/Feature/ExpedicaoP4204RotasTest.php` (rotas/401/CORS)
- `api/tests/Feature/ExpedicaoP4204MysqlTest.php` (job seed-mysql; G2_MYSQL_TEST)
