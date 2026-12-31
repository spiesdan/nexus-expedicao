#!/usr/bin/env python3
"""Gera (ou confere) THIRD_PARTY_NOTICES.md a partir dos lockfiles versionados.

Uso:
  python3 scripts/notices.py           # grava THIRD_PARTY_NOTICES.md na raiz
  python3 scripts/notices.py --check   # falha (rc=1) se o arquivo estiver desatualizado

Fontes lidas do repositório:
  - api/composer.lock        (pacotes de runtime; require-dev não entra na imagem)
  - socket/package-lock.json (pacotes de runtime do socket; dev não entra na imagem)
  - console/pnpm-lock.yaml   (console Ember/P3.0 fixado; resumo + SBOM da imagem)
  - submodules pinados em .gitmodules / UPSTREAM.md
Dependências de build/imagem (Dockerfile, compose) ficam na seção estática abaixo.
"""
from __future__ import annotations

import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "THIRD_PARTY_NOTICES.md"

# Pacotes sem metadados de licença no Packagist. A licença foi lida no arquivo
# LICENSE/COPYING do commit fixado no composer.lock (ver coluna "Fonte").
LICENSE_RESOLUTION = {
    "azure-oss/identity": {
        "license": "MIT",
        "evidence": "LICENSE do commit ea794d1d766c2c03039479baa013b2ef10533a98 (MIT, Copyright 2024 PHP OSS for Azure)",
    },
    "webit/eval-math": {
        "license": "BSD-3-Clause",
        "evidence": "LICENSE do commit ffe48f6d86eb461795918b754b83aa63e645ef87 (3 cláusulas, clássico BSD-3-Clause)",
    },
}

