# MODIFICATIONS — Zona AGPL Expedição

Todas as modificações são datadas UTC e ficam neste repositório público AGPL
(Corresponding Source). Copyright e avisos upstream foram preservados.

## 2027-01-02 — P3.1b: adapter SSO do console ao BFF Nexus (contexto, cookie, CSRF em memória)

**Escopo (desenho P3.1 v2, §2.1/§9, sha256 `b3a9cbef…`; P3.1a `spiesdan/nexus#1433`):** o
console Ember deixa de autenticar por conta própria e passa a restaurar a sessão pelo
contexto same-origin do BFF Nexus (`GET /api/v1/expedicao/console/context`, cookie
HttpOnly `nexus_session` emitido pela porta `/app/expedicao/console`, `credentials:
'include'`, `cache: 'no-store'`, sem `Authorization`). Nenhum token (de zona, Bearer ou
CSRF) vai para `localStorage`/`sessionStorage`; a sessão Ember continua no store efêmero
de memória.

- **Boot e sessão SSO:** `console/app/utils/nexus-sso.js` (busca/validação allowlist A8
  do contexto, montagem de `/login?next=` do Nexus, logout, CSRF) e
  `console/app/authenticators/nexus-console.js` (`authenticator:nexus-console`:
  `authenticate`/`restore` buscam o contexto; 200 restaura a sessão; 401 redireciona a
  `/login?next=<caminho do console>` e rejeita; `invalidate` chama
  `POST /api/v1/expedicao/console/logout` com `X-CSRF-Token`). `console/app/services/session.js`
  entra pelo SSO no boot sem forçar `transitionTo('console')`, preservando o deep-link, e
  `console/app/routes/application.js` (`garantirSessaoNexus`) faz o boot antes de
  `waitForBoot`; no 401 aborta a transição e deixa o browser navegar.
- **Sem login próprio:** `console/app/routes/auth/login.js` só redireciona ao login do
  Nexus; removidos `console/app/controllers/auth/login.js`, `console/app/templates/auth/login.hbs`
  e `console/tests/unit/controllers/auth/login-test.js`. Nenhum POST a
  `/api/v1/expedicao/console/auth/login`.
- **Dados e CSRF:** `console/app/adapters/application.js` não lê `ember_simple_auth-session`
  do localStorage nem monta `Authorization`; `console/app/services/fetch.js` remove
  `Authorization` e ambos anexam `X-CSRF-Token` da sessão em memória. `console/app/services/current-user.js`
  hidrata usuário/organização/papel do contexto SSO (sem `users/me`, `auth/organizations`
  nem lookup externo de IP).
- **Testes/CI:** `console/tests/node/p31b-sso-adapter.test.mjs` (contexto 200/401/200 inválido,
  allowlist sem campos proibidos, redirect `/login?next=`, logout, store efêmero, ausência
  de login próprio) entra no `node --test` do job `console`; `console/scripts/smoke-console-boot.mjs`
  abre `/app/expedicao/console/pedidos` com contexto 200 (sessão restaurada, cookie enviado,
  sem Bearer, sem POST de login) e 401 (redirect ao login do Nexus).

## 2027-01-01 — P4.2-04 UI: Turnos e horas (Turnos, Horas/Jornada, Intervalos, Escala, Alterações recentes)

**Escopo (P4.2-04 UI sobre o contrato `p4204-v1`, PR `spiesdan/nexus#1443` head
`abda8eec`, e o adendo Design/UX Rev. 2 sha256 `c71226a0…`):** tela própria do
console Ember em `console.turnos-e-horas` (`/turnos-e-horas`), bloco **Equipe** ›
**Turnos e horas**, com todo tráfego same-origin para o BFF
`/api/v1/expedicao/turnos/**` (base única `P4204_BFF_BASE` em
`console/app/utils/nexus-p42-04.js`), sessão por cookie, `X-CSRF-Token` do
contexto do console, `Idempotency-Key` por mutação (reutilizada no retry do
mesmo corpo em falha de rede/5xx) e `Accept: application/json`. O cliente não
calcula regra de negócio: status exibido = `status` do servidor, horas/segundos/
contagens/situação/fuso vêm do contrato; durações só formatam segundos por
truncamento (`0 min`, `menos de 1 min`, `Xh`, `Xh Ymin`).

- **Menu e rota (DD-01):** `app/utils/nexus-equipe-menu.js` +
  `NexusP4209FlagsService` registram o bloco "Equipe" › item "Turnos e horas"
  somente com `p4_2_04_turnos=true` (`GET /flags`, default `false`); a flag
  desligada remove o bloco — rota direta mostra S-12 "Este recurso não está
  ativado para esta organização." + "Fale com o administrador da sua organização
  para ativar este recurso." sem dado/abas/filtro/CTA. `routes/console.js`
  dispara o carregamento das flags após autenticar. Rota registrada em
  `app/router.js` e `router.map.js`; template em `templates/console/turnos-e-horas.hbs`.
- **Cabeçalho e seções:** `<h1>` "Turnos e horas", subtítulo "Turnos, intervalos,
  horas trabalhadas e disponibilidade da equipe."; seletor `Motorista`
  (`GET /api/v1/expedicao/drivers?limit=100`, nomes do cadastro P4.2-01; um
  motorista por vez; placeholder "Selecione um motorista"); abas acessíveis no
  desktop (`role=tablist`/`tab`/`tabpanel`, `aria-controls` só na ativa, ←/→/Home/End)
  e seletor "Seção" no mobile (≤1023 px, alvos ≥44 px), na ordem **Turnos · Horas ·
  Intervalos · Escala · Alterações recentes**.
- **Papéis:** viewer lê todos os painéis e vê a nota persistente "Você tem acesso
  de leitura. Só um gestor pode alterar turnos, intervalos e escala." sem qualquer
  botão de escrita; manager executa as ações. Papel vem do contexto da sessão
  (`/api/v1/expedicao/console/context`), nunca do corpo. 403 de leitura/escrita
  usa os literais do adendo; 401, 404 uniforme por recurso, 409 por `codigo`
  (`conflito_de_versao`, `turno_sobreposto`, `transicao_invalida`,
  `intervalo_aberto`, `intervalo_encerrado`, `jornada_aberta`, `jornada_encerrada`,
  `sem_pedido_pendente`, `ausencia_sobreposta`, `ausencia_ja_revisada`,
  `idempotency_*`), 422 geral + mensagens por campo, 429 + `Retry-After`
  ("Tentar novamente em N s"), 503 e 5xx/rede têm literais próprios.
- **Turnos:** semana de calendário (segunda a domingo) no fuso da organização
  (nunca do navegador), navegação "Semana anterior"/"Próxima semana"/"Hoje",
  grade de 7 dias no desktop e lista vertical no mobile, cartões com faixa
  `HH:MM–HH:MM`, título opcional, selos status (ícone+palavra) e publicação
  (Publicado/Não publicado), motivo do cancelamento, menu "Ações do turno"
  acessível (Editar/Publicar/Iniciar/Concluir/Cancelar conforme estado; terminais
  somente leitura). Diálogos de turno único (sem recorrência/exclusão em v1),
  edição com `versao` e somente campos alterados, confirmações e sucessos
  persistentes pós-2xx; 422 preserva rascunho e foca o primeiro campo inválido;
  409 de versão oferece "Recarregar". Fuso do formulário: "Horário no fuso da
  organização (…)"; entrada `datetime-local` convertida para ISO UTC pelo fuso
  do servidor.
