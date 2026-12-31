import Model, { attr } from '@ember-data/model';

export default class BrandModel extends Model {
    /** @ids */
    @attr('string') uuid;
    @attr('string') logo_uuid;
    @attr('string') icon_uuid;

    /** @attributes — contrato P3.1 (marca) + colunas legadas mantidas para compatibilidade. */
    @attr('string') default_theme;
    @attr('string') nome;
    @attr('string') display_name;
    @attr('string') logo_claro;
    @attr('string') logo_escuro;
    @attr('string') favicon;
    @attr('string') logo_url;
    @attr('string') icon_url;
}