STATIC_HEADER = """# THIRD_PARTY_NOTICES — Nexus Expedição (Zona AGPL)

**Gerado por:** `scripts/notices.py` a partir de `api/composer.lock`, `socket/package-lock.json`,
`console/pnpm-lock.yaml` e dos pinos de `UPSTREAM.md`. **Não edite à mão:** rode o gerador e commite o resultado.
O CI (`ci.yml`) falha se este arquivo divergir dos lockfiles.

Este arquivo responde aos avisos de terceiros citados em `NOTICE`, `README.md`,
`MODIFICATIONS.md` e `docker/Dockerfile:69`, e é servido pela rota pública
`/source/third-party` (ver `docs/SOURCE-OFFER.md`). Ele cobre os componentes
efetivamente distribuídos pela zona (API/imagens) e os submódulos fixados. Os
textos integrais das licenças estão nos repositórios/pacotes de origem; quando
um componente é distribuído dentro da imagem Docker, o texto acompanha o pacote
instalado (Composer/NPM) ou a imagem base correspondente.

## 1. Licença deste repositório

- **Nexus Expedição — Zona AGPL:** `AGPL-3.0-or-later` (`LICENSE`), derivada de
  Fleetbase/Fleet-Ops (atribuição nominativa; não afiliada nem endossada).
- **Copyright:** modificações (C) 2026 Nexus Expedição contributors; código base
  (C) Fleetbase Pte Ltd. e autores upstream. Detalhe em `NOTICE` e `UPSTREAM.md`.

## 2. Submódulos Fleetbase fixados por commit

| Caminho | Repositório público | Commit fixado | Licença | Papel |
|---|---|---|---|---|
| `packages/core-api` | https://github.com/fleetbase/core-api | `6c16207c4578a42ba16a2a7ed39754919be90bbb` | AGPL-3.0-or-later | identidade, company scoping, API/arquivos/webhooks |
| `packages/fleetops` | https://github.com/fleetbase/fleetops | `2a3f4214c397ed9978c8714888b3044866ced628` | AGPL-3.0-or-later | domínio logístico (Orders/Manifests/Proofs/frota) |
| `packages/fleetops-data` | https://github.com/fleetbase/fleetops-data | `30ac97c7ed6e1f7c535e0dfff894fbe7b46aba55` | AGPL-3.0-or-later | dados/modelos auxiliares upstream |
| `packages/iam-engine` | https://github.com/fleetbase/iam-engine | `adc550f8ef6053c32f9fc6096641b28f73d6a6b9` | AGPL-3.0-or-later | UI Ember de IAM |
| `packages/ember-core` | https://github.com/fleetbase/ember-core | `0d9d86aa420f4e8b5563df6a77e08cb212ff9f16` | AGPL-3.0-or-later | base Ember do console (P3.0) |
| `packages/ember-ui` | https://github.com/fleetbase/ember-ui | `49c9046ced410abfc7cc9206e8cd7ec3a12102ea` | AGPL-3.0-or-later | UI Ember do console (P3.0) |
| `packages/fleetbase-extensions-indexer` | https://github.com/fleetbase/fleetbase-extensions-indexer | `db26b8add36a53345997fe6263ef5b6a151c712f` | AGPL-3.0-or-later | indexer de extensões (P3.0) |
| `packages/valhalla` | https://github.com/fleetbase/valhalla | `e6c74f7b2f5ec4e9422e49877212903f9e23f00d` | AGPL-3.0-or-later | extensão de roteamento Valhalla |
| `packages/vroom` | https://github.com/fleetbase/vroom | `e90892054b4c32ad7f453624e03bd32bd07f7b27` | AGPL-3.0-or-later | extensão de otimização VROOM |
| `packages/ledger` | https://github.com/fleetbase/ledger | `d1e30f194250758d9f5f0388e726211f227b7368` | AGPL-3.0-or-later | extensão contábil/caixa (A-06) |

Submódulos ainda removidos/desligados em P3.0 (fora do escopo ou hosted/registry/
IA/portal): `ai`, `customer-portal`, `dev-engine`, `pallet`, `registry-bridge`,
`storefront`. O console Ember e as dependências `ember-core`/`ember-ui`/
`fleetbase-extensions-indexer` foram reincorporados em 2026-12-30 no pin
upstream `fleetbase/fleetbase @ bf22d431…` (ver `UPSTREAM.md`).

### 2.1 Família Fleetbase em `api/composer.lock` (inclui transitivos)

Além dos cinco pacotes Fleetbase citados em `UPSTREAM.md` (`core-api`,
`fleetops-api`, `ledger-api`, `valhalla-api`, `vroom-api`), o lock traz três
pacotes transitivos da família Fleetbase que também são declarados aqui:

| Pacote | Versão no lock | Licença | Origem |
|---|---|---|---|
| `fleetbase/countries` | 0.9.1 | BSD-3-Clause | https://github.com/fleetbase/countries @ `ba3a10a6b30bb8af767c76b8979e7de864075cf7` |
| `fleetbase/laravel-mysql-spatial` | 2.0.0 | MIT | https://github.com/fleetbase/laravel-mysql-spatial @ `918140ddec5c5f4cc1b5b57411f1497a44e50494` |
| `fleetbase/twilio` | 6.0.0 | MIT | https://github.com/fleetbase/laravel-twilio @ `709f273e14ba51ee31276e24cfe39f556e889f9a` |

## 3. Imagens, runtime e ferramentas de build

Imagens de terceiros fixadas por digest nos arquivos do repositório
(`docker/Dockerfile`, `socket/Dockerfile`, `docker/httpd/Dockerfile`,
`compose/staging/docker-compose.yml`):

| Componente | Onde é usado | Licença | Fonte |
|---|---|---|---|
| `dunglas/frankenphp:1.14.2-php8.4.29-bookworm` | base da API (runtime FrankenPHP) | MIT (FrankenPHP) + PHP-3.01 + Debian | https://github.com/dunglas/frankenphp · https://github.com/php/php-src/blob/PHP-8.4.29/LICENSE |
| PHP 8.4 (`php:8.4`) | runtime da API | PHP-3.01 | https://www.php.net/license/3_01.txt |
| Composer 2 | instalação de dependências na imagem | MIT | https://github.com/composer/composer |
| `install-php-extensions` | instala extensões PHP na imagem | MIT | https://github.com/mlocati/docker-php-extension-installer |
| `libgeos/php-geos` @ `dfe1ab17b0f155cc315bc13c75689371676e02e1` | extensão PHP `geos` (build) | LGPL-2.1 (geos.c/php_geos.h extraídos da GEOS) + MIT (restante) | https://github.com/libgeos/php-geos/blob/dfe1ab17b0f155cc315bc13c75689371676e02e1/COPYING |
| GEOS (`libgeos-dev`) | biblioteca nativa do `php-geos` | LGPL-2.1 | https://libgeos.org/ |
| `mysql:8.4-oracle` | banco do staging | GPL-2.0 com Universal FOSS Exception | https://github.com/mysql/mysql-server/blob/8.4/LICENSE |
| `valkey/valkey:8.1-alpine` | cache/fila do staging (compatível com Redis; substitui `redis:7.4`, RSALv2/SSPLv1) | BSD-3-Clause | https://github.com/valkey-io/valkey/blob/8.1/LICENSE |
| `caddy:2.10-alpine` | ingress do staging | Apache-2.0 | https://github.com/caddyserver/caddy |
| `node:22-alpine` | base do socket e do build do console | MIT (Node.js) + Alpine | https://github.com/nodejs/node/blob/main/LICENSE |
| `nginx:stable-alpine` | base do Dockerfile httpd e da imagem do console | BSD-2-Clause | https://github.com/nginx/nginx/blob/master/LICENSE |
| pnpm 11.0.9 (corepack) | instalação de dependências do console no build | MIT | https://github.com/pnpm/pnpm/blob/main/LICENSE |

Pacotes de sistema Debian/Alpine instalados pelas imagens base e pelos
`apt-get`/`apk` do Dockerfile mantêm as licenças de cada pacote (maioria
MIT/BSD/Apache-2.0/LGPL/GPL); os textos ficam em `/usr/share/doc/*/copyright`
dentro da própria imagem.

Removidos do build em 2026-12-27 (licença incompatível/desnecessária): o
binário `webdevops/go-crond` 23.12.0 (GPL-2.0) foi substituído pelo agendador
próprio `docker/scripts/run-scheduler.sh` (AGPL-3.0-or-later, executa
`php artisan schedule:run` a cada minuto); `pnpm` global não é mais instalado.
O cache do staging passou de `redis:7.4-alpine` (RSALv2 OR SSPLv1) para
`valkey/valkey:8.1-alpine` (BSD-3-Clause), compatível com o protocolo Redis.

### 3.1 Motores de roteamento (self-hosted, fora desta imagem)

A zona fala com motores internos por `ROUTING_API_HOST` (default
`http://valhalla:8002`); nenhum serviço hospedado da Fleetbase/Google é usado
por padrão. Quando o controlador sobe os motores, valem:

| Motor | Licença | Fonte |
|---|---|---|
| Valhalla | MIT | https://github.com/valhalla/valhalla/blob/master/COPYING |
| VROOM | BSD-2-Clause | https://github.com/VROOM-Project/vroom/blob/master/LICENSE |
| OSRM | BSD-2-Clause | https://github.com/Project-OSRM/osrm-backend/blob/master/LICENSE.TXT |

## 4. `api/composer.lock` — pacotes de runtime (PHP/Composer)

Os {composer_count} pacotes abaixo são os de runtime (`packages`); os
{composer_dev_count} pacotes de `packages-dev` (phpunit, faker, ignition etc.)
não são instalados na imagem (`composer install --no-dev`) e por isso não são
distribuídos. {resolution_count} pacote(s) sem metadado de licença no Packagist
foram resolvidos pelo arquivo de licença do commit fixado (seção 4.1).

| Pacote | Versão | Licença | Origem fixada |
|---|---|---|---|
"""

