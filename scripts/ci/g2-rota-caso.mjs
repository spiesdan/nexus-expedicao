#!/usr/bin/env node
// Gate CI rota->caso adversarial (G2 / C-07) da Zona AGPL — Nexus Expedição.
// Adicionado pela Expedição Nexus em 2026-12-27 (ver MODIFICATIONS.md).
//
// Uso:
//   node scripts/ci/g2-rota-caso.mjs [--root <dir>] [--packages-dir <dir>] [--export <dir>]
//   node scripts/ci/g2-rota-caso.mjs --self-test [--root <dir>] [--packages-dir <dir>]
//
// O que faz:
//   1) Exporta o MANIFESTO REAL de rotas da zona a partir do head exato:
//      - rotas de zona do contrato P1 verificadas por evidência literal nas
//        fontes dos submódulos fixados (packages/fleetops, packages/core-api);
//      - socket (WS /socket) e jobs/fila/scheduler (queue:work, schedule:run);
//      - rotas declaradas no próprio app (api/app, api/routes) precisam estar
//        na allowlist G1/Z3 (source/legal/health) ou no manifesto; rota nova
//        de app sem caso adversarial => exit 1.
//   2) Gera o MAPA REAL (subset do mapa planejado do QA para as chaves do
//      manifesto) e roda o validador oficial do QA (v1.2): toda rota do
//      manifesto precisa de ao menos 1 caso adversarial NEGATIVO no catálogo.
//   3) Rota nova sem caso adversarial = exit 1 (CI vermelho). Também confere
//      a integridade do catálogo contra PROVENIENCIA.json (hashes do QA).
//
// Sem dependências externas; nunca lê segredo/PII (fixtures só têm refs G2_*).
import { readFileSync, writeFileSync, existsSync, statSync, readdirSync, mkdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { dirname, join, resolve, relative } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const AQUI = dirname(fileURLToPath(import.meta.url));
const argv = process.argv.slice(2);
const flag = (nome) => argv.includes(nome);
function arg(nome, padrao) {
  const i = argv.indexOf(nome);
  return i >= 0 && argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[i + 1] : padrao;
}

const ROOT = resolve(arg('--root', resolve(AQUI, '../..')));
const PACKAGES = resolve(arg('--packages-dir', join(ROOT, 'packages')));
const EXPORT_DIR = arg('--export', null);
const CATALOGO = join(ROOT, 'qa/expedicao-p1-g2/catalogo');

// Rotas G1/Z3 de fonte/legal/health declaradas pelo próprio app (api/app/Providers/RouteServiceProvider.php).
// Elas são cobertas por G1/Z3/S-02 e não fazem parte do catálogo adversarial G2 P1;
// qualquer OUTRA rota nova declarada pelo app reprova até existir caso no catálogo/mapa.
export const ROTAS_APP_G1 = new Set([
  'GET /health',
  'GET /source',
  'GET /licenses',
  'GET /source.json',
  'GET /source/license',
  'GET /source/notice',
  'GET /source/third-party',
  'GET /legal/privacy',
  'GET /legal/terms',
]);

// Rotas internas/integração introduzidas na zona v0.1.7 (fora do catálogo G2
// v1.16 selado do QA, que modela o exchange no Nexus e o tracker no BFF).
// Allowlist ESTREITA e exata: qualquer outra rota nova do app continua
// reprovando até existir caso adversarial no catálogo/mapa.
export const ROTAS_APP_V017 = new Set([
  'POST /int/v1/expedicao/sso/exchange',
  'GET /v1/expedicao/orders/:id/tracker',
]);

// Rotas P4.2-09 (settings/flags por organização + relatórios sob demanda) do
// próprio app, fora do catálogo G2 v1.16 selado do QA. Allowlist ESTREITA e
// exata (api/routes/expedicao-p4209.php): qualquer outra rota nova do app
// continua reprovando até existir caso adversarial no catálogo/mapa.
export const ROTAS_APP_P4209 = new Set([
  'GET /v1/expedicao/settings',
  'GET /v1/expedicao/settings/auditoria',
  'GET /v1/expedicao/settings/:categoria',
  'PUT /v1/expedicao/settings/:categoria',
  'GET /v1/expedicao/flags',
  'PUT /v1/expedicao/flags/:flag',
  'GET /v1/expedicao/relatorios/resumo',
  'GET /v1/expedicao/relatorios/tentativas-entrega',
  'GET /v1/expedicao/relatorios/widgets-home',
]);

// Rotas P4.2-08 (rastreio/portal: Live Operations + tracking público) do
// próprio app, fora do catálogo G2 v1.16 selado do QA. Allowlist ESTREITA e
// exata (api/routes/expedicao-p4208.php): qualquer outra rota nova do app
// continua reprovando até existir caso adversarial no catálogo/mapa.
export const ROTAS_APP_P4208 = new Set([
  'GET /v1/expedicao/rastreio/live',
  'GET /v1/expedicao/rastreio/live/:pedido/posicoes',
  'POST /v1/expedicao/rastreio/pedidos/:pedido/links',
  'GET /v1/expedicao/rastreio/links',
  'DELETE /v1/expedicao/rastreio/links/:id',
  'GET /v1/expedicao/rastreio/auditoria',
  'POST /int/v1/expedicao/rastreio/publico/consultar',
  'POST /int/v1/expedicao/rastreio/publico/verificar-pin',
]);

// Rotas P4.2-04 (turnos/horas) do próprio app, fora do catálogo G2 v1.16
// selado do QA. Allowlist ESTREITA e exata (api/routes/expedicao-p4204.php):
// qualquer outra rota nova do app continua reprovando até existir caso
// adversarial no catálogo/mapa (adendo QA).
export const ROTAS_APP_P4204 = new Set([
  'GET /v1/expedicao/turnos',
  'POST /v1/expedicao/turnos',
  'GET /v1/expedicao/turnos/auditoria',
  'GET /v1/expedicao/turnos/horas',
  'GET /v1/expedicao/turnos/intervalos',
  'POST /v1/expedicao/turnos/intervalos',
  'PATCH /v1/expedicao/turnos/intervalos/:id',
  'DELETE /v1/expedicao/turnos/intervalos/:id',
  'GET /v1/expedicao/turnos/jornadas',
  'POST /v1/expedicao/turnos/jornadas',
  'PATCH /v1/expedicao/turnos/jornadas/:id',
  'GET /v1/expedicao/turnos/disponibilidade',
  'PUT /v1/expedicao/turnos/disponibilidade/:motorista',
  'POST /v1/expedicao/turnos/disponibilidade/:motorista/aprovar',
  'POST /v1/expedicao/turnos/disponibilidade/:motorista/recusar',
  'GET /v1/expedicao/turnos/ausencias',
  'POST /v1/expedicao/turnos/ausencias',
  'POST /v1/expedicao/turnos/ausencias/:id/aprovar',
  'POST /v1/expedicao/turnos/ausencias/:id/recusar',
  'DELETE /v1/expedicao/turnos/ausencias/:id',
  'GET /v1/expedicao/turnos/:id',
  'PATCH /v1/expedicao/turnos/:id',
  'POST /v1/expedicao/turnos/:id/publicar',
  'POST /v1/expedicao/turnos/:id/cancelar',
]);

// Comandos agendados permitidos (o agendamento real é mapeado para a chave de contrato
// SCHEDULE scheduler:retencao-expurgo; comando novo => reprova até existir caso/mapa).
const COMANDOS_AGENDADOS_PERMITIDOS = new Set(['expedicao:purge-uploads']);

const sha256 = (buf) => createHash('sha256').update(buf).digest('hex');
const chave = (r) => `${r.metodo} ${r.padrao}`;

function carregarCatalogo() {
  const casos = JSON.parse(readFileSync(join(CATALOGO, 'casos-g2.json'), 'utf8'));
  const fixtures = JSON.parse(readFileSync(join(CATALOGO, 'fixtures-g2.json'), 'utf8'));
  const planejado = JSON.parse(readFileSync(join(CATALOGO, 'rotas-planejadas-g2.json'), 'utf8'));
  const mapaQA = JSON.parse(readFileSync(join(CATALOGO, 'mapa-rotas-g2.json'), 'utf8'));
  const prov = JSON.parse(readFileSync(join(CATALOGO, 'PROVENIENCIA.json'), 'utf8'));
  return { casos, fixtures, planejado, mapaQA, prov };
}

function conferirProveniencia(prov) {
  const erros = [];
  for (const [nome, esperado] of Object.entries(prov.arquivos ?? {})) {
    const p = join(CATALOGO, nome);
    if (!existsSync(p)) { erros.push(`catálogo: arquivo da PROVENIENCIA ausente: ${nome}`); continue; }
    const real = sha256(readFileSync(p));
    if (real !== esperado) erros.push(`catálogo: sha256 divergente de PROVENIENCIA para ${nome}`);
  }
  return erros;
}

// Procura uma rota por evidência literal no arquivo do submódulo. Se groupRegex
// for informado, procura apenas DEPOIS do grupo (ex.: prefix orders / int/v1).
function evidenciaRota(pkg, relArquivo, regex, groupRegex) {
  const abs = join(PACKAGES, pkg, relArquivo);
  if (!existsSync(abs)) return null;
  const src = readFileSync(abs, 'utf8');
  let base = 0;
  if (groupRegex) {
    const i = src.search(groupRegex);
    if (i < 0) return null;
    base = i;
  }
  const m = src.slice(base).match(regex);
  if (!m) return null;
  return {
    arquivo: `${pkg}/${relArquivo}:${src.slice(0, base + m.index).split('\n').length}`,
    linha: src.slice(0, base + m.index).split('\n').length,
  };
}

// Tabela de evidência das rotas de zona do contrato P1 (catálogo QA v1.16). Cada entrada
// aponta o literal no arquivo do submódulo fixado no head.
export const EVIDENCIA_ZONA = {
  'GET /v1/orders': {
    pkg: 'fleetops', arquivo: 'server/src/routes.php',
    regex: /\$router->get\('\/', 'OrderController@query'\);/,
    grupo: /\['prefix' => 'orders', 'middleware' => \[\]\]/,
    nota: 'grupo prefix orders dentro do grupo prefix v1 (fleetops routes.php)',
  },
  'GET /v1/orders/:id': {
    pkg: 'fleetops', arquivo: 'server/src/routes.php',
    regex: /\$router->get\('\{id\}', 'OrderController@find'\);/,
    grupo: /\['prefix' => 'orders', 'middleware' => \[\]\]/,
    nota: 'grupo prefix orders dentro do grupo prefix v1 (fleetops routes.php)',
  },
  'PUT /v1/orders/:id': {
    pkg: 'fleetops', arquivo: 'server/src/routes.php',
    regex: /\$router->put\('\{id\}', 'OrderController@update'\);/,
    grupo: /\['prefix' => 'orders', 'middleware' => \[\]\]/,
    nota: 'grupo prefix orders dentro do grupo prefix v1 (fleetops routes.php)',
  },
  'DELETE /v1/orders/:id': {
    pkg: 'fleetops', arquivo: 'server/src/routes.php',
    regex: /\$router->delete\('\{id\}', 'OrderController@delete'\);/,
    grupo: /\['prefix' => 'orders', 'middleware' => \[\]\]/,
    nota: 'grupo prefix orders dentro do grupo prefix v1 (fleetops routes.php)',
  },
  'GET /int/v1/orders/:id': {
    pkg: 'fleetops', arquivo: 'server/src/routes.php',
    regex: /fleetbaseRoutes\(\s*'orders'/,
    grupo: /internal_prefix/,
    nota: 'grupo int/v1 (fleetops routes.php) + macro fleetbaseRoutes orders (GET /{id} via RESTRegistrar)',
  },
  'GET /v1/organizations': {
    pkg: 'core-api', arquivo: 'src/routes.php',
    regex: /\$router->get\('organizations', 'OrganizationController@listOrganizations'\);/,
    nota: 'prefix v1 + middleware fleetbase.platform-api (core-api src/routes.php)',
  },
  'POST /v1/files': {
    pkg: 'core-api', arquivo: 'src/routes.php',
    regex: /\$router->post\('\/', 'FileController@create'\);/,
    grupo: /\['prefix' => 'files'\]/,
    nota: 'grupo prefix files dentro do prefix v1 (core-api src/routes.php)',
  },
  'GET /v1/files/:id': {
    pkg: 'core-api', arquivo: 'src/routes.php',
    regex: /\$router->get\('\{id\}', 'FileController@find'\);/,
    grupo: /\['prefix' => 'files'\]/,
    nota: 'grupo prefix files dentro do prefix v1 (core-api src/routes.php)',
  },
  'POST /v1/webhook-endpoints': {
    pkg: 'core-api', arquivo: 'src/routes.php',
    regex: /\$router->post\('\/', 'WebhookEndpointController@create'\);/,
    grupo: /\['prefix' => 'webhook-endpoints'\]/,
    nota: 'grupo prefix webhook-endpoints dentro do prefix v1 (core-api src/routes.php)',
  },
  'GET /v1/webhook-endpoints': {
    pkg: 'core-api', arquivo: 'src/routes.php',
    regex: /\$router->get\('\/', 'WebhookEndpointController@query'\);/,
    grupo: /\['prefix' => 'webhook-endpoints'\]/,
    nota: 'grupo prefix webhook-endpoints dentro do prefix v1 (core-api src/routes.php)',
  },
  // 3 chaves requisitoRota existentes no /v1 (já no catálogo v1.16, origem zona):
  // handlers nos submódulos fixados, agora com evidência literal no gate.
  'GET /v1/manifests/:id': {
    pkg: 'fleetops', arquivo: 'server/src/routes.php',
    regex: /\$router->get\('\{id\}', 'ManifestController@show'\);/,
    grupo: /\['prefix' => 'manifests'\]/,
    nota: 'grupo prefix manifests dentro do prefix v1 (fleetops routes.php)',
  },
  'GET /v1/vehicles/:id': {
    pkg: 'fleetops', arquivo: 'server/src/routes.php',
    regex: /\$router->get\('\{id\}', 'VehicleController@find'\);/,
    grupo: /\['prefix' => 'vehicles'\]/,
    nota: 'grupo prefix vehicles dentro do prefix v1 (fleetops routes.php)',
  },
  'GET /v1/issues/:id': {
    pkg: 'fleetops', arquivo: 'server/src/routes.php',
    regex: /\$router->get\('\{id\}', 'IssueController@find'\);/,
    grupo: /\['prefix' => 'issues'\]/,
    nota: 'grupo prefix issues dentro do prefix v1 (fleetops routes.php)',
  },
};

// Rotas G2 implementadas no próprio app (api/routes/expedicao-g2.php) porque
// packages/core-api e packages/fleetops são submódulos upstream fixados por
// commit em api/composer.lock. Chave planejada => evidência literal na rota.
export const EVIDENCIA_APP = {
  'PATCH /v1/orders/:id': {
    arquivo: 'api/routes/expedicao-g2.php',
    regex: /Route::patch\('\/v1\/orders\/\{id\}', \[OrdersG2Controller::class, 'update'\]\);/,
    nota: 'app-level (api/routes/expedicao-g2.php): PATCH alias de /v1/orders/{id}',
  },
  'POST /v1/orders/bulk': {
    arquivo: 'api/routes/expedicao-g2.php',
    regex: /Route::post\('\/v1\/orders\/bulk', \[OrdersG2Controller::class, 'bulk'\]\);/,
    nota: 'app-level (api/routes/expedicao-g2.php): bulk atômico escopado à company',
  },
  'POST /v1/orders/import': {
    arquivo: 'api/routes/expedicao-g2.php',
    regex: /Route::post\('\/v1\/orders\/import', \[OrdersG2Controller::class, 'importOrders'\]\);/,
    nota: 'app-level (api/routes/expedicao-g2.php): import ignora company do corpo',
  },
  'POST /v1/orders/export': {
    arquivo: 'api/routes/expedicao-g2.php',
    regex: /Route::post\('\/v1\/orders\/export', \[OrdersG2Controller::class, 'exportOrders'\]\);/,
    nota: 'app-level (api/routes/expedicao-g2.php): export escopado à company',
  },
  'POST /v1/orders/:id/for-assign': {
    arquivo: 'api/routes/expedicao-g2.php',
    regex: /Route::post\('\/v1\/orders\/\{id\}\/for-assign', \[OrdersG2Controller::class, 'forAssign'\]\);/,
    nota: 'app-level (api/routes/expedicao-g2.php): atribui driver/vehicle da mesma company',
  },
  'POST /v1/orders/:id/clone': {
    arquivo: 'api/routes/expedicao-g2.php',
    regex: /Route::post\('\/v1\/orders\/\{id\}\/clone', \[OrdersG2Controller::class, 'cloneOrder'\]\);/,
    nota: 'app-level (api/routes/expedicao-g2.php): clone de pedido da mesma company',
  },
  'POST /v1/oauth/token': {
    arquivo: 'api/routes/expedicao-g2.php',
    regex: /Route::post\('\/v1\/oauth\/token', \[OAuthG2Controller::class, 'token'\]\);/,
    nota: 'app-level (api/routes/expedicao-g2.php): 404 fail-closed sem token',
  },
  'ALL /api-or-platform/*': {
    arquivo: 'api/routes/expedicao-g2.php',
    regex: /Route::any\('\/api-or-platform\/\{any\?\}', \[PlatformG2Controller::class, 'deny'\]\)/,
    nota: 'app-level (api/routes/expedicao-g2.php): 404 fail-closed em qualquer método/subcaminho',
  },
  'GET /v1/reports/:id': {
    arquivo: 'api/routes/expedicao-g2.php',
    regex: /Route::get\('\/v1\/reports\/\{id\}', \[ReportsG2Controller::class, 'find'\]\);/,
    nota: 'app-level (api/routes/expedicao-g2.php): leitura escopada à company',
  },
  'POST /v1/reports/export': {
    arquivo: 'api/routes/expedicao-g2.php',
    regex: /Route::post\('\/v1\/reports\/export', \[ReportsG2Controller::class, 'export'\]\);/,
    nota: 'app-level (api/routes/expedicao-g2.php): export validado e escopado à company',
  },
  // 3 chaves requisitoRota novas (decisão do dono 27/12: 144/144 exige as 6),
  // agora no catálogo/mapa oficial v1.16 (QA) com origem zona/api_v1_int_v1.
  'GET /v1/proofs/:id': {
    arquivo: 'api/routes/expedicao-g2.php',
    regex: /Route::get\('\/v1\/proofs\/\{id\}', \[RecursosG2Controller::class, 'proof'\]\);/,
    nota: 'app-level (api/routes/expedicao-g2.php): requisitoRota escopada à company',
  },
  'GET /v1/positions/:id': {
    arquivo: 'api/routes/expedicao-g2.php',
    regex: /Route::get\('\/v1\/positions\/\{id\}', \[RecursosG2Controller::class, 'position'\]\);/,
    nota: 'app-level (api/routes/expedicao-g2.php): requisitoRota escopada à company',
  },
  'GET /v1/documents/:id': {
    arquivo: 'api/routes/expedicao-g2.php',
    regex: /Route::get\('\/v1\/documents\/\{id\}', \[RecursosG2Controller::class, 'document'\]\);/,
    nota: 'app-level (api/routes/expedicao-g2.php): requisitoRota escopada à company',
  },
};

// Normaliza parâmetro Laravel {id} para a notação do contrato QA (:id) e o
// curinga de /api-or-platform/{any?} para /api-or-platform/*.
export function normalizarChaveApp(metodo, padrao) {
  if (metodo === 'ALL' && padrao === '/api-or-platform/{any?}') return 'ALL /api-or-platform/*';
  return `${metodo} ${padrao.replace(/\{([^}?]+)\??\}/g, ':$1')}`;
}

function evidenciaRotaApp(root, relArquivo, regex) {
  const abs = join(root, relArquivo);
  if (!existsSync(abs)) return null;
  const src = readFileSync(abs, 'utf8');
  const m = src.match(regex);
  if (!m) return null;
  return {
    arquivo: `${relArquivo}:${src.slice(0, m.index).split('\n').length}`,
    linha: src.slice(0, m.index).split('\n').length,
  };
}

// Extrai declarações de rota de um texto PHP (Route::get/post/... ou $router->get/post/...).
export function extrairRotasPhp(texto) {
  const rotas = [];
  const re = /(?:Route::|\$router->)(get|post|put|patch|delete|options|any)\(\s*'([^']+)'/g;
  let m;
  while ((m = re.exec(texto)) !== null) {
    const metodo = m[1].toUpperCase() === 'ANY' ? 'ALL' : m[1].toUpperCase();
    const padrao = m[2].startsWith('/') ? m[2] : `/${m[2]}`;
    rotas.push({ metodo, padrao });
  }
  return rotas;
}

function rotasDeclaradasNoApp(root) {
  const achadas = [];
  const arquivos = [];
  const provider = join(root, 'api/app/Providers/RouteServiceProvider.php');
  if (existsSync(provider)) arquivos.push(provider);
  const walkPhp = (dir) => {
    if (!existsSync(dir)) return;
    for (const nome of readdirSync(dir)) {
      const p = join(dir, nome);
      const st = statSync(p);
      if (st.isDirectory()) walkPhp(p);
      else if (nome.endsWith('.php')) arquivos.push(p);
    }
  };
  walkPhp(join(root, 'api/app'));
  const rotasDir = join(root, 'api/routes');
  if (existsSync(rotasDir)) walkPhp(rotasDir);
  for (const abs of arquivos) {
    if (abs.endsWith('RouteServiceProvider.php') === false && abs.includes(`${join(root, 'api/app')}`)) continue;
    const texto = readFileSync(abs, 'utf8');
    for (const r of extrairRotasPhp(texto)) achadas.push({ ...r, arquivo: relative(root, abs) });
  }
  return achadas;
}

function montarManifesto(root, packagesDir, catalogo) {
  const erros = [];
  const porChavePlanejada = new Map(catalogo.planejado.rotas.map((r) => [chave(r), r]));
  const rotas = [];
  const naoImplementadas = [];

  // 1) Rotas de zona do contrato P1 verificadas por evidência literal no head
  // (submódulos fixados OU rotas G2 declaradas no app em api/routes/expedicao-g2.php).
  for (const r of catalogo.planejado.rotas.filter((x) => x.origem === 'zona')) {
    const k = chave(r);
    const espec = EVIDENCIA_ZONA[k];
    const especApp = EVIDENCIA_APP[k];
    let ev = null;
    let nota = null;
    if (espec) {
      ev = evidenciaRota(espec.pkg, espec.arquivo, espec.regex, espec.grupo);
      nota = espec.nota;
    } else if (especApp) {
      ev = evidenciaRotaApp(root, especApp.arquivo, especApp.regex);
      nota = especApp.nota;
    }
    if (ev) {
      rotas.push({ ...r, implementada: true, arquivo: ev.arquivo, evidencia: nota });
    } else {
      naoImplementadas.push(k);
    }
  }

  // 2) Socket real: SocketCluster em socket/server.js + socket/lib/app.js.
  const socketEntry = catalogo.planejado.rotas.find((x) => chave(x) === 'WS /socket');
  const socketOk = existsSync(join(root, 'socket/server.js'))
    && existsSync(join(root, 'socket/lib/app.js'))
    && /socketClusterServer\.attach/.test(readFileSync(join(root, 'socket/lib/app.js'), 'utf8'));
  if (socketEntry && socketOk) {
    rotas.push({ ...socketEntry, implementada: true, arquivo: 'socket/server.js, socket/lib/app.js' });
  } else if (socketOk) {
    erros.push('socket real (WS /socket) existe no head mas não está no contrato planejado do QA');
  }

  // 3) Fila: worker queue:work no compose/Dockerfile (fila default do Laravel).
  const jobEntry = catalogo.planejado.rotas.find((x) => chave(x) === 'JOB queue:default');
  const composePath = join(root, 'compose/staging/docker-compose.yml');
  const compose = existsSync(composePath) ? readFileSync(composePath, 'utf8') : '';
  const queueOk = /queue:work/.test(compose) || /queue:work/.test(readFileSync(join(root, 'docker/Dockerfile'), 'utf8'));
  if (jobEntry && queueOk) {
    rotas.push({ ...jobEntry, implementada: true, arquivo: 'compose/staging/docker-compose.yml (queue:work)' });
  } else if (queueOk) {
    erros.push('worker de fila (JOB queue:default) existe no head mas não está no contrato planejado do QA');
  }

  // 4) Scheduler real: run-scheduler.sh (schedule:run) + comandos agendados no Kernel.
  const schedEntry = catalogo.planejado.rotas.find((x) => chave(x) === 'SCHEDULE scheduler:*' || chave(x) === 'SCHEDULE scheduler:retencao-expurgo');
  const schedScript = join(root, 'docker/scripts/run-scheduler.sh');
  const schedOk = existsSync(schedScript) && /schedule:run/.test(readFileSync(schedScript, 'utf8'));
  const kernelPath = join(root, 'api/app/Console/Kernel.php');
  const kernel = existsSync(kernelPath) ? readFileSync(kernelPath, 'utf8') : '';
  const comandos = [...kernel.matchAll(/\$schedule->command\(\s*'([^']+)'/g)].map((m) => m[1]);
  for (const cmd of comandos) {
    if (!COMANDOS_AGENDADOS_PERMITIDOS.has(cmd)) {
      erros.push(`comando agendado novo sem caso adversarial no catálogo G2: ${cmd} (Kernel.php)`);
    }
  }
  if (schedEntry && schedOk && comandos.length > 0) {
    rotas.push({ ...schedEntry, implementada: true, arquivo: 'docker/scripts/run-scheduler.sh, api/app/Console/Kernel.php' });
  } else if (schedOk && comandos.length > 0 && !schedEntry) {
    erros.push('scheduler real existe no head mas não está no contrato planejado do QA');
  }

  // 5) Rotas declaradas pelo próprio app: allowlist G1/Z3 ou presentes no
  // manifesto (pacote ou app com evidência, incluindo as 3 requisitoRota
  // novas já no catálogo/mapa oficial v1.16). Qualquer rota nova fora do
  // catálogo reprova.
  const chavesManifesto = new Set(rotas.flatMap((r) => [chave(r), ...(r.cobre?.length ? r.cobre : [])]));
  for (const r of rotasDeclaradasNoApp(root)) {
    const k = normalizarChaveApp(r.metodo, r.padrao);
    if (ROTAS_APP_G1.has(k) || ROTAS_APP_V017.has(k) || ROTAS_APP_P4209.has(k) || ROTAS_APP_P4208.has(k) || ROTAS_APP_P4204.has(k) || chavesManifesto.has(k)) continue;
    erros.push(`rota nova do app sem caso adversarial no catálogo/mapa G2: ${k} (${r.arquivo})`);
  }

  // 6) Validador oficial do QA: catálogo, fixtures, integridade e rota->caso.
  const mapaReal = {
    versao: catalogo.mapaQA.versao ?? '1.8',
    nota: `Mapa real rota->caso derivado do contrato QA v1.8 filtrado pelas rotas implementadas no head (${rotas.length} entradas; ${chavesManifesto.size} chaves).`,
    rotas: Object.fromEntries(Object.entries(catalogo.mapaQA.rotas).filter(([k]) => chavesManifesto.has(k))),
  };
  const manifesto = {
    versao: '1.0',
    repo: 'spiesdan/nexus-expedicao',
    nota: `MANIFESTO REAL do head (zona+socket+jobs): ${rotas.length} entradas. Rotas de zona do contrato ainda sem evidência literal no head: ${naoImplementadas.join(', ') || 'nenhuma'}. Rotas G1/Z3 fora do catálogo G2 (allowlist): ${[...ROTAS_APP_G1].join(', ')}.`,
    origens: ['zona', 'socket', 'job'],
    rotas,
  };
  return { manifesto, mapaReal, erros, naoImplementadas };
}

async function executar(root, packagesDir, exportDir) {
  const catalogo = carregarCatalogo();
  const val = await import(pathToFileURL(join(CATALOGO, 'validar_suite_g2.mjs')).href);
  const { manifesto, mapaReal, erros, naoImplementadas } = montarManifesto(root, packagesDir, catalogo);
  const problemas = [
    ...erros,
    ...conferirProveniencia(catalogo.prov),
    ...val.validarCasos(catalogo.casos),
    ...val.validarFixtures(catalogo.fixtures),
    ...val.validarMapa(catalogo.casos, manifesto, mapaReal),
  ];
  const unicos = [...new Set(problemas)];
  if (exportDir) {
    mkdirSync(exportDir, { recursive: true });
    writeFileSync(join(exportDir, 'rotas-real.json'), JSON.stringify(manifesto, null, 2) + '\n');
    writeFileSync(join(exportDir, 'mapa-real.json'), JSON.stringify(mapaReal, null, 2) + '\n');
  }
  const chavesCobertura = Object.keys(mapaReal.rotas).length;
  console.log(`G2 rota->caso (zona): ${manifesto.rotas.length} rotas reais, ${chavesCobertura} chaves no mapa real, ${catalogo.casos.length} casos no catálogo ${catalogo.prov.versao ?? 'QA'}.`);
  console.log(`rotas de zona do contrato ainda não implementadas no head: ${naoImplementadas.length} (${naoImplementadas.join(', ') || 'nenhuma'})`);
  if (exportDir) console.log(`manifesto/mapa gravados em ${exportDir}`);
  if (unicos.length) {
    console.error(`\nREPROVADO (${unicos.length}):`);
    for (const e of unicos) console.error(` - ${e}`);
    return 1;
  }
  console.log('\nOK estático G2 rota->caso (zona): toda rota real do manifesto tem caso adversarial negativo mapeado. Isto NÃO é PASS de gate G2.');
  return 0;
}

async function selfTest(root, packagesDir) {
  const catalogo = carregarCatalogo();
  const val = await import(pathToFileURL(join(CATALOGO, 'validar_suite_g2.mjs')).href);
  const { manifesto, mapaReal } = montarManifesto(root, packagesDir, catalogo);
  const falhas = [];
  const base = baseErros();
  if (base.length) falhas.push(`manifesto real do head deveria passar: ${base[0]}`);

  // 0) Toda rota G2 declarada no app com evidência em EVIDENCIA_APP precisa
  // entrar no manifesto real (senão a evidência quebrada passaria despercebida).
  for (const k of Object.keys(EVIDENCIA_APP)) {
    if (!manifesto.rotas.some((r) => chave(r) === k)) {
      falhas.push(`rota G2 do app com evidência ausente no manifesto: ${k}`);
    }
  }

  // 1) Rota nova sem caso => validador reprova (rota SEM caso adversarial).
  const mut = JSON.parse(JSON.stringify(manifesto));
  mut.rotas.push({ metodo: 'POST', padrao: '/v1/rota-nova-sem-teste', origem: 'zona', superficie: 'api_v1_int_v1' });
  const e1 = val.validarMapa(catalogo.casos, mut, mapaReal);
  if (!e1.some((e) => e.includes('rota SEM caso adversarial'))) falhas.push('rota nova sem caso NÃO foi reprovada pelo validador');

  // 2) Rota nova declarada no app (Route::post) é detectada e fora da allowlist G1 =>
  //    deve reprovar no montarManifesto/extrairRotasPhp.
  const rotas = extrairRotasPhp("Route::get('/source', fn () => 1); Route::post('/v1/rota-app-nova', fn () => 2);");
  if (!rotas.some((r) => chave(r) === 'POST /v1/rota-app-nova')) falhas.push('detector de rota nova do app não encontrou POST /v1/rota-app-nova');
  const chavesManifesto = new Set(manifesto.rotas.flatMap((r) => (r.cobre?.length ? r.cobre : [chave(r)])));
  if (ROTAS_APP_G1.has('POST /v1/rota-app-nova') || ROTAS_APP_V017.has('POST /v1/rota-app-nova') || ROTAS_APP_P4209.has('POST /v1/rota-app-nova') || ROTAS_APP_P4208.has('POST /v1/rota-app-nova') || ROTAS_APP_P4204.has('POST /v1/rota-app-nova') || chavesManifesto.has('POST /v1/rota-app-nova')) {
    falhas.push('rota nova do app não reprovaria (está em allowlist/manifesto)');
  }
  // 2b) Allowlist v0.1.7 é estreita: isenta só exchange/tracker exatos; vizinho
  //     (sufixo/prefixo) e rota nova continuam reprovando.
  const vizinhos = [
    'POST /int/v1/expedicao/sso/exchange-extra',
    'GET /v1/expedicao/orders/:id/tracker-extra',
    'GET /int/v1/expedicao/sso/exchange',
  ];
  for (const v of vizinhos) {
    if (ROTAS_APP_V017.has(v)) falhas.push(`allowlist v0.1.7 não é estreita: ${v}`);
  }
  if (!ROTAS_APP_V017.has('POST /int/v1/expedicao/sso/exchange') || !ROTAS_APP_V017.has('GET /v1/expedicao/orders/:id/tracker')) {
    falhas.push('allowlist v0.1.7 não contém exchange/tracker do PR');
  }
  // 2c) Allowlist P4.2-09 é estreita: só as 9 rotas exatas; vizinho/sufixo
  //     (inclusive DELETE ou subcaminho) continua reprovando.
  const vizinhosP4209 = [
    'GET /v1/expedicao/settings/mapa/extra',
    'DELETE /v1/expedicao/settings/:categoria',
    'GET /v1/expedicao/flags-extra',
    'POST /v1/expedicao/relatorios/resumo',
    'GET /v1/expedicao/relatorios/resumo/export',
  ];
  for (const v of vizinhosP4209) {
    if (ROTAS_APP_P4209.has(v)) falhas.push(`allowlist P4.2-09 não é estreita: ${v}`);
  }
  if (ROTAS_APP_P4209.size !== 9 || !ROTAS_APP_P4209.has('GET /v1/expedicao/settings') || !ROTAS_APP_P4209.has('PUT /v1/expedicao/flags/:flag') || !ROTAS_APP_P4209.has('GET /v1/expedicao/relatorios/widgets-home')) {
    falhas.push('allowlist P4.2-09 não contém exatamente as 9 rotas do módulo');
  }
  // 2d) Allowlist P4.2-08 é estreita: só as 8 rotas exatas; vizinho/sufixo continua reprovando.
  const vizinhosP4208 = [
    'GET /v1/expedicao/rastreio/live/extra',
    'POST /v1/expedicao/rastreio/live',
    'GET /v1/expedicao/rastreio/links/:id',
    'PUT /v1/expedicao/rastreio/links/:id',
    'GET /int/v1/expedicao/rastreio/publico/consultar',
    'POST /int/v1/expedicao/rastreio/publico/consultar/extra',
    'DELETE /v1/expedicao/rastreio/pedidos/:pedido/links',
  ];
  for (const v of vizinhosP4208) {
    if (ROTAS_APP_P4208.has(v)) falhas.push(`allowlist P4.2-08 não é estreita: ${v}`);
  }
  if (ROTAS_APP_P4208.size !== 8 || !ROTAS_APP_P4208.has('GET /v1/expedicao/rastreio/live') || !ROTAS_APP_P4208.has('DELETE /v1/expedicao/rastreio/links/:id') || !ROTAS_APP_P4208.has('POST /int/v1/expedicao/rastreio/publico/verificar-pin')) {
    falhas.push('allowlist P4.2-08 não contém exatamente as 8 rotas do módulo');
  }
  // 2e) Allowlist P4.2-04 é estreita: só as 24 rotas exatas; vizinho/sufixo/método trocado continua reprovando.
  const vizinhosP4204 = [
    'GET /v1/expedicao/turnos/extra',
    'DELETE /v1/expedicao/turnos/:id',
    'PUT /v1/expedicao/turnos/:id',
    'GET /v1/expedicao/turnos/intervalos/:id',
    'POST /v1/expedicao/turnos/disponibilidade/:motorista',
    'GET /v1/expedicao/turnos/disponibilidade/:motorista/aprovar',
    'PATCH /v1/expedicao/turnos/ausencias/:id',
    'GET /v1/expedicao/turnos/:id/publicar',
    'GET /v1/expedicao/turnos-extra',
  ];
  for (const v of vizinhosP4204) {
    if (ROTAS_APP_P4204.has(v)) falhas.push(`allowlist P4.2-04 não é estreita: ${v}`);
  }
  if (ROTAS_APP_P4204.size !== 24 || !ROTAS_APP_P4204.has('GET /v1/expedicao/turnos/horas') || !ROTAS_APP_P4204.has('POST /v1/expedicao/turnos/:id/cancelar') || !ROTAS_APP_P4204.has('PUT /v1/expedicao/turnos/disponibilidade/:motorista')) {
    falhas.push('allowlist P4.2-04 não contém exatamente as 24 rotas do módulo');
  }
  // 3) Comando agendado novo fora da allowlist => reprova.
  if (COMANDOS_AGENDADOS_PERMITIDOS.has('expedicao:comando-novo')) falhas.push('comando agendado novo não reprovaria');

  function baseErros() {
    return [...val.validarCasos(catalogo.casos), ...val.validarFixtures(catalogo.fixtures), ...val.validarMapa(catalogo.casos, manifesto, mapaReal)];
  }

  if (falhas.length) {
    console.error('SELF-TEST g2-rota-caso (zona) FALHOU:\n - ' + falhas.join('\n - '));
    return 1;
  }
  console.log('SELF-TEST g2-rota-caso (zona) OK: mutações reprovadas (rota nova sem caso no validador; rota nova do app fora das allowlists G1/v0.1.7/P4.2-09/P4.2-08/P4.2-04; vizinho fora da allowlist estreita; comando agendado novo).');
  return 0;
}

if (flag('--self-test')) {
  const rc = await selfTest(ROOT, PACKAGES);
  process.exit(rc);
}
const rc = await executar(ROOT, PACKAGES, EXPORT_DIR);
process.exit(rc);