- **Horas / Jornada (v1):** "Horas de serviço" com situação "Sem regra
  configurada" + literal "Nenhuma regra de jornada configurada para esta
  organização." (sem cartões de limite/zeros inventados), "Resumo do período"
  (Planejado/Trabalhado/Intervalos a partir de `planejado_s`/`trabalhado_s`/
  `intervalo_s`), "Turnos no período", "Jornadas no período", carimbo "Atualizado
  em … (UTC−hh:mm)" + "Atualizar", bloco "Jornada" (Iniciar/Encerrar com
  confirmação; `POST /jornadas {motorista_id}` e `PATCH /jornadas/{id}
  {fim_em}`) e "Jornadas registradas" (Início/Fim/Duração/Origem, aberta "Em
  andamento"). Estados de carga/erro/vazio próprios.
- **Intervalos:** estado atual "Em intervalo"/"Sem intervalo em andamento",
  "Em intervalo desde …", duração prevista (se houver), ações manager Iniciar/
  Encerrar/Cancelar com confirmações e ajuda honesta (online/localização, sem
  novos pedidos), histórico Início/Fim/Duração/Previsto (previsto vazio → "—" +
  texto para leitor de tela), vazio "Nenhum intervalo registrado neste período.";
  `POST /intervalos {motorista_id, duracao_prevista_min?}`, `PATCH {fim_em}`,
  `DELETE` (204).
- **Escala:** "Horas em que o motorista pode trabalhar" em tabela no desktop e
  lista por dia no mobile (Dia/Horários atuais/Pedido do motorista; Folga/—),
  banner de pedido pendente (texto + Aprovar horas/Recusar) ou recusado (texto +
  motivo), confirmações e diálogo "Editar horários" (7 dias, Não definido/
  Disponível/Folga, De/Até, aviso de substituição; `PUT /disponibilidade/{motorista}
  {semanal}` sem `timezone`, `Idempotency-Key` + CSRF). "Afastamentos e exceções":
  botão "Adicionar afastamento", lista com período/status/motivo/motivo da
  recusa/origem, ações apenas em pendente (Aprovar/Recusar/Cancelar afastamento),
  confirmação "Cancelar afastamento pendente?" e sucessos do adendo;
  `POST /ausencias`, `/aprovar`, `/recusar`, `DELETE` (204).
- **Alterações recentes:** texto fixo somente leitura, campo "Registros por
  página (1 a 200)" (padrão 50) + "Atualizar", tabela Quando/Quem/O que/Recurso
  humanizada (16 ações emitidas + 3 reservadas com fallback "Outro", ator/recurso
  com fallback "Outro"; sem `id`/`recurso_id`/`ator_uuid`/`antes`/`depois`),
  carregar mais por cursor quando `meta.tem_mais`, estados vazio/carregando/erro.
- **Acessibilidade/tema/portais:** só tokens `--fb-*` (claro/escuro/white-label),
  sem hex novo; alvos ≥44 px em <1024 px; foco visível 2 px; diálogos em portal
  no `body` (`in-element`) com `role=dialog aria-modal=true`, foco inicial em
  Cancelar/Voltar, armadilha de foco Tab/Shift+Tab, Esc fecha e devolve o foco ao
  gatilho; menu do turno com foco no primeiro item e Esc; `aria-busy` nos
  carregamentos; nenhum script inline/refresh/polling; rodapé legal global
  preservado.
- **Arquivos:** `console/app/components/nexus-p4204/turnos-e-horas.{js,hbs}`,
  `console/app/utils/nexus-p42-04.js`, `console/app/utils/nexus-equipe-menu.js`,
  `console/app/styles/nexus-p4-2-04.css` (import em `app.css`),
  `console/app/routes/console/turnos-e-horas.js`,
  `console/app/templates/console/turnos-e-horas.hbs`,
  `console/app/services/nexus-p4209-flags.js`, `console/app/routes/console.js`,
  `console/app/router.js`, `console/router.map.js`, `.github/workflows/ci.yml`
  (teste node incluído), `console/tests/node/p42-04-ui.test.mjs` (17 testes).
  `.changes/` não editado nesta frente.

## 2027-01-01 — P4.2-08 UI: Operação ao vivo, links públicos e alterações recentes de rastreio

**Escopo (P4.2-08 UI sobre o contrato `p4208-v1` do backend `d076d01b` e do BFF `spiesdan/nexus` #1441):**
tela própria do console Ember em `console.settings.operacao-ao-vivo` (`/settings/operacao-ao-vivo`,
item "Operação ao vivo" no rail de Configurações), com todo tráfego same-origin para o BFF de
rastreio (`/api/v1/expedicao/rastreio/**`; base única `P4208_BFF_BASE` em
`console/app/utils/nexus-p42-08.js`), sessão + `X-CSRF-Token` do contexto do console e
`Idempotency-Key` por mutação. Nenhuma chave da organização, token ou PIN no browser fora do
diálogo de criação pós-201; o JSON `{data,meta}` / `{error,codigo,erros}` do BFF é normalizado e
traduzido para PT-BR pela UI (zero regra de negócio no cliente: validade, limites, posição,
`idade_s`, `desatualizada`, `sem_posicao`, papéis e auditoria vêm do servidor).

- **Item no rail (B-01):** "Operação ao vivo" só aparece quando a flag da organização
  `p4_2_08_rastreio` está ativa (default oculto), pelo serviço reativo `nexus-p4209-flags`
  (`GET /flags`); a rota direta continua existindo e mostra o estado explicativo S-12
  "Este recurso não está ativado para esta organização" + "Fale com o administrador da sua
  organização para ativar este recurso.", sem filtros/lista/mapa/links/auditoria.
- **Cabeçalho e abas:** `Settings::Page @wide` com h1 único "Operação ao vivo" e subtítulo
  "Pedidos em rota da sua organização com a última posição conhecida do motorista."; abas
  acessíveis `Operação ao vivo` / `Links públicos` / `Alterações recentes` (setas ←/→/Home/End,
  `aria-controls` só na aba ativa), `role=tabpanel`.
- **Operação ao vivo:** filtros Status (`Todos em rota`/`Despachado`/`Iniciado`), Motorista
  (nomes dos itens carregados, nunca uuid) e Período (`Últimos 15 min`/30 min/`Última hora`/
  `Últimas 24 h`/Personalizado com `datetime-local`); 422 `janela_invalida` vira "O período
  máximo é de 24 horas." ou "A data inicial não pode ser posterior à final."; `Limpar filtros`.
  Polling de 10 s pausável (switch `Atualização automática a cada 10 s`, `role=switch`,
  `aria-checked`; pausado mostra `Atualização pausada` + `Atualizar agora`; pausa com aba oculta
  via `visibilitychange`; não anuncia o polling em `aria-live`); selo `Atualizado às {hora}`
  com fuso neutro `UTC−03:00`. Lista em cartões com número, status com ícone e palavra
  (`Despachado`/`Iniciado`), motorista, `Última posição há …` de `idade_s`, `Atualizada em`,
  coordenadas pt-BR (5 casas, vírgula) e velocidade só quando presentes; `desatualizada` vira
  selo S-10 `Sem sinal recente` com contorno distinto no pino e legenda; `sem_posicao` vira
  `Sem posição na janela` sem pino/coordenada inventada; nunca "ao vivo"/"online" sem posição.
  Estados S-01 carregando (skeleton), S-02 vazio literal P3.2 ("Nenhum motorista ou veículo em
  operação agora." + "Pedidos em rota aparecem aqui com a última posição do motorista."),
  S-03 filtro sem resultado + Limpar filtros, S-04 5xx/rede ("Não foi possível carregar a
  operação ao vivo." + detalhe/`Tentar novamente`), 403 S-06, 429, 401 e paginação por
  `Carregar mais` (cursor opaco). Mapa Leaflet (carregado pelo engine) numa coluna ao lado no
  desktop e alternância `Lista`/`Mapa` no mobile; pinos só para pedidos com `posicao` real,
  desatualizado com contorno distinto, atribuição `© OpenStreetMap contributors` visível e
  falha de tiles/lib vira faixa S-11 "Não foi possível carregar o mapa. A lista continua
  disponível." mantendo a lista.
- **Posições do pedido (drawer):** portal no `<body>` acima da tabbar/rodapé, `role=dialog
  aria-modal=true`, gaveta lateral em 1440 e tela cheia em 390, foco inicial em `Fechar`, trap,
  Esc fecha e devolve o foco ao acionador; timeline paginada por cursor com `Data/hora`,
  `Latitude, longitude` (5 casas, vírgula), `Rumo: {graus}°` e `Velocidade: {km/h}` só quando
  presentes; estados carregando, vazio ("Nenhuma posição registrada no período."), 404 ("Pedido
  não encontrado." + "O pedido pode ter saído de rota.") e erro com `Tentar novamente`.
- **Links públicos:** filtros Status (`Todos`/`Ativo`/`Expirado`/`Revogado`) e Pedido; cartões
  com Pedido, Status, Criado em, Expira em, PIN (`Exige PIN`/`Sem PIN`), Comprovantes (`Sim`/
  `Não`), Consultas e `Última consulta em …`/`Nunca consultado` (nunca token/PIN/hash); vazio
  "Nenhum link de rastreio criado ainda.", filtro sem resultado S-03 + Limpar filtros,
  carregando/erro/`Carregar mais`. Viewer lê com nota persistente "Você tem acesso de leitura.
  Só um gestor pode criar ou revogar links de rastreio." e sem ações; manager cria e revoga.
  **Criar link:** diálogo com Validade (15 min/1 h/6 h/24 h padrão/7 dias), switch `Exigir PIN`
  (liga campo PIN `type=password`, `inputmode=numeric`, `maxlength=6`, `pattern=[0-9]{6}`,
  `autocomplete=new-password`, dica e erro local/servidor `O PIN deve ter exatamente 6
  dígitos.`), `Expor comprovantes de entrega` desabilitado com "Disponível somente após
  aprovação de privacidade."; foco inicial em Cancelar, Tab/Shift+Tab presos, Esc cancela,
  `Criando…` durante o POST; 409 `pedido_fora_de_rota`/`limite_de_links`, 422
  `provas_desabilitadas`/por campo, 403/429/503/401 com as cópias do D-9. Sucesso 201 abre o
  diálogo "Link criado" com "Copie o link agora. Por segurança, ele não será exibido
  novamente.", URL completa em `textarea readonly` selecionável, `Copiar link` com feedback
  `Link copiado.` e `Concluir`; o link/token só existe nesse diálogo e é descartado do estado ao
  fechar (nunca em storage/log/console/URL do console). **Revogar:** confirmação "Revogar link
  de rastreio?" com "O link deixa de funcionar imediatamente para quem o recebeu. Esta ação
  não pode ser desfeita.", Cancelar inicial, `Revogando…`, pós-204 "Link revogado." persistente
  e lista recarregada; erro inline e 404 com `Recarregar`.
- **Alterações recentes (auditoria):** mesmo desenho do P4.2-09 com o texto literal "Registro
  somente leitura: as alterações são registradas em sequência e não podem ser editadas nem
  excluídas. Mostra apenas alterações desta organização."; campo `Quantidade de registros (1 a
  200)` validado localmente sem chamar a API fora da faixa; ações humanizadas (`link.criado` →
  "Link de rastreio criado", `link.revogado` → "Link de rastreio revogado", `live.consultado`
  → "Consulta à operação ao vivo", `publico.consultado` → "Consulta pública ao rastreio",
  desconhecida → "Outro"), `Quando`/`Quem` (Usuário/Chave de API da organização/Serviço
  interno/Público, nunca `ator_uuid`/uuid) e `O que` com metadados redigidos humanos (nunca
  token/PIN/hash/IP); estados vazio/erro/carregando e `Carregar mais` por cursor.
- **Dicionário PT-BR (D-9 fechado com Design em 2027-01-01):** status público fechado
  `{preparando: "Em preparação", em_rota: "Em rota", entregue: "Entregue", cancelado:
  "Cancelado"}`; status de pedido P3.2 no console; eventos e instruções aprovados com fallback
  seguro; auditoria e erros humanos sem código/slug/inglês residual.
- **Acessibilidade e marca:** somente tokens `--fb-*` do console tematizado (claro/escuro,
  white-label), sem cores hex próprias, alvos ≥44 px em ≤1023 px, foco visível, diálogos em
  portal no `<body>` acima do chrome/rodapé, `data-settings-ignore`/`silenciarRascunhoGlobal`
  para o `settings-bar` global não marcar rascunho fantasma, `prefers-reduced-motion`.

**Arquivos (diff real vs `77a1f776`):**
- `console/app/utils/nexus-p42-08.js` (novo): `P4208_BFF_BASE` (ponto único do BFF de
  rastreio), `requisitar08` same-origin (CSRF + `Idempotency-Key`, 204, `{error,codigo,erros}`
  com `Retry-After`), API `carregarAoVivo`, `carregarPosicoes`, `criarLinkRastreio` (só chaves
  do contrato; PIN só quando exigido), `carregarLinks`, `revogarLinkRastreio`,
  `carregarAuditoriaRastreio`, normalizadores, dicionário D-9, formatação pt-BR (fuso neutro,
  idade, coordenadas, rumo, velocidade) e mensagens de erro humanas.
- `console/app/components/nexus-p4208/operacao-ao-vivo.{js,hbs}` (novos): telas, abas,
  filtros, polling pausável, cartões, estados, diálogos de criar/revogar em portal e drawer de
  posições.
- `console/app/components/nexus-p4208/mapa-ao-vivo.{js,hbs}` (novos): mapa Leaflet com
  `window.L`, pinos com posição real, desatualizado distinto, legenda, atribuição OSM e S-11.
- `console/app/routes/console/settings/operacao-ao-vivo.js` e
  `console/app/templates/console/settings/operacao-ao-vivo.hbs` (novos): rota e página
  `Settings::Page @wide`.
- `console/app/styles/nexus-p4-2-08.css` (novo) + `@import 'nexus-p4-2-08.css'` em
  `console/app/styles/app.css`.
- `console/app/services/nexus-p4209-flags.js` e
  `console/app/instance-initializers/register-settings-scopes.js`: item condicionado à flag
  `p4_2_08_rastreio` (serviço reativo ganha `rastreioAtivo`); `console/app/router.js` e
  `console/router.map.js`: rota `operacao-ao-vivo` em `settings`.
- `console/tests/node/p42-08-ui.test.mjs` (novo, 14 testes) + linha no self-test de
  `.github/workflows/ci.yml`; `console/tests/unit/instance-initializers/register-settings-scopes-test.js`
  atualizado (item ausente default, presente com a flag ativa).
- A página pública (`spiesdan/nexus`, PR companion) tem alterações próprias em
  `lib/expedicao-bff/publico-texto.ts`, `lib/expedicao-bff/publico-html.ts`,
  `app/public/tracking/[numero]/route.ts` e testes; não fazem parte deste repositório.

## 2026-12-31 — P4.2-09 UI: Configurações, flags P7 e Análises/Relatórios no console tematizado

**Escopo (P4.2-09 UI sobre o contrato `p4209-v1` do backend `8002fbe8`):** duas telas próprias do
console Ember dentro do rail de Configurações, sem menu paralelo e sem patch AGPL de engine:
`console.settings.expedicao` (`/settings/expedicao`, item "Expedição") e
`console.settings.analises` (`/settings/analises`, item "Análises"). Todo tráfego é same-origin
para o BFF P4.2-09, com o base URL num único ponto (`P4209_BFF_BASE` em
`console/app/utils/nexus-p42-09.js`), `X-CSRF-Token` do contexto do console e
`Idempotency-Key` por mutação. Zero regra de negócio no cliente: limites, validação, sobrescritos
por organização, auditoria e agregados vêm prontos do servidor. Nenhum segredo é lido, guardado,
logado ou exibido — `provedores` mostra apenas `segredo_configurado` booleano; relatórios não
exibem PII.

- **Configurações (`NexusP4209::Configuracoes`, abas Configurações / Módulos / Alterações recentes):**
  10 categorias do catálogo fechado (`mapa`, `notificacoes`, `push`, `routing`, `dispatch`,
  `orchestrator`, `custom_fields`, `retencao`, `provedores`, `expedicao`) com dicionário de
  apresentação estático em PT-BR (45 campos, rótulos/ajuda/opções espelhando o adendo de Design/UX
  e o catálogo do servidor); leitura viewer+ e edição manager+ (viewer lê com nota persistente e
  sem botão de salvar); rascunho por categoria com diff, badge "Personalizado"/"Padrão" e
  sobrescritos; troca de categoria com rascunho abre diálogo "Descartar alterações não salvas?"
  (Cancelar/Descartar, foco preso, Esc devolve foco ao gatilho); botão salvar desabilitado sem
  alteração e durante o envio; `data-settings-ignore` nas raízes impede o
  `settings-bar`/`settings-draft` global de marcar "Editado" fantasma; 422 por campo
  (`aria-invalid`, mensagem traduzida pelo tipo do campo e foco no primeiro inválido),
  403/404/409/429/5xx tratados em PT-BR sem código cru, 409 com "Recarregar"; sucesso persistente
  "Configurações salvas." com resumo humano de `meta.alteracoes`; `mapa.tiles_url` recusa exibindo
  o erro do campo; provedores mostram só `segredo_configurado` e aviso quando ativo sem segredo;
  retenção com nota L-05 (não promete expurgo); auditoria "Alterações recentes" append-only
  (texto visível em PT-BR: "as alterações são registradas em sequência e não podem ser editadas
  nem excluídas") com limite validado 1..200 (`novalidate`, sem chamada com valor inválido),
  estados vazio/erro/carregando, ator sem UUID e valores humanos; 409 com copy própria de
  configurações; datas/horas com offset neutro `UTC−03:00`.
- **Rail de Configurações:** o item "Análises" só aparece quando a flag da organização
  `p4_2_09_relatorios_settings` está ativa (default oculto), lido por serviço reativo
  (`nexus-p4209-flags`) via `GET /flags` do BFF; a rota direta continua existindo e mostra o
  estado explicativo S-12 quando a flag está desligada. Ao alternar a flag em Módulos o rail é
  atualizado na hora.
- **Módulos P7 (na mesma tela):** 10 módulos com nomes/descrições humanos (default desativado,
  nunca "flag"/slug visível); alternância com diálogo de confirmação nos dois sentidos em portal no
  `<body>` (`{{#in-element}}`, `z-index` `--fb-z-modal`), título "Ativar/Desativar {Módulo}?",
  corpo específico (o de Relatórios sob demanda não afirma desligar Configurações), foco inicial
  em "Cancelar", Tab/Shift+Tab presos, Esc cancela e devolve foco ao switch (que só muda após o
  200); durante o PUT botões desabilitados "Ativando…"/"Desativando…"; erro 403/422/429/5xx inline
  no diálogo, 409 com "Recarregar"; sucesso "Módulo ativado."/"Módulo desativado." e auditoria
  recarregada.
- **Análises (`NexusP4209::Analises`):** blocos independentes `resumo` e `tentativas-entrega` com
  carga paralela e estados próprios (carregando, vazio, erro com retry, dados), filtro `de`/`ate`
  (`YYYY-MM-DD`, default 7 dias, máximo 92 validado pelo servidor), botões "Aplicar período" e
  "Últimos 7 dias", período incompleto bloqueado no cliente, 422 `periodo_invalido`/
  `periodo_muito_longo` limpa resultados e exibe alerta em PT-BR, 404 `modulo_desativado` vira
  estado S-12 explicativo sem CTA/dado, 403/429/5xx com texto humano; dicionário PT-BR aprovado
  para status/motivo/resultado (chave desconhecida → "Outro" sem somar/agrupar, `sem_*` com
  rótulo informativo, zero PII) e "Calculado em" com fuso visível.
- **Início (`NexusP4209::WidgetsHome`):** bloco `widgets-home` na página inicial com métricas e
  tabelas por status/resultado (sem "por motivo", que não existe no envelope) e estados próprios;
  com a flag desligada (`404 modulo_desativado`) o bloco some por inteiro sem quebrar a Início.
- **Acessibilidade e marca:** PT-BR 100%, somente tokens `--fb-*` do console tematizado
  (claro/escuro, white-label), rodapé legal literal preservado, abas com setas/Home/End, seletor
  nativo de categoria em telas ≤1023 px, alvos ≥44 px em telas pequenas, foco visível, diálogos
  em portal acima do chrome/rodapé; axe-core com 0 violações nos estados capturados.

**Arquivos (diff real vs `45b827c8`):**
- `console/app/utils/nexus-p42-09.js` (novo): `P4209_BFF_BASE` (ponto único do proxy BFF),
  `requisitar` same-origin (CSRF + `Idempotency-Key`, parse de `{error,codigo,erros}`),
  normalizadores fiéis ao envelope, catálogo de apresentação `CATEGORIAS_P4209`, rótulos PT-BR de
  auditoria/relatórios e API `carregarSettings`, `salvarCategoria`, `carregarFlags`, `salvarFlag`,
  `carregarAuditoria`, `carregarRelatorios`, `recarregarBlocoRelatorio`.
- `console/app/components/nexus-p4209/configuracoes.{js,hbs}` (novos): telas de Configurações,
  flags e auditoria.
- `console/app/components/nexus-p4209/analises.{js,hbs}` (novos): filtro de período e os
  relatórios `resumo`/`tentativas-entrega` com estados independentes e `modulo_desativado`.
- `console/app/components/nexus-p4209/widgets-home.{js,hbs}` (novos) + inclusão em
  `console/app/templates/console/home.hbs`: indicadores da página inicial.
- `console/app/routes/console/settings/{expedicao,analises}.js` e
  `console/app/templates/console/settings/{expedicao,analises}.hbs` (novos): rotas e templates
  com `Settings::Page` e `{{window-claim}}`.
- `console/app/styles/nexus-p4-2-09.css` (novo) + `@import 'nexus-p4-2-09.css'` em
  `console/app/styles/app.css`: estilos apenas com tokens `--fb-*`, responsivo 1440×900 e
  390×844, claro/escuro.
- `console/app/instance-initializers/register-settings-scopes.js`, `console/app/services/nexus-p4209-flags.js`
  (novo), `console/router.map.js` e `console/app/router.js`: item "Expedição" e item "Análises"
  condicionado à flag da organização no rail de Configurações, rotas em `settings` (sem menu
  paralelo).
- `console/tests/node/p42-09-ui.test.mjs` (novo, 16 testes) + linha no self-test de
  `.github/workflows/ci.yml`: helper same-origin, catálogo/dicionário fechado (10 categorias/45
  campos/10 módulos), dicionário dos relatórios (cada chave → rótulo exato; desconhecidas →
  "Outro"; `sem_*` informativos; sem PII), erros PT-BR, normalizadores, ausência de
  segredo/storage/console, CSRF/Idempotency-Key, 422 por campo, estados independentes e
  `modulo_desativado`, formulário/diálogo de módulo/descarte/auditoria, widgets-home e rotas.
- `console/tests/unit/instance-initializers/register-settings-scopes-test.js`: títulos dos novos
  itens do rail.

## 2026-12-31 — P4.1 UI/F2: 7 complementos da Expedição no console tematizado (enxerto nos fluxos Fleet-Ops)

**Escopo (P4.1, AD-P4.1-02..08; AD-P4.1-01 "Checagem Google" revogado em 31/12/2026):** os sete
complementos vivem dentro dos fluxos originais do console — no detalhe do pedido
(`Order::DetailsView`) e no detalhe da carga/rota (`ManifestPanel`, aba "Expedição"), sem tela
paralela e sem item novo de menu. Toda leitura/escrita passa exclusivamente pelo BFF same-origin
(`/api/v1/expedicao-bff/**`) e pelo contexto do console (`/api/v1/expedicao/console/context`);
o browser não lê nem guarda chave/segredo de mapa/Google, e a UI só renderiza o envelope do
servidor (zero regra de negócio no cliente: totais, diferença, contagens, status, precisão,
confiança, limite e "primeira publicação" vêm prontos do BFF). Rotas consumidas (contrato
p4.1.2): `GET /cargas/:id/{selecao,separacao,publicacao,enderecos,fechamento,timeline}`,
`POST /cargas/:id/{separacao,publicar,conciliar}`, `PUT /cargas/:id/fechamento`,
`GET /cargas/:id/{mapa,romaneio,fechamento/pdf}` e `GET /orders/:id/comercial-fiscal`
(no detalhe do pedido, o endereço/CNEFE/"é aqui" vem de `GET /cargas/:cargaId/enderecos`,
filtrando a parada cujo `order_ids` inclui o pedido; sem carga vinculada o bloco mostra estado
honesto). Toda mutação envia `Idempotency-Key` e `X-CSRF-Token` do contexto do console.
Sem fluxo/tela/rota/caso de
"Checagem Google de cargas" e sem gate 422/CAS/evidência por checagem Google.

**Arquivos (diff real vs `f9149629`):**
- `console/app/styles/nexus-p4-1.css` (novo) + `@import 'nexus-p4-1.css'` em
  `console/app/styles/app.css`: estilos dos 7 complementos usando apenas tokens `--fb-*` do
  console tematizado (claro/escuro, white-label, foco visível, alvos ≥44 px abaixo de 1024 px)
  — seleção/limite 200, separação/conferência de doca, aviso WhatsApp da 1ª publicação,
  endereço/CNEFE/"é aqui"/mapa com fallback OSM/OpenFreeMap sem chave (mapa nunca branco),
  pedido comercial/fiscal somente leitura, fechamento de caixa (8 linhas, totais do servidor,
  conciliação em diálogo separado, PDFs por rota autenticada) e timeline/atividade.
- Patch AGPL do engine `@fleetbase/fleetops-engine@0.8.1`
  (`console/patches/@fleetbase__fleetops-engine@0.8.1.patch`, `patch_hash` atualizado em
  `console/pnpm-lock.yaml`):
  - `addon/components/nexus-p41/panel.{hbs,js}` e `addon/utils/nexus-p41.js` (novos): painel
  enxertado em `addon/components/order/details-view.hbs` (contexto `order`) e em
  `addon/components/manifest-panel.{hbs,js}` (aba `p41`, canvas e não-canvas, contexto
  `manifest`). Helpers same-origin (`caminhoSeguro` rejeita `//host`, URL absoluta, barra
  invertida e controle), `Idempotency-Key` por mutação, `X-CSRF-Token` do contexto, estados
  de carregando/vazio/erro/retry/409/422/403/5xx, `role="status"`/`role="alert"` e diálogos
  acessíveis (foco inicial/Esc) para "Publicar rota?" (condicional à 1ª publicação) e
  "Conciliar fechamento?".
  - `addon/components/order/details-view.hbs`: bloco `NexusP41Panel` no fim do corpo rolável
  do detalhe do pedido (endereço/CNEFE/"é aqui", pedido comercial/fiscal e atividade).
  - `addon/components/manifest-panel.{hbs,js}`: aba "Expedição" (`p41`) no painel de
  carga/rota, com seleção/limite 200, separação, aviso WhatsApp, endereço, fechamento/
  conciliação/romaneio e atividade.
- `console/translations/pt-br.yaml`: chave `manifest-panel.tabs.p41: Expedição`.
- `console/tests/node/p41-ui.test.mjs` (novo) + linha no self-test de
  `.github/workflows/ci.yml`: cobre helper same-origin, valores em reais, normalização fiel ao
  servidor (zero regra no cliente), rótulos PT-BR, literais do adendo, ausência de
  "Checagem Google"/chave/URL Google no painel e pedido comercial/fiscal somente leitura.
- `console/pnpm-lock.yaml`: `patch_hash` do `@fleetbase/fleetops-engine@0.8.1` atualizado para
  o patch novo.

## 2026-12-31 — P3.2: console Fleet-Ops original + tradução PT-BR + marca/cor Nexus por org + rodapé legal

**Escopo (decisão do dono via CTO, 31/12/2026; `gates/p3-2-reescopo-marca-e-cor-20261231.md`):** UI/UX do
Fleet-Ops original preservada; só entram tradução PT-BR, paleta de marca por org, marca white-label
(logo/favicon/título/login), rodapé/atribuição legal literal + oferta de fonte AGPL e o bloqueio de
segurança já aprovado (admin/2FA/orgs). Sem tokens de layout/fonte/raio/tipografia, sem ícones ou
componentes próprios, sem tela "Sobre e licenças" nova.

**Arquivos (diff real vs `main` c6d56106):**
- Tradução PT-BR: `console/translations/pt-br.yaml` (5.575 chaves no catálogo do app; **0 chaves sem
  pt-BR no bundle efetivo** contra as 7.810 do `en-US` — suplementa as 4.493 chaves ausentes dos engines
  `@fleetbase/fleetops-engine`, `@fleetbase/iam-engine`, `@fleetbase/ledger-engine`, `valhalla`/`vroom`,
  preservando as existentes e neutralizando nomes do fornecedor em 15 valores herdados; 0 valores vazios),
  `console/lib/locale-files/index.js` (pt-br e en-us no bundle; o app só opera em pt-BR), `console/app/routes/application.js`
  (locale fixo `pt-BR`, ignora preferência legada en-US), `console/app/services/current-user.js` (novo: `setLocale`
  sempre fixa `pt-BR`, mesmo que usuário/BFF traga `locale` legado), `console/app/services/language.js` (novo: seletor
  oferece só pt-BR, sem `/lookup/countries` e sem trocar para en-US) e `console/app/components/layout/auth-shell/locale.js`
  (opção única "Português (Brasil)", sem hint em inglês), textos fixos traduzidos em
  `console/app/templates/console/{account.hbs,account/index.hbs,account/auth.hbs,settings/auth.hbs,settings/index.hbs,settings/notifications.hbs}`.
- Textos hardcoded ativos traduzidos (PT-BR, chaves novas em `en-us.yaml`/`pt-br.yaml`): `console/app/components/two-fa-settings.hbs`,
  `console/app/components/modals/authenticator-app.{hbs,js}`, `console/app/components/modals/leave-organization.hbs`,
  `console/app/controllers/console/account/auth.js` (notificações/erros), `console/app/utils/get-two-fa-methods.js`
  (métodos 2FA) e os modais `create-dashboard.hbs`, `edit-organization.hbs`, `validate-password.{hbs,js}`.
  Também os 5 toasts de controllers ativos (`notifications.js`, `settings/index.js`, `settings/notifications.js`,
  `account/index.js`, `settings/auth.js`), os toasts de excluir/marcar notificações como lidas
  (`notifications.js`, chaves `console.toasts.notifications-deleted`/`notifications-marked-read`) e
  `settings.map.map-section-help` ("widget Mapa da frota ao vivo").
- Patch AGPL do engine `@fleetbase/fleetops-engine@0.8.1` (`console/patches/@fleetbase__fleetops-engine@0.8.1.patch`,
  registrado em `console/pnpm-workspace.yaml` `patchedDependencies` e `console/pnpm-lock.yaml`): tradução PT-BR dos
  textos visíveis hardcoded do engine, sem tocar identificadores de código. Cobre:
  (a) 276 `.hbs` (literais visíveis e branches `{{if ...}}`) — mantendo intactos `@name` de `FileUpload`/`UploadButton`
  (fila de upload: `files`, `photos`/`Photos`, `serviceQuote`, `contact-photo`, `order-details-files`, `order-update-proof`,
  `orchestrator-import`, `orchestrator-import-sheet`, `issue-files`), `name` de inputs radio (`fleetops-late-fit`,
  `tp-channel`, `vehicle-papers-kind-ends`, `vehicle-papers-kind-needed`) e os comentários `{{!-- ... --}}` originais
  (`@disabled`/`@permission="fleet-ops create order"` em `customer/order-form.hbs` e `modals/order-route-form.hbs`);
  (b) 366 `.js` do engine — toasts/notificações (`notifications.*`/`notify.*`), títulos, rótulos, descrições,
  placeholders, mensagens de estado vazio/erro e ações de modais (`title`, `label`, `description`, `text`, `message`,
  `hint`, `helpText`, `placeholder`, `acceptButtonText`, `declineButtonText`, `primaryText`, `secondaryText`,
  `filterLabel`, `filterComponentPlaceholder`, `body`, `error` etc.) e listas/opções visíveis (`fleet-ops-options.js`:
  `label`/`description` de tipos/status/habilidades, preservando `value`); inclui `addon/extension.js` (widgets, menu de
  cabeçalho, atalhos, itens de menu, rótulos do flyout) e `addon/controllers/settings/notifications.js`;
  (c) correções de tradução D-03: "Play" → "Reproduzir", "Fall back to Google" → "Usar Google como alternativa",
  placeholder de endereço PT-BR ("Av. Paulista, 1000, São Paulo"), "History" → "Histórico", "Spend" → "Gastos",
  "Assignee" → "Responsável", "Trim" → "Acabamento", "Class" → "Classe", "Earliest/Latest" → "Mais cedo/Mais tarde",
  "Request timeout" → "Tempo limite da solicitação", "Lookup Order" → "Consultar pedido", "Review" → "Revisar/Revisão",
  "Order" (coluna) → "Pedido".
  Nenhum nome de rota/atalho/ícone/chave i18n/valor de opção/permissão é alterado; parâmetros `@for`/`@accept`/`@permission`
  preservados. Cobre os 195 literais/80 `.hbs`, o toast do engine, os 210 literais/86 `.js` apontados pelo Design/RQA
  (D-02) e os achados D-01/D-03; gerado por `pnpm patch`/`pnpm patch-commit`.
  Revisão de fraseado QA (D-03): descrições dos widgets em `extension.js` (gerado no build para
  `console/app/extensions/fleet-ops.js`) ajustadas — "Classificação de motoristas por pedidos, % de pontualidade ou distância.", "Gastos do provedor,
  transações não conciliadas e integridade da sincronização." e "Gastos com manutenção: vencida, programada e
  acumulada no ano.".
  Rodada RQA pós-`144bd8e1` (B-01): corrige os 14 resíduos ingleses apontados no bundle do engine —
  `assign-offer.js` (ordinais `1º/2º/3º` e `Oferecer a N motorista(s)`/`Oferecer`), `canvas-route.js`
  (`economia de N`, `N motorista(s) livre(s)`), `create-order-preview.hbs` (`Editar motorista`),
  `onboarding/canvas.hbs` (`Adicione seus motoristas`), `device-event/details.js` e
  `connectivity/events/index/details.js` (`Processado`/`Não processado`), `device-event-actions.js`
  (`Evento marcado como processado.`), `connectivity/fuel-providers/details/transactions.hbs`
  (descrição do estado vazio em PT-BR), `order-changes.js` (`chave(s)`), `matching-priority.js`
  (`Referência de viagem/pedido do provedor`), `order-import.js` (`Iniciar envio`), `fleet-ops-options.js`
  (`motoristas disponíveis`), `settings/navigator-app.hbs` (`aplicativo do motorista ... A Expedição atualiza`),
  `admin/navigator-app.hbs` (`motoristas`, `Link direto copiado.`, `Link da web copiado. Ele funciona por 30 minutos.`).
  `addon/components/modals/orchestrator-import.js` ganha aliases PT-BR para o novo modelo de planilha.
  Patch final: 588 arquivos, `patch_hash 2e8501610f5ba93516049a828acc7a4bfa8b94c8532dfbf51b1a37585bca0905`.
  B-02: `console/public/import-templates/Expedicao_Order_Import_Template.xlsx` substituído por planilha própria
  em PT-BR (abas `Pedidos` e `Instruções`, 46 colunas, comentários e dados de exemplo sintéticos brasileiros),
  sem `Fleetbase`/`FleetOps`/texto em inglês (0 ocorrências).
  Gate anti-regressão (V-02, decisão do CTO: zero inglês residual, sem waiver): `console/scripts/check-engine-ptbr.mjs`
  varre o `dist` pós-build (`engine-*.js` de todos os engines, sem `engine-vendor-*`, e `console-*.js`) e falha se
  sobreviver literal inglês conhecido (lista dos exemplos do TL/Design + resíduos RQA `Custom field`, `Pick a day`,
  `File Size`, `Counting…`, `Actions for`, `Changes affect sync`, `of 100`, `an SMS`, `Too late`, `Dirigindo para a esquerda`,
  `Nenhum driver`, `driver enviado`, `driver está obsoleta`, `Desistência`, `desistência`,
  `Fleetbase_Order_Import_Template`, `Live Fleet Map` + os 14 resíduos de `144bd8e1`, ex.: `Ofereça para`,
  `"driver":"drivers"`, `"Offer"`, `"1st","2nd","3rd"`, `saves ${`, ` free ${`, `Editar driver`,
  `Adicione seus drivers`, `"Processed":"Unprocessed"`, `Event marked processed.`, `Fuel transactions appear here`,
  `Provider trip/order reference`, `Iniciar upload`, `todos os drivers disponíveis`, `aplicativo de driver`,
  `Fleet-ops atualiza`, `Deep link copied`, `Web link copied. It works for 30 minutes.`) e padrões regex para
  plurais/interpolações compilados (`"driver":"drivers"`, `${"key"}${1===t?"":"s"}`, `` `${...}th` ``, `free ... driver(s)`,
  `saves ${`); CI passo `Gate PT-BR do engine` no job `console` e autoteste em
  `console/tests/node/engine-ptbr-gate.test.mjs` (5 testes; roda no self-test node:test do CI).
  (d) glossário oficial PT-BR (Design UX, 14 termos): Bill to→Faturar para, Bed Length→Comprimento da caçamba,
  Body Type→Tipo de carroceria, Staging→Em preparação (valor `staging` preservado), Breakdown→Quebra,
  Flatbed→Plataforma, Flatbed / Step-deck→Plataforma / Prancha rebaixada, Unmatched→Não conciliadas/Sem correspondência,
  Fallback→Alternativa, Chat→Conversa, Heading→Rumo, Neighborhood→Bairro, Play→Reproduzir,
  Fall Back to Google→Usar o Google como alternativa, Create and dispatch→Criar e despachar;
  (e) correções finais de literais visíveis restantes em getters/ternários/labels (ex.: "No carrier is connected yet…",
  "No drivers yet…", "No load limit set for this vehicle", "No stop yet", "No changes yet", "No address was found there…",
  "The order stays as it was.", "No driver assigned", "Not yet→Ainda não", "Queued→Na fila", "Completed→Concluído",
  "No proof→Sem comprovante", "no ETA→Baixa confiança no ETA" etc.), preservando marcas: Leaflet, Google Maps, Valhalla.
  Inclui também mensagens de erro/estado em "Failed to load"/"Unable to load"/"Could not load"/"Search failed" (traduzidas em PT-BR),
  "No vehicle linked"→"Nenhum veículo vinculado" e o exemplo de tarifas "Cidade central: 2,50 por km…".
  Corrige a regressão do filtro `fits` (chave/filtro preservados `fits`, só o rótulo traduzido), fecha literais visíveis
  restantes de RQA/D-02 (None, Pickup/Drop-off, Draft, Empty, datas Hoje/Amanhã/Ontem, Assign, View activity, etc.),
  erros internos em inglês dos serviços de rota/movimento e mantém os aliases de importação do orquestrador intactos.
  Rodada final (revisão QA/RQA de 31/12): restaura a atribuição legal literal AGPL/upstream nos 3 templates
  (`public-inspection.hbs`, `tracking-page.hbs`) e o comentário de licença de `operations/scheduler/index.hbs`;
  traduz os empty states/botões restantes (`filteredTitle`/`filteredDescription`/`primaryText`/`Refresh`/criação),
  resíduos JS visíveis (paradas, tempos relativos, capacidades, contagens, datas, revisão de combustível),
  corrige "Desistência"→"Entrega" e "Retornar"→"Retorno" nas paradas de entrega/retorno (glossário/yaml) e
  neutraliza "Fleet-Ops" visível residual (toasts, fallback, menu de topo e mensagem de carregamento);
  `pt-br.yaml` normaliza também os valores visíveis `driver(s)`→`motorista(s)` e `Desistência/desistência`→
  `Entrega/entrega` (preservando placeholders `{driver}`/`{driverName}` e a chave técnica `driver_pay`).
  Rodada RQA/Design (D-02/D-03): pluralizações/interpolações visíveis em PT (`parada(s)`, `item(ns)`,
  `arquivo(s)`, `chave(s)`, `campo(s)`, `alteração(ões)`, `dia(s)`, `restante(s)`, `dia da semana`/meses),
  `Left`→`Restante`, `about`→`cerca de`, `an SMS`→`SMS`, `Pick a day`→`Escolha um dia`,
  `File Size`→`Tamanho do arquivo`, `Edit:`→`Editar:`, `Attach`→`Anexar`, `Counting…`→`Contando…`,
  `Actions for`→`Ações para`, `of 100`→`de 100`; `driver` em texto PT→`motorista`; `desistência`→`entrega`;
  `denyAccess({module:'Fleet-Ops'})`→`'Expedição'`; template de importação servido local em
  `console/public/import-templates/Expedicao_Order_Import_Template.xlsx` (planilha PT-BR sem marca, ver B-02 acima);
  `app/components/device/panel-tabs/{events,sensors,vehicle}` do pacote engine alinhados ao addon em PT-BR.
  Rodada Design/QA/RQA pós-`8f3ac458` (B-02): o bundle real do engine ainda exibia inglês visível e mistraduções —
  preview IA (`Cancelled`/`Ready`/`Needs info`→`Cancelado`/`Pronto`/`Faltam informações`), status e diagnóstico de
  provedor (`Syncing`/`Needs attention`/`Configured`→`Sincronizando`/`Precisa de atenção`/`Configurado`,
  `Run Test`→`Executar teste`, `Testing provider credentials...`→`Testando credenciais do provedor...`,
  `Sandbox / test account`→`Ambiente de teste / conta de teste`, `Production`→`Produção`, `Sync job`→`Tarefa de
  sincronização`, `Environment`/`Host`/`Authentication`→`Ambiente`/`Servidor`/`Autenticação`), abas do drawer do mapa
  (`Routes`/`Places`/`Positions`/`Geofences`→`Rotas`/`Locais`/`Posições`/`Cercas`, com `TAB_PAGES`, contagens e
  `setCount` alinhados aos títulos PT-BR), rótulos de geofence (`Entered`/`Exited`/`Dwelled`→`Entrada`/`Saída`/
  `Permanência`, chaves `geofence.*` preservadas), dimensões (`Length`/`Width`/`Height`→`Comprimento`/`Largura`/`Altura`),
  HUD/status (`Late`→`Atrasadas`, `None`→`Nenhuma`/`Nenhum`, `Published`→`Publicado`, `Synced`→`Sincronizado`),
  fallbacks/rótulos (`Book`→`Reservar`, `Unattached`→`Não vinculado`, `Requested dates `→`Datas solicitadas `,
  ` Border Color`→` Cor da borda`, `Latitude, longitude`→`Ex.: -23.5505, -46.6333`, `Unnamed resource`→`Recurso sem nome`,
  `Someone`→`Alguém`, `Resource`→`Recurso`, `Maintenance`→`Manutenção`, `Attached asset`→`Ativo vinculado`),
  fraseado `operadora`→`transportadora` (47 ocorrências no engine), `Livro`/`Livros`→`Reservar`/`Reserva automática`,
  `HEC`→`Previsão`, `Claro`→`Limpar`, `Devido`→`Vencimento`, `Desanexado`→`Não vinculado(s)` e ajustes de texto do
  onboarding/combustível/telemática; `Unknown Engine` é nome de classe interna e permanece. O gate
  `check-engine-ptbr.mjs` ganha `KNOWN_FLEETOPS_ENGLISH` (37 literais B-02) e `KNOWN_FLEETOPS_PATTERNS`
  (`operadora`, `Livro(s)`, `HEC`), cobrados no bundle do `fleetops-engine` (sem afetar outros engines), com
  autoteste ampliado para 7 testes; `console/translations/pt-br.yaml` também corrige os termos D-03 herdados do
  lote automático (`projeto de lei para`→`Faturar para`, `Cair pra trás`→`Alternativa`, `Bater papo`→`Conversa`,
  `Folheto`→`Leaflet`, `Estádios`→`Stadia`, `Azulejos`→`Blocos do mapa`, `Luz`→`Claro`, `Fracassado`→`Falhou`,
  `HEC`→`Previsão`, `Habitar`→`Permanência`, `Hospedar`→`Servidor`, `Devido`→`Vencimento`, `Publicado`→`Emitida`
  em notas, `Unid`→`Itens`, `Lenda`→`Legenda`, `Encomendar eventos`→`Ordenar eventos`, `Desanexado`→`Desvinculado`).
  Patch final: 588 arquivos, `patch_hash 2e8501610f5ba93516049a828acc7a4bfa8b94c8532dfbf51b1a37585bca0905`.
  Rodada glossário oficial + B-03 (Design/QA/RQA de 31/12): comentários JS/HBS corrompidos por tradução automática foram
  restaurados ao upstream (18 arquivos que só tinham comentário alterado saíram do patch; total 627). Aplicado o glossário
  PT-BR de 14 termos e literais visíveis (`Bill to`→Faturar para, `Bed Length`→Comprimento da caçamba, `Body Type`→Tipo
  de carroceria, `Staging`→Em preparação, `Breakdown`→Quebra/detalhamento, `Flatbed`/`Step-deck`→Plataforma/Prancha
  rebaixada, `Unmatched`→Não conciliadas/Sem correspondência, `Fallback`→Alternativa, `Chat`→Conversa/Conversar,
  `Heading`→Rumo/Título, `Neighborhood`→Bairro, `Play`→Reproduzir, `Fall Back to Google`→Usar o Google como alternativa,
  `Create and dispatch`→Criar e despachar), com literais das listas QA/Design em `.hbs`/`.js` e `ordem`/`Motoristas` etc.;
  `Navigator` visível→Aplicativo do motorista (0 `Navigator`; `App do motorista` também alinhado), `Orchestrator`→Orquestrador
  (incl. logs `[Orquestrador]`), `Avaliação incomparável`→Revisar não conciliadas, `order-status` PT em `pt-br.yaml`
  (Criado/Pronto/Despachado/Iniciado/Concluído/Cancelado), `live-map.card.heading`/`resource-summary.facts.heading`→Rumo,
  `resource.chat-*`→conversa, `menu.navigator-app`→Aplicativo do motorista. O engine ganha `humanizeStatus`/chips PT
  (`Criado/Despachado/Concluído/Padrão`, `N ativo(s)`), badge `Detalhes` via `order-status.dispatched` e datas pt-BR via
  `setDefaultOptions({locale: ptBR})` em `console/app/instance-initializers/date-fns-locale.js` + helper `format-date-fns`.
  Patch novo do chrome `@fleetbase/ember-ui@0.5.0` (256 arquivos; `patch_hash cbc2c5e78c925795d6e9b4651ae22a5048eaffd0553fb303149a61fbc883ab47`)
  traduz o chrome hardcoded (`All records`→Todos os registros, `pinned left/right`, `columns · hidden`, `Advanced · AND/OR`,
  `More actions`, `Click to copy`, `New tab`, `Jump to a … page`, `Comments did not load`/`The rest is fine`/`Try again`,
  `Find a setting`, `Open as tab`, `Split`, `Search`, `Home`, `Workspace Home`, `Edited`, `Clean all`, paginação `1–N de M`,
  menus do topo/workspace/dock, folha de atalhos, paleta de comandos, comentários/atividade, chat e humanização de status
  PT em `safe-humanize`/`smart-humanize`). Patch `@fleetbase/ember-core@0.5.2` (20 arquivos;
  `patch_hash c80a7c8c12c9e3aa66695fb7c30389e2d889142f33c6d701eb9da5f2b6f0e7b0`): workspace padrão `Área de trabalho` e
  `humanizeRouteSegment` com rótulos PT (Início/Configurações/Conta/Gestão/Motoristas/etc para crumbs/tabs). Patch
  `@fleetbase/ledger-engine@0.2.0` (160 arquivos; `patch_hash 9ea73668b21e2e05910b31a4e5eee4ad33e6abb6010c68552dd4f4f937559695`):
  shim da extensão em PT (`Fatura/Faturas`, carteiras, transações, relatórios e widgets). Gate V-02 ampliado:
  `KNOWN_FLEETOPS_ENGLISH`/`KNOWN_FLEETOPS_PATTERNS` (B-02+B-03/glossário: `Dispatched`, `Navigator`, `Orchestrator`,
  `N active` etc), `KNOWN_CONSOLE_ENGLISH` (`Invoice`/`Invoices`) e `KNOWN_VENDOR_ENGLISH`/`KNOWN_VENDOR_PATTERNS`
  (chrome do vendor principal `assets/vendor-*.js`), 9 testes `node:test`.

  Rodada RQA/QA/Design + O-1 Segurança pós-`907f8216`: `@fleetbase/ember-ui@0.5.0` (256 arquivos; `patch_hash cbc2c5e78c925795d6e9b4651ae22a5048eaffd0553fb303149a61fbc883ab47`) fecha os resíduos visíveis do vendor em PT-BR (hunks parciais `activity-feed`/`docs-panel-content`/`dock-customizer` — inclusive aria-label `Activity`→Atividade; componentes hardcoded de exclusão, upload de imagem, mapa, notificações, `Select All/None`, `Waiting for you`, `Select one or more teammates`, comentários/conversa, verificação de e-mail, relatório, licença; `New Chat`→Nova conversa, `Search Input`/`Search`→Campo de busca/Buscar, `Canvas Settings`→Configurações da tela, `Organization settings`→Configurações da organização, `Home`→Início, `Refresh`→Atualizar, `Powered by`→Desenvolvido por; atributos `@name`/`@helpText`/`@text`/`@label` e listas/editor de texto/query builder/report builder em PT-BR; mensagens do chat/erro/notificação) e corrige o O-1 (TDZ): `chosenLocale = locale ?? ptBR` movido para depois da desestruturação em `helpers/format-date-fns.js`, com teste `node:test` que invoca o helper e valida `31 de dezembro de 2026`; `components/layout/resource/tabular.js` concorda `1 fixada à esquerda`/`N fixadas`; `fileQueueColumns`/`modals` do `ember-core@0.5.2` (20 arquivos; `patch_hash c80a7c8c12c9e3aa66695fb7c30389e2d889142f33c6d701eb9da5f2b6f0e7b0`) em PT-BR (`Importar ... com planilhas`, `Iniciar importação`, ações em massa, exportar/baixar, notificações de sessão/autenticação, criação de campo/relatório, `Expedicao_${templateModelName}_Import_Template.xlsx` sem marca do fornecedor) e `@fleetbase/ledger-engine@0.2.0` (160 arquivos; `patch_hash 9ea73668b21e2e05910b31a4e5eee4ad33e6abb6010c68552dd4f4f937559695`) traduz integralmente templates/atributos/menus/controllers/fallbacks JS do ledger (Faturas, carteiras, contas, lançamentos, relatórios, gateways, modais, `The report couldn’t load.`→Não foi possível carregar o relatório, `Try again`→Tentar novamente, `Unable to load...`/`Failed to load...`, `Balanced`→Equilibrado, `As of`→Em, etc.) e o menu de cabeçalho vira `Financeiro` com atalho `Faturas` (decisão do TL, ledger mantido no menu). Engine `@fleetbase/fleetops-engine@0.8.1` (588 arquivos; `patch_hash 2e8501610f5ba93516049a828acc7a4bfa8b94c8532dfbf51b1a37585bca0905`) corrige `0 de 2 paradas feito`→`feitas`; `check-engine-ptbr.mjs` amplia `KNOWN_VENDOR_ENGLISH/PATTERNS` e ganha `KNOWN_LEDGER_ENGLISH/PATTERNS` próprios do bundle do ledger + heurística de nós de texto `[1,"…"]` fora das listas fechadas em vendor/ledger (com catálogo de tradução removido), 12+ testes `node:test` (inclui helper `format-date-fns`); saída local: `OK check-engine-ptbr: 7 bundles sem 246 literais e 35 padrões ingleses conhecidos.`

- Conta/segurança: `console/app/controllers/console/account/organizations.js` passa a usar chaves
  `console.account-organizations.*` (PT-BR em `translations/pt-br.yaml`; textos en-US preservados em
  `translations/en-us.yaml` como fallback dos testes); `console/app/controllers/auth/verification.js`
  usa `auth.verification.*` (PT-BR/en-US); valores EN restantes no `pt-br.yaml`
  (`auth.confirm-email-change.message-text`, `install.not-configured-{title,message}`,
  `vehicle-papers.form.renew-note{,-no-end}`) traduzidos; seletor de idioma restrito a pt-BR (`locale.js`,
  `language.js`) para não expor o catálogo en-US com nomes do fornecedor.
- Guarda A-1: `scripts/ci/license_gate.py` exige a atribuição legal literal AGPL/upstream nos 3 pontos do
  patch do engine (`public-inspection.hbs` ×2, `tracking-page.hbs` ×1) e em `app/index.html`/`auth-shell.hbs`,
  e reprova `Expedição Pte`/`Expedição/Expedição`/`Expedição's dual AGPL` (self-test com 13 mutações).
- Paleta/marca: `console/app/styles/marca.css` (só tokens de cor `--fb-*` do `@fleetbase/ember-ui`, em
  claro/escuro, na paleta Nexus; importado no fim de `console/app/styles/app.css`), `console/app/utils/marca.js`
  (rampa de acento validada pelo servidor em `marca.rampa_accent.{claro,escuro}` → `--fb-primary*`,
  `--fb-accent*`, `--fb-auth-link*`, `--fb-focus`, só hex; favicon e título do contexto), `console/app/initializers/marca.js`,
  `console/app/adapters/brand.js` (marca do contexto P3.1 `GET /api/v1/expedicao/console/context` em vez de
  `/settings/branding`), `console/app/serializers/brand.js` (normaliza o sub-objeto `marca` do contexto para o
  model Brand e aplica paleta/favicon/título), `console/app/models/brand.js`.
- Marca/legal: `console/app/components/logo-icon.{hbs,js}` (sem `alt="Fleetbase"` nem fallback do fornecedor;
  logo/nome do contexto, fallback "Expedição"), `console/app/components/layout/auth-shell.{hbs,js}` (mesma
  estrutura/classes do upstream; rodapé com a atribuição nominativa literal e links legais same-origin; rótulos
  PT-BR; marca em `<header>` para o landmark), `console/app/components/layout/auth-shell/locale.{hbs,js}` (rótulos
  PT-BR do menu de idioma e nome acessível = texto visível),
  `console/app/components/layout/auth-shell/steps.{hbs,js}` (mesmos pontos do upstream com o texto para leitor de
  tela em PT-BR, "Etapa X de Y") e o rodapé estático `#nexus-legal-links` de `console/app/index.html` com a mesma
  atribuição. `index.html` também remove `maximum-scale=1` do viewport (axe `meta-viewport`; sem mudança visual).
- `pt-br.yaml`: `auth.login.heading-app` = "Acessar {appName}"; o logo do contexto só aceita URL same-origin
  (`/...`) ou `data:image/...` (parecer AppSec O3), senão cai no nome textual.
- Bloqueio de segurança (sem redesenho): `console/app/templates/console/admin.hbs`,
  `console/app/templates/console/account/organizations.hbs`, `console/app/templates/console/settings/two-fa.hbs`
  (recurso indisponível) e remoção de `UpdateNotice`/`TwoFaEnforcementAlert` de `console/app/templates/console/home.hbs`.
- Rotas removidas do router (O1, segurança): `console/app/router.js` e `console/router.map.js` não registram mais
  `console.admin*` (admin/config/branding/oauth/orgs/schedule/etc.), `auth` legado (`forgot-password`,
  `reset-password`, `two-fa`, `verification`, `confirm-email-change`, `verify-contact`), `account.organizations`
  nem `settings.two-fa`; `router.map.js` também remove `install`, `onboard`, `invite`, `oauth`/`oauth-callback` e
  `portal-login`. Ficam só `auth.login`, `console.home/notifications`, `account`/`settings` virtuais e a página
  pública `/~/...`; `/source`, `/licenses` e `/legal/*` são páginas do Nexus fora do console.
- Escopos de Configurações (`console/app/instance-initializers/register-settings-scopes.js`): removidos
  `console.settings.two-fa`, `console.account.organizations`, o escopo/`registerWindowDocs` de `console.admin`
  e os helpers mortos `adminPage`/`ADMIN_DOCS`/`adminDocsFor` (nada no trilho de conta/configurações aponta
  para rota removida — achado R2 do RQA); o item de conta usa `console.account-auth.page-title` (PT-BR).
  Testes ajustados ao mapa Nexus (`console/tests/unit/router-test.js` e
  `console/tests/unit/instance-initializers/register-settings-scopes-test.js`).
- Bundle/chunk admin (O1): `console/lib/admin-file/index.js` deixa de gerar `assets/@fleetbase/console-admin-*.js`
  e `<meta name="fleetbase:admin">`; em produção os componentes de `console/app/components/admin` saem do bundle
  do console (em dev/testes continuam como antes).
- Link legal literal restaurado: "Sobre e licenças" (`/licenses`) em `console/app/index.html` e
  `console/app/components/layout/auth-shell.hbs` (igual ao baseline P3.0.3).
- Login sem rotas removidas (achado R1 do RQA): `console/app/templates/auth/login.hbs` deixa de oferecer as
  ações de recuperação de senha/2FA/verificação (links "Esqueceu sua senha?", "Enviar link de redefinição" e
  a etapa alternativa "Tentar de outra forma", que não existe no console Nexus) e `console/app/controllers/auth/login.js`
  não redireciona mais para `auth.forgot-password`, `auth.verification`, `auth.two-fa` nem `onboard`:
  resposta com `twoFaSession` mostra `auth.login.two-fa-unavailable` ("A verificação em duas etapas não está
  disponível neste console."), conta não verificada/pedido de redefinição mostram os avisos traduzidos
  `auth.login.unverified-notification`/`auth.login.password-reset-required` no próprio formulário; ações
  `forgotPassword`, `sendUserForEmailVerification`, `sendUserForPasswordReset`, `transitionToOnboard`,
  `showWays`/`usePassword` removidas; chave nova `auth.login.two-fa-unavailable` em `en-us.yaml`/`pt-br.yaml`;
  testes unitários do controller ajustados (`console/tests/unit/controllers/auth/login-test.js`).
- Rodada final QA/RQA/Design pós-`32ffc3f5` + decisão legal do CTO: os 3 arquivos legais do `@fleetbase/ember-ui`
  (`modals/fleetbase-legal-notice.hbs` e `fleetbase-attribution.{hbs,js}`) voltam ao literal upstream em inglês
  (`Fleetbase Pte. Ltd.`, AGPL/comercial, 4 links oficiais), protegidos do brand swap e do sanitize; a isenção de
  host `fleetbase.io` vale só dentro do bloco legal (3 ocorrências: ícone + links licensing/commercial; os 4 links
  oficiais incluem os 2 `github.com/fleetbase`) e qualquer `fleetbase.io` fora dele continua reprovando
  (`sanitize-dist-hosts.mjs` + teste dedicado). O crédito de atribuição preserva `Fleetbase` e sanitiza hosts.
  Tradução completada no vendor/ledger/engine (`notification-panel`, `report-builder`, `org-invitation`,
  `custom-fields-manager`, `activity-log`, `comment-list`, `chat-tray`, `resource-context-panel`, badges/copy do
  ledger, `humanize` de status/tipos/português no `status-labels`, booleanos Sim/Não nas tabelas, títulos de páginas
  do ledger em PT literal no `extension.js`, labels de ambiente/gateway, `activity/logic-builder`, `sheet-pills`,
  `tracking`, `assign-candidates`, `order-details`, `carrier/hub`, `fuel-transaction-action`, SQL/aliases de importação
  restaurados aos identificadores funcionais) e identifica correções funcionais (comparações/`sort`/`queryParams`/
  `resource.set`/classes CSS/`endsWith('not found')`/`not null`/enum de rastreamento) revertidas para não quebrar
  filtros, ordenação, classes e payloads. Gate V-02 ganhou `englishJsUiCandidates` (heurística de literais JS de UI:
  `label`/`title`/`name`/`text`/`message`/`body`/`description`/`placeholder`/`helpText`/`acceptButtonText`/
  `confirmTitle`/`confirmBody`/`aria-label`/`@tip`/`notifications.*`) para vendor/ledger/engine, `LEGAL_LITERAL_EXCEPTION`
  estrita ao bloco legal, allowlist técnica (fontes, países/moedas, aliases de importação) e 20 testes `node:test` no total;
  fixtures locais corrigidos (respostas de notificações/chat/dashboards, dados de mapa/veículos/motoristas, tabelas do
  Financeiro e painel de notificações) para capturas reais nos 2 temas. Patch final: `ember-ui` 255 arquivos
  `patch_hash cbc2c5e78c925795d6e9b4651ae22a5048eaffd0553fb303149a61fbc883ab47`; `ember-core` 20 arquivos
  `patch_hash c80a7c8c12c9e3aa66695fb7c30389e2d889142f33c6d701eb9da5f2b6f0e7b0`; `ledger-engine` 160 arquivos
  `patch_hash 9ea73668b21e2e05910b31a4e5eee4ad33e6abb6010c68552dd4f4f937559695`; `fleetops-engine` 588 arquivos
  `patch_hash 2e8501610f5ba93516049a828acc7a4bfa8b94c8532dfbf51b1a37585bca0905`.
- Rodada final (revisão TL/RQA pós-`75ebcfab`): corrige também `canvas-stop.hbs` ("Coleta … para N entregas. Os itens pertencem à parada em que são deixados.") e `order-changes.js` (labels `janela de tempo` e fallback `Conforme o pedido`), além de validar no patch aplicado em tarball limpo e no artefato real os 13/14 pontos de atributos/headings e a varredura ampliada de literais (`Fracassado`/`folheto`/`Pickup`/`Drop-off`/`None`/`Empty`/`A file`/`km to go`/`Assign` = 0 como literais visíveis); `NATIVE_FORM_TITLES` em PT-BR, `fits` preservado.
- Rodada final consolidada (reforço do CTO `7974f0bf`): o `fleetbase-legal-notice.hbs` remove o ícone remoto (`fleetbase.io/images/filled-icon.png`);
  o `sanitize-dist-hosts.mjs` mantém a isenção de host estrita aos 4 links oficiais (`OFFICIAL_LEGAL_LINKS`: 2 `fleetbase.io/licensing*`
  + 2 `github.com/fleetbase/*`) com teste que prova que host extra dentro do bloco legal também é sanitizado e que só 2 ocorrências
  `fleetbase.io` sobrevivem (links oficiais; crédito de atribuição sanitiza `licensingUrl`). Traduzidos os literais novos da QA:
  vendor `label:"Configuration"`→Configuração, `Calculate Days Between Dates`→Calcular dias entre datas, `Safe Division`→Divisão segura,
  botão `Use`→Usar, `acceptButtonText:"Done"` do metadata-editor→Concluído (permanece `Done` no modal jurídico/atribuição protegido),
  Leaflet `Zoom in`/`Zoom out`/`Marker`→Ampliar/Reduzir/Marcador (sanitize) e ledger `label:"Configuration"`→Configuração. Gate V-02:
  exceção de literal legal escopada por módulo (`splitLegalSegments` em `fleetbase-legal-notice`/`fleetbase-attribution` via `allowLegal`;
  fora do módulo, `Done`/`Open source...` reprovam), listas novas de vendor/ledger/Leaflet/posicional `"Use"`, e teste CLI prova rc≠0
  com residual e rc=0 limpo (23 testes `node:test`). Patches finais: ember-ui 256 arquivos
  `patch_hash cbc2c5e78c925795d6e9b4651ae22a5048eaffd0553fb303149a61fbc883ab47`; ledger 160 arquivos
  `patch_hash 9ea73668b21e2e05910b31a4e5eee4ad33e6abb6010c68552dd4f4f937559695`; fleetops 588 arquivos
  `patch_hash 2e8501610f5ba93516049a828acc7a4bfa8b94c8532dfbf51b1a37585bca0905`; ember-core 20 arquivos
  `patch_hash c80a7c8c12c9e3aa66695fb7c30389e2d889142f33c6d701eb9da5f2b6f0e7b0`.
- Rodada final consolidada pós-varredura ampla QA/RQA e marca visível: `fuel-transaction.js` `purchaseGroups` 100% PT (`Compra`,
  `Indisponível`, `Valor`, `Quantidade`, `Forma de pagamento`, `Odômetro`, `Número da fatura`, `Alíquota/Taxa de IVA`, `Posto`, `Cidade`,
  `Número interno/da estrutura/da viagem/de série`, `Indicativo`); `order/panel-header` (`Despachado/Agendado/Criado`); fallbacks
  `Cliente`/`Transportadora` e placeholder `Rua, complemento, CEP, coordenadas`; `tracking` (`Não atribuído`/`Aguardando sinal de GPS`/
  `Aguardando início`); `assign-facilitator` (`Fornecedor/Pessoa`); `fuel-transaction-action` (`Posto indisponível`); `issue/details`
  (`Não atribuído`); `onboarding` (`Portal do cliente`); `order-import` (`Processando...`); status de telemetria e filtros
  (`Criado entre`, `Última atualização entre`, `ID da carga`, `Motorista/Veículo`); `assign-candidates` `off-line`; telas de
  dispositivo com `connectionLabel` PT (`On-line/Off-line/Off-line recentemente/Nunca conectado/Off-line há muito tempo`), sem
  `online/offline` visíveis; brand visível neutralizada (`Buscar...`, `Oculto`, `preparam a operação`, `Criando pedido...`, `Bem-vindo`,
  `Tarifas de serviço definem como a operação precifica...`, `Na operação`, telemática/eventos com `a operação`; literal legal obrigatório
  de atribuição preservado em `public-inspection`/`tracking-page`). Hashes finais: ember-ui 256 `patch_hash
  cbc2c5e78c925795d6e9b4651ae22a5048eaffd0553fb303149a61fbc883ab47`; fleetops 588 `patch_hash
  2e8501610f5ba93516049a828acc7a4bfa8b94c8532dfbf51b1a37585bca0905`; ledger 160 `patch_hash
  9ea73668b21e2e05910b31a4e5eee4ad33e6abb6010c68552dd4f4f937559695`; ember-core 20 `patch_hash
  c80a7c8c12c9e3aa66695fb7c30389e2d889142f33c6d701eb9da5f2b6f0e7b0`.
- Ajuste final da varredura: `live-operations.js` (`On-line/Off-line` e `fleetSize` em PT `motorista(s)/veículo(s)`) e `order-details.js` (`driverCaption` `On-line/Off-line`), fechando `online/offline` visíveis; `fleetops` patch_hash final `2e8501610f5ba93516049a828acc7a4bfa8b94c8532dfbf51b1a37585bca0905`.
- Rodada final consolidada (decisão CTO `324c7fde`, pareceres QA/Design/RQA): fecha os resíduos finais de inglês e o layout/contraste AA do selo legal.
  - Vendor `@fleetbase/ember-ui@0.5.0`: `coordinates-input` `Lookup`/`Done` → `Buscar`/`Concluído`; `signature-pad` `undoLabel`/`doneLabel` → `Desfazer`/`Concluído`; `report-builder` `JOIN_TYPES` (Interna/Esquerda/Direita/Completa) e `OPERATORS` (Contém/Não contém/Em lista/Fora da lista/Vazio/Preenchido, valores SQL preservados); `resource-descriptors/core` `Owner`/`Members`/`Timezone` → `Responsável`/`Membros`/`Fuso horário`; `tip-tap-editor` (Itálico/Sublinhado/Tachado/Sobrescrito/Subscrito/Título 1–3/Padrão/Título/Fonte/Alinhar/Parágrafo/Citação/Bloco de código/Inserir linha horizontal/Negrito/Inserir vídeo do YouTube) e `template-builder` `Insert Formula` → `Inserir fórmula`.
  - Ledger `@fleetbase/ledger-engine@0.2.0`: modal de reembolso/histórico `Customer Email` (2×) → `E-mail do cliente`, `Customer Refund Link` → `Link de reembolso do cliente`, título `Refunds ${invoice.number}` → `Reembolsos ${invoice.number}`; formulários `Code` → `Código`, `Customer` → `Cliente`, `Owner UUID` → `UUID do proprietário`, `Currency` → `Moeda`.
  - Novo patch `@fleetbase/fleetops-data@0.2.6` (`console/patches/@fleetbase__fleetops-data@0.2.6.patch`, 1 arquivo): `addon/models/service-rate.js` traduz `Distance rule` → `Regra de distância` e `Fallback distance` → `Distância alternativa` (valores de unidade/tipo preservados).
  - `@fleetbase/ember-core@0.5.2` (21 arquivos): `services/theme.js` sincroniza `document.documentElement.dataset.theme` com `document.body.dataset.theme`, impedindo que variantes `dark:` do Tailwind vazem no tema claro (corrige contraste das células/links/traços das tabelas do engine no claro).
  - CSS `console/app/styles/marca.css` + observador em `console/app/utils/marca.js`: o canvas (`body:has(#nexus-legal-links) .console-canvas`) termina acima do rodapé legal pela altura medida em runtime (`--nexus-legal-height`), eliminando a sobreposição do rodapé fixo sobre taskbar/mapa (B-05); no telefone (≤640px) a `.fb-phone-tabbar`, a `.fb-phone-sheet` e os popovers fixos sobem a mesma altura (`bottom: var(--nexus-legal-height)` / `calc(var(--fb-phone-tabbar) + var(--nexus-legal-height))`); contraste AA (B-06): `.fb-view-switch-count { opacity: 1 }` (remove o 4,43:1), `.resource-summary .resource-summary-button.is-primary { color: var(--fb-primary-fg) }` (corrige o botão `Abrir` escuro), atribuição do Leaflet no tema escuro com pastilha escura e links claros (`#171717`/`#a1a1a1`/`#e5e5e5`).
  - Gate V-02 `console/scripts/check-engine-ptbr.mjs`: novas famílias vendor/ledger (`Lookup`/`Undo`/`Done`/`Distance rule`/`Fallback distance`/`Owner`/`Timezone`/`Members`/`JOIN`/`OPERATORS`/tip-tap, `Customer Email`/`Customer Refund Link`/`Refunds ${…}`), heurística de **atributos posicionais compilados** (`["@name","@helpText"],["Customer Email",…]`, `["@text",…],["Lookup",…]`), varredura de CSS do selo legal (reserva do canvas/`--nexus-legal-height`, contraste dos pares de tokens AA ≥4,5:1 nos 2 temas, contador, botão primário e Leaflet escuro) e exigência de sincronização de `<html data-theme>` no vendor; exceção legal estrita ao módulo `fleetbase-legal-notice`/`fleetbase-attribution` (segmento legal ignorado nas heurísticas; fora dele reprova). Testes `node:test` ampliados (25 no total, inclui casos dos novos literais/atributos posicionais, CSS e CLI rc≠0 antes de rc=0).
  - Hashes finais: `@fleetbase/ember-ui@0.5.0` 256 arquivos `40fb2491ed520deb7524cc4f344a0cdd69e7eb5803c0b59f92a61ef3d1ba0536`; `@fleetbase/ember-core@0.5.2` 21 arquivos `18a6f83f0ba9df3fefe92b89fca5d11c2ca54975002482d52a89108bffd897a1`; `@fleetbase/fleetops-data@0.2.6` 1 arquivo `610819a247be2950a47a954c0d21790556e95d79ff3866c1bf9d01307bac2c97`; `@fleetbase/fleetops-engine@0.8.1` 588 arquivos `2e8501610f5ba93516049a828acc7a4bfa8b94c8532dfbf51b1a37585bca0905`; `@fleetbase/ledger-engine@0.2.0` 160 arquivos `5dd4295383e1209218cc334cef85a27759321f14219c1044970e8405907b713a`.
- Rodada B-08 (decisão CTO `490c028e`, um push pequeno e estritamente limitado): removido o link de "Ajuda e suporte" para `github.com/fleetbase/fleetbase/issues` (`ember-ui/addon/components/layout/header.js`); removidos o changelog remoto e as chamadas `api.github.com/repos/fleetbase/fleetbase/releases` (`whats-new.js`/`whats-new.hbs`/`modals/changelog.js`, com aviso local neutro); gate V-02 exige zero `github.com/fleetbase`/`api.github.com` fora do bloco legal e exatamente as 2 URLs oficiais `github.com/fleetbase/fleetbase` e `.../blob/main/LICENSE.md` dentro do bloco legal (termos + verificação estrutural do vendor; testes `node:test` 26). `@fleetbase/ember-ui@0.5.0` 256 arquivos, `patch_hash b0e98d649dd2d0b4855219dec27de5881c9d81cee1d448eec7d5383773dd3dad`.
- `MODIFICATIONS.md` (esta entrada).

**Fora do diff:** boot/SRI (PR #17, `c6d56106`); rota `/sobre-e-licencas`; tokens/ícones/componentes do escopo anterior.

## 2026-12-30 — P3.0: base AGPL do console Ember Fleet-Ops (staging sintético)

**Origem e pinos**
- Console `console/` reincorporado de `fleetbase/fleetbase @ bf22d4315b424a21f9eaea20916e96309162c832`
  (diretório `console/`, AGPL-3.0-or-later), com dependências fixadas em
  `console/pnpm-lock.yaml` (lockfileVersion 9.0, `packageManager` `pnpm@11.0.9`).
- Submódulos adicionados/fixados por commit em `.gitmodules`/`UPSTREAM.md`:
  `packages/ember-core @ 0d9d86aa420f4e8b5563df6a77e08cb212ff9f16`,
  `packages/ember-ui @ 49c9046ced410abfc7cc9206e8cd7ec3a12102ea` e
  `packages/fleetbase-extensions-indexer @ db26b8add36a53345997fe6263ef5b6a151c712f`.
- Build/imagem do console substituem os arquivos upstream não fixados:
  `docker/console/Dockerfile` e `docker/console/nginx.conf`; removidos
  `console/Dockerfile`, `console/Dockerfile.server-build`, `console/nginx.conf`
  e `console/app.yaml`. Imagem `nexus-expedicao-console` construída no CI da
  zona, multi-arch, publicada por `sha-<commit>` e digest, com SBOM CycloneDX
  `sbom-console.cyclonedx.json`; `LICENSE`/`NOTICE`/`THIRD_PARTY_NOTICES.md`
  entram na imagem em `/fleetbase/licenses/`.

**Security defaults e marca (P3.0)**
- Console removido de rotas de self-signup/onboarding/join/social: `router.js`
  não expõe `install`, `onboard`, `invite`, `oauth`/`oauth-callback` nem
  `portal-login`; o fluxo de onboarding vira no-op; login não carrega provedores
  sociais, não cria organização e não redireciona para onboarding/install; o
  inicializador de runtime engines/registry hospedado não busca manifesto
  externo; widget de blog/GitHub externos removidos.
- Defaults hospedados/registry removidos: `console/config/environment.js` troca
  os placeholders `flb-assets...` por SVGs inline locais, remove o default
  público `router.project-osrm.org` e mantém `DISABLE_FLEETBASE_ATTRIBUTION`
  ligado por padrão; `console/environments/.env.production` e
  `console/fleetbase.config.json` apontam para a API same-origin do BFF
  (`API_HOST=`, namespace `api/v1/expedicao/console`) sem host hospedado.
- Marca visível trocada por "Expedição"/placeholder neutro: título,
  `site.webmanifest`, ícone SVG neutro, README do console, tradução `pt-br` e
  strings visíveis; logos/favicons binários Fleetbase removidos. A atribuição
  legal permanece em `NOTICE`/`UPSTREAM.md`/tela de fontes (P3.2 concluirá
  tokens/tema e PT-BR completo).
- Build do console limpa o `dist` de defaults hospedados herdados das dependências
  Ember/engines (`console/scripts/sanitize-dist-hosts.mjs`): origens
  `flb-assets`/S3, `api.fleetbase.io`, `registry.fleetbase.io` e
  `router.project-osrm.org` viram caminhos locais antes da precompressão, tanto
  no job `console` do CI quanto em `docker/console/Dockerfile`; o gate falha se
  sobrar qualquer um deles.
- `docker/console/nginx.conf`: CSP estrita (`default-src 'self'`, sem
  `unsafe-eval`/script inline/externo, `frame-ancestors 'none'`,
  `base-uri 'none'`, `object-src 'none'`, `connect-src 'self'`), `nosniff`,
  `X-Frame-Options DENY`, `Referrer-Policy no-referrer`, `Permissions-Policy`,
  COOP/CORP, `server_tokens off` e healthcheck `/healthz`; o console fica só na
  rede `internal` do compose de staging, sem porta publicada. O ingress de
  staging ganhou CSP/headers para as rotas de fonte/legal.
- `compose/staging/docker-compose.yml` ganhou o serviço interno `console`
  (`NEXUS_EXPEDICAO_CONSOLE_IMAGE`), `.env.staging.example` o placeholder de
  imagem por digest; CI `.github/workflows/ci.yml` ganhou job `console`, build
  multi-arch, digest-map/SBOM/release-map com `console`; gates
  `license_gate.py`/`structure_gate.py`/`notices.py` cobrem console/lockfile.
- Nenhum código AGPL foi adicionado ao repo MIT `spiesdan/nexus`; nenhum dado
  real, migration, tag, release, deploy ou produção foi tocado.

### P3.0.1 — 2026-12-30 (correções do parecer de licença/AGPL e posição CSP/boot/sessão/marca)

- **Licença/AGPL (L1–L6):** removido `console/public/favicon.ico` (binário original do
  upstream); `THIRD_PARTY_NOTICES.md` passa a sair do gerador com o inventário completo
  de `console/licenses-inventory.json` (2132 pacotes do lock com licença/origem),
  atribuição explícita de Inter (OFL-1.1) e Font Awesome Free (CC-BY-4.0 AND MIT),
  engines distribuídos e removidos; `license_gate.py` valida o inventário contra o
  `pnpm-lock.yaml`, cobre OFL-1.1/CC-BY-4.0 e tem autoteste de licença proibida no
  console; `sbom-console.py` gera CycloneDX também no job `console` do PR;
  `docker/console/nginx.conf` serve `/fleetbase/licenses/` e `/licenses`;
  `MODIFICATIONS.md`/`UPSTREAM.md` entram na imagem; arquivos modificados do console
  levam aviso datado de modificação (AGPL §5(b)).
- **Engines/poda:** removidos de `console/package.json`/lock/build os engines fora do
  escopo P3 (`@fleetbase/ai-engine`, `customer-portal-engine`, `dev-engine`,
  `pallet-engine`, `registry-bridge-engine`, `storefront-engine`) e a dependência
  `postcss-nth-list`; o build deixa de empacotar storefront/pallet/registry-bridge.
- **CSP × boot:** os scripts/CSS do boot (`boot-head.js`, `boot-requests.js`,
  `boot-screen.js`, `boot-screen.css`) saem como assets static same-origin com hash
  (`assets/nexus-boot-*-<hash>.{js,css}`) gerados no `postBuild`; `index.html` não tem
  mais `<script>`/`<style>` inline; removido o `document.write` de retenção de
  styles/scripts; `docker/console/nginx.conf` mantém `script-src 'self'` sem
  `'unsafe-inline'`/`'unsafe-eval'` e a CSP endurecida (`base-uri 'none'`,
  `frame-src 'none'`, `form-action 'self'`, `worker-src 'self'` etc.).
- **Sessão/storage:** `boot-head.js`/`boot-requests.js` não leem mais sessão/opções em
  `localStorage` nem enviam `Authorization: Bearer`; `boot-requests` consulta só o
  contexto same-origin do BFF (`/api/v1/expedicao/console/context`, `credentials:
  same-origin`); `ember-simple-auth` usa store efêmero (`app/session-stores/application.js`);
  removidos `fleetbase_runtime_config` (cache local), token de `admin-impersonation`
  e `oauth-authorization` do storage (agora só memória); `load-intl-polyfills` não lê
  storage; `update-notice`/`updates/status` e `localStorage` de aviso removidos.
- **Marca/egress/build:** `index.html` com `lang="pt-BR"`, `data-theme`, título
  Expedição e links literais same-origin "Código-fonte (AGPL)" (`/source`), "Sobre e
  licenças" (`/licenses`), Privacidade/Termos (`/legal/*`); sanitizador pós-build cobre
  hosts `fleetbase.io`, `updates/status`, `ember_simple_auth-session` e links
  legais; CI falha se sobrar qualquer um deles; build recebe `APP_VERSION`/`APP_COMMIT`/
  `APP_SOURCE_URL` (Dockerfile e CI) e expõe em `APP.build`; engines/estilos/cores
  Fleetbase visíveis neutralizados no dist.
- **Imagem/CI:** `docker/console/Dockerfile` copia `MODIFICATIONS.md`/`UPSTREAM.md`
  para `/fleetbase/licenses/` e injeta os args de build; CI publica `console-dist-<sha>`
  + `sbom-console.cyclonedx.json` no PR; gates `structure_gate.py`/`license_gate.py`/
  `notices.py` reforçados.

## 2026-12-26 — Abertura da zona (P1, staging sintético)

**Escopo e seleção de módulos**
- Cópia modificada de `fleetbase/fleetbase @ bf22d4315b424a21f9eaea20916e96309162c832`
  (`api/`, `socket/`, `docker/` e arquivos raiz essenciais).
- Removidos desta árvore: `console/` (Ember), `infra/`, `deploy/`, `workflows/`,
  scripts e bake de publicação/cloud, documentação de marca upstream e os
  submódulos `ai`, `customer-portal`, `dev-engine`, `ember-core`, `ember-ui`,
  `fleetbase-extensions-indexer`, `pallet`, `registry-bridge`, `storefront`.
  O console/admin Ember não é construído nem exposto em P1 (A-01/C-10).
- Submódulos mantidos e fixados por commit em `.gitmodules`/`UPSTREAM.md`:
  `core-api`, `fleetops`, `fleetops-data`, `iam-engine`, `valhalla`, `vroom`,
  `ledger`.

**Dependências (`api/composer.json` / `api/composer.lock`)**
- `name`/`description`/`authors` atualizados para a zona Nexus Expedição
  mantendo atribuição/autoria upstream.
- Removidos: `fleetbase/ai`, `fleetbase/registry-bridge`,
  `fleetbase/customer-portal-api`, `fleetbase/storefront-api`,
  `fleetbase/pallet-api`.
- `fleetbase/valhalla-api` e `fleetbase/vroom-api` fixados nos commits
  `e6c74f7b2f5ec4e9422e49877212903f9e23f00d` e
  `e90892054b4c32ad7f453624e03bd32bd07f7b27`; `core-api`, `fleetops-api` e
  `ledger-api` já pinados nos SHAs dos submódulos.
- `config.secure-http` = `true`; scripts de extensão do registry removidos.
- Removidos os comandos `ExtensionsMigrateManifest` e `ExtensionsSync` e seus
  testes (referenciavam `registry.fleetbase.io`/registry de extensões).

**Container e proxy (`docker/Dockerfile`, `Caddyfile`, `docker/scripts/start-api.sh`)**
- Removidos: instalação de `api/extensions`/registry, `REGISTRY_SERVICE_URL`,
  `REGISTRY_FETCH_ENGINES`, `GITHUB_AUTH_KEY` de build, `ssm-parent`, console e
  comentários/URLs de registry default.
- Adicionados: OCI labels (`source`, `version`, `revision`, `licenses`,
  `vendor`), `LICENSE`/`NOTICE`/`THIRD_PARTY_NOTICES.md` em `/fleetbase/licenses/`,
  `APP_VERSION`/`APP_COMMIT`/`APP_SOURCE_URL`, healthcheck interno `/health`,
  `go-crond` multi-arch (amd64/arm64), headers de segurança no Caddy interno,
  limites de upload (`50M`/`60M`) e `session.upload_progress.enabled=0`.
- `start-api.sh` reduzido a subir Octane/FrankenPHP (sem sync/fetch de extensões
  nem installer worker do registry).

**Defaults e superfícies de aplicação**
- `api/config/mail.php`: remetente default `hello@fleetbase.io` trocado por
  `no-reply@expedicao.invalid`.
- `api/app/Support/SourceOffer.php` (novo) e rotas públicas em
  `api/app/Providers/RouteServiceProvider.php`: `/source`, `/licenses`,
  `/source.json`, `/source/license`, `/source/notice`, `/source/third-party`,
  `/legal/privacy`, `/legal/terms` — oferta de fonte AGPL e placeholder de
  controlador/DPO para staging sintético (Z3/L1).
- `docker-compose.yml` e `compose/staging/` substituídos por stack isolada com
  dados sintéticos, portas só em loopback/rede interna e defaults C-01..C-10
  (OAuth/registro/join off, update/hosted routing/file resolver/registry off,
  storage privado, webhook `verify_ssl=true`).

**CI, licenças e documentação**
- Adicionados CI próprio (licença/secret scan/estrutura/links, build multi-arch
  com SBOM e digest), `LICENSE` AGPLv3 íntegro (sha256
  `0d96a4ff68ad6d4b6f1f30f713b18d5184912ba8dd389f86aa7710db079abcb0`),
  `NOTICE`, `UPSTREAM.md`, `THIRD_PARTY_NOTICES.md`, `README.md` e docs de
  self-host/segurança/backup/egress/sizing em `docs/`.
- Nenhuma tag, release, deploy ou dado real foram criados nesta rodada.

## 2026-12-27 — Endurecimento G1 (F-Z1..F-Z6)

**F-Z1 — avisos de terceiros e oferta de fonte**
- `THIRD_PARTY_NOTICES.md` gerado por `scripts/notices.py` a partir de
  `api/composer.lock`, `socket/package-lock.json`, submódulos e imagens/ferramentas;
  inclui transitivos Fleetbase (`countries`, `laravel-mysql-spatial`, `twilio`) e
  resolve os dois pacotes sem metadado (`azure-oss/identity` MIT, `webit/eval-math`
  BSD-3-Clause). `/source/third-party` passa a responder 200 (`SourceOffer::file`
  procura em `/fleetbase/licenses/` e na raiz do checkout).

**F-Z2 — CI próprio e documentação**
- `.github/workflows/ci.yml`: gates de licença/AGPL, estrutura/links/segurança
  estática, avisos em dia, secret scan (árvore+histórico) com autotestes; phpunit
  e testes do socket; imagens multi-arch amd64/arm64 de API e socket publicadas no
  GHCR por tag de commit + digest, SBOM CycloneDX e mapa `tag ↔ commit ↔ digest`.
- `scripts/ci/license_gate.py`, `scripts/ci/structure_gate.py` (com `--self-test`).
- `docs/SELF-HOST.md`, `STAGING-SYNTHETIC.md`, `SECURITY-DEFAULTS.md`,
  `BACKUP-RESTORE.md`, `EGRESS-ALLOWLIST.md`, `SIZING.md`, `SOURCE-OFFER.md`,
  `GATE-C08.md`.

**F-Z3 — segredos locais de staging**
- `.gitignore` ignora `compose/staging/.env.staging` e `.env.staging.*`, mantendo
  `compose/staging/.env.staging.example` versionado só com placeholders.

**F-Z4 — pinos de cadeia de suprimentos**
- `docker/Dockerfile`, `socket/Dockerfile`, `docker/httpd/Dockerfile` e
  `compose/staging/docker-compose.yml` fixam imagens por `tag@sha256` (manifest
  list multi-arch).
- php-geos (zip do commit `dfe1ab17`) e go-crond 23.12.0 (amd64/arm64) são
  verificados por sha256; removida a instalação global de pnpm (sem versão e sem uso).

**F-Z5 — política de segurança e L1 fail-closed**
- `SECURITY.md` substituído pela política da zona (canal do controlador/DPO e
  relato privado do GitHub; sem canal/marca Fleetbase).
- `api/config/expedicao.php`, `App\Support\LegalIdentity`,
  `AppServiceProvider::assertLegalIdentityForBoot`, guarda em `/health`, `/source*`,
  `/licenses` e `/legal/*`: modo real sem identidade legal real falha no boot e
  responde 503 sem placeholder; placeholders só com `EXPEDICAO_SYNTHETIC_STAGING=true`
  (ligado no `compose/staging`). Em modo real `/legal/*` redireciona para as URLs
  configuradas.

**F-Z6 — C-08, C-04, CORS e egress**
- C-08: `App\Support\GateVerifier` + middleware global
  `App\Http\Middleware\EnforcePublicationGate` (registrado em `Http/Kernel.php`)
  exige `X-Expedicao-Gate` HMAC-SHA256 (`EXPEDICAO_GATE_SECRET` >= 32 chars,
  `_PREVIOUS` para rotação, janela ±300 s) nas rotas de publicação/despacho/transição
  (`v1/fleet-ops/manifests/*`, `v1/orders/*/dispatch`, `int/v1/orders/*/dispatch`);
  sem segredo 503, inválido 403, `deny` 422 estruturado. Ver `docs/GATE-C08.md`.
- C-04: `api/config/filesystems.php` com default `local`, disco `public` e link
  público removidos, `s3` privado; `App\Support\UploadPolicy` (allowlist de
  disco/MIME, 8 MiB, reencode sem EXIF/GPS, headers de download) e comando
  `expedicao:purge-uploads` agendado diariamente em `App\Console\Kernel`.
- CORS (`api/config/cors.php`): só `EXPEDICAO_BFF_ORIGINS`, sem `localhost:4200`,
  `CONSOLE_HOST`, `FRONTEND_HOSTS` nem `*`; credenciais só com origem configurada.
- Egress (C-09): `App\Support\EgressAllowlist` + middleware global em
  `AppServiceProvider` (default-deny; Fleetbase sempre negado); compose com
  `EGRESS_ALLOWLIST*`, `edge` com `enable_ip_masquerade=false` (Linux) e
  `scripts/egress-lockdown.sh` para `DOCKER-USER`; defaults externos seguem off.
- Testes novos: `LegalIdentityTest`, `LegalFailClosedTest`, `GateFailClosedTest`,
  `EgressAllowlistTest`, `UploadPolicyTest`, `CorsConfigTest`, `SourceOfferTest`.


### Ajuste de integração (2026-12-27, G1)

- **Scheduler próprio:** removido o binário `webdevops/go-crond` 23.12.0
  (GPL-2.0) e `docker/crontab`; o estágio `scheduler` e o compose usam
  `docker/scripts/run-scheduler.sh` (AGPL-3.0-or-later, `php artisan
  schedule:run` a cada minuto, com trap de TERM/INT).
- **Cache:** `redis:7.4-alpine` (RSALv2 OR SSPLv1) trocado por
  `valkey/valkey:8.1-alpine` (BSD-3-Clause), compatível com o protocolo Redis
  e com as variáveis `REDIS_*`; healthcheck `valkey-cli ping`.
- **`THIRD_PARTY_NOTICES.md`** regenerado por `scripts/notices.py` refletindo
  Valkey e a remoção de go-crond/pnpm; `scripts/ci/license_gate.py` passa a
  reprovar GPL-2.0-only/GPL-3.0-only/AGPL-3.0-only/SSPL/BUSL (aceita
  dual/multi-licença quando ao menos uma alternativa é permitida, ex.
  `nette/*` BSD-3-Clause).
- **Egress (C-09/F-Z6):** `compose/staging` usa sub-redes fixas `internal`
  (`172.31.237.0/24`, sem gateway) e `edge` (`172.31.238.0/24`, só para
  publicação loopback do ingress). `scripts/egress-lockdown.sh` aplica no
  `DOCKER-USER` do host (Linux via `iptables`/`sudo`; Docker Desktop/macOS via
  `nsenter` privilegiado na VM do Docker, imagem alpine pinada por digest):
  permite `ESTABLISHED,RELATED` e `edge -> internal`, e descarta o resto das
  conexões novas originadas na `edge`.
- **CI (F-Z2/D-02/D-07):** só o push em `main` constrói e publica as imagens
  (`sha-<commit>` + digest, multi-arch, SBOM CycloneDX); o mapa
  `tag ↔ commit ↔ digest` sai no resumo/artefato e em
  `release-map/sha-<commit>.json`. O push de tag `v*` não recompila e nunca
  reescreve `sha-<commit>`: verifica o digest publicado pela `main`, falha se
  divergir, aponta a tag de versão para esse digest e publica somente
  `release-map/vX.Y.Z.json`. Sem `latest` e sem force push.
- **Correção do fluxo de tag (2026-12-27):** `tag-verify` lê
  `release-map/sha-<commit>.json`, compara com a tag `sha-<commit>` real no
  GHCR (falha se divergir), cria/confere a tag de versão sem rebuild e
  `release-map-tag` publica apenas `release-map/vX.Y.Z.json`; o
  `workflow_dispatch` com `reconcile_sha`/`reconcile_tag` reconcilia um
  `release-map/sha-<commit>.json` antigo contra os digests verificados no GHCR
  (sem rebuild e sem tocar nas tags).

### G2 / C-07 / P3 — gate rota→caso, seed sintético e correção do ingress (2026-12-27)

- `qa/expedicao-p1-g2/`: snapshot fiel do catálogo adversarial G2 do QA (errata
  v1.8, 144 casos; fixtures v1.5; validador v1.2 com `--self-test` e hashes em
  `catalogo/PROVENIENCIA.json`).
- `scripts/ci/g2-rota-caso.mjs` + job `g2-rota-caso` no CI (bloqueia `images`):
  exporta o manifesto real da zona/socket/jobs do head (evidência literal nos
  submódulos fixados + rotas do próprio app, permitindo só a allowlist G1/Z3
  `/health`, `/source*`, `/licenses`, `/legal/*`), gera o mapa real (subset do
  mapa QA) e roda o validador oficial: rota nova sem caso adversarial negativo
  deixa o CI vermelho; autoteste de mutação incluído; artefato
  `g2-rotas-reais-<sha>`.
- `api/app/Console/Commands/ExpedicaoSeedG2Command.php` + `scripts/staging/g2-seed.sh`:
  seed sintético idempotente das fixtures G2 (A/B/SUSPENSA) no MySQL da zona,
  com guarda fail-closed `EXPEDICAO_SYNTHETIC_STAGING=true`, timestamps fixos
  da fixture (2ª execução não altera nada) e manifesto determinístico
  (`g2-seed-manifest.json`: contagens/checksums por tabela/company, arquivos no
  storage privado, hashes, notificações, audit e timestamps). `compose/staging`
  monta `qa/expedicao-p1-g2/catalogo/fixtures-g2.json` read-only no
  `application` (nunca entra na imagem de produção).
- `compose/staging/Caddyfile`: corrigido `admin off` para o bloco global de
  opções do Caddy 2.10 (antes o ingress reiniciava com "unrecognized directive:
  admin"); validado em staging real (`/source*` e `/legal/*` 200; API base,
  `/health`, `/oauth/token` e `/console` 404 no ingress).
- `scripts/ci/structure_gate.py` passa a exigir o catálogo/gate G2 e o comando
  de seed; `docs/STAGING-SYNTHETIC.md` documenta seed, migrations e gate.

### G1 — bloqueio fail-closed de onboarding/join e log do teste L1 (2026-12-27)

- `api/config/expedicao.php` + `api/app/Http/Middleware/BlockDisabledOnboarding.php`
  (novo, middleware global em `App\Http\Kernel`): com `EXPEDICAO_ONBOARDING_ENABLED=false`
  (default e explícito no compose de staging), respondem **404** sem chegar ao
  controller — mesmo chamadas direto na API interna — para `/int/v1/onboard*`,
  `/v1/onboard*` (driver, join, request-code, driver-onboard-settings),
  `/v1/customers/request-code`, `/int/v1/auth/sign-up` e
  `/int/v1/auth/join-organization`. Teste negativo: `api/tests/Feature/OnboardingDisabledTest.php`.
- `.github/workflows/ci.yml`: o job `php` passa a publicar no log o `--testdox`
  de `LegalFailClosedTest` (modo real sem `LEGAL_*` → 503/falha de boot; staging
  sintético → 200 com placeholders marcados), anexável como prova do L1.
- Docs alinhados: `README.md`, `docs/SECURITY-DEFAULTS.md`,
  `compose/staging/docker-compose.yml`, `compose/staging/.env.staging.example`.
- `scripts/ci/structure_gate.py` passa a exigir o middleware e o teste de onboarding.

### G2 — P3/P5/P6 lado zona (2026-12-27)

- `api/app/Support/G2Contagens.php` + `api/app/Console/Commands/ExpedicaoContagensG2Command.php`:
  fonte viva de contagens/checksums por company A/B/SUSPENSA (MySQL + storage
  privado), sem PII/segredo no JSON; roda só com `EXPEDICAO_SYNTHETIC_STAGING=true`
  e `G2_CONTAGENS_FIXTURES` (fail-closed).
- `api/app/Support/G2Config.php` + `api/app/Console/Commands/ExpedicaoRefsG2Command.php`:
  checklist P6 apenas por nome/booleano das refs `G2_*` aceitas pela zona;
  `G2_CONTAGENS_FIXTURES` ausente/ilegível falha fechado (rc=2).
- `scripts/staging/g2-contagens.sh`: wrapper para o runner via `G2_CONTAGENS_CMD`
  (stdout JSON puro; `LOG_CHANNEL=stderr`); `scripts/staging/g2-seed.sh` aceita
  `G2_COMPOSE_FILE`/`G2_COMPOSE_ENV_FILE`/`G2_ZONA_SERVICE` para o stack
  integrado do G2, mantendo o caminho padrão do staging da zona.
- `compose/staging/docker-compose.yml`: passa `G2_CONTAGENS_FIXTURES` explícito
  no serviço da zona (fixtures montadas read-only).
- Testes: `api/tests/Feature/G2ZonaTest.php` (fail-closed sem fixtures, modo
  real bloqueado, checklist sem valores). `structure_gate.py` exige os novos
  arquivos.
- `qa/expedicao-p1-g2/catalogo/` sincronizado com a errata QA **v1.9**
  (fixtures v1.6, UUIDs hexadecimais `e0000000-...`; 144 casos e mapa v1.8 sem
  mudança) e seed/contagens alinhados aos timestamps das fixtures v1.6.

### G2 — WH-06 (C-05/C-09) no job de webhook (2026-12-27)

- `api/app/Webhook/ExpedicaoCallWebhookJob.php` (novo): subclasse própria de
  `Fleetbase\Webhook\CallWebhookJob` (o pacote `fleetbase/core-api` é submódulo
  upstream fixado e não é editado) usada por
  `api/config/webhook-server.php` (`webhook_job`). O job monta cliente Guzzle
  próprio com `allow_redirects => false` e `WebhookEgress::handlerStack()`;
  `verify_ssl` continua vindo de `webhook-server.verify_ssl` (default `true`).
- `api/app/Support/WebhookEgress.php` (novo): middleware Guzzle que aplica a
  allowlist C-09 no próprio cliente do job (o `Http::globalMiddleware` do
  `AppServiceProvider` só cobre o cliente HTTP do Laravel, não o Guzzle do
  webhook). Bloqueia antes do handler qualquer host/IP fora de
  `EGRESS_ALLOWLIST`, sufixos Fleetbase, IP link-local/metadata/multicast e
  nome interno que resolva para IP público; resolve DNS do host e recusa
  falha de resolução (fail-closed).
- `api/app/Support/EgressAllowlist.php`: novos `destinationAllowed()`,
  `resolveHost()`, `ipForbidden()` e `ipPrivateOrLoopback()` usados pelo
  middleware do job (mesma regra de host/IP da allowlist, agora cobrindo DNS
  resolvido).
- Testes: `api/tests/Unit/Webhook/ExpedicaoCallWebhookJobTest.php` (302 não é
  seguido e não há segunda requisição; alias interno `rebind.g2.invalid` fora
  da allowlist é bloqueado sem entrega; host permitido retorna 200; HTTPS
  self-signed é rejeitado com `verify_ssl=true`; config aponta para o job
  guardado; mutação negativa com o job upstream sem a correção seguindo o 302
  e entregando no alias). O caminho real de dispatch também é coberto:
  `WebhookCall::create()->dispatch()` enfileira `ExpedicaoCallWebhookJob` e
  `dispatchSync()` contra servidor HTTP local (`api/tests/Fixtures/webhook-counting-server.php`)
  não segue 302, entrega host permitido e bloqueia alias fora da allowlist sem
  conectar; com `webhook_job = CallWebhookJob::class` (sem a correção) o mesmo
  dispatch faz a segunda requisição do 302. TLS self-signed via `WebhookCall`
  falha no dispatch real. `api/tests/Unit/Support/EgressAllowlistTest.php`
  cobre `destinationAllowed()` e faixas de IP; servidor TLS local de teste em
  `api/tests/Fixtures/self-signed-tls-server.php`.
- Auditoria de dispatches: no core-api os únicos `WebhookCall::create()` são
  `Listeners/SendResourceLifecycleWebhook` e
  `Http/Controllers/Internal/v1/WebhookRequestLogController`, ambos usam
  `webhook-server.webhook_job`; `api/app` não tem chamada direta de Guzzle/Http
  para webhook (o único Guzzle de saída é o próprio job guardado).
- Docs: `docs/SECURITY-DEFAULTS.md` e `docs/EGRESS-ALLOWLIST.md` atualizados.

## 2026-12-27 — Rotas G2 públicas /v1 e chaves requisitoRota (144/144)

Decisão do dono (27/12/2026): o G2 exige 144/144 medidos e as rotas/superfícies
cobradas pelos casos precisam existir e responder; P4 continua OFF como módulo
de produto. Os pacotes `fleetbase/core-api` e `fleetbase/fleetops-api` são
submódulos upstream fixados por commit em `api/composer.lock`, então as rotas
foram implementadas na camada de aplicação (`api/routes/expedicao-g2.php` +
`api/app/Http/Controllers/Expedicao/G2/*`), sem editar os submódulos.

- 10 rotas de zona do contrato que faltavam no `/v1` público:
  `PATCH /v1/orders/{id}` (alias PATCH do update, escopado à company),
  `POST /v1/orders/bulk` (ação `cancel|dispatch`, 404 uniforme e zero escrita
  se qualquer id for de outra company), `POST /v1/orders/import` (ignora
  `company_uuid/company` do corpo; grava só na company da API key),
  `POST /v1/orders/export` (`OrderExport` sempre por `company_uuid` da sessão;
  até 500 seleções; seleções informadas sem nenhum pedido da company => 422,
  nunca fallback para exportar todos),
  `POST /v1/orders/{id}/for-assign` (driver/vehicle da mesma company),
  `POST /v1/orders/{id}/clone` (cópia na mesma company; 404 se origem de B),
  `POST /v1/oauth/token` (404 fail-closed, sem token), `ALL /api-or-platform/*`
  (404 fail-closed em qualquer método/subcaminho), `GET /v1/reports/{id}` e
  `POST /v1/reports/export` (recusa 422 `joins` manual antes do validador e
  do conversor, SEG-PR3-01; `QueryConfigGuard` cobre a forma real de condição
  `field.name` + `value`, grupos aninhados e expressões de `computed_columns`,
  SEG-PR3-02; depois validação `ReportQueryValidator` +
  `ReportQueryConverter` com escopo de company na raiz).
- 3 rotas `requisitoRota` que não existiam no `/v1`: `GET /v1/proofs/{id}`,
  `GET /v1/positions/{id}` e `GET /v1/documents/{id}` (leitura pura, API key da
  company, 404 uniforme para id inexistente ou de outra company).
- Guardas comuns (`Concerns/EscopoDeEmpresa`): toda resolução aceita
  uuid/public_id/internal_id somente dentro de `session('company')`; token
  pessoal nessas rotas responde 403 (só API key da organização); sem company
  falha fechado. `QueryConfigGuard` é lógica pura testável sem banco.
- `qa/expedicao-p1-g2/catalogo/` sincronizado com o snapshot oficial **v1.16**
  do QA (144/144 casos em escopo; 67 entradas/70 chaves planejadas; as 6
  chaves `requisitoRota` em `ADV-API-01`; fixtures v1.6 inalteradas;
  `ERRATA-v1.16.md` e `PROVENIENCIA.json` conferidos por hash).
- `scripts/ci/g2-rota-caso.mjs`: reconhece a evidência literal das rotas G2
  declaradas no app (`api/routes/expedicao-g2.php`), das 3 `requisitoRota`
  novas (`proofs`, `positions`, `documents`) e das 3 existentes
  (`manifests`, `vehicles`, `issues`) nos submódulos fixados; normaliza
  parâmetros `{id}` -> `:id`; allowlist transitória removida (rota nova do app
  fora do catálogo/mapa v1.16 reprova). Manifesto real do head: 29 entradas/30
  chaves, 0 rotas de zona do contrato sem evidência.
- Testes: `api/tests/Feature/ExpedicaoG2RotasTest.php` (registro das 11 rotas
  protegidas com `fleetbase.api`, 401 sem credencial, OAuth/api-or-platform
  404 sem token, guarda pura de `query_config` na forma real/expressões/joins
  e regressão 422 do controller de `reports/export` para joins forjados
  snake_case/camelCase e condição de outra company). `docs/EXPEDICAO-G2-ROTAS.md`
  documenta contrato, correções SEG-PR3-01/02 e limites.

## 2026-12-28 — v0.1.7 (draft): SSO A-03b exchange, tracker de cliente e seed de credenciais/OrderConfig

- **SSO A-03b (`POST /int/v1/expedicao/sso/exchange`)** (`api/routes/expedicao-sso.php`, `api/app/Http/Controllers/Expedicao/Sso/SsoExchangeController.php`, `api/app/Support/Expedicao/Sso/*`): rota interna (só BFF) que valida asserção JWT curta Nexus (`EdDSA`/`ES256`, `iss=nexus`, `aud=expedicao`, claims/papel/escopo fechados, `exp<=60s`) com chaves públicas por `kid` via `EXPEDICAO_SSO_JWT_PUBLIC_KEYS`/`EXPEDICAO_SSO_JWT_KID`, consome `jti` one-time atomicamente (`Cache::add`, cache compartilhado fail-closed), aplica rate limit, emite token curto Sanctum PAT (TTL 900..1800 s; default 1200) preso a org/company/usuário/papel/escopo por habilidades `nexus-*`, resposta exata `{token, expires_in}` com `no-store`, 401 uniforme sem ecoar asserção/token e sem logar segredo. `RestrictNexusSsoToken` (middleware global) revalida usuário/company/membership e aplica allowlist explícita método+rota por escopo (`EscopoTokenSso`, só `GET/POST /v1/orders`, `GET|PUT|PATCH|DELETE /v1/orders/{id}`, `POST /v1/orders/{id}/publish|dispatch`); `ExpedicaoGatePersonalAccessToken` substitui o gate upstream nos grupos da API para o PAT já validado (sem persistir papel `Administrator`). `config/expedicao.php` ganhou `sso` e `tracker`; `.env.staging.example`/`api/.env.example` listam nomes sem valor. Docs: `docs/EXPEDICAO-SSO-EXCHANGE.md`.
- **Tracker de cliente (`GET /v1/expedicao/orders/{id}/tracker`)** (`PedidoTrackerController` + `App\Support\Expedicao\Tracker\PedidoTrackerSanctum`): guarda própria (sem `fleetbase.api`), só PAT Sanctum de Contact customer/User customer vinculado; escopo company+customer_uuid do pedido; 404 uniforme; resposta sanitizada `{numero,status,atualizado_em,eventos}`; rate limit por token/IP/global; sem logar token/PII.
- **Seed (`ExpedicaoSeedG2Command`)**: cria OrderConfig transport default A/B (`system:order-config:transport`), usuários driver/customer e vínculos, owner/owner_uuid das companies, e credenciais não-BFF a partir de env/`--credenciais-arquivo` (`G2_API_KEY_*`, `G2_DRIVER_TOKEN_*`, `G2_CUSTOMER_TOKEN_*`, `G2_PERSONAL_TOKEN_*`, `G2_EXPIRED_TOKEN`, `G2_REVOKED_TOKEN`), só hash/valores no banco e manifesto apenas contagens/booleanos; `--exigir-credenciais` fail-closed. `scripts/staging/g2-seed.sh` aceita `G2_SEED_CREDENCIAIS_ARQUIVO` via stdin (umask 077) e remove o arquivo.
- **Gate CI**: `scripts/ci/g2-rota-caso.mjs` allowlist estreita `ROTAS_APP_V017` só para as duas rotas novas (catálogo v1.16/PROVENIENCIA intocados) com self-test de rota vizinha; testes PHP novos (verificação JWT/ES256/EdDSA, escopo, exchange e tracker sem banco) e `docs/EXPEDICAO-SSO-EXCHANGE.md`. Sem migration/schema; sem dado real/tag/deploy.

## 2026-12-28 — v0.1.8 (correção de seed em MySQL limpo)

- **`ExpedicaoSeedG2Command` (`semear`)**: `companies` passa a ser inserida com `owner_uuid = NULL` e o dono (`owner_uuid`) é gravado por `UPDATE` depois do loop de `usuarios_console`. Antes o insert da company referenciava um `users.uuid` ainda inexistente e o MySQL limpo recusava com FK `companies_owner_uuid_foreign` (SQLSTATE 23000 / 1452), quebrando o `scripts/staging/g2-seed.sh` no run1. Ordem idempotente preservada (companies → users/company_users → UPDATE companies.owner_uuid → drivers/contacts/etc.). Teste de regressão estático `api/tests/Unit/Console/ExpedicaoSeedG2OrdemFkTest.php` + teste real em MySQL `api/tests/Feature/ExpedicaoSeedG2MysqlTest.php`, rodado no novo job `seed-mysql` do CI (MySQL 8.4 limpo, `migrate:fresh`, seed 2× com `--exigir-credenciais`, manifesto byte a byte idêntico, FK owner_uuid, OrderConfig transport A/B, credenciais e ausência de segredo no manifesto; `rc=2` quando falta ref). Prova local: seed 2× com `--exigir-credenciais` contra MySQL 8.4 limpo + Valkey efêmeros com manifesto byte a byte idêntico, OrderConfig transport A/B e credenciais criadas.

## 2026-12-28 — v0.1.9 (draft): correções G2 v1.16.1 (ADV-GATE-09, ADV-WH-07, A1 e uniformidade)

- **ADV-GATE-09 (`PATCH/PUT /v1/orders/{id}`):** novo `App\Support\Expedicao\G2\AtualizacaoDePedidoProibida` + middleware global `BlockUnsafeOrderUpdate` + guard no `OrdersG2Controller@update` rejeitam 422 no-store campos de transição/gate/versão (`force`, `skip_gate`, `pular_gate`, `status`, `version`, `versao`, `dispatch`, `ignorar_pendencias`, `pular_google_check`, `internal`, `webhook`, `replay`, `bypass`, etc.) antes de qualquer escrita/evento; o fluxo autorizado segue sendo `POST /v1/orders/{id}/publish|dispatch` com gate C-08.
- **ADV-WH-07 (`/v1/webhook-endpoints`):** middleware global `BlockTenantWebhookEndpoints` fecha fail-closed todo `/v1/webhook-endpoints` e subcaminhos (GET/POST/PUT/PATCH/DELETE/rotate-secret) com 403 no-store para API key de tenant; `/int/v1/webhook-endpoints` permanece interno; não aceita id/url/eventos do cliente na API pública.
- **A1 (`public_id` e `GET /v1/orders/{id}`):** `ExpedicaoSeedG2Command` grava `public_id` determinístico `order_<10 hex>` em cada pedido; novo `OrdersG2Controller@show` + rota `GET /v1/orders/{id}` (mesmo grupo `fleetbase.api`) resolvem por uuid/public_id/internal_id escopados à company da sessão (404 uniforme cross-company).
- **Uniformidade (`Set-Cookie`):** middleware global `StripApiSessionCookie` remove `Set-Cookie` de respostas `/v1/*` (sessão Laravel segue só servindo auth/company na requisição; API tokenizada não devolve cookie rotativo).
- **Testes:** `tests/Feature/ExpedicaoG2ProtecoesTest.php` (422 PATCH/PUT, 403 webhooks públicos, GET orders registrado/controller, ausência de Set-Cookie em /v1), `ExpedicaoSeedG2MysqlTest.php` com assert de `public_id` dos 3 pedidos; `g2-rota-caso` rc=0 e self-test; sem migration/schema. Nota: A2 (ingress webhook 404) é do seed Nexus `seed-b7-0401.mjs`, que não insere `expedicao_webhook_endpoints`; reportado a DevOps/QA/CTO.

## 2026-12-28 — v0.1.9 (draft, PR #8): ADV-API-20 e ADV-SOCK-03/07

- **ADV-API-20:** middleware global `ValidateOrderListSort` valida `sort` de `GET /v1/orders` (keywords `latest`/`oldest`/`distance`, colunas simples com `-` ou `:asc|desc`); qualquer outro texto (`id;DROP TABLE orders`, espaços, `;`, `--`, `:lado`) → **422** no-store uniforme, nunca 500.
- **ADV-SOCK-03/07:** `socket/lib/rules.js` endurecido: token `kind=system` só é aceito com `adm:true` e sem `cid`/`cpid` (tenant); `validateClaims` devolve `system_requires_admin`/`system_tenant_forbidden` e `localDecision` nega os mesmos casos. Testes `socket/test/rules.test.js` atualizados (16/16).
- **Investigação SOCK-P01/REP-06/DRV-P01:** SOCK-P01 usa token de probe com `cid = G2_ORGANIZACAO_A`; o resolver de canal `order.<id>` compara com `orders.company_uuid` (zona) — verificar no b8 se `G2_ORGANIZACAO_A` é o org id ou o company uuid; com o seed atualizado (`public_id` preenchido) os pedidos passam a ter `id` não nulo e o mesmo lookup serve REP-06/DRV-P01. Re-medir no b8.
- **ADV-API-08/12:** casos genéricos (`/v1/{recurso}/{id}/{relacao}/{id_B}`, restore/forceDelete) sem rota concreta no manifesto; decisão de contrato mínimo pendente com TL/QA (não inventar rotas).


## 2026-12-28 — v0.1.10: SEG-ZONA-07 (PAT nexus-sso validado no gate G2)

- **Regressão corrigida:** em `v0.1.9`, `OrdersG2Controller@show` chamava `recusarTokenPessoal` sem exceção, então o PAT `nexus-sso` de viewer/agent/manager do console (que o vendor `OrderController@query` aceitava no b7) recebia 403 em `GET /v1/orders/{id}`; o BFF `buscarPedidoBff` tratava 403/404 como pedido inexistente e quebrava o fluxo de publicação do console.
- **Exceção única no gate (`Concerns/EscopoDeEmpresa::recusarTokenPessoal`):** PAT pessoal só passa quando o atributo server-side `expedicao.sso.validada === true`, marcado pelo middleware global `RestrictNexusSsoToken` depois de validar ability `nexus-sso`, claims/papel/escopo íntegros, allowlist de método+rota por escopo (`EscopoTokenSso`), usuário/company/membership ativos. O controller não repete a regra de escopo; escrita/manage/dispatch ficam com o papel via allowlist. Qualquer outro PAT (motorista, cliente, comum) ou PAT sem o atributo segue 403 antes de qualquer consulta.
- **Escopo preservado:** `findOrder` continua filtrando por `company_uuid = session('company')` e devolve 404 uniforme para pedido de outra company/inexistente; rotas fora da allowlist SSO (`bulk`, `import`, `export`, `for-assign`, `clone`, `proofs/positions/documents` e `reports`) são 403 pelo middleware.
- **Testes:** `api/tests/Feature/ExpedicaoG2ShowPatTest.php` (viewer/agent/manager SSO validado 200 em uuid/public_id/internal_id da própria company; cross-company/inexistente 404 uniforme; driver/customer/PAT comum/PAT sem atributo ou atributo false 403; API key segue 200; matriz de allowlist viewer/agent/manager para GET/POST/PUT/PATCH/DELETE/publish/dispatch e 403 nas rotas fora da allowlist; gate de escrita do manager SSO; caminho `buscarPedidoBff` + publish/dispatch do console). Suíte PHP completa 209 testes/1227 asserções verdes (1 skipped do MySQL); `g2-rota-caso` self-test/export rc=0; `structure_gate`/`license_gate` rc=0. Sem migration/schema, sem deploy/tag.

## 2026-12-28 — v0.1.11 (Z1): auth/resposta uniforme para PAT pessoal e Set-Cookie em /int/v1

- **ADV-DRV-01/03 e SEG-ZONA-07:** `OrdersG2Controller@show` aceita PAT de motorista/cliente vinculado à company da sessão e lê o próprio pedido (motorista dono ou oferta aberta; cliente do pedido); pedido de outra company, inexistente ou de outro motorista/cliente responde **404 uniforme** (mesmo corpo). `EscopoDeEmpresa::escopoLeituraPessoal()` resolve o vínculo ativo (User driver/customer da mesma company) e `pedidoVisivelAoEscopoPessoal()` aplica a posse; `ExpedicaoGatePersonalAccessToken` deixa o PAT customer chegar ao `show` (motorista já passava pelo gate upstream). Escrita (`destroy`/`update`/`bulk`/etc.) continua 403; PAT de membro/console comum segue 403; allowlist SSO e exceção `expedicao.sso.validada === true` intactas.
- **ADV-API-15:** `StripApiSessionCookie` remove `Set-Cookie` também em `/int/v1/*` (401/403/404 uniformes), mantendo o cookie fora da API tokenizada.
- **Testes:** `api/tests/Feature/ExpedicaoG2ShowPessoalTest.php` (driver/customer own 200; outro/cross-company 404 uniforme; membro e outra company 403; escrita PAT 403; gate wrapper customer); `ExpedicaoG2ProtecoesTest.php` atualizado para `/int/v1/*` sem Set-Cookie e preservação fora da API. Sem migration/schema, sem deploy/tag.

## 2026-12-28 — v0.1.11 (Z2): escopo de canais do socket (ADV-SOCK-P01)

- **socket/lib/rules.js:** `localDecision` não autoriza mais `company.*` por `cid`/`cpid` do token (user/api); `company.*` sempre vai à API. Canais próprios `api.<sub>`, `user.<id>`, `driver.<id>`, `install.*`/`uninstall.*` e `scp` seguem locais.
- **API:** novo `App\Support\Expedicao\Socket\ChannelAuthorizer` (subclasse do upstream, sem editar submódulo) sobrescreve `isSelfChannel` sem `company.*` e registra o resolver `company` que exige Company real (`uuid`/`public_id` igual ao id do canal), ativa (`status=active`, `suspended_at`/`deleted_at` nulos) e `company->uuid === principal->cid` — `cid=organizations.id` é negado em `company.<org_id>` e `company.<company_uuid>`. `order.<id>` segue no `ModelChannelResolver` exigindo `model->company_uuid === principal->cid`. Binding/resolver aplicados no `AppServiceProvider::configurarEscopoDeCanaisSocket()`.
- **Testes:** `socket/test/rules.test.js` (company.* sempre null local, inclusive cid=org id), `socket/test/server.test.js` (company.* chama API), `api/tests/Feature/ExpedicaoSocketEscopoTest.php` (binding custom, self-channel sem company, Company ativa/cid uuid/nega org id/suspensa/apagada/outra) e suíte socket 125/125. Sem migration/schema, sem deploy/tag.

## 2026-12-29 — ADV-API-11: log de API não captura corpo de resposta binária/stream

- **Causa:** `POST /v1/orders/export` respondia CSV via `BinaryFileResponse` do `Excel::download`; o middleware upstream `LogApiRequests` (grupo `fleetbase.api`) chamava `LogApiRequest::getPayload` → `$response->content()`, método inexistente em `BinaryFileResponse`/`StreamedResponse`, gerando `Error` fatal e 500 depois de o arquivo ser gerado. O primeiro probe passava porque o 422 JSON ocorre antes do download.
- **Correção mínima:** novo `App\Http\Middleware\ExpedicaoLogApiRequests` (subclasse de `Fleetbase\Http\Middleware\LogApiRequests`) intercepta `logApiRequest` e, só para `BinaryFileResponse`/`StreamedResponse`, monta uma `Illuminate\Http\Response` vazia com mesmo status/headers para o log — sem ler o corpo binário/stream e sem alterar a resposta original. `AppServiceProvider::substituirLogApiRequestsNosGrupos()` troca o middleware upstream pelo wrapper nos grupos `fleetbase.api` e `fleetbase.api-or-platform`, no mesmo padrão do gate de PAT. Regra do export e payload de JSON inalterados; sem editar submódulo.
- **Testes:** `api/tests/Feature/ExpedicaoLogApiBinaryResponseTest.php` prova que os grupos usam o wrapper, que export binário 200 + CSV passa pelo log sem capturar o corpo e que 422 JSON continua logando o corpo normalmente.

## 2026-12-31 — P4.2-09: settings/flags por organização e relatórios sob demanda

- **Rotas novas (`api/routes/expedicao-p4209.php`, grupo `fleetbase.api`; 9 na allowlist estreita `ROTAS_APP_P4209` de `scripts/ci/g2-rota-caso.mjs`):** `GET /v1/expedicao/settings`, `GET /v1/expedicao/settings/auditoria`, `GET|PUT /v1/expedicao/settings/{categoria}`, `GET /v1/expedicao/flags`, `PUT /v1/expedicao/flags/{flag}`, `GET /v1/expedicao/relatorios/{resumo,tentativas-entrega,widgets-home}`. Todas com API key da organização (`session('company')` como único `company_uuid`; token pessoal 403); nenhuma usa tenant do corpo/query.
- **Catálogo fechado (`api/config/expedicao_p4209.php`, `App\Support\Expedicao\P4209\CatalogoConfiguracoes`):** 10 categorias (mapa, notificacoes, push, routing, dispatch, orchestrator, custom_fields, retencao L5, provedores via secret, expedicao) com tipo/limite/opções e defaults; validação estrita (422) e recusa de chaves com cara de segredo (`chave_secreta_proibida`). Segredos de provedores só em `EXPEDICAO_P4209_*_SECRET` (ambiente); respostas expõem apenas `segredo_configurado: bool` (nunca valor em resposta, tabela ou auditoria).
- **Flags P7 por organização (`GET/PUT /flags`):** 10 flags de módulo todas `false` por padrão; `p4_2_09_relatorios_settings=false` responde 404 `modulo_desativado` nos relatórios; flag desconhecida 404; corpo `{"habilitada": bool}` estrito; reenvio igual é no-op.
- **Persistência e RLS (`api/database/migrations/2026_12_31_000001_create_expedicao_p4209_tables.php`):** `expedicao_p4209_configuracoes` (override por company+categoria+chave), `expedicao_p4209_flags` (por company+flag) e `expedicao_p4209_auditoria` append-only (`ator_tipo`=`api_key`/`usuario` e `ator_uuid` resolvidos no servidor; antes/depois só das chaves alteradas; model bloqueia update/delete com `LogicException`). Toda leitura/escrita filtra por `company_uuid`; `PUT` transacional com `lockForUpdate`; valor igual ao padrão remove override.
- **Cache por tenant:** `expedicao:p4209:tenant:{company_uuid}:settings:{categoria}` e `...:flags` (TTL 300 s), invalidado só na escrita daquela organização/categoria/flag.
- **Relatórios sob demanda (`RelatoriosSobDemanda`):** agregados `orders.status` e `delivery_attempts.status/reason/outcome` por período `de`/`ate` (YYYY-MM-DD, default 7 dias, máximo 92), sempre escopados por `company_uuid`, sem PII/uuid/notas/endereços; `X-Expedicao-Relatorio: sob-demanda` + `no-store`.
- **Contrato de entrada fail-closed:** só `application/json` (415), corpo ≤16 KiB (413), JSON válido (400), objeto (422); respostas e erros com `no-store`.
- **Correção pós-parecer Segurança (SEG-01/SEG-02, commit de correção):** `ExpedicaoLogApiRequests` zera `request_body`/`request_raw_body`/`query_params`/`request_headers`/`response_body`/`response_raw_body` das escritas `/v1/expedicao/*` em qualquer status (200/400/415/422) antes do job `LogApiRequest` (escritas fora do módulo seguem o log upstream); `CatalogoConfiguracoes` recusa `mapa.tiles_url` com userinfo (`user:pass@host`) ou query com cara de segredo (`token`, `key`, `api_key`, `signature`, `secret` etc.) com 422; testes `ExpedicaoP4209LogSeguroTest` (Bus::fake nos 415/400/422/200 + controle fora do módulo) e negativos/positivo de `tiles_url` em `CatalogoConfiguracoesTest` + MySQL.
- **Correção pós-CI (2 pontos, mesmo commit de correção):** `.gitleaks.toml` ganhou allowlist estreita para `api/.env.example` (placeholders vazios `EXPEDICAO_P4209_*_SECRET=`, falso positivo `generic-api-key` que encadeava duas linhas vazias; placeholders também separados por comentário no arquivo); `ExpedicaoP4209MysqlTest::setUp` cria de forma idempotente as companies sintéticas A/B (owner NULL) após `migrate:fresh`, pois o teste roda antes do `ExpedicaoSeedG2MysqlTest` e `orders.company_uuid` tem FK para `companies.uuid` (1452 em MySQL limpo).
- **Testes:** `api/tests/Unit/Support/Expedicao/P4209/CatalogoConfiguracoesTest.php` (catálogo/tipos/segredos/flags/padrões/provedores sem vazar secret), `api/tests/Feature/ExpedicaoP4209RotasTest.php` (9 rotas registradas com `fleetbase.api`, 401 sem credencial, auditoria append-only) e `api/tests/Feature/ExpedicaoP4209MysqlTest.php` (MySQL 8.4 limpo via job `seed-mysql`: isolamento A/B em settings/flags/auditoria/relatórios, cache por tenant, validação 415/413/400/422, relatórios default 404 e agregados sem PII). `ci.yml` passa a rodar o filtro `ExpedicaoSeedG2MysqlTest|ExpedicaoP4209MysqlTest` no job `seed-mysql`. Docs: `docs/EXPEDICAO-P4-2-09-SETTINGS-RELATORIOS.md`; `api/.env.example` lista os nomes vazios dos secrets P4.2-09. Sem UI (Frontend depois), sem ativar flag/módulo em produção (L10), sem dado real/tag/release/deploy.

## 2026-12-31 — P4.2-08: rastreio/portal (Live Operations + tracking público)

- **Rotas novas (`api/routes/expedicao-p4208.php`, carregada no `RouteServiceProvider`):**
  - Console (grupo `fleetbase.api`, API key da organização; `company_uuid` sempre de `session('company')`; token pessoal 403): `GET /v1/expedicao/rastreio/live`, `GET /v1/expedicao/rastreio/live/{pedido}/posicoes`, `POST /v1/expedicao/rastreio/pedidos/{pedido}/links`, `GET /v1/expedicao/rastreio/links`, `DELETE /v1/expedicao/rastreio/links/{id}`, `GET /v1/expedicao/rastreio/auditoria`.
  - Internas BFF->zona (rede interna, sem `fleetbase.api`; C-01: `/int/v1/*` removido de `api/config/cors.php` `paths` e deny externo exigido no edge/proxy): `POST /int/v1/expedicao/rastreio/publico/consultar`, `POST /int/v1/expedicao/rastreio/publico/verificar-pin`, autenticadas por HMAC-SHA256 fail-closed (`InternoAuth`, adendo Segurança a82a07b3: header `X-Expedicao-P4208: t=<unix>,n=<nonce>,v1=<hex64>`, canonical `METODO\n/caminho\nsha256(corpo)\nt\nnonce`, nonce ≥16 bytes anti-replay SET NX no cache compartilhado, `EXPEDICAO_P4208_BFF_SECRET` ≥32 chars + `_PREVIOUS` opcional, skew default 60 s; sem secret → 503; header inválido/expirado/replay → 401 uniforme `nao_autorizado`; nunca loga assinatura/segredo).
  - 8 rotas na allowlist estreita `ROTAS_APP_P4208` de `scripts/ci/g2-rota-caso.mjs` (+ self-test de vizinhos); catálogo/selo G2 v1.16 intocados.
- **Flag e defaults seguros:** tudo depende da flag `p4_2_08_rastreio` (catálogo P4.2-09, default `false`): console responde 404 `modulo_desativado`; público responde o mesmo 404 uniforme `nao_encontrado`. `EXPEDICAO_P4208_PROVAS_PUBLICAS=false` (default): criar link com `expor_provas=true` -> 422 `provas_desabilitadas`; payload público sempre `provas: []`. Origem pública https obrigatória (`EXPEDICAO_P4208_ORIGEM_PUBLICA`, sem userinfo/query); ausente/ruim -> 503 fail-closed.
- **Live Operations (`LiveOperations`):** posição só em rota (status allowlist `dispatched,started` com motorista; pedido concluído/cancelado/inexistente/outra org -> 404 uniforme); `positions` lidas por `company_uuid`/`order_uuid` (ST_Latitude/ST_Longitude, sem copiar GPS); cursor opaco `(capturada_em desc, order_uuid)`; filtros `status`/`motorista`/`desde`/`ate` (janela default 15 min, máx 24 h); limite 1..200 (live) / 1..500 (posições); sem PII de cliente/destinatário (só motorista uuid+nome e `numero` público).
- **Links públicos (`LinksRastreio`):** token 256 bits (43 chars base64url) só como SHA-256 em `expedicao_p4208_links.token_hash` (unique); PIN exatamente 6 dígitos só como bcrypt cost 12 (`password_hash`/`password_verify`, salt por hash; C-03/adendo §3) com hash dummy contra enumeração por tempo; `expor_provas=true` exige `exigir_pin=true` (regra proposta C-05, 422 sem PIN); `validade_minutos` 15..10080 (default 1440); máx. 3 ativos/pedido e 500/org; URL `https://<origem>/public/tracking/<numero>?token=<token>` (token só aparece na criação); revogação idempotente com efeito imediato; listagem/auditoria nunca expõem token/PIN/hash.
- **Tracking público (`RastreioPublico`):** consulta por `{numero,token,pin?,comprovante_pin?,ip_hmac?}` estrito (415/413/400/422 apenas para forma; C-03: PIN/comprovante ausente/malformado em link com PIN -> **404 uniforme**, nunca 422); token/PIN errado, número divergente, expirado, revogado, fora de rota ou flag off -> **mesmo 404 uniforme**; rate limit em cache compartilhado fail-closed (2ª camada/backstop; 1ª é do BFF; cobre também o GET público): buckets por **HMAC-SHA256** com segredo do servidor (`EXPEDICAO_P4208_RATE_SECRET` ≥32, fallback `EXPEDICAO_P4208_BFF_SECRET`/`APP_KEY`; sem segredo 503; C-04), token 60/60 s, número 30/60 s, ip_hmac (HMAC calculado no BFF; nunca IP cru) 120/60 s, global 5000/60 s, PIN 10/15 min por link -> 429 + `Retry-After`; cache `file`/`null` -> 503. `verificar-pin` valida PIN e emite `comprovante_pin` opaco (TTL ≤ 600 s, apenas hash em cache compartilhado) para o BFF guardar em cookie HttpOnly. Payload allowlist: `numero,status(em_rota),status_rotulo,atualizado_em,em_rota,expira_em,janela,instrucoes,eventos[{descricao,criado_em}],provas[],marca{nome,logo_url,cor_primaria,rodape_legal}` — sem PII/GPS/ids internos/notas/meta/storage/Fleetbase; marca white-label da org (fallback Nexus/L1) com `logo_url` relativa/same-origin ou host em `EXPEDICAO_P4208_LOGO_HOSTS` (terceiro sem allowlist -> null) e `rodape_legal` literal sem HTML (C-05).
- **Auditoria e persistência:** migration `2027_01_01_000001_create_expedicao_p4208_tables.php` (`expedicao_p4208_links`, `expedicao_p4208_auditoria` append-only com update/delete -> `LogicException`); auditoria `link.criado`/`link.revogado`/`live.consultado`/`publico.consultado` sem token/PIN/IP em claro; `consultas`/`ultima_consulta_em` por link. `ExpedicaoLogApiRequests` zera corpo/query/headers/response das escritas `/v1/expedicao/*` (SEG-01; inclui o 201 de `POST .../links` com token) e de `/int/v1/expedicao/*` (C-06); a rota interna `/int/v1` fica fora do log de API (`isInternalRequest`) e o controller não loga token/PIN.
- **Tracker A-03b:** `GET /v1/expedicao/orders/{id}/tracker` permanece intacto (rota/auth/resposta/rate limit).
- **Testes (C-09):** `api/tests/Unit/Support/Expedicao/P4208/RastreioContratoTest.php` (token/hash, PIN bcrypt cost 12 + dummy/tempo, HMAC interno com nonce/replay/skew 60s, bucket de IP com segredo dedicado, logo same-origin/allowlist, texto literal sem HTML, chave de bucket HMAC ≠ sha256, cursor, em rota), `api/tests/Feature/ExpedicaoP4208RotasTest.php` (rotas registradas, 401, CORS sem `int/v1/*`, contrato JSON fail-closed nas internas, log C-06 do 201 e da rota interna sem token/PIN/cabeçalho, auditoria append-only) e `api/tests/Feature/ExpedicaoP4208MysqlTest.php` (MySQL 8.4 limpo no job `seed-mysql`: flag default false, Live Operations só em rota + cursor + isolamento A↔B, links/limites/revogação/validações, PIN ausente/malformado→404, público sem PII + 404 uniforme + expiração, PIN/comprovante/429, cache `file`→503, logo/rodapé C-05, auditoria). `ci.yml` roda o filtro `ExpedicaoSeedG2MysqlTest|ExpedicaoP4209MysqlTest|ExpedicaoP4208MysqlTest`. Docs: `docs/EXPEDICAO-P4-2-08-RASTREIO-PORTAL.md` (contrato aprovado pelo CTO com ajustes `a6c3ae36`, parecer de Segurança `d306914c` C-01..C-09 incorporado, conciliação BFF + D-1/D-2/D-4/D-5 PENDENTE/NAO_MEDIDO); `api/.env.example` só com nomes vazios (`EXPEDICAO_P4208_ORIGEM_PUBLICA=`, `EXPEDICAO_P4208_BFF_SECRET=`, `EXPEDICAO_P4208_BFF_SECRET_PREVIOUS=`, `EXPEDICAO_P4208_RATE_SECRET=`, `EXPEDICAO_P4208_LOGO_HOSTS=`, `EXPEDICAO_P4208_IP_HMAC_SECRET=`, `EXPEDICAO_P4208_IP_HMAC_SECRET_PREVIOUS=`, `EXPEDICAO_P4208_IP_KEY_ID=`, `EXPEDICAO_P4208_BFF_MAX_SKEW_SECONDS=60`, `EXPEDICAO_P4208_PROVAS_PUBLICAS=false`). Sem UI (Frontend), sem ativar flag (L10; L4/L6/L7 pendentes), sem dado real/tag/release/deploy; P5 HOLD.

## 2027-01-01 — P4.2-04: turnos/horas (zona) — contrato p4204-v1

- **Rotas novas (`api/routes/expedicao-p4204.php`, grupo `fleetbase.api`; 24 na allowlist estreita `ROTAS_APP_P4204` de `scripts/ci/g2-rota-caso.mjs` + self-test):** `GET/POST /v1/expedicao/turnos`, `GET /v1/expedicao/turnos/auditoria`, `GET /v1/expedicao/turnos/horas`, `GET/POST /v1/expedicao/turnos/intervalos`, `PATCH/DELETE /v1/expedicao/turnos/intervalos/{id}`, `GET/POST /v1/expedicao/turnos/jornadas`, `PATCH /v1/expedicao/turnos/jornadas/{id}`, `GET /v1/expedicao/turnos/disponibilidade`, `PUT /v1/expedicao/turnos/disponibilidade/{motorista}`, `POST .../disponibilidade/{motorista}/aprovar|recusar`, `GET/POST /v1/expedicao/turnos/ausencias`, `POST .../ausencias/{id}/aprovar|recusar`, `DELETE .../ausencias/{id}`, `GET/PATCH /v1/expedicao/turnos/{id}`, `POST .../{id}/publicar|cancelar`. Sem rotas de motorista em v1 (P5 HOLD). Catálogo/selo G2 v1.16 intocados.
- **Flag e pipeline (`TurnosController`):** flag `p4_2_04_turnos` (P4.2-09, default false) via `ConfiguracoesOrganizacao::flagHabilitada`; false → 404 constante `modulo_desativado` sem consultar tabelas do módulo; erro DB → 503 constante; PAT/SSO → 403 `credencial_nao_permitida`; company só de `session('company')`; HMAC `X-Expedicao-P4204` + ator `X-Expedicao-P4204-Ator: usuario:<uuid>` minúsculo obrigatórios em toda chamada (canonical sobre request-target cru; nonce 16 B base64url `SET NX EX 180`; `_PREVIOUS` só verificação; segredos ≥ 32 com domínios `expedicao:p4204:hmac:v1:`/`expedicao:p4204:rate:v1:`; sem `app.key`; presente inválido → 503); rate 240/600 leitura e 60/120 escrita por chave/org (HMAC); `Idempotency-Key` obrigatória em mutação (único `(company_uuid, key_hash)` com metodo/caminho/hash_corpo; divergência → 409 `idempotency_conflito`, inclusive em andamento — OBS-1; idêntico em andamento → `idempotency_em_andamento`; replay 2xx com `Idempotency-Replayed: true` sem reexecutar/auditar; 4xx/5xx liberam; TTL 7 d).
- **Entrada/saída (C-11/L):** query allowlisted case-sensitive sem repetição (`timezone`/tenant/desconhecida → 400 `invalid_request`); JSON só (415), ≤ 16 KiB (413), inválido/vazio 400, lista/null/escalar 422; chaves exatas em todos os níveis (tenant/protótipo → 422); GET/DELETE sem corpo (400 se houver); 204 sem corpo; path `{id}`/`{motorista}` malformado → 404 uniforme sem consultar banco; uuid de campo malformado no corpo → 422 `payload_invalido`; valor malformado em query → 422 `filtro_invalido`; erro flat sem eco; headers `no-store, private`+`Pragma`+`nosniff`+`Referrer-Policy`+`X-Request-Id` opaco.
- **Domínio (`App\Support\Expedicao\P4204\Motor`):** turnos (sobreposição 409 `turno_sobreposto`, CAS por `versao`, `publicar` no-op 200 sem versao/auditoria, `cancelar` terminal 409 `transicao_invalida`, `alteracao_pendente` preserva `de_*`, dia `titulo`/`notas` ≤120/500), intervalos/jornadas (1 aberto por motorista via `aberta_chave`, sobreposição, encerrar no-op/409), disponibilidade (PUT `{semanal}` sem `timezone`; `pedido` canônico `{status,dias,enviado_em,revisado_em,motivo_recusa}`; `aprovar`/`recusar`; `pedido_*` projeção do JSON na mesma transação; `disponibilidade.timezone` somente leitura no console), ausências (`de`/`ate` ≤60 dias, sobreposição, `aprovar`/`recusar`/`DELETE` pendente → status `cancelado`, `motivo` nunca em auditoria/log), horas (`situacao="sem_regra"`, `meta.regras=null`, `planejado_s`/`trabalhado_s`/`intervalo_s` com recorte da janela no fuso da org, `turnos{}` por `inicio_em`), auditoria (16 ações v1, cursor HMAC, sem `ator_uuid`).
- **Persistência e RLS (C-09):** migration `2027_01_01_000002_create_expedicao_p4204_tables.php` (`expedicao_p4204_{turnos,jornadas,intervalos,disponibilidade,ausencias,idempotencia,auditoria}`; `company_uuid NOT NULL`; coluna gerada `aberta_chave` + único; trigger MySQL append-only `BEFORE UPDATE/DELETE` `SIGNAL SQLSTATE '45000'`; `Auditoria` model lança `LogicException`); toda query/escrita com `where company_uuid = ?` explícito (inclusive idempotência, auditoria, horas, disponibilidade, ausências e resolução de uuid do corpo); driver de outra org/inexistente → 404 uniforme; `ExpedicaoLogApiRequests` zera corpo/query/headers/resposta também para GET de `/v1/expedicao/turnos` (C-07).
- **Config/ambiente:** `api/config/expedicao_p4204.php`; `api/.env.example` só nomes vazios (`EXPEDICAO_P4204_BFF_SECRET[_PREVIOUS]`, `_MAX_SKEW_SECONDS=60`, `_NONCE_TTL_S=180`, `EXPEDICAO_P4204_RATE_SECRET`, `EXPEDICAO_P4204_FUSO_HORARIO`).
- **Testes:** `api/tests/Unit/Support/Expedicao/P4204/P4204ContratoTest.php`, `api/tests/Feature/ExpedicaoP4204RotasTest.php`, `api/tests/Feature/ExpedicaoP4204MysqlTest.php` (job seed-mysql; A↔B, motorista↔org, pipeline, idempotência/precedência, horas, append-only/trigger, PII_MARKER, rate 429/Retry-After).

## 2027-01-02 — P4.3 Fase 1: tela Pedidos (comercial) no console — somente leitura

- **Rotas novas (`console/app/router.js` e `console/router.map.js`):** `console.pedidos` (`/pedidos`) e `console.pedido` (`/pedidos/:id`), registradas dentro de `console` antes do catch-all `virtual`; arquivos `console/app/routes/console/pedidos.js`, `console/app/routes/console/pedido.js` e templates `console/app/templates/console/pedidos.hbs`, `console/app/templates/console/pedido.hbs`.
- **UI (`console/app/components/nexus-pedidos/`):** `lista.js|hbs` (filtros status/origem/vendedor/período/cidade/UF/sem cidade, estados carregando/erro com nova tentativa/vazio/lista, aviso de recorte sem duplicar o resumo e paginação no teto de 200; linha inteira clica no detalhe via link esticado no `LinkTo` do número, sem `onClick` em `<tr>`) e `detalhe.js|hbs` (cliente/entrega, dados do pedido, `forma_pagamento` rotulada em PT-BR, itens, totais vindos do servidor, 404 uniforme e erro com retry). Somente leitura; sem `{{{ }}}` com dado de API e sem iframe.
- **Contrato de leitura (`console/app/utils/nexus-pedidos.js`):** `GET /api/v1/expedicao-bff/commercial-orders` (lista com filtros em allowlist) e `GET /api/v1/expedicao-bff/commercial-orders/{id}` (detalhe), same-origin, `credentials: 'same-origin'`, `cache: 'no-store'`, sem CSRF/segredo no bundle. Validação local de forma dos filtros (o servidor é a autoridade), filtro `vendedor` somente UUID (valor não-UUID é descartado; busca por nome do emissor Mercos fica para a Fase 2), rótulo canônico de `concluido` = "Em aberto" (contrato `lib/schemas/pedidos.ts` do BFF), forma de pagamento mapeada por `ROTULOS_FORMA_PAGAMENTO`/`rotuloFormaPagamento` (`a_vista` → "À vista", `agendado_30` → "Agendado — 30 dias", `agendado_45` → "Agendado — 45 dias", desconhecido → "—" sem vazar enum cru; contrato `lib/comercial/pedido-fiscal.ts`) e formatação PT-BR com fuso `America/Sao_Paulo`.
- **Menu:** `console/app/utils/nexus-pedidos-menu.js` registra o item de header "Pedidos" (`console.pedidos`, ícone `file-lines`, prioridade 1) chamado por `_sincronizarMenu()` do serviço `nexus-p4209-flags` — função central, sem flag de módulo; a autorização é do BFF (sessão de console + escopo `expedicao:read`). Rota direta continua existindo sem o menu.
- **Estilos:** `console/app/styles/nexus-pedidos.css` (só tokens `--fb-*`, claro/escuro/AA, foco visível incluindo o wrapper rolável da tabela; `.nexus-pedidos-body` com `overflow-y: auto`, `min-height: 0`, `max-height: 100%`, `overscroll-behavior: contain` e `:focus-visible`; `.nexus-pedidos` com `box-sizing: border-box`, `min-width: 0` e `max-width: 1180px`, `width: 100%` em `@media (width <= 767px)` (e filhos flex com `min-width: 0; max-width: 100%`) para não estourar em telas ≤720px sem alterar a largura em ≥768px (fix B5), com a tabela rolando só dentro de `.nexus-pedidos-tabela-wrap` (`overflow-x: auto; max-width: 100%`); linha da tabela com `position: relative` e link esticado (`::after` absoluto cobrindo a linha, um único `LinkTo` focável por linha, `:focus-within` visível); alvos ≥44px em `@media (width <= 1023px)` para inputs, botões, check 44×44, "Voltar" e links da tabela), importado em `console/app/styles/app.css`.
- **Acessibilidade (foco):** containers de erro/vazio/resumo com `tabindex="-1"`; corpo das telas de Pedidos com `tabindex="0"` (rolagem por teclado); `h1` em todos os estados do detalhe (carregando, erro, 404 e ok); foco visível com token `--fb-focus` também no checkbox "Sem cidade" e no wrapper rolável da tabela; ao concluir carga com erro o foco vai para o alerta (lista/detalhe, inclusive 404); ao concluir filtrar/limpar/paginar/tentar novamente o foco vai para o resumo/estado vazio (lista) ou título do pedido (detalhe), sem ficar no body quando o botão some/desabilita; seta decorativa do link "Voltar para pedidos" com `aria-hidden="true"`; alvos de toque ≥44px em telas ≤1023px.
- **Testes:** `console/tests/node/pedidos-console-ui.test.mjs` (15 testes: constantes/rótulos, forma de pagamento canônica/fallback, validação e query em allowlist, formatadores, cliente GET lista/detalhe com fetch stub, erro normalizado, 404 uniforme, menu sem duplicar, rotas/templates, estados da UI, foco/aria, rolagem/linha clicável/44px, segurança sem HTML cru/iframe/segredo) incluído no comando `node --test` do `ci.yml`. Rode: `cd console && node --test tests/node/pedidos-console-ui.test.mjs` (15/15) e regressão `p42-04-ui.test.mjs` (17/17).
- **Escopo:** Fase 1 leitura (lista + detalhe). Sem escrita (novo/editar/itens/duplicar/orçamento/importar), sem migração de dados, sem ativar nada em produção; o BFF correspondente vive no repo `spiesdan/nexus` (PR próprio).

## 2027-01-02 — PR-Z: console Ember sob prefixo e alcançável só pelo BFF

- **`console/config/environment.js`:** `rootURL: getenv('ROOT_URL', '/')` (default `/` preserva staging/CI sem prefixo); build de produção usa `/app/expedicao/console/`. **`console/app/index.html`:** `<meta name="nexus-root-url" content="{{rootURL}}" />` e favicon/manifest com `{{rootURL}}`; **sem tag base** (o `HistoryLocation` do Ember soma `baseURL + rootURL`; uma tag base igual ao rootURL duplicava o prefixo em `/app/expedicao/console/app/expedicao/console/auth`). **`docker/console/Dockerfile`:** `ARG ROOT_URL=/` (ENV + build). **`.github/workflows/ci.yml`:** jobs `console` e `images` (build da imagem console) com `ROOT_URL=/app/expedicao/console/`; asserts do `dist/index.html` (meta `nexus-root-url`, sem tag base, vendor/boot assets sob o prefixo, `integrity` sha256+sha512 não vazio, nenhum `href/src` em `/assets|/favicon` na raiz) com `if grep ...; then exit 1; fi` em vez de `! grep` (que não reprova sob `bash -e`). **`console/scripts/sanitize-dist-hosts.mjs`:** injeta/recalcula `integrity` sha256+sha512 em todo `<script src>`/`<link rel="stylesheet">` local (inclusive `integrity=""` do template e boot assets; `ember-cli-sri` não acha arquivos com rootURL em prefixo), rejeita asset local fora do rootURL/ausente e falha fechado se faltar integrity (CLI exige `checked > 0`). **`console/scripts/verify-index-sri.mjs`:** verificação independente no job `console` (step após o sanitize) que reprova asset local sem `integrity`, algoritmo/digest inválido, hash que não confere com o arquivo ou caminho fora do rootURL. **`console/scripts/verify-dist-hosts.mjs`:** varredura somente-leitura de hosts proibidos no dist no job `console` usando `findForbiddenHosts` do sanitize (isenta apenas os 4 links legais oficiais dentro do bloco legal e o crédito de atribuição; o `grep -RInE` ingênuo acusava `https://www.fleetbase.io/licensing[/commercial]` preservados no bundle). **`console/scripts/smoke-console-boot.mjs`:** lê o meta `nexus-root-url`, faz strip do prefixo no servidor estático, exige `indexAssetsHaveIntegrity` (SRI não vazio nos assets locais do index), zero JS/CSS com 404 e navega `/app/expedicao/console/auth`.
- **Assets sob rootURL (runtime/boot):** `console/lib/boot-screen/index.js` (boot assets `nexus-boot-*` no prefixo), `console/app/initializers/load-socketcluster-client.js`, `console/app/instance-initializers/load-leaflet.js` (ícones de marcador), `console/app/utils/marca.js` (fallback de favicon), `console/public/favicon/site.webmanifest` (`../favicon.svg` relativo ao manifest) e patches `@fleetbase/ember-core@0.5.2` para `addon/utils/load-extensions.js`/`load-engines.js` (`extensions.json` sob o prefixo; `pnpm-lock.yaml` com o novo hash do patch). Sem mudança de comportamento com `rootURL='/'`.
- **`compose/production/docker-compose.yml`:** serviço `console` em `networks: {internal, expedicao-bff}` com alias fixo `expedicao-console` (porta 4200; `expedicao-bff` interna 198.41.0.0/24), sem `ports:` e fora de `edge`/`expedicao-public-edge`.
- **`compose/production/Caddyfile` (ingress):** `@entrada path / /console /console/* /app /app/*` → `redir https://crm.billhigiene.tech/app/expedicao/console 302` (alvo literal, sem `{uri}`/query); `@source` preservado (`/source*`, `/licenses*`, `/legal/privacy|terms`); resto 404 (`/health`, `/v1`, `/int/v1`, `/api`, `/socket`). Nada de login/console no host da zona.
- **Testes/gates:** `scripts/ci/caddy_ingress_test.py` (+ `--self-test`, 10 mutações) em step do job `gates`; `scripts/ci/structure_gate.py` exige `ROOT_URL`, meta `nexus-root-url` sem tag base, SRI fail-closed, `config.rootURL` nos assets de runtime, sem `! grep` no CI, alias/rede do console e ausência de porta pública/redes públicas (25 mutações no autoteste); `console/tests/node/root-url.test.mjs` (rootURL, meta sem base, boot-screen prefixado, runtime com `config.rootURL`, manifest) e `sanitize-dist-hosts.test.mjs` (SRI em prefixo com/sem integrity, `integrity=""`/ausente, asset fora do rootURL/ausente, `verifyIndexIntegrity` sem integrity/digest que não confere, `findForbiddenHosts` isentando só os links legais oficiais e reprovando host proibido fora do bloco legal).
- **Docs:** `docs/RUNBOOK-PRODUCAO.md` (seção "Console Ember same-origin via Nexus": rede, porta 4200, build ROOT_URL sem tag base, SRI fail-closed, redirect de entrada do ingress, rollback; canário atualizado), `README.md`, `console/README.md`.
- **Escopo:** sem mudança de schema/API/rotas da API; imagens/digests só no próximo build do CI; console segue sem porta pública; cookie/sessão só em `crm.billhigiene.tech`.

## 2027-01-02 — PR-C: menu e rotas do console restritos ao BFF same-origin (Pedidos Fase 1)

- **Allowlist de rotas (`console/app/utils/nexus-console-escopo.js` + `console/app/routes/application.js`):** só `console.pedidos` (`/pedidos`), `console.pedido` (`/pedidos/:id`), `console.uso-atual` (`/use-o-console-atual`) e o login existente (`auth.login`) seguem; a raiz (`console.home`/`console.index`/`console`) redireciona para `console.pedidos`; qualquer outra rota stock sem BFF same-origin (Fleet-Ops, IAM, Ledger, Valhalla, Vroom, Configurações, Conta, Notificações, Turnos e horas, virtuais, admin, catch/404 e nomes desconhecidos) é abortada em `ApplicationRoute.willTransition`/`beforeModel` e substituída por `console.uso-atual`. `console/app/routes/catch.js` também cai em `console.uso-atual`. O #27 (`console.pedidos`/`console.pedido`, componentes, templates, CSS e testes) fica preservado.
- **Rotas (`console/app/router.js` e `console/router.map.js`):** nova rota `uso-atual` (`path: 'use-o-console-atual'`), registrada depois de `pedidos`/`pedido` e antes do `virtual` do console; as rotas stock continuam mapeadas para serem bloqueadas pela guarda. **Gerador (`console/lib/fleetbase-extensions-generator/index.js`):** allowlist `EXTENSOES_PERMITIDAS = []` na Fase 1 — as engenharias stock não são montadas nem carregadas no console (sem `mount` no `app/router.js`, `extensions.json` vazio), evitando carregar bundles/rotas sem BFF; reativar pela allowlist quando P3.1c chegar.
- **Menu (`console/app/services/universe.js` + `console/app/instance-initializers/restringir-console.js`):** `universe.headerMenuItems` passa por `filtrarMenuHeader` (Dock, PhoneNav, barra de contexto, busca e abas só veem "Pedidos"); o initializer, depois de `setup-extensions`, poda o registry `header/menu-item` e envolve `registerHeaderMenuItem` para bloquear novos módulos fora da allowlist (inclusive "Equipe"/Turnos por flag e Expedição/Financeiro/IAM das extensões). `nexus-pedidos-menu.js` (item Pedidos) não muda.
- **Tela "Use o console atual" (`console/app/routes/console/uso-atual.js`, `console/app/templates/console/uso-atual.hbs`, `console/app/components/nexus-console/uso-atual.{js,hbs}`, `console/app/styles/nexus-console-escopo.css`):** `h1` "Use o console atual" com foco ao inserir, texto explicando que a Fase 1 oferece só Pedidos, link same-origin `href="/app/expedicao"` ("Abrir o console atual"; nunca o domínio da zona) e `LinkTo` para `console.pedidos` ("Ir para Pedidos"); CSS só com tokens `--fb-*`, foco visível e alvos ≥44px em ≤1023px; importado em `console/app/styles/app.css`.
- **Correções do parecer Design/UX (`marca.css` + `nexus-console-escopo.css`):** B1 — no tema escuro a regra stock de âncora (`body[data-theme='dark'] a:not([class*='text-'])`) tem especificidade maior que `.nexus-console-uso-btn.is-primary` e pinta o CTA primário "Abrir o console atual" com a cor de texto clara (1,78:1); nova regra `body[data-theme] a.nexus-console-uso-btn.is-primary` (com `:visited`/`:hover`/`:focus`) garante `color: var(--fb-primary-fg)` (7,77:1 no escuro; claro segue 5,47:1). B2 — a guarda pode deixar a classe `auth-login` no body ao redirecionar para uma rota `console-*`; a regra que esconde o rodapé fixo nas telas de acesso passa a exigir também `:not([class*='console-'])`, mantendo `#nexus-legal-links` visível (45px) em Pedidos e "Use o console atual" nos dois temas.
- **Testes (`console/tests/node/console-escopo.test.mjs`, incluído no `node --test` do job `console` em `.github/workflows/ci.yml`):** decisão de rota (Pedidos/restrita/login permitidos, raiz → Pedidos, 24 rotas stock/desconhecidas restritas), allowlist/filtro de menu, bloqueio de registro de extensões e Equipe, poda idempotente, serviço `universe`, guarda da `ApplicationRoute`, router/catch, tela restrita sem host da zona/iframe/HTML cru, CSS tokens/44px e allowlist vazia do gerador (9 testes). O teste #27 e os demais testes node seguem verdes.
- **Escopo:** sem tocar Caddy/compose/rootURL (PR-Z/#1450), sem rotas do Nexus (PR-N), sem novo login/logout no console; a UI antiga `/app/expedicao` não é alterada e continua sendo o fallback.

## 2027-01-02 — Cargas F1 leitura no console (lista/detalhe/mapa/rota) + painel P4.1 + reabertura do menu por módulo

- **Escopo:** console novo (`spiesdan/nexus-expedicao`) passa a oferecer **Cargas** F1 leitura (contrato `cargas-f1-v1` do BFF Recorte 1, PR `spiesdan/nexus#1456`, head `0d33f79a`): lista, detalhe, mapa same-origin, paradas numeradas, rota salva e painel P4.1 na mesma tela; reabertura do menu/rotas por módulo Nexus atrás de flags de organização (`p4_2_04_turnos`, `p4_2_08_rastreio`, `p4_2_09_relatorios_settings`), com pedidos e Cargas liberados na janela do deploy combinado. Sem backend novo, sem migration, sem telas stock Fleetbase/MySQL.
- **Menu e rotas (`console/app/utils/nexus-console-escopo.js`, `console/app/services/universe.js`, `console/app/utils/nexus-cargas-menu.js`, `console/app/services/nexus-p4209-flags.js`, `console/app/utils/nexus-equipe-menu.js`):** allowlist de rotas agora permite Pedidos, Cargas/Carga (gate `CONSOLE_CARGAS_LIBERADAS`; gate desligado → `console.uso-atual`), Turnos e horas, Configurações › Expedição/Operação ao vivo/Análises, tela restrita e login; raiz → Pedidos; stock/virtuais/Account/Configurações stock → `console.uso-atual`. Menu (header/Dock/PhoneNav/⌘K/busca via `universe.headerMenuItems`) filtra por estado reativo: Pedidos, Cargas (prioridade 2, ícone `truck`) e Equipe › Turnos e horas (prioridade 3) só com `turnosAtivo`; `aplicarRecorteMenuConsole` lê o estado a cada registro e bloqueia stock/Equipe OFF, mantendo idempotência. `nexus-p4209-flags` sincroniza Pedidos, Cargas e Equipe; `registerSettingsScope('console.settings')` lista só Expedição (+ Operação ao vivo/Análises pelas flags) e `console.account` fica sem páginas stock.
- **Rotas/telas novas:** `console.cargas` (`/cargas`) e `console.carga` (`/cargas/:id`) em `console/app/router.js` e `console/router.map.js`, antes do catch-all `virtual`; arquivos `console/app/routes/console/{cargas,carga}.js`, templates `console/app/templates/console/{cargas,carga}.hbs` e componentes `console/app/components/nexus-cargas/{lista,detalhe}.{js,hbs}`.
  - **Lista:** filtros status/de/até/número da carga (busca numérica 1–9 dígitos, formatos `3`, `003`, `#3`, `Carga 3`), validação inline, botões Filtrar/Limpar, estados carregando/erro com retry/indisponível (404 do BFF → “Cargas não está disponível neste console.” + “Ir para Pedidos”)/vazio com e sem filtro/lista, meta “Mostrando N de T cargas”, aviso de recorte 200, paginação 50/página e tabela com linha inteira clicável (link esticado em `console.carga`).
  - **Detalhe:** cabeçalho/status/fatos, resumo (criada em, rota, pedidos, paradas), mapa por `<img src="/api/v1/expedicao-bff/cargas/{id}/mapa">` same-origin (sem lazy, `alt` descritivo, sem chave/JS de mapa), atribuição visível, aviso de degradado (`Fonte alternativa em uso`), fallback com retry em erro de bloco, estado sem coordenadas, legenda da rota salva com amostra na cor do traço do BFF (`rgb(29 78 216)`), paradas numeradas 1..N de `/enderecos` (pino ↔ parada, “Sem posição recebida · Fora do mapa”, “é aqui”, enriquecimento por `/rota` sem UUID cru), tabela “Pedidos e itens da carga” com `ROTULOS_NA_CARGA` e total formatado, estados 404 uniforme/403/erro.
  - **P4.1 portado para o app:** `console/app/components/nexus-p41/panel.{js,hbs}` e `console/app/utils/nexus-p41.js` (mesmo conteúdo do patch stock, agora resolvível sem reabilitar engenharias stock; `p41-ui.test.mjs` lê do app); renderizado uma vez na seção “Complementos da Expedição” (`<NexusP41::Panel @context="manifest" @manifest={{this.detalhe.carga}} @manifestId={{this.id}} />`).
  - **Contrato/formatadores (`console/app/utils/nexus-cargas.js`):** `GET /cargas` (allowlist `status/de/ate/busca/pagina/por_pagina`), `GET /cargas/{id}`, `/rota`, `/enderecos`, `urlDoMapaCarga`, normalizadores, `geometriaDaRota` (≥2 pontos válidos; não usa `tem_geometria` sozinho), rótulos PT-BR (status da carga, status na carga, precisão, fonte), `formatarDataHora` em `America/Sao_Paulo`, moeda BRL, distância/duração; same-origin, `credentials: 'same-origin'`, `cache: 'no-store'`, sem segredo no bundle.
- **Estilos (`console/app/styles/nexus-cargas.css`, import em `app.css`):** só tokens `--fb-*`, zero hex (amostra da rota em rgb da mesma cor do BFF), claro/escuro/AA, tabela com rolagem horizontal interna no phone sem overflow da página, mapa 16:9 `object-fit: contain`, alvos ≥44 px em ≤1023 px, foco visível 2 px, `prefers-reduced-motion` não aplicável (sem animação).
- **Copy `uso-atual`:** “Esta tela não está disponível no console novo. Para acessá-la, use o console atual.” (substitui “oferece apenas Pedidos”); CTA/link `/app/expedicao` e “Ir para Pedidos” intactos.
- **Testes:** novo `console/tests/node/cargas-console-ui.test.mjs` (13 testes: constantes/rótulos/formatadores, validação/allowlist, normalização lista/detalhe/rota/endereços, geometria, cliente GET/erros, URL do mapa sem chave/URL externa, hooks/estados da lista, hooks/mapa/paradas/rota/pedidos/P4.1 do detalhe, menu Cargas, rotas/templates, CSS tokens/responsividade, segurança de templates, CI) incluído no comando `node --test` do `ci.yml`; `console-escopo.test.mjs` atualizado para a matriz C-07 (módulos Nexus permitidos, Cargas pelo gate, Equipe só com flag, stock sempre restrito, registro/poda reativos, copy nova); `p41-ui.test.mjs` aponta para o painel portado; `tests/unit/instance-initializers/register-settings-scopes-test.js` alinhado ao rail Nexus. Suíte node da zona: 133/133 verdes.
- **Escopo:** Cargas F1 somente leitura (sem criar/editar/publicar/remover pedidos), sem roteirizador, sem portal público, sem widgets na home; home continua redirect → Pedidos; Cargas sem flag própria (gate = deploy combinado com o BFF Recorte 1; rollback = digest anterior).

## 2027-01-02 — Pedidos do console agrupados por dia (fuso da organização)

- **Regra do agrupamento (`console/app/utils/nexus-pedidos.js`):** funções puras com `agora` e `fuso` injetáveis — `fusoValido`/`fusoOuPadrao` (fuso inválido/ausente cai em `America/Sao_Paulo`), `partesNoFuso`/`chaveDoDia` (`AAAA-MM-DD` civil no fuso da organização; `created_at` ausente/inválido devolve string vazia, nunca lança), `chaveAnterior` (subtração de calendário em UTC, imune a DST), `rotuloDiaLongo`/`rotuloDiaCurto` (Hoje, Ontem, data extensa pt-BR MAIÚSCULA, `dd/mm` e "Sem data"), `partirDoDia`/`resumoDoDia` (vendas = todos menos `rascunho` e `cancelado`; orçamentos = `rascunho`; cancelados = `cancelado`; mais de uma moeda no grupo → só contagens) e `agruparPedidosPorDia` (grupos em chave decrescente, "Sem data" por último, ordem do servidor preservada; resumo só quando `resumir` = página contém o conjunto filtrado inteiro). `formatarDataHora`/`formatarData`/`linhaDaLista` aceitam o fuso; `normalizarLista` lê `data.fuso_horario` do envelope `GET /api/v1/expedicao-bff/commercial-orders` (fallback `America/Sao_Paulo`), do draft #1457.
- **UI (`console/app/components/nexus-pedidos/lista.js|hbs`, `console/app/styles/nexus-pedidos.css`):** uma `<table>` com um `<tbody>` por grupo (`data-test-pedidos-grupo="AAAA-MM-DD|sem-data"`), primeira linha `<tr class="nexus-pedidos-grupo-linha">` com `<th colspan="7" scope="rowgroup">`, rótulo longo ≥768 px / curto <768 px via media query, resumo com `data-test-pedidos-grupo-resumo` (cancelados em `var(--fb-critical)`, restante `var(--fb-text)`), só quando `pedidos.length === total`; “Criado em” usa o mesmo fuso do agrupamento; grupos/ordem/paginação/filtros/estados e demais contratos B1–B5 preservados. CSS só com tokens `--fb-*`, zero hex novo; cabeçalho do grupo sticky dentro da largura visível do wrapper (container query), celular mantém rolagem horizontal interna.
- **Testes (`console/tests/node/pedidos-console-ui.test.mjs`):** novos casos G-01..G-05/G-07..G-09 (fronteira 02:59:59Z/03:00:00Z em SP, Manaus UTC−4, `data.fuso_horario` do envelope, rótulos e ordem, `Sem data` no fim, resumo aplicável/não aplicável/moeda mista, template com `th scope="rowgroup"` e CSS tokens); os 15 testes anteriores seguem verdes (19 no total).
- **Escopo:** somente leitura no console; sem backend novo, sem migration, sem mudança de contrato; `/app/expedicao` e repo `spiesdan/nexus` intocados.