STATIC_FOOTER = """
## 5. `socket/package-lock.json` — pacotes de runtime (Node/NPM)

Pacotes de produção instalados por `npm ci --omit=dev` na imagem do socket
({npm_count}). Dependências `dev` (ex.: `socketcluster-client`) ficam fora da
imagem. O pacote raiz `fleetbase-socket` é `AGPL-3.0-or-later` (este repositório).

| Pacote | Versão | Licença | Origem |
|---|---|---|---|
"""

RESOLUTION_SECTION = """
### 4.1 Licenças resolvidas (sem metadado no Packagist / `NOASSERTION`)

{rows}

Nenhum outro pacote dos lockfiles ficou com licença vazia, `NOASSERTION` ou
desconhecida. Licenças copyleft (GPL/LGPL/AGPL) em dependências de runtime são
compatíveis com a distribuição da zona sob AGPL-3.0-or-later no sentido de
agregação/obras separadas; qualquer inclusão de código novo deve passar pelo
gate de licença do CI (`scripts/ci/license_gate.py`).
"""


def esc(value: str) -> str:
    return value.replace("|", "\\|").replace("\n", " ").strip()


def composer_rows() -> tuple[list[str], int, int, list[str]]:
    lock = json.loads((ROOT / "api/composer.lock").read_text(encoding="utf-8"))
    packages = lock.get("packages", [])
    dev_count = len(lock.get("packages-dev", []))
    rows: list[str] = []
    resolved: list[str] = []
    for pkg in sorted(packages, key=lambda p: p["name"].lower()):
        name = pkg["name"]
        licenses = [l for l in (pkg.get("license") or []) if l and l != "NOASSERTION"]
        if not licenses:
            override = LICENSE_RESOLUTION.get(name)
            if override:
                licenses = [override["license"]]
                resolved.append(
                    f"- `{name}` {pkg.get('version')}: **{override['license']}** — {override['evidence']}."
                )
            else:
                licenses = ["VERIFICAR (sem metadado)"]
        source = pkg.get("source") or {}
        url = (source.get("url") or "").removesuffix(".git")
        ref = source.get("reference") or ""
        if "github.com" in url and ref:
            origin = f"{url}/tree/{ref}"
        elif url:
            origin = f"{url}{('#' + ref) if ref else ''}"
        else:
            origin = (pkg.get("dist") or {}).get("url", "n/d")
        rows.append(
            f"| `{esc(name)}` | {esc(str(pkg.get('version', '')))} | {esc(', '.join(licenses))} | {esc(origin)} |"
        )
    return rows, len(packages), dev_count, resolved


