#!/usr/bin/env python3
"""Gate de licença/AGPL do repo nexus-expedicao (F-Z2 / C-12).

Uso:
  python3 scripts/ci/license_gate.py             # valida o repositório atual
  python3 scripts/ci/license_gate.py --self-test # prova que mutações proibidas reprovam

Valida:
  - LICENSE AGPLv3 íntegro (sha256 fixo) e arquivos de atribuição presentes;
  - SECURITY.md sem canal herdado da Fleetbase;
  - api/composer.json AGPL-3.0-or-later e lockfiles só com licenças conhecidas
    (sem NOASSERTION/UNLICENSED/proprietárias; vazias só na lista resolvida);
  - THIRD_PARTY_NOTICES.md com os componentes obrigatórios citados;
  - atribuição legal AGPL/upstream literal no patch do fleetops-engine
    (3 pontos: public-inspection.hbs ×2 e tracking-page.hbs ×1) e proibição
    de reescrever a origem como "Expedição Pte"/"Expedição/Expedição".
"""
from __future__ import annotations

import hashlib
import json
import re
import shutil
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent.parent

LICENSE_SHA256 = "0d96a4ff68ad6d4b6f1f30f713b18d5184912ba8dd389f86aa7710db079abcb0"

REQUIRED_FILES = [
    "LICENSE",
    "NOTICE",
    "UPSTREAM.md",
    "MODIFICATIONS.md",
    "THIRD_PARTY_NOTICES.md",
    "SECURITY.md",
    "README.md",
    "api/composer.json",
    "api/composer.lock",
    "socket/package-lock.json",
    "console/package.json",
    "console/pnpm-lock.yaml",
    "console/licenses-inventory.json",
    "console/patches/@fleetbase__fleetops-engine@0.8.1.patch",
    "console/app/index.html",
    "console/app/components/layout/auth-shell.hbs",
]

ENGINE_PATCH = "console/patches/@fleetbase__fleetops-engine@0.8.1.patch"
APPROVED_ATTRIBUTION = (
    "Derivado de Fleetbase/Fleet-Ops (copyright Fleetbase Pte Ltd. e autores), "
    "sob AGPL-3.0-or-later; não afiliado nem endossado pela Fleetbase."
)
FORBIDDEN_ATTRIBUTION = ("Expedição Pte", "Expedição/Expedição", "Expedição's dual AGPL")
ATTRIBUTION_FILES = ("console/app/index.html", "console/app/components/layout/auth-shell.hbs")

ALLOWED_LICENSES = {
    "MIT", "MIT-0", "Apache-2.0", "BSD-2-Clause", "BSD-3-Clause", "BSD-4-Clause",
    "ISC", "0BSD", "Zlib", "PHP-3.01", "CC0-1.0", "Unlicense", "WTFPL",
    "LGPL-2.1", "LGPL-2.1-only", "LGPL-2.1-or-later", "LGPL-2.1+",
    "LGPL-3.0", "LGPL-3.0-only", "LGPL-3.0-or-later",
    "GPL-2.0-or-later", "GPL-3.0-or-later",
    "AGPL-3.0-or-later",
    "MPL-2.0", "BlueOak-1.0.0", "Artistic-2.0", "PSR-4",
    "OFL-1.1", "CC-BY-4.0", "CC-BY-3.0", "PSF-2.0", "Python-2.0",
    "Unicode-DFS-2016", "Public Domain", "BSD",
}

# Pacotes sem metadado/arquivo de licença no npm (legado). Ficam registrados
# explicitamente no inventário/notices para revisão; não são redistribuídos
# como código-fonte próprio. Qualquer outro `NOASSERTION` reprova o gate.
REVIEWED_NO_LICENSE_PACKAGES = {"remote-promises@1.0.0"}

# Pacotes sem metadado de licença no Packagist; a licença foi resolvida pelo
# LICENSE do commit fixado (mesma lista de scripts/notices.py LICENSE_RESOLUTION).
EMPTY_LICENSE_RESOLVED = {"azure-oss/identity", "webit/eval-math"}

