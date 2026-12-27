# Política de Segurança — Nexus Expedição (Zona AGPL)

Este repositório (`spiesdan/nexus-expedicao`) é a zona AGPL da Expedição do
Nexus, derivada de Fleetbase/Fleet-Ops (atribuição nominativa; **não afiliada
nem endossada** pela Fleetbase). A política abaixo é da zona Nexus Expedição;
o canal de segurança de terceiros do upstream **não** se aplica a esta zona.

## Como relatar uma vulnerabilidade

- **Instância em operação (self-host ou controlador):** o canal responsável é
  o **controlador** da instância, publicado em `/source.json` (campo `dpo`) e
  na política de privacidade/termos do controlador (`/legal/privacy`,
  `/legal/terms`). Instâncias reais só sobem com `LEGAL_CONTROLLER_NAME`,
  `LEGAL_DPO_CONTACT`, `LEGAL_PRIVACY_URL` e `LEGAL_TERMS_URL` reais (L1
  fail-closed); em staging sintético os valores são placeholders e não há dado
  real para proteger.
- **Código deste repositório:** use o relato privado de vulnerabilidade do
  GitHub no próprio repositório (`Security` → `Report a vulnerability`). Não
  abra issue pública com detalhes exploráveis.

Não envie segredos, dados pessoais reais ou dados de clientes no relato; use
descrição, passos de reprodução e, se necessário, dados sintéticos.

## Escopo

- Zona AGPL: `api/`, `socket/`, `docker/Dockerfile`, `compose/staging/`,
  `.github/workflows/ci.yml`, scripts de build e documentação em `docs/`.
- Superfícies sensíveis: oferta de fonte/legal (`/source*`, `/legal/*`),
  ingress de staging, gate fail-closed de publicação/despacho/transição
  (`docs/GATE-C08.md`), uploads em disco privado (C-04), CORS restrito ao BFF,
  egress allowlist e defaults externos desligados.
- Fora do escopo: código dos submódulos Fleetbase quando o problema for do
  upstream (reporte também ao projeto de origem, mantendo a atribuição);
  instâncias de terceiros; engenharia social, DoS volumetrico, spam,
  scanners automatizados sem coordenação prévia e ataques que dependam de
  acesso físico ou MITM no dispositivo da vítima.

## O que pedimos

- Não acesse, altere nem baixe dados de outra pessoa/organização; pare assim
  que confirmar o acesso e reporte.
- Não rode testes contra instâncias de terceiros sem autorização do
  controlador da instância.
- Dê tempo hábil para correção antes de divulgar o problema.
- Informe versão/commit (campo `commit` de `/source.json`), ambiente
  (staging sintético ou real) e passos de reprodução.

## O que oferecemos

- Avaliação em melhor esforço, sem SLA contratual (o software é fornecido
  “NO ESTADO EM QUE SE ENCONTRA”, na forma da AGPL-3.0).
- Comunicação direta com quem reportou durante a análise e a correção.
- Crédito como descobridor, se desejado, ao publicar o agraciamento.

## Versões e atualizações

Correções são publicadas no repositório e em imagens por digest geradas pelo
CI (`.github/workflows/ci.yml`). Self-hosters devem acompanhar o commit/tag de
release e o digest correspondente; não há promessa de atualização automática
nem de disponibilidade. Documentação: `docs/SECURITY-DEFAULTS.md`,
`docs/SELF-HOST.md` e `docs/EGRESS-ALLOWLIST.md`.
