import Component from '@glimmer/component';
import { htmlSafe } from '@ember/template';
import { iconPath, iconPx, resolveIconName } from './icon-map';

/*
 * P3.2 — componente canônico de ícone (Phosphor local). Decorativo por padrão:
 * `aria-hidden="true"`; o rótulo acessível fica no botão/controle que o contém.
 */
export default class NexusIconComponent extends Component {
    get iconName() {
        return resolveIconName(this.args.icon);
    }

    get svg() {
        return htmlSafe(
            `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256" fill="currentColor" focusable="false" aria-hidden="true">${iconPath(this.iconName)}</svg>`
        );
    }

    get iconStyle() {
        return htmlSafe(`--nexus-icon-size:${iconPx(this.args.size)}px`);
    }
}
