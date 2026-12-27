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

// Tabela de evidência das rotas de zona do contrato P1 (QA v1.8). Cada entrada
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
};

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

  // 1) Rotas de zona do contrato P1 verificadas por evidência literal no head.
  for (const r of catalogo.planejado.rotas.filter((x) => x.origem === 'zona')) {
    const k = chave(r);
    const espec = EVIDENCIA_ZONA[k];
    let ev = null;
    if (espec) ev = evidenciaRota(espec.pkg, espec.arquivo, espec.regex, espec.grupo);
    if (ev) {
      rotas.push({ ...r, implementada: true, arquivo: ev.arquivo, evidencia: espec.nota });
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

  // 5) Rotas declaradas pelo próprio app: allowlist G1/Z3 OU presentes no manifesto.
  const chavesManifesto = new Set(rotas.flatMap((r) => (r.cobre?.length ? r.cobre : [chave(r)])));
  for (const r of rotasDeclaradasNoApp(root)) {
    const k = chave(r);
    if (ROTAS_APP_G1.has(k) || chavesManifesto.has(k)) continue;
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
  console.log(`G2 rota->caso (zona): ${manifesto.rotas.length} rotas reais, ${chavesCobertura} chaves no mapa real, ${catalogo.casos.length} casos no catálogo v1.8.`);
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
  if (ROTAS_APP_G1.has('POST /v1/rota-app-nova') || chavesManifesto.has('POST /v1/rota-app-nova')) {
    falhas.push('rota nova do app não reprovaria (está em allowlist/manifesto)');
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
  console.log('SELF-TEST g2-rota-caso (zona) OK: 2 mutações reprovadas (rota nova sem caso no validador; rota nova do app fora da allowlist G1) + comando agendado novo reprova.');
  return 0;
}

if (flag('--self-test')) {
  const rc = await selfTest(ROOT, PACKAGES);
  process.exit(rc);
}
const rc = await executar(ROOT, PACKAGES, EXPORT_DIR);
process.exit(rc);
