/**
 * Modificado/adicionado pela Expedição Nexus em 2026-12-30 (P3.0/P3.1, ver MODIFICATIONS.md).
 * Store efêmero/in-memory do ember-simple-auth: nenhum token/sessão vai para
 * localStorage/sessionStorage. A autenticação real do console é o cookie
 * HttpOnly `nexus_session` emitido pelo BFF Nexus (P3.1).
 */
export { default } from 'ember-simple-auth/session-stores/ephemeral';