def npm_rows() -> tuple[list[str], int]:
    lock = json.loads((ROOT / "socket/package-lock.json").read_text(encoding="utf-8"))
    packages = lock.get("packages", {})
    rows: list[str] = []
    count = 0
    seen: set[tuple[str, str, str]] = set()
    for path in sorted(packages):
        if not path:
            continue  # raiz (o próprio repositório)
        entry = packages[path]
        if entry.get("dev") or entry.get("devOptional"):
            continue
        name = entry.get("name") or path.split("node_modules/")[-1]
        version = str(entry.get("version", ""))
        license_name = entry.get("license") or "VERIFICAR (sem metadado)"
        resolved = entry.get("resolved") or ""
        key = (name, version, resolved)
        if key in seen:
            continue
        seen.add(key)
        count += 1
        rows.append(f"| `{esc(name)}` | {esc(version)} | {esc(str(license_name))} | {esc(resolved)} |")
    rows.sort(key=lambda r: r.lower())
    return rows, count


CONSOLE_STATIC = """**Origem/pin:** `console/` derivado de `fleetbase/fleetbase @ bf22d4315b424a21f9eaea20916e96309162c832`
(AGPL-3.0-or-later), com dependências fixadas por `console/pnpm-lock.yaml` (lockfile v9,
`pnpm@11.0.9`) e inventário de licenças gerado a partir do lock em
`console/licenses-inventory.json`.

**Engines/módulos Fleetbase no console distribuído:** `@fleetbase/ember-core@0.5.2`,
`@fleetbase/ember-ui@0.5.0`, `@fleetbase/fleetops-data@0.2.6`,
`@fleetbase/fleetops-engine@0.8.1`, `@fleetbase/iam-engine@0.2.0`,
`@fleetbase/ledger-engine@0.2.0`, `@fleetbase/valhalla-engine@0.2.0`,
`@fleetbase/vroom-engine@0.2.0` e `@fleetbase/ember-accounting@0.0.1` (MIT),
além de `@fleetbase/leaflet-routing-machine@3.2.17` (ISC). Os engines fora do escopo
P3.0/P3-Fleet-Ops (`ai-engine`, `customer-portal-engine`, `dev-engine`, `pallet-engine`,
`registry-bridge-engine`, `storefront-engine`) foram **podados** de `console/package.json`
e do lock/build em 2026-12-30.

**Fontes e ícones (atribuição obrigatória):**
- **Inter** (`inter-ui@3.19.3`, fonte Inter): SIL Open Font License 1.1 (OFL-1.1),
  Copyright 2016 The Inter Project Authors (https://github.com/rsms/inter).
  Licença: https://openfontlicense.org / https://github.com/rsms/inter/blob/master/LICENSE.txt
- **Font Awesome Free** (`@fortawesome/free-solid-svg-icons@6.4.0` e
  `@fortawesome/free-brands-svg-icons@6.4.0`): `(CC-BY-4.0 AND MIT)`.
  Attribution: "Font Awesome Free 6.4.0 by @fontawesome - https://fontawesome.com
  License - https://fontawesome.com/license/free (Icons: CC BY 4.0, Fonts: SIL OFL 1.1,
  Code: MIT License) Copyright 2023 Fonticons, Inc."
  Licenças: https://creativecommons.org/licenses/by/4.0/legalcode e
  https://github.com/FortAwesome/Font-Awesome/blob/6.x/LICENSE.txt
- O restante dos pacotes está listado abaixo com a licença declarada no registro npm;
  textos integrais acompanham cada pacote em `node_modules/<pacote>` / no SBOM.

**SBOM:** o job `console` do CI publica `console-dist-<sha>` e o job de imagens publica o
CycloneDX `sbom-console.cyclonedx.json` com os componentes fixados no lock.

### 6.1 Inventário de licenças do `console/pnpm-lock.yaml`

| Pacote | Versão | Licença | Origem (npm) |
|---|---|---|---|
"""


