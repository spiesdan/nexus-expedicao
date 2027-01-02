#!/usr/bin/env node
/* Modificado/adicionado pela Expedição Nexus em 2027-01-02 (ver MODIFICATIONS.md). */
// PR-Z: verificação independente (somente-leitura) de hosts proibidos no dist,
// usada no job `console` no lugar do `grep -RInE` ingênuo: o bundle contém os
// 4 links legais oficiais preservados pelo sanitize (dois deles com host
// www.fleetbase.io), então o grep acusava esses links. Aqui valem as mesmas
// isenções estritas do sanitize — só os 4 OFFICIAL_LEGAL_LINKS dentro do bloco
// legal oficial e o crédito de atribuição são isentos; qualquer outro host
// proibido (flb-assets, api/registry.fleetbase.io, project-osrm.org,
// updates/status, ember_simple_auth-session etc.) reprova.
//
// Uso:
//   node scripts/verify-dist-hosts.mjs <dist>

import process from 'node:process';
import { realpathSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { findForbiddenHosts } from './sanitize-dist-hosts.mjs';

if (process.argv[1] && realpathSync(resolve(process.argv[1])) === realpathSync(fileURLToPath(import.meta.url))) {
    const [dist] = process.argv.slice(2);
    if (!dist) {
        console.error('Usage: node scripts/verify-dist-hosts.mjs <dist>');
        process.exit(2);
    }
    try {
        const remaining = findForbiddenHosts(dist);
        if (remaining.length > 0) {
            console.error(`verify-dist-hosts FALHOU: host proibido remanescente no dist (${remaining.length}):`);
            for (const entry of remaining.slice(0, 20)) {
                console.error(`  - ${entry}`);
            }
            process.exit(1);
        }
        console.log('verify-dist-hosts OK: nenhum host proibido remanescente no dist');
    } catch (error) {
        console.error(`verify-dist-hosts FALHOU: ${error.message}`);
        process.exit(1);
    }
}
