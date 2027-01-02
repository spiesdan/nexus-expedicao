/* Modificado/adicionado pela Expedição Nexus em 2027-01-02 (Cargas F1 leitura — detalhe da carga no console). */
import Route from '@ember/routing/route';

export default class ConsoleCargaRoute extends Route {
    model(params) {
        return params.id;
    }
}
