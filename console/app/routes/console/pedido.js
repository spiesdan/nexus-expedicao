/* Modificado/adicionado pela Expedição Nexus em 2027-01-02 (P4.3 Fase 1 — Pedidos comercial no console). */
import Route from '@ember/routing/route';

export default class ConsolePedidoRoute extends Route {
    model(params) {
        return params.id;
    }
}
