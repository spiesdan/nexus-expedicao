#!/usr/bin/env node
/* Modificado/adicionado pela Expedição Nexus em 2026-12-31 (P3.2, ver MODIFICATIONS.md). */
// Gate V-02: falha se um literal inglês conhecido do fleetops-engine (ou resíduo
// de tradução errada) sobreviver no bundle de produção do console. O patch
// versionado do pacote 0.8.1 (console/patches/@fleetbase__fleetops-engine@0.8.1.patch)
// traduz os .hbs/.js do engine; este gate impede regressão no dist.
//
// Varre bundles de aplicação (engine-*.js de cada engine, sem engine-vendor-*,
// console-*.js) e o vendor principal (assets/vendor-*.js) onde vive o chrome do
// @fleetbase/ember-ui. B-03 (Design/QA/RQA): o vendor também tem literais
// hardcoded visíveis; não é só catálogo en-us.
//
// Uso: node scripts/check-engine-ptbr.mjs <dist>
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

export const KNOWN_ENGLISH = [
    // Exemplos da lista do TL/Design (literais .hbs do engine e toast do controller)
    'Not on a manifest.',
    'What happened',
    'What went wrong',
    'Edit customer',
    'Drag to reorder stops',
    'Dispatch or update the order to create activity',
    'Try adjusting your filters',
    'Notification settings successfully saved.',
    // Rodada RQA/Design (D-02/D-03): resíduos que existiam no artifact 6ccd2381
    'Dirigindo para a esquerda',
    'Custom field',
    'Pick a day',
    'File Size',
    'Counting…',
    'Actions for',
    'Changes affect sync',
    'of 100',
    'an SMS',
    'Too late',
    'Nenhum driver',
    'driver enviado',
    'driver está obsoleta',
    'Desistência',
    'desistência',
    'Fleetbase_Order_Import_Template',
    'Live Fleet Map',
    // Rodada RQA no head 144bd8e1 (B-01): resíduos que sobraram no engine-*.js
    'Ofereça para',
    '"driver":"drivers"',
    "'driver':'drivers'",
    '"Offer"',
    "'Offer'",
    '"1st","2nd","3rd"',
    "'1st','2nd','3rd'",
    'saves ${',
    ' free ${',
    'Editar driver',
    'Adicione seus drivers',
    '"Processed":"Unprocessed"',
    "'Processed':'Unprocessed'",
    'Event marked processed.',
    'Fuel transactions appear here',
    'Provider trip/order reference',
    'Iniciar upload',
    'todos os drivers disponíveis',
    'aplicativo de driver',
    'Fleet-ops atualiza',
    'Deep link copied',
    'Web link copied. It works for 30 minutes.',
];

/**
 * Padrões de resíduo que não são um literal fixo: plurais/interpolações
 * compilados por template literals e o helper de contagem que concatenava
 * `key` + `s` em inglês. (RQA B-01/B-03.)
 */
