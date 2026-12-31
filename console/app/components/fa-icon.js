// P3.2 — shim de compatibilidade: templates legados usam <FaIcon>; o render usa
// o componente canônico `Nexus::Icon` (SVGs Phosphor locais, ver nexus/icon-map.js).
// Subclasse explícita: o Ember exige para associar o template co-localizado
// (app/components/fa-icon.hbs) a um componente que era reexport.
import NexusIcon from './nexus/icon';

export default class FaIconComponent extends NexusIcon {}
