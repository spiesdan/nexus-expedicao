/* Modificado/adicionado pela Expedição Nexus em 2026-12-31 (P3.2, ver MODIFICATIONS.md). */
import Base from '@fleetbase/ember-core/services/language';
import { action } from '@ember/object';
import { task } from 'ember-concurrency';

/**
 * P3.2 — o console Nexus opera em PT-BR (tradução completa e marca própria): o seletor
 * de idioma oferece apenas pt-BR e não carrega o catálogo en-US (que contém nomes do
 * fornecedor fora da atribuição legal). Nenhuma alteração visual no componente.
 */
const SUPPORTED = [{ locale: 'pt-BR', language: 'Português (Brasil)', cca2: 'BR' }];

export default class LanguageService extends Base {
    get languages() {
        return SUPPORTED;
    }

    @task *loadAvailableCountries() {
        this.availableLocales = {};
    }

    @action changeLocale(selectedLocale) {
        const normalized = String(selectedLocale ?? '')
            .trim()
            .toLowerCase()
            .replace(/_/g, '-');
        if (normalized !== 'pt-br') {
            return;
        }
        return super.changeLocale('pt-BR');
    }
}
