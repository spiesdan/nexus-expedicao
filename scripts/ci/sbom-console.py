#!/usr/bin/env python3
"""Gera o SBOM CycloneDX 1.5 do console Ember a partir do inventário de licenças.

Uso: python3 scripts/ci/sbom-console.py console/licenses-inventory.json sbom-console.cyclonedx.json
Roda no job `console` do CI (PR e main), não apenas no merge; o arquivo é
publicado junto com `console-dist-<sha>` e reutilizado no release-map.
"""
from __future__ import annotations

import json
import sys
from pathlib import Path
from urllib.parse import quote


def main() -> int:
    if len(sys.argv) != 3:
        print("uso: sbom-console.py <inventory.json> <out.json>", file=sys.stderr)
        return 2
    src, out = Path(sys.argv[1]), Path(sys.argv[2])
    inventory = json.loads(src.read_text(encoding="utf-8"))
    components = []
    for pkg in sorted(inventory.get("packages", []), key=lambda p: (p["name"].lower(), p["version"])):
        name, version, lic = pkg["name"], str(pkg["version"]), str(pkg["license"])
        entry = {
            "type": "library",
            "name": name,
            "version": version,
            "purl": f"pkg:npm/{quote(name, safe='@')}@{quote(version, safe='')}",
            "scope": "required",
        }
        if lic and not lic.startswith("NOASSERTION") and not lic.startswith("ERRO"):
            entry["licenses"] = [{"expression": lic}]
        else:
            entry["licenses"] = [{"license": {"name": lic or "NOASSERTION"}}]
        components.append(entry)
    bom = {
        "bomFormat": "CycloneDX",
        "specVersion": "1.5",
        "version": 1,
        "metadata": {
            "timestamp": "2026-12-30T00:00:00Z",
            "tools": [{"vendor": "Nexus Expedição", "name": "sbom-console.py"}],
            "component": {
                "type": "application",
                "name": "@fleetbase/console",
                "version": "0.10.1",
                "purl": "pkg:npm/%40fleetbase/console@0.10.1",
                "licenses": [{"expression": "AGPL-3.0-or-later"}],
            },
        },
        "components": components,
    }
    out.write_text(json.dumps(bom, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"SBOM CycloneDX gravado em {out} ({len(components)} componentes)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