REQUIRED_NOTICES_TOKENS = [
    "fleetbase/core-api",
    "fleetbase/fleetops-api",
    "fleetbase/valhalla-api",
    "fleetbase/vroom-api",
    "fleetbase/ledger-api",
    "fleetbase/countries",
    "fleetbase/laravel-mysql-spatial",
    "fleetbase/twilio",
    "dunglas/frankenphp",
    "mysql:8.4-oracle",
    "valkey/valkey:8.1-alpine",
    "caddy:2.10-alpine",
    "run-scheduler.sh",
    "php-geos",
    "Valhalla",
    "VROOM",
    "OSRM",
    "node:22-alpine",
    "nginx:stable-alpine",
    "pnpm 11.0.9",
    "console/pnpm-lock.yaml",
    "@fleetbase/ember-core",
    "@fleetbase/ember-ui",
    "@fleetbase/fleetops-engine",
]

FORBIDDEN_SECURITY_MARKERS = ["hello@fleetbase.io", "At Fleetbase"]


def is_allowed_license(expr: str) -> bool:
    expr = expr.strip()
    if not expr or expr.startswith("NOASSERTION"):
        return False
    upper = expr.upper()
    if any(bad in upper for bad in ("UNLICENSED", "PROPRIETARY", "BUSINESS SOURCE", "BUSL")):
        return False

    def allowed(term: str) -> bool:
        term = term.strip()
        if term.startswith("(") and term.endswith(")"):
            return is_allowed_license(term[1:-1])
        if " OR " in term:
            return any(allowed(p) for p in term.split(" OR "))
        if " AND " in term:
            return all(allowed(p) for p in term.split(" AND "))
        return term in ALLOWED_LICENSES

    return allowed(expr)