export const KNOWN_ENGLISH_PATTERNS = [
    // plural ternário "driver"/"drivers" em qualquer variável minificada
    /["']driver["']\s*:\s*["']drivers["']/,
    // contagem `${n} ${"key"}${n === 1 ? "" : "s"}` (order-changes.js)
    /["']key["']\}\$\{[^}]*\?["']{2}:["']s["']\}/,
    // ordinal em inglês em template: `${n}th` / "1st"/"2nd"/"3rd"
    /`\$\{[^}]*\}th`/,
    // "free driver(s)" / "saves N" em template compilado
    /\bfree\s+\$\{[^}]*\?\s*["']driver["']\s*:\s*["']drivers["']\}/,
    /\bsaves\s+\$\{/,
];

/**
 * B-02 (parecer Design/UX + RQA no head 8f3ac458): famílias de textos visíveis em
 * inglês que viviam no bundle do fleetops-engine. A varredura destes literais é
 * restrita ao bundle do fleetops-engine (outros engines têm strings próprias).
 */
export const KNOWN_FLEETOPS_ENGLISH = [
    // preview de pedido por IA
    '"Cancelled"',
    '"Ready"',
    '"Needs info"',
    // status/diagnóstico de provedor de combustível e telemática
    '"Syncing"',
    '"Needs attention"',
    '"Configured"',
    '"Run Test"',
    '"Testing provider credentials..."',
    '"Sandbox / test account"',
    '"Production"',
    '"Sync job"',
    '"Environment"',
    '"Host"',
    '"Authentication"',
    // abas do drawer do mapa
    '"Routes"',
    '"Places"',
    '"Positions"',
    // eventos de geofence (chaves preservadas; rótulos PT-BR)
    '"Entered"',
    '"Exited"',
    '"Dwelled"',
    // dimensões de veículo, HUD e status
    '"Length"',
    '"Width"',
    '"Height"',
    '"Late"',
    '"None"',
    '"Published"',
    '"Synced"',
    // fallbacks e rótulos visíveis
    '"Book"',
    '"Unattached"',
    '"Requested dates "',
    '" Border Color"',
    '"Latitude, longitude"',
    '"Unnamed resource"',
    '"Someone"',
    '"Resource"',
    '"Maintenance"',
    '"Attached asset"',
    // B-03 / glossário oficial (Design UX 31/12): famílias visíveis em inglês
    '"Dispatched"',
    'Navigator app',
    'Fall Back to Google',
    'Bill to',
    'Bed Length',
    'Body Type',
    'Step-deck',
    'Review unmatched',
    'Avaliação incomparável',
    'Offering it dispatches the order.',
    'No times yet',
    'The first driver to accept gets it.',
    'You choose the driver.',
    'No drivers yet. Add them under Resources, Drivers.',
    'Set the first stop to see who is close.',
    'Create and dispatch',
    'No order matches.',
    'The orders could not be loaded.',
    'No report was provided.',
    'No customer yet',
    'Our own fleet',
    'Provider identity is locked',
    'No drivers match your search',
    'No location from the driver yet',
    'No driver yet',
    'No vehicles yet',
    'The order stays as it was.',
    'No changes yet',
    'Fits best as the next stop',
    'No load limit set for this vehicle',
    'No address was found there',
    'No carrier is connected yet',
    'They drive on the map',
    'Track Order',
    'Company tracking',
];

/**
 * Padrões de B-02/glossário: fraseado `operadora` → transportadora, `Livro(s)` →
 * reserva/Reservar e a sigla mistraduzida `HEC` → Previsão. Restritos ao
 * fleetops-engine.
 */
export const KNOWN_FLEETOPS_PATTERNS = [
    /\boperadoras?\b/,
    /\bLivros?\b/,
    /\bHEC\b/,
    // B-03 / glossário: Navigator/Orchestrator visíveis e o chip "N active"
    /\bNavigator\b/,
    /\bOrchestrator\b/,
    /\b\d+ active\b/,
];

/**
 * B-03: literais visíveis em inglês no bundle do console (shim do ledger e
 * telas do console). Restrito ao console-*.js; outros engines têm seus próprios
 * catálogos e não entram nesta família.
 */
export const KNOWN_CONSOLE_ENGLISH = [
    '"Invoice"',
    '"Invoices"',
    'title:"Invoice"',
    'title:"Invoices"',
    '"Taler Refund"',
    'Create, send, and manage customer invoices.',
    'registerHeaderMenuItem("Ledger"',
    "registerHeaderMenuItem('Ledger'",
];

/**
 * B-03: chrome hardcoded do @fleetbase/ember-ui (assets/vendor-*.js). O vendor
 * é patchado via pnpm (console/patches/@fleetbase__ember-ui@0.5.0.patch); estas
 * famílias garantem que o chrome traduzido não regrida para inglês.
 */
export const KNOWN_VENDOR_ENGLISH = [
    'All records',
    'Advanced · AND/OR',
    'More actions',
    'Click to copy',
    'Jump to a ',
    'Comments did not load',
    'The rest is fine',
    'Find a setting',
    'No comments yet',
    'Write down what your team should know',
    'No setting matches',
    'Open as tab',
    'Open as its own',
    'Open in a new tab',
    'No records found',
    "Couldn't load these records",
    'No records match these filters',
    'Open chat inbox',
    'Loading conversations',
    'Nothing matches',
    'Search Fleetbase',
    'Fleetbase Documentation',
    'Open Fleetbase documentation',
    'Untitled',
    'Needs attention',
    'More tabs',
    'New tab',
    'Previous page',
    'Next page',
    'Clear selection',
    'Clear all',
    'This page could not open here',
    'is a map page',
    'Map pages use the map behind the windows',
    'Snap this window',
    'Drop to fill the screen',
    'Keyboard shortcuts',
    'No shortcuts match',
    'Press ?',
    // Rodada 907f8216 (RQA/QA/Design): resíduos parciais e componentes hardcoded do ember-ui
    'Comments couldn’t load.',
    'Comments couldn\'t load.',
    'This page cannot be embedded here, but you can open it in a new tab.',
    'Default dock for this role',
    'Just for you',
    'Role:',
    'Are you sure you want to delete these',
    'Click to upload image',
    'Select from map',
    'View all notifications',
    'Select All',
    'Select None',
    'Waiting for you',
    'Select one or more teammates',
    'None yet. Write what your team should know.',
    'You are not in this conversation.',
    'Re-verify your email address and click Send to continue.',
    'Configure the report and press the execute button to preview the results.',
    'New Chat',
    'Search Input',
    'Canvas Settings',
    'Organization settings',
    'Click to reveal',
    'Create Chat',
    'Loading contacts',
    'Loading activity...',
    'Select Report',
    'Change Report',
    'Showing saved results.',
    'Showing the last successful run.',
    'No app matches',
    'No results',
    '"Refresh"',
    '"Download"',
    '"Import"',
    '"Attach"',
    '"File Size"',
    '"Adapter Error"',
    '"The backend responded with an error"',
    '"Invalid Error"',
    '"Geolocation not supported."',
    'Failed to load data sources',
    // QA pós-6403c4c9 (vendor): aba Configuration, expressões do editor de coluna calculada,
    // botão posicional Use, Done do metadata-editor e strings default do Leaflet.
    'label:"Configuration"',
    'Calculate Days Between Dates',
    'Safe Division',
    '"Use"',
    'acceptButtonText:"Done"',
    '"Zoom in"',
    '"Zoom out"',
    '"Marker"',
    // Rodada final (RQA/QA/Design): assinatura/coordenadas, query/report builder,
    // service-rate (fleetops-data), descritores de recurso e editor rico.
    '"Lookup"',
    '"Undo"',
    '"Done"',
    'Distance rule',
    'Fallback distance',
    'label:"Owner"',
    'label:"Timezone"',
    'label:"Members"',
    'label:"Inner"',
    'label:"Left"',
    'label:"Right"',
    'label:"Full"',
    'label:"LIKE"',
    'label:"NOT LIKE"',
    'label:"IN"',
    'label:"NOT IN"',
    'label:"IS NULL"',
    'label:"IS NOT NULL"',
    'Align Left',
    'Align Center',
    'Align Right',
    'Insert Horizontal Rule',
    'Insert Youtube Video',
    'Heading 1',
    '"Strikethrough"',
    '"Superscript"',
    '"Underline"',
    '"Italic"',
    // B-08 (decisão CTO 490c028e): URLs do fornecedor fora do bloco legal
    'github.com/fleetbase/fleetbase/issues',
    'github.com/fleetbase/fleetbase/releases',
    'api.github.com',
];

export const KNOWN_VENDOR_PATTERNS = [
    /\bpinned (?:left|right)\b/,
    /\bcolumns · \d+ hidden\b/,
    /\b\d+–\d+ of \d+\b/,
    /\b\d+ results\b/,
    // Rodada 907f8216: chrome/aria/placeholder visíveis fora do catálogo
    /\btext:"Home"/,
    /\bplaceholder:"Search"/,
    /\baria-label:"Search Input"/,
    /\bShowing\s+\d+\b/,
    /\b\d+ of \d+ rows\b/,
    /\bNo (?:records|results|dock|report|metadata|activity|conversations|contacts|options|parameters|queries|relationships|extensions|fields|elements|columns)\b/,
    /\bShowing saved results\b/,
    /\bTry again\b/,
];

/**
 * B-03/B-04 (RQA/QA/Design no head 907f8216): o @fleetbase/ledger-engine também é
 * alcançável pelo menu Faturas/Financeiro. O patch 0.2.0 traduz templates,
 * menus, mensagens e fallbacks JS; estas famílias cobrem o bundle do ledger.
 */
export const KNOWN_LEDGER_ENGLISH = [
    'Open this refund with your GNU Taler wallet.',
    'The report couldn’t load.',
    'Try again',
    'Select the provider Ledger should use for invoice checkout, payment confirmation, refunds, and settlement tracking.',
    'Use the gateway details screen to register webhooks, create test orders, and inspect diagnostics.',
    'Create accounts in the Chart of Accounts to see entries here.',
    'Latest journal entries posted to the ledger',
    'Wallets by Owner Type',
    'Activity in the period',
    'Failed to load invoice. Please try again later.',
    'Failed to load refund. Please try again later.',
    'Refund not found. Please check the link and try again.',
    'This invoice is not yet available. Please contact the sender.',
    'No invoice identifier provided. Please check the link and try again.',
    'No refund identifier provided. Please check the link and try again.',
    'Invoice not found. Please check the link and try again.',
    'Unable to load activity',
    'Unable to load AR aging',
    'Unable to load cash flow',
    'Unable to load invoice status',
    'Unable to load metric',
    'Unable to load revenue trend',
    'Unable to load wallet balances',
    'Online payment is not available for this invoice.',
    'Payment failed. Please try again.',
    'Select a refundable payment.',
    'This invoice has no refundable gateway payments.',
    'Create, send, and manage customer invoices.',
    'Ledger dashboard and financial overview.',
    'Select payment...',
    'Reason for refund',
    'Search wallets...',
    'Manual top-up',
    'No gateway activity has been recorded yet.',
    'No recent journal entries.',
    'No report data available. Select a date and refresh.',
    'No report data available. Select a period and refresh.',
    'Share this refund URI with the customer so they can open it with their GNU Taler wallet and accept the refund.',
    'A new tab',
    '"Balanced"',
    '"Unbalanced"',
    'label:"Configuration"',
    // Rodada final (QA/RQA): modal de reembolso e histórico de reembolsos.
    'Customer Email',
    'Customer Refund Link',
    'Refunds ${',
];

export const KNOWN_LEDGER_PATTERNS = [
    /\bTry again\b/,
    /\bUnable to load\b/,
    /\bFailed to load\b/,
    /\bPlease (?:check the link and )?try again\b/,
    /\bNo (?:account|invoice|wallet|revenue|report|cash|transaction|refund|gateway|trial|receivables|outstanding|webhook)\b/,
    /\bSelect (?:the provider|a report|a refundable|payment)\b/,
    /\bThe report couldn.t load\b/,
    /\bCreate accounts in the Chart of Accounts\b/,
    /\bOpen this refund\b/,
    /\bWallets by Owner Type\b/,
    /\bLatest journal entries\b/,
    /\bActivity in the period\b/,
    /\bRefunds\s+\$\{/,
];

/**
 * Heurística fora das listas fechadas (B-04): extrai nós de texto compilados de
 * templates Glimmer (`[1,"…"]`) e aponta frases em inglês remanescentes mesmo
 * que não estejam catalogadas. Ignora catálogos de tradução e trechos em pt-BR.
 */
const ENGLISH_HINT_WORDS = new Set(
    'the and you your to for of with this that these those from will can cannot could should would please select choose click view all new delete save cancel search filter conditions loading load failed failure unable error empty none not yes no try again open close show hide edit editing create update remove add copy copied download upload uploading import export refresh back next previous details properties settings notification notifications message messages account accounts invoice invoices order orders driver drivers record records report reports field fields value values column columns row rows table tables list lists items file files image images attachment attachments password name title description type date time start end amount amounts payment payments number numbers default custom more less first last only here there where when what which who how why does did was were been being have has had are is it its invited queries models template received source variable variables attribute attributes jobs frozen manage test unnamed connected configured profitable loss net revenue wallet wallets warnings entries balanced unbalanced refundable remaining reference earlier'.split(' ')
);
const ENGLISH_STRONG_SINGLE = new Set(
    'cancel delete save close open search loading loading… refresh download upload import export submit continue apply clear remove edit create update add copy view select confirm yes no none'.split(' ')
);
const LEGAL_LITERAL_EXCEPTION = /GNU Affero General Public License|Commercial License|commercial license|No Warranty|distributed without warranty|View licensing options|View commercial license|View source code|View AGPL license|Powered by|Open Source License|commercial licensing/i;
const PORTUGUESE_DIACRITICS = /[ãõáéíóúâêôàçÃÕÁÉÍÓÚÂÊÔÀÇ]/;
const PORTUGUESE_WORDS = new Set(
    'não você seu sua seus suas para com uma um pelo pela que quando onde está estão foi será serão são mais menos todos todas nenhum nenhuma este esta estes estas isso isto já também sem sobre entre até depois antes criar adicionar salvar cancelar excluir editar buscar selecionar selecione abrir fechar enviar mostrar ocultar carregando erro falha sucesso fatura faturas conta contas cliente pedido pedidos motorista motoristas veículo valor valores relatório arquivo campo campos senha chave chaves copiar baixar importar exportar atualizar configurações conversa mensagens usuário usuários contato contatos histórico anexo anexos modelo modelos camada camadas função função função fórmulas consulta consultas coluna colunas linha linhas ordenação condição condições título títulos descrição descrições ação ações aplicar limpar padrão personalizar personalizado prévia próximos próximo anterior conteúdo primeiro últimos última direção crescente decrescente ordem classificação agrupamento agrupar junções junção licenciamento aberto aberta ativos passivos despesas receita provedor provedores no'.split(' ')
);

export function englishTextNodeCandidates(text, { allowLegal = false } = {}) {
    const found = [];
    const seen = new Set();
    const re = /\[1,"((?:[^"\\]|\\.)*)"\]/g;
    let match;
    while ((match = re.exec(text)) !== null) {
        let value;
        try {
            value = JSON.parse(`"${match[1]}"`);
        } catch {
            value = match[1];
        }
        const phrase = value.replace(/\s+/g, ' ').trim();
        if (!/[A-Za-z]{2,}/.test(phrase)) continue;
        if (/[{}]/.test(phrase)) continue;
        if (/^__.*__$/.test(phrase)) continue;
        if (allowLegal && /open source/i.test(phrase)) continue;
        if (/\bback[- ]end\b/i.test(phrase)) continue;
        if (allowLegal && LEGAL_LITERAL_EXCEPTION.test(phrase)) continue;
        if (PORTUGUESE_DIACRITICS.test(phrase)) continue;
        const words = (phrase.toLowerCase().match(/[a-z]+(?:'[a-z]+)?/g) ?? []);
        if (words.length === 0) continue;
        if (words.some((word) => PORTUGUESE_WORDS.has(word))) continue;
        const englishHits = words.filter((word) => ENGLISH_HINT_WORDS.has(word));
        if (englishHits.length === 0) continue;
        if (words.length === 1 && !ENGLISH_STRONG_SINGLE.has(words[0]) && !ENGLISH_HINT_WORDS.has(words[0])) continue;
        if (seen.has(phrase)) continue;
        seen.add(phrase);
        found.push(phrase);
    }
    return found;
}


const JS_UI_ENGLISH_HINTS = new Set(
    (
        'active inactive suspended asset liability expense ready missing review posted setup diagnostics live company user today earlier alerts billing mentions overview ' +
        'alerts deposits withdraw deposit withdrawal transfer freeze unfreeze cash other credit debit bank card ' +
        'adapter error invalid backend responded geolocation supported not failed load sources signature scan qr code ' +
        'issue refund return provider credentials connections production aging ledger general created saved issued successfully ' +
        'deleted copied funds transferred added frozen unfrozen cancelled canceled pending completed failed warning success info server ' +
        'lookup undo done inner left right full owner timezone distance fallback customer refund email member members ' +
        'align insert horizontal heading unset paragraph blockquote codeblock bold italic underline strikethrough superscript subscript youtube rule ' +
        'the and you your to for of with this that these those from will can cannot could should would please select choose click view all new delete save cancel search filter ' +
        'conditions loading load failed failure unable error empty none not yes try again open close show hide edit editing create update remove add copy copied download uploading import export refresh back next previous details properties settings notification notifications message messages account accounts invoice invoices order orders driver drivers vehicle vehicles record records report reports field fields value values column columns row rows table tables list lists items file files image images attachment attachments password name title description type date time start end amount amounts payment payments number numbers default custom more less first last only here there where when what which who how why does did was were been being have has had are is it its invited queries models template received source variable variables attribute attributes jobs frozen manage test unnamed connected configured profitable loss net revenue wallet wallets warnings entries balanced unbalanced refundable remaining reference earlier deposit withdrawal transfer freeze unfreeze suspended ready missing review posted setup diagnostics overview today alerts billing mentions asset liability expense'
    ).split(' ')
);
const JS_UI_KEYS = [
    'label', 'title', 'name', 'description', 'text', 'message', 'body', 'placeholder', 'helpText', 'acceptButtonText',
    'declineButtonText', 'confirmTitle', 'confirmBody', 'caption', 'expectedResult', 'filterLabel', 'emptyTitle', 'emptyDescription',
    'aria-label', '@tip', 'tip', '@helpText', '@placeholder', '@title', '@label', '@text', '@description',
];
const JS_UI_KEY_RE = new RegExp(
    `(?:^|[,{(;\\s])(["']?)(?:${JS_UI_KEYS.join('|')})\\1\\s*:\\s*(?:"((?:[^"\\\\]|\\\\.)*)"|'((?:[^'\\\\]|\\\\.)*)'|\`((?:[^\`\\\\]|\\\\.)*)\`)`,
    'g'
);
const JS_UI_NOTIFY_RE = /(?:notifications|notify)\.(?:error|warning|success|info|alert|serverError)\(\s*(?:"((?:[^"\\]|\\.)*)"|'((?:[^'\\]|\\.)*)'|`((?:[^`\\]|\\.)*)`)/g;
const JS_UI_CLASS_RE = /\b(fb-|ledger-|flex|inline|grid|block|hidden|relative|absolute|w-|h-|px-|py-|pt-|pb-|mt-|mb-|ml-|mr-|gap-|text-|bg-|border-|rounded|shadow|items-|justify-|space-|overflow|font-|leading-|uppercase|truncate|whitespace|cursor-|transition|opacity|z-|md:|lg:|xl:|hover:|dark:|focus:|group|min-w|max-w|object-|tracking-|select-|pointer-|modal-|btn-)/;

function isEnglishUiPhrase(raw, { allowLegal = false } = {}) {
    let value = raw.replace(/\\n/g, ' ').replace(/\\t/g, ' ').replace(/\s+/g, ' ').trim();
    if (value.length < 2 || value.length > 220) return null;
    if (/[{}]/.test(value)) return null;
    if (allowLegal && /open source/i.test(value)) return null;
    if (allowLegal && LEGAL_LITERAL_EXCEPTION.test(value)) return null;
    if (PORTUGUESE_DIACRITICS.test(value)) return null;
    if (JS_UI_CLASS_RE.test(value)) return null;
    if (/https?:\/\//.test(value) || value.includes('::') || value.includes('{{')) return null;
    if (value.startsWith('.')) return null;
    const words = value.toLowerCase().match(/[a-z]+(?:'[a-z]+)?/g) ?? [];
    if (words.length === 0) return null;
    if (value === value.toUpperCase() && !/[a-z]/.test(value)) return null;
    const JS_UI_TECHNICAL_NAMES = /^(?:Belongs To|Has Many|Times New Roman|Courier New|Open Sans|Arial|Helvetica|Georgia|Inter|Roboto|Bosnia and Herzegovina|Bosnia and Herzegovina convertible mark|West African Economic and Monetary Union|New Zealand Dollar|Democratic Republic of the Congo|New Israeli Shekel ₪|Romania, New Leu|New Taiwan Dollar|New Turkish Lira|Trinidad and Tobago|Trinidad and Tobago Dollar)$/;
    if (JS_UI_TECHNICAL_NAMES.test(value)) return null;
    if (/\bback[- ]end\b/i.test(value)) return null;
    if (words.some((word) => PORTUGUESE_WORDS.has(word))) return null;
    const hits = words.filter((word) => JS_UI_ENGLISH_HINTS.has(word));
    if (hits.length === 0) return null;
    if (words.length === 1) {
        // Só palavras únicas tipicamente visíveis (capitalizadas) e não técnicas;
        // também aceita contagens visíveis como "1 warning".
        const capitalizedSingle = /^[A-Z][a-zA-Z]+$/.test(value);
        const countedSingle = /\d/.test(value) && JS_UI_ENGLISH_HINTS.has(words[0]);
        if (!capitalizedSingle && !countedSingle) return null;
        if (!JS_UI_ENGLISH_HINTS.has(words[0])) return null;
    }
    if (/^[a-z0-9_.:/@\-#]+$/.test(value)) return null;
    return value;
}

/**
 * Heurística B-04 (QA/RQA 32ffc3f5): literais JS de UI fora das listas fechadas,
 * como `label:"Alerts"`, `title:"Adapter Error"`, `acceptButtonText:"Transfer"`,
 * `message:...`, `description:...`, `placeholder:...` e chamadas
 * `notifications.error("...")`. Cobre vendor, ledger e engine.
 */
export function englishJsUiCandidates(text, { allowLegal = false } = {}) {
    const found = [];
    const seen = new Set();
    const push = (raw) => {
        if (typeof raw !== 'string') return;
        const phrase = isEnglishUiPhrase(raw, { allowLegal });
        if (!phrase || seen.has(phrase)) return;
        seen.add(phrase);
        found.push(phrase);
    };
    let match;
    JS_UI_KEY_RE.lastIndex = 0;
    while ((match = JS_UI_KEY_RE.exec(text)) !== null) {
        push(match[2] ?? match[3] ?? match[4] ?? '');
    }
    JS_UI_NOTIFY_RE.lastIndex = 0;
    while ((match = JS_UI_NOTIFY_RE.exec(text)) !== null) {
        push(match[1] ?? match[2] ?? match[3] ?? '');
    }
    return found;
}

/**
 * Atributos posicionais de templates Glimmer compilados: o payload traz
 * `[["@name","@helpText"],["Customer Email","Usado ..."]]` (nomes e valores em
 * arrays paralelos). A heurística de `key:"value"` não vê esse formato; aqui
 * extraímos os valores string de atributos visíveis e deixamos a mesma régua
 * de inglês (`isEnglishUiPhrase`) julgá-los, inclusive com exceção legal escopada.
 */
const COMPILED_ATTRIBUTE_KEYS = new Set([
    '@text', '@name', '@label', '@title', '@placeholder', '@helpText', '@description',
    '@aria-label', '@caption', '@emptyText', '@confirmText', '@declineText', '@acceptButtonText',
]);

function decodeJsStringToken(token) {
    if (!token || token.length < 2) return null;
    const quote = token[0];
    if ((quote !== '"' && quote !== "'" && quote !== '`') || token[token.length - 1] !== quote) return null;
    const inner = token.slice(1, -1);
    if (inner.includes('${')) return null;
    return inner.replace(/\\(["'\\/bfnrt]|u[0-9a-fA-F]{4})/g, (_, esc) => {
        if (esc[0] === 'u') return String.fromCharCode(parseInt(esc.slice(1), 16));
        return { n: '\n', r: '\r', t: '\t', b: '\b', f: '\f', '"': '"', "'": "'", '\\': '\\', '/': '/' }[esc] ?? esc;
    });
}

function readArrayItems(text, start) {
    const items = [];
    let depth = 1;
    let quote = null;
    let itemStart = start;
    for (let i = start; i < text.length && depth > 0; i += 1) {
        const ch = text[i];
        if (quote) {
            if (ch === '\\') i += 1;
            else if (ch === quote) quote = null;
            continue;
        }
        if (ch === '"' || ch === "'" || ch === '`') {
            quote = ch;
            continue;
        }
        if (ch === '[' || ch === '{' || ch === '(') depth += 1;
        else if (ch === ']' || ch === '}' || ch === ')') {
            depth -= 1;
            if (depth === 0) {
                items.push(text.slice(itemStart, i).trim());
                break;
            }
        } else if (ch === ',' && depth === 1) {
            items.push(text.slice(itemStart, i).trim());
            itemStart = i + 1;
        }
    }
    return items;
}

export function compiledAttributeCandidates(text, { allowLegal = false } = {}) {
    const found = [];
    const seen = new Set();
    const re = /\[((?:"@[A-Za-z][A-Za-z0-9-]*"|'@[A-Za-z][A-Za-z0-9-]*')(?:\s*,\s*(?:"@[A-Za-z][A-Za-z0-9-]*"|'@[A-Za-z][A-Za-z0-9-]*'))*)\]\s*,\s*\[/g;
    let match;
    while ((match = re.exec(text)) !== null) {
        const keys = [...match[1].matchAll(/["'](@[A-Za-z][A-Za-z0-9-]*)["']/g)].map((m) => m[1]);
        const values = readArrayItems(text, re.lastIndex);
        keys.forEach((key, index) => {
            if (!COMPILED_ATTRIBUTE_KEYS.has(key)) return;
            const decoded = decodeJsStringToken(values[index]);
            if (!decoded) return;
            const phrase = isEnglishUiPhrase(decoded, { allowLegal });
            if (phrase && !seen.has(phrase)) {
                seen.add(phrase);
                found.push(phrase);
            }
        });
    }
    return found;
}

/** Contraste WCAG 2.x (4,5:1 para texto normal) usado na varredura de tokens do CSS. */
export function contrastRatio(hexA, hexB) {
    const parse = (hex) => {
        const h = hex.trim().replace('#', '');
        if (!/^(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(h)) return null;
        const full = h.length === 3 ? h.split('').map((c) => c + c).join('') : h;
        const [r, g, b] = [0, 2, 4].map((i) => parseInt(full.slice(i, i + 2), 16) / 255);
        const lin = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
        return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
    };
    const la = parse(hexA);
    const lb = parse(hexB);
    if (la === null || lb === null) return null;
    return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

/**
 * Varredura do CSS do console/selo legal no dist:
 *  - o rodapé fixo `#nexus-legal-links` só é aceito com reserva do canvas
 *    (`bottom: var(--nexus-legal-height)`), medida pelo observador em runtime;
 *  - contraste AA: contador do view-switch sem opacidade, botão primário de
 *    popover com `primary-fg` e atribuição do Leaflet com pastilha escura;
 *  - tokens neutros da paleta (claro/escuro) têm que passar 4,5:1 nos pares
 *    texto/fundo, texto suave/fundo e primária/primária-fg.
 * Roda somente quando o dist tem CSS (fixtures sem CSS continuam válidas).
 */
export function scanLegalChromeCss(distDir) {
    const files = walk(distDir).filter((file) => file.endsWith('.css'));
    if (files.length === 0) return [];
    const hits = [];
    const css = files.map((file) => readFileSync(file, 'utf8')).join('\n');
    const compact = css.replace(/\/\*[\s\S]*?\*\//g, '');
    const has = (re) => re.test(compact);
    const fail = (term) => hits.push({ file: 'css', term });

    if (has(/#nexus-legal-links/) && !has(/body:has\(#nexus-legal-links\)\s*\.console-canvas\s*\{[^}]*bottom:\s*var\(--nexus-legal-height/)) {
        fail('CSS selo legal: rodapé sem reserva do canvas (--nexus-legal-height)');
    }
    if (has(/#nexus-legal-links/) && !has(/--nexus-legal-height/)) {
        fail('CSS selo legal: variável --nexus-legal-height ausente');
    }
    if (has(/#nexus-legal-links/) && !has(/\.fb-phone-tabbar\s*\{[^}]*bottom:\s*var\(--nexus-legal-height/)) {
        fail('CSS selo legal: tabbar mobile sem bottom var(--nexus-legal-height)');
    }
    if (!has(/\.fb-view-switch-count\s*\{[^}]*opacity:\s*1(?:\.0+)?\s*;?/)) {
        fail('CSS contraste: .fb-view-switch-count precisa opacity:1 (AA)');
    }
    if (!has(/\.resource-summary\s+\.resource-summary-button\.is-primary\s*\{[^}]*color:\s*var\(--fb-primary-fg\)/)) {
        fail('CSS contraste: botão primário do popover precisa color:var(--fb-primary-fg)');
    }
    if (!has(/body\[data-theme=['"]?dark['"]?\]\s+\.leaflet-control-attribution\s*\{[^}]*background:/)) {
        fail('CSS contraste: atribuição do Leaflet no tema escuro precisa fundo próprio');
    }
    if (!has(/body\[data-theme=['"]?dark['"]?\]\s+\.leaflet-control-attribution\s+a\s*\{[^}]*color:/)) {
        fail('CSS contraste: links da atribuição do Leaflet no tema escuro precisam cor AA');
    }

    // Tokens neutros do fallback (marca.css): pares mínimos AA nos dois temas.
    const readTokens = (re) => {
        const match = compact.match(re);
        const tokens = {};
        if (!match) return tokens;
        for (const decl of match[1].matchAll(/--fb-([a-z0-9-]+)\s*:\s*(#[0-9a-fA-F]{3,6})/g)) {
            tokens[decl[1]] = decl[2];
        }
        return tokens;
    };
    const light = readTokens(/:root\s*,\s*\[data-theme=['"]?light['"]?\]\s*\{([^}]*)\}/);
    const dark = readTokens(/\[data-theme=['"]?dark['"]?\]\s*\{([^}]*)\}/);
    const pairs = [['text', 'surface'], ['muted', 'surface'], ['accent-fg', 'accent'], ['primary-fg', 'primary']];
    for (const [themeName, tokens] of [['claro', light], ['escuro', dark]]) {
        for (const [fg, bg] of pairs) {
            if (!tokens[fg] || !tokens[bg]) continue;
            const ratio = contrastRatio(tokens[fg], tokens[bg]);
            if (ratio !== null && ratio < 4.5) {
                fail(`CSS contraste ${themeName}: --fb-${fg} sobre --fb-${bg} = ${ratio.toFixed(2)}:1 (<4,5)`);
            }
        }
    }

    if (!files.length) return hits;
    // O tema escuro em `<html data-theme=dark>` fixo ativava variantes `dark:` no
    // tema claro; o serviço de tema precisa sincronizar `<html>` junto do `<body>`.
    const vendors = files.length ? walk(distDir).filter((file) => /[\\/]vendor-.*\.js$/.test(file)) : [];
    if (vendors.length > 0) {
        const vendorText = vendors.map((file) => readFileSync(file, 'utf8')).join('\n');
        if (!vendorText.includes('documentElement.dataset.theme')) {
            fail('CSS tema: vendor sem sincronização de documentElement.dataset.theme (dark: vazando no claro)');
        }
    }
    return hits;
}

/**
 * Remove o catálogo de traduções em `e.default=[["ar-ae",…]]` do vendor antes da
 * varredura de chrome hardcoded: o en-us é fallback interno e não é renderizado.
 * Mantém o restante do bundle (componentes/hardcoded) para o gate.
 */
export function stripTranslationCatalogs(text) {
    let match = /=\[\[["']ar-ae["']/.exec(text);
    if (!match) {
        // Alguns bundles (ledger-engine) começam o catálogo por en-us.
        const en = /=\[\[["']en-us["']/.exec(text);
        if (en) match = en;
    }
    if (!match) {
        return text;
    }
    const start = match.index + 1;
    let depth = 0;
    let quote = null;
    for (let i = start; i < text.length; i += 1) {
        const ch = text[i];
        if (quote) {
            if (ch === '\\') {
                i += 1;
            } else if (ch === quote) {
                quote = null;
            }
            continue;
        }
        if (ch === '"' || ch === "'" || ch === '`') {
            quote = ch;
        } else if (ch === '[') {
            depth += 1;
        } else if (ch === ']') {
            depth -= 1;
            if (depth === 0) {
                return text.slice(0, start) + text.slice(i + 1);
            }
        }
    }
    return text;
}

function walk(directory, found = []) {
    for (const entry of readdirSync(directory, { withFileTypes: true })) {
        const full = join(directory, entry.name);
        if (entry.isDirectory()) {
            walk(full, found);
        } else if (entry.isFile()) {
            found.push(full);
        }
    }
    return found;
}

/** Bundles de aplicação do dist que podem conter literais visíveis do engine. */
export function bundleFiles(distDir) {
    const files = [];
    const enginesDir = join(distDir, 'engines-dist');
    if (existsSync(enginesDir)) {
        for (const file of walk(enginesDir)) {
            const base = file.split(/[\\/]/).pop() ?? '';
            if (/^engine-.*\.js$/.test(base) && !base.startsWith('engine-vendor-')) {
                files.push(file);
            }
        }
    }

    const consoleAssets = join(distDir, 'assets', '@fleetbase');
    if (existsSync(consoleAssets)) {
        for (const name of readdirSync(consoleAssets)) {
            if (/^console-.*\.js$/.test(name)) {
                files.push(join(consoleAssets, name));
            }
        }
    }

    const assetsDir = join(distDir, 'assets');
    if (existsSync(assetsDir)) {
        for (const name of readdirSync(assetsDir)) {
            if (/^vendor-.*\.js$/.test(name)) {
                files.push(join(assetsDir, name));
            }
        }
    }

    return files.sort();
}

/**
 * Separa o texto do vendor em segmentos legais (módulos `fleetbase-legal-notice` /
 * `fleetbase-attribution`) e não-legais. A exceção de literal legal do gate vale
 * somente dentro desses módulos — fora deles, o mesmo texto é cobrado normalmente.
 */
export function splitLegalSegments(text) {
    const starts = [];
    const re = /\bdefine\("/g;
    let match;
    while ((match = re.exec(text)) !== null) {
        starts.push(match.index);
    }
    const segments = [];
    let cursor = 0;
    starts.forEach((start, index) => {
        const end = index + 1 < starts.length ? starts[index + 1] : text.length;
        const head = text.slice(start, Math.min(start + 240, end));
        if (!/fleetbase-(?:legal-notice|attribution)/.test(head)) {
            return;
        }
        if (start > cursor) {
            segments.push({ text: text.slice(cursor, start), legal: false });
        }
        segments.push({ text: text.slice(start, end), legal: true });
        cursor = end;
    });
    if (cursor < text.length) {
        segments.push({ text: text.slice(cursor), legal: false });
    }
    return segments.length ? segments : [{ text, legal: false }];
}

/**
 * Procura literais e padrões conhecidos em todos os bundles de aplicação do dist.
 * @returns {{files: string[], hits: Array<{file: string, term: string}>}}
 */
export function scanDist(distDir) {
    const files = bundleFiles(distDir);
    const hits = [];
    for (const file of files) {
        const rel = relative(distDir, file);
        const isFleetopsEngine = rel.includes('@fleetbase/fleetops-engine');
        const isLedgerEngine = rel.includes('@fleetbase/ledger-engine');
        const norm = rel.replace(/\\/g, '/');
        const isConsole = norm.startsWith('assets/@fleetbase/console-') && norm.endsWith('.js');
        const isVendor = norm.startsWith('assets/vendor-') && norm.endsWith('.js');
        const rawText = readFileSync(file, 'utf8');
        const strippedText = isVendor || isLedgerEngine ? stripTranslationCatalogs(rawText) : rawText;
        const segments = isVendor ? splitLegalSegments(strippedText) : [{ text: strippedText, legal: false }];
        // Para o vendor, termos/padrões fechados são cobrados só fora dos módulos legais
        // (o Done do modal jurídico e os textos oficiais permanecem no literal upstream).
        const termText = isVendor ? segments.filter((segment) => !segment.legal).map((segment) => segment.text).join('\n') : strippedText;
        const terms = isVendor
            ? KNOWN_VENDOR_ENGLISH
            : [
                  ...KNOWN_ENGLISH,
                  ...(isFleetopsEngine ? KNOWN_FLEETOPS_ENGLISH : []),
                  ...(isLedgerEngine ? KNOWN_LEDGER_ENGLISH : []),
                  ...(isConsole ? KNOWN_CONSOLE_ENGLISH : []),
              ];
        const patterns = isVendor
            ? KNOWN_VENDOR_PATTERNS
            : [
                  ...KNOWN_ENGLISH_PATTERNS,
                  ...(isFleetopsEngine ? KNOWN_FLEETOPS_PATTERNS : []),
                  ...(isLedgerEngine ? KNOWN_LEDGER_PATTERNS : []),
              ];
        for (const term of terms) {
            if (termText.includes(term)) {
                hits.push({ file: rel, term });
            }
        }
        for (const pattern of patterns) {
            const match = termText.match(pattern);
            if (match) {
                hits.push({ file: rel, term: `padrão ${String(pattern)} → ${match[0]}` });
            }
        }
        // B-08: fora do bloco legal, zero github.com/fleetbase/api.github.com;
        // dentro do bloco legal, exatamente as 2 URLs oficiais de código/licença.
        if (isVendor) {
            const legalText = segments.filter((segment) => segment.legal).map((segment) => segment.text).join('\n');
            const nonLegalText = segments.filter((segment) => !segment.legal).map((segment) => segment.text).join('\n');
            const nonLegalGithub = nonLegalText.match(/github\.com\/fleetbase/g) ?? [];
            if (nonLegalGithub.length > 0) {
                hits.push({ file: rel, term: `github.com/fleetbase fora do bloco legal (${nonLegalGithub.length}×)` });
            }
            if (/api\.github\.com/.test(strippedText)) {
                hits.push({ file: rel, term: 'api.github.com no vendor' });
            }
            if (segments.some((segment) => segment.legal)) {
                const legalUrls = legalText.match(/https?:\/\/github\.com\/fleetbase\/[^\s"'<>)\\]+/g) ?? [];
                const expectedUrls = [
                    'https://github.com/fleetbase/fleetbase',
                    'https://github.com/fleetbase/fleetbase/blob/main/LICENSE.md',
                ];
                const uniqueLegal = [...new Set(legalUrls)];
                const missing = expectedUrls.filter((url) => !uniqueLegal.includes(url));
                const extra = uniqueLegal.filter((url) => !expectedUrls.includes(url));
                if (legalUrls.length !== 2 || uniqueLegal.length !== 2 || missing.length > 0 || extra.length > 0) {
                    hits.push({
                        file: rel,
                        term: `bloco legal deve ter exatamente as 2 URLs github.com/fleetbase oficiais (achei ${uniqueLegal.length}${extra.length ? `; extra: ${extra.join(', ')}` : ''}${missing.length ? `; faltam: ${missing.join(', ')}` : ''})`,
                    });
                }
            }
        }

        // B-04: heurística de nós de texto e literais JS de UI fora das listas
        // fechadas, restrita a vendor/ledger/engine. A exceção de literal legal
        // é escopada por módulo (apenas segmentos legais do vendor).
        if (isVendor || isLedgerEngine || isFleetopsEngine) {
            for (const segment of segments) {
                // O módulo legal/atribuição do vendor mantém o literal upstream em inglês
                // (decisão do CTO); fora dele a régua é implacável.
                if (isVendor && segment.legal) continue;
                const allowLegal = false;
                for (const phrase of englishTextNodeCandidates(segment.text, { allowLegal })) {
                    hits.push({ file: rel, term: `heurística inglês: ${JSON.stringify(phrase)}` });
                }
                for (const phrase of englishJsUiCandidates(segment.text, { allowLegal })) {
                    hits.push({ file: rel, term: `heurística JS UI: ${JSON.stringify(phrase)}` });
                }
                for (const phrase of compiledAttributeCandidates(segment.text, { allowLegal })) {
                    hits.push({ file: rel, term: `heurística atributo compilado: ${JSON.stringify(phrase)}` });
                }
            }
        }
    }
    hits.push(...scanLegalChromeCss(distDir));
    return { files: files.map((file) => relative(distDir, file)), hits };
}

function main() {
    const distDir = process.argv[2];
    if (!distDir) {
        console.error('Uso: node scripts/check-engine-ptbr.mjs <dist>');
        process.exit(1);
    }

    const root = resolve(distDir);
    if (!existsSync(root)) {
        console.error(`[check-engine-ptbr] dist não encontrado: ${root}`);
        process.exit(1);
    }

    const { files, hits } = scanDist(root);
    if (files.length === 0) {
        console.error('[check-engine-ptbr] nenhum bundle engine-*.js/console-*.js/vendor-*.js encontrado no dist');
        process.exit(1);
    }

    if (hits.length > 0) {
        console.error(`[check-engine-ptbr] ${hits.length} literal(is) inglês(es) conhecido(s) no bundle:`);
        for (const hit of hits) {
            console.error(`  ${hit.file}: ${JSON.stringify(hit.term)}`);
        }
        process.exit(1);
    }

    const totalTerms = KNOWN_ENGLISH.length + KNOWN_FLEETOPS_ENGLISH.length + KNOWN_LEDGER_ENGLISH.length + KNOWN_CONSOLE_ENGLISH.length + KNOWN_VENDOR_ENGLISH.length;
    const totalPatterns = KNOWN_ENGLISH_PATTERNS.length + KNOWN_FLEETOPS_PATTERNS.length + KNOWN_LEDGER_PATTERNS.length + KNOWN_VENDOR_PATTERNS.length;
    console.log(
        `OK check-engine-ptbr: ${files.length} bundles sem ${totalTerms} literais e ${totalPatterns} padrões ingleses conhecidos.`
    );
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
    main();
}
