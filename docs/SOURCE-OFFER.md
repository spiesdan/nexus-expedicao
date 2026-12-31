# Oferta de código-fonte (AGPL-3.0 §13)

Quem serve a zona pela rede deve oferecer a **Corresponding Source** desta
versão aos usuários do serviço. A zona cumpre isso com rotas públicas, sem
login, servidas pelo próprio ingress:

| Rota | Conteúdo |
|---|---|
| `/source` e `/licenses` | página HTML “Código-fonte (AGPL)” com versão, commit, licença, copyright, links para licença/aviso/terceiros, upstream, modificações, controlador/DPO e políticas |
| `/source.json` | catálogo de máquina com os mesmos campos (`version`, `commit`, `license`, `source_url`, `corresponding_source`, `controller`, `dpo`, `synthetic_staging`, `legal_mode`, URLs de privacidade/termos) |
| `/source/license` | texto integral de `LICENSE` (AGPL-3.0) |
| `/source/notice` | `NOTICE` (atribuição, copyright, pinos upstream) |
| `/source/third-party` | `THIRD_PARTY_NOTICES.md` (submódulos, pacotes Composer/NPM, imagens, engines) |
| `/legal/privacy` | em staging sintético: texto de exemplo marcado; em modo real: redireciona para `LEGAL_PRIVACY_URL` |
| `/legal/terms` | idem para `LEGAL_TERMS_URL` |

O ingress (`compose/staging/Caddyfile`) publica **somente** essas rotas e
`/licenses`; qualquer outra (`/v1*`, `/int/v1*`, `/health`, `/oauth*`, console)
responde 404. A API base não tem porta pública.

## Variáveis

| Variável | Papel | Default |
|---|---|---|
| `APP_VERSION` | versão exibida (ex.: `v0.1.0` da tag imutável, ou `sha-<commit>`) | `sha-unknown` no compose |
| `EXPEDICAO_CODIGO_FONTE_URL` (C-06/UI) | URL pública do `/source` da instância (ex.: `http://127.0.0.1:8088/source` no staging) | fornecido pelo ambiente de UI/BFF |
| `EXPEDICAO_CODIGO_FONTE_VERSAO`/`_COMMIT`/`_DATA_BUILD` (C-06/UI) | tag/commit/data do `release-map` da build em execução | ver `release-map` do CI e `staging-g1/` |
| `APP_COMMIT` | commit completo da build | `unknown` |
| `APP_SOURCE_URL` | repositório público | `https://github.com/spiesdan/nexus-expedicao` |
| `LEGAL_CONTROLLER_NAME` | controlador da instância | obrigatório em modo real (L1) |
| `LEGAL_DPO_CONTACT` | e-mail ou URL do DPO/canal | obrigatório em modo real (L1) |
| `LEGAL_PRIVACY_URL` / `LEGAL_TERMS_URL` | URLs absolutas `http(s)` das políticas | obrigatórias em modo real (L1) |
| `EXPEDICAO_SYNTHETIC_STAGING` | `true` só no staging sintético; aceita placeholders | `false` |

`APP_VERSION`/`APP_COMMIT` também entram nas OCI labels da imagem
(`org.opencontainers.image.version/revision`), então `/source.json` permite
mapear a instância ao commit/digest exato. O CI publica o mapa
`tag ↔ commit ↔ digest` no branch `release-map` (ex.: `release-map/v0.1.0.json`)
e no artefato do run; a UI deve exibir o link “Código-fonte (AGPL)” apontando
para `/source` com a versão/commit/data do build.

## Geração de `THIRD_PARTY_NOTICES.md`

```bash
python3 scripts/notices.py           # regenera a partir de api/composer.lock + socket/package-lock.json
python3 scripts/notices.py --check   # CI falha se estiver desatualizado
```

O arquivo é copiado para `/fleetbase/licenses/` nas imagens (`docker/Dockerfile`
e `docker/console/Dockerfile`) e `SourceOffer::file()` o procura primeiro lá; em
checkout de repositório (CI e testes) lê a raiz do repo. `scripts/ci/license_gate.py`
confere os componentes obrigatórios e as licenças dos lockfiles (incluindo
`console/package.json` AGPL e `console/pnpm-lock.yaml`); o CI gera também o SBOM
CycloneDX da imagem do console (`sbom-console.cyclonedx.json`) no run/release-map.
O console Ember (P3.0) é imagem interna, sem porta pública no ingress; a oferta
de fonte continua sendo servida pela zona nas rotas `/source*` e `/licenses`.

## L1 fail-closed

`App\Support\LegalIdentity` + `config/expedicao.php`: em modo real, se faltar
qualquer uma das quatro variáveis legais, ou se o valor tiver cara de
placeholder (`exemplo`, `substituir`, `[...]`, URL relativa), o boot falha
(`AppServiceProvider`) e `/health`, `/source*`, `/licenses` e `/legal/*`
respondem **503** com mensagem genérica, sem servir placeholder. Com
`EXPEDICAO_SYNTHETIC_STAGING=true` (apenas no compose de staging) os
placeholders aparecem marcados como “staging sintético” e
`/source.json.synthetic_staging=true`. Em modo real, `/source` exibe o
controlador/DPO reais e `/legal/*` redireciona para as URLs reais.

## Deveres do self-hoster

- Se modificar a zona e servi-la pela rede, ofereça a Corresponding Source
  desta versão modificada (ex.: link “Código-fonte (AGPL)” na UI apontando para
  `/source`, mantendo este repositório/commit público acessível).
- Preserve `LICENSE`, `NOTICE`, avisos de copyright e `MODIFICATIONS.md`;
  marque arquivos alterados com data.
- A licença de código (AGPL-3.0-or-later) é separada das marcas: “Fleetbase”,
  “Fleet-Ops” e “Nexus” não são licenciadas por este repositório.

## Verificação

```bash
BASE=http://127.0.0.1:8088
for p in /source /source.json /source/license /source/notice /source/third-party /licenses /legal/privacy /legal/terms; do
  printf '%-22s %s\n' "$p" "$(curl -s -o /dev/null -w '%{http_code}' "$BASE$p")"
done
curl -fsS "$BASE/source.json" | python3 -m json.tool | head -30
curl -fsS "$BASE/source/third-party" | head -5
```

Testes: `api/tests/Feature/SourceOfferTest.php` e
`api/tests/Feature/LegalFailClosedTest.php`. O link “Código-fonte (AGPL)” na
UI da Expedição é responsabilidade da UI (Frontend) quando ela existir; em P1
a zona não serve UI.