def check(root: Path) -> list[str]:
    errors: list[str] = []

    for rel in REQUIRED_FILES:
        if not (root / rel).is_file():
            errors.append(f"arquivo obrigatório ausente: {rel}")
    if errors:
        return errors

    digest = hashlib.sha256((root / "LICENSE").read_bytes()).hexdigest()
    if digest != LICENSE_SHA256:
        errors.append(f"LICENSE com sha256 inesperado: {digest}")

    security = (root / "SECURITY.md").read_text(encoding="utf-8")
    for marker in FORBIDDEN_SECURITY_MARKERS:
        if marker in security:
            errors.append(f"SECURITY.md contém canal/marca de terceiro: {marker!r}")

    composer = json.loads((root / "api/composer.json").read_text(encoding="utf-8"))
    if composer.get("license") != "AGPL-3.0-or-later":
        errors.append("api/composer.json license deve ser AGPL-3.0-or-later")

    console_pkg = json.loads((root / "console/package.json").read_text(encoding="utf-8"))
    if console_pkg.get("license") != "AGPL-3.0-or-later":
        errors.append("console/package.json license deve ser AGPL-3.0-or-later")
    console_lock = (root / "console/pnpm-lock.yaml").read_text(encoding="utf-8")
    if "lockfileVersion:" not in console_lock or "importers:" not in console_lock:
        errors.append("console/pnpm-lock.yaml inválido/sem lockfileVersion/importers")
    if "fleetbase.io" in console_lock or "registry.fleetbase" in console_lock:
        errors.append("console/pnpm-lock.yaml referencia host Fleetbase")

    inventory = json.loads((root / "console/licenses-inventory.json").read_text(encoding="utf-8"))
    inv_map: dict[str, str] = {}
    for pkg in inventory.get("packages", []):
        key = f"{pkg.get('name')}@{pkg.get('version')}"
        inv_map[key] = str(pkg.get("license", ""))
    for key, lic in inv_map.items():
        if key in REVIEWED_NO_LICENSE_PACKAGES:
            continue
        if not is_allowed_license(lic):
            errors.append(f"console/licenses-inventory.json: licença não permitida em {key}: {lic!r}")
    for key in REVIEWED_NO_LICENSE_PACKAGES:
        if key not in inv_map:
            errors.append(f"console/licenses-inventory.json: exceção revisada ausente: {key}")
    lock_pkgs: set[str] = set()
    in_packages = False
    for line in console_lock.splitlines():
        if line == "packages:":
            in_packages = True
            continue
        if in_packages and line and not line.startswith(" "):
            break
        if in_packages and re.match(r"^  \S", line):
            key = line.strip().rstrip(":").strip("'\"")
            base = key.split("(", 1)[0]
            # scoped e não-scoped: nome@versão (o @ inicial do escopo não conta)
            at = base.rfind("@")
            if at > 0:
                lock_pkgs.add(f"{base[:at]}@{base[at+1:]}")
    missing_inv = sorted(lock_pkgs - set(inv_map))
    extra_inv = sorted(set(inv_map) - lock_pkgs)
    if missing_inv:
        errors.append(f"console/licenses-inventory.json não cobre o lock ({len(missing_inv)}): {missing_inv[:3]}")
    if extra_inv:
        errors.append(f"console/licenses-inventory.json tem pacotes fora do lock ({len(extra_inv)}): {extra_inv[:3]}")

    lock = json.loads((root / "api/composer.lock").read_text(encoding="utf-8"))
    for section in ("packages", "packages-dev"):
        for pkg in lock.get(section, []):
            name = pkg.get("name", "?")
            licenses = [l for l in (pkg.get("license") or []) if str(l).strip()]
            if not licenses:
                if name not in EMPTY_LICENSE_RESOLVED:
                    errors.append(f"composer.lock: pacote sem licença não resolvido: {name}")
                continue
            # Dual/multi-licença: passa se PELO MENOS UMA alternativa for aceita
            # (ex.: nette/* BSD-3-Clause/GPL-2.0-only/GPL-3.0-only -> usamos BSD-3-Clause).
            if not any(is_allowed_license(str(lic)) for lic in licenses):
                errors.append(f"composer.lock: licença não permitida em {name}: {licenses!r}")

    npm = json.loads((root / "socket/package-lock.json").read_text(encoding="utf-8"))
    for path, pkg in (npm.get("packages") or {}).items():
        if not path:
            continue
        licenses = pkg.get("license")
        if isinstance(licenses, dict):
            licenses = licenses.get("type")
        if isinstance(licenses, list):
            values = [str(v) for v in licenses]
        else:
            values = [str(licenses)] if licenses else []
        if not values:
            errors.append(f"package-lock.json: pacote sem licença: {path}")
            continue
        if not any(is_allowed_license(lic) for lic in values):
            errors.append(f"package-lock.json: licença não permitida em {path}: {values!r}")
        if pkg.get("resolved") and not str(pkg["resolved"]).startswith("https://registry.npmjs.org/"):
            errors.append(f"package-lock.json: origem inesperada em {path}: {pkg['resolved']}")

    notices = (root / "THIRD_PARTY_NOTICES.md").read_text(encoding="utf-8")
    for token in REQUIRED_NOTICES_TOKENS:
        if token not in notices:
            errors.append(f"THIRD_PARTY_NOTICES.md não cita {token!r}")

    # A-1: a atribuição legal AGPL/upstream é literal e não se reescreve como marca própria.
    patch_text = (root / ENGINE_PATCH).read_text(encoding="utf-8")
    for marker in FORBIDDEN_ATTRIBUTION:
        if marker in patch_text:
            errors.append(f"{ENGINE_PATCH}: atribuição legal reescrita com {marker!r}")
    added_by_file: dict[str, int] = {}
    current = None
    for line in patch_text.splitlines():
        if line.startswith("diff --git a/"):
            current = line.split(" b/", 1)[1] if " b/" in line else None
        elif current and line.startswith("+") and not line.startswith("+++"):
            if APPROVED_ATTRIBUTION in line:
                added_by_file[current] = added_by_file.get(current, 0) + 1
    expected_attribution = {
        "addon/components/public-inspection.hbs": 2,
        "addon/components/tracking-page.hbs": 1,
    }
    for rel, expected in expected_attribution.items():
        got = added_by_file.get(rel, 0)
        if got != expected:
            errors.append(f"{ENGINE_PATCH}: atribuição legal literal em {rel} deve aparecer {expected}x, achei {got}")
    for rel in ATTRIBUTION_FILES:
        text = (root / rel).read_text(encoding="utf-8")
        if APPROVED_ATTRIBUTION not in text:
            errors.append(f"{rel}: atribuição legal literal ausente")
        for marker in FORBIDDEN_ATTRIBUTION:
            if marker in text:
                errors.append(f"{rel}: atribuição legal reescrita com {marker!r}")

    return errors