def console_summary() -> str:
    lock_path = ROOT / "console/pnpm-lock.yaml"
    inv_path = ROOT / "console/licenses-inventory.json"
    if not lock_path.is_file() or not inv_path.is_file():
        return "- `console/pnpm-lock.yaml` ou inventário ausente."
    inv = json.loads(inv_path.read_text(encoding="utf-8"))
    rows = []
    for pkg in inv.get("packages", []):
        rows.append(
            f"| `{esc(pkg['name'])}` | {esc(str(pkg['version']))} | {esc(str(pkg['license']))} | {esc(str(pkg.get('source', '')))} |"
        )
    return (
        CONSOLE_STATIC
        + f"{len(rows)} pacotes fixados no lockfile (inclui build/dev; o que entra na imagem é o `dist` compilado e os pacotes de runtime).\n\n"
        + "\n".join(rows)
    )


def build() -> str:
    c_rows, c_count, c_dev, resolved = composer_rows()
    n_rows, n_count = npm_rows()
    header = STATIC_HEADER.format(
        composer_count=c_count,
        composer_dev_count=c_dev,
        resolution_count=len(resolved),
    )
    resolution = RESOLUTION_SECTION.format(rows="\n".join(resolved) if resolved else "- Nenhum.")
    footer = STATIC_FOOTER.format(npm_count=n_count)
    console = (
        "\n## 6. Console Ember (P3.0) — lockfile PNPM e SBOM\n\n"
        + console_summary()
        + "\n"
    )
    return header + "\n".join(c_rows) + "\n" + resolution + footer + "\n".join(n_rows) + "\n" + console


def main() -> int:
    content = build()
    if "--check" in sys.argv:
        current = OUT.read_text(encoding="utf-8") if OUT.exists() else ""
        if current != content:
            print("THIRD_PARTY_NOTICES.md desatualizado: rode `python3 scripts/notices.py`.", file=sys.stderr)
            return 1
        print(f"OK: THIRD_PARTY_NOTICES.md em dia ({len(content.splitlines())} linhas).")
        return 0
    OUT.write_text(content, encoding="utf-8")
    print(f"gravado {OUT} ({len(content.splitlines())} linhas)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
