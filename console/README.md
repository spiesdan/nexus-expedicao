<!-- Modificado/adicionado pela Expedição Nexus em 2026-12-30 (ver MODIFICATIONS.md). -->
# Console Ember da Expedição (zona AGPL)

Derivado do console Fleetbase/Fleetbase-Ops upstream fixado em `UPSTREAM.md`
(`fleetbase/fleetbase @ bf22d4315b424a21f9eaea20916e96309162c832`, AGPL-3.0-or-later).
Este console vive somente na zona AGPL `spiesdan/nexus-expedicao`; não há código
AGPL no repositório MIT do Nexus. Modificações P3.0 (build/imagem própria,
rotas de signup/onboard/join/social desligadas, defaults hospedados/registry
removidos, marca visível trocada por Expedição/placeholder) estão datadas em
`MODIFICATIONS.md` na raiz.

A imagem é construída exclusivamente pelo CI da zona, multi-arch, pinada por
digest; em staging o serviço é interno (sem porta pública) e só será exposto
através do BFF/SSO Nexus em P3.1.