def self_test() -> int:
    root = Path(__file__).resolve().parent.parent.parent
    with tempfile.TemporaryDirectory() as tmp:
        work = Path(tmp) / "repo"
        work.mkdir()
        for rel in REQUIRED_FILES:
            dst = work / rel
            dst.parent.mkdir(parents=True, exist_ok=True)
            shutil.copy2(root / rel, dst)

        def must_fail(label: str, mutate) -> None:
            target = Path(tmp) / ("mut_" + label)
            if target.exists():
                shutil.rmtree(target)
            shutil.copytree(work, target)
            mutate(target)
            problems = check(target)
            if not problems:
                raise AssertionError(f"autoteste falhou: mutação {label!r} não foi reprovada")
            print(f"  autoteste OK ({label}): {problems[0]}")

        if check(work):
            raise AssertionError("autoteste falhou: cópia íntegra deveria passar")

        must_fail("license adulterada", lambda r: (r / "LICENSE").write_text("GPL", encoding="utf-8"))

        def add_bad_composer_license(r: Path) -> None:
            data = json.loads((r / "api/composer.lock").read_text(encoding="utf-8"))
            data["packages"][0]["license"] = ["BUSL-1.1"]
            (r / "api/composer.lock").write_text(json.dumps(data), encoding="utf-8")

        must_fail("licenca-proibida-composer", add_bad_composer_license)

        def add_gpl2_only(r: Path) -> None:
            data = json.loads((r / "api/composer.lock").read_text(encoding="utf-8"))
            data["packages"][0]["license"] = ["GPL-2.0-only"]
            (r / "api/composer.lock").write_text(json.dumps(data), encoding="utf-8")

        must_fail("gpl2-only-composer", add_gpl2_only)

        def add_sspl(r: Path) -> None:
            data = json.loads((r / "api/composer.lock").read_text(encoding="utf-8"))
            data["packages"][0]["license"] = ["SSPL-1.0"]
            (r / "api/composer.lock").write_text(json.dumps(data), encoding="utf-8")

        must_fail("sspl-composer", add_sspl)

        def add_noassertion(r: Path) -> None:
            data = json.loads((r / "api/composer.lock").read_text(encoding="utf-8"))
            data["packages"][0]["license"] = ["NOASSERTION"]
            (r / "api/composer.lock").write_text(json.dumps(data), encoding="utf-8")

        must_fail("noassertion-composer", add_noassertion)

        def add_bad_npm(r: Path) -> None:
            data = json.loads((r / "socket/package-lock.json").read_text(encoding="utf-8"))
            first = next(k for k in data["packages"] if k)
            data["packages"][first]["license"] = "UNLICENSED"
            (r / "socket/package-lock.json").write_text(json.dumps(data), encoding="utf-8")

        must_fail("licenca-proibida-npm", add_bad_npm)

        must_fail(
            "security-canal-fleetbase",
            lambda r: (r / "SECURITY.md").write_text("Contact: hello@fleetbase.io\n", encoding="utf-8"),
        )
        def console_bad_license(r: Path) -> None:
            p = r / "console/licenses-inventory.json"
            data = json.loads(p.read_text(encoding="utf-8"))
            data["packages"][0]["license"] = "BUSL-1.1"
            p.write_text(json.dumps(data), encoding="utf-8")

        must_fail("licenca-proibida-console", console_bad_license)

        must_fail("notices-incompleto", lambda r: (r / "THIRD_PARTY_NOTICES.md").write_text("# vazio\n", encoding="utf-8"))
        must_fail("modifications-ausente", lambda r: (r / "MODIFICATIONS.md").unlink())

        def corrupt_engine_attribution(r: Path) -> None:
            p = r / ENGINE_PATCH
            p.write_text(p.read_text(encoding="utf-8").replace("Fleetbase Pte", "Expedição Pte"), encoding="utf-8")

        must_fail("atribuicao-engine-reescrita", corrupt_engine_attribution)

        def remove_engine_attribution(r: Path) -> None:
            p = r / ENGINE_PATCH
            p.write_text(
                p.read_text(encoding="utf-8").replace(APPROVED_ATTRIBUTION, "texto removido"),
                encoding="utf-8",
            )

        must_fail("atribuicao-engine-ausente", remove_engine_attribution)
        must_fail(
            "atribuicao-auth-shell-reescrita",
            lambda r: (r / ATTRIBUTION_FILES[1]).write_text(
                (r / ATTRIBUTION_FILES[1]).read_text(encoding="utf-8").replace(
                    "Derivado de Fleetbase/Fleet-Ops", "Derivado de Expedição/Expedição"
                ),
                encoding="utf-8",
            ),
        )

    print("license_gate self-test OK: cópia íntegra passa; 13 mutações proibidas reprovam.")
    return 0


def main() -> int:
    if "--self-test" in sys.argv:
        return self_test()
    root = Path(sys.argv[1]).resolve() if len(sys.argv) > 1 else ROOT
    problems = check(root)
    if problems:
        for p in problems:
            print(f"FAIL license_gate: {p}", file=sys.stderr)
        return 1
    print(f"OK license_gate: LICENSE AGPLv3 íntegro, {len(REQUIRED_NOTICES_TOKENS)} componentes citados, lockfiles sem licença proibida.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
