#!/usr/bin/env python3
"""Gate do ingress de produção da zona (PR-Z / decisão do dono §1-A).

Uso:
  python3 scripts/ci/caddy_ingress_test.py             # valida o Caddyfile atual
  python3 scripts/ci/caddy_ingress_test.py --self-test # mutações reprovam

Regras cobertas em `compose/production/Caddyfile`:
  - `/`, `/console`, `/console/*`, `/app`, `/app/*` → 302 FIXO para
    https://crm.billhigiene.tech/app/expedicao/console (alvo literal, sem
    {uri}/query/path do request — sem open redirect);
  - oferta AGPL preservada em @source: /source*, /licenses*, /legal/privacy,
    /legal/terms → reverse_proxy application:8000;
  - resto 404 (/health, /v1, /int/v1, /api, /socket, /consolex etc.);
  - console não é servido no host da zona (sem reverse_proxy para console,
    sem cookie de sessão, sem login).
"""
from __future__ import annotations

import re
import sys
from pathlib import Path
from urllib.parse import urlsplit

ROOT = Path(__file__).resolve().parent.parent.parent
CADDYFILE = "compose/production/Caddyfile"

TARGET = "https://crm.billhigiene.tech/app/expedicao/console"
CODE = "302"
SOURCE_ESPERADO = [
    "/source",
    "/source/",
    "/source.json",
    "/source/license",
    "/source/notice",
    "/source/third-party",
    "/licenses",
    "/licenses/",
    "/legal/privacy",
    "/legal/terms",
]
ENTRADA_ESPERADA = ["/", "/console", "/console/*", "/app", "/app/*"]


def sem_comentarios(texto: str) -> str:
    return "\n".join(ln for ln in texto.splitlines() if not ln.lstrip().startswith("#"))


def _matcher(paths: list[str], caminho: str) -> bool:
    for padrao in paths:
        if padrao.endswith("*"):
            if caminho.startswith(padrao[:-1]):
                return True
        elif caminho == padrao:
            return True
    return False


def parse(texto: str):
    """Extrai a tabela de rotas do Caddyfile (fonte/entrada/fallback)."""
    rotas = {"source": [], "entrada": [], "target": None, "code": None, "fallback": None, "erros": []}
    txt = sem_comentarios(texto)
    m = re.search(r"^\s*@source\s+path\s+([^\n{]+)$", txt, re.MULTILINE)
    if not m:
        rotas["erros"].append("@source path ausente")
    else:
        rotas["source"] = m.group(1).split()
    m = re.search(r"^\s*@entrada\s+path\s+([^\n{]+)$", txt, re.MULTILINE)
    if not m:
        rotas["erros"].append("@entrada path ausente")
    else:
        rotas["entrada"] = m.group(1).split()
    m = re.search(r"handle\s+@entrada\s*\{\s*redir\s+(\S+)\s+(\d{3})\s*\}", txt)
    if not m:
        rotas["erros"].append("handle @entrada com redir ausente")
    else:
        rotas["target"], rotas["code"] = m.group(1), m.group(2)
    if not re.search(r"handle\s+@source\s*\{\s*reverse_proxy\s+application:8000\s*\}", txt):
        rotas["erros"].append("@source deve encaminhar para application:8000")
    if not re.search(r"handle\s*\{\s*respond\s+\"Not Found\"\s+404\s*\}", txt):
        rotas["erros"].append("fallback 404 ausente")
    return rotas


def avaliar(rotas, alvo: str) -> tuple[str, str]:
    caminho = urlsplit(alvo).path or "/"
    if _matcher(rotas["source"], caminho):
        return ("source", "")
    if _matcher(rotas["entrada"], caminho):
        return ("redirect", f"{rotas['target']} {rotas['code']}")
    return ("404", "")


def validar(texto: str) -> list[str]:
    erros: list[str] = []
    rotas = parse(texto)
    erros.extend(rotas["erros"])
    if not rotas["erros"]:
        if rotas["source"] != SOURCE_ESPERADO:
            erros.append(f"@source mudou (esperado {SOURCE_ESPERADO}, veio {rotas['source']})")
        if rotas["entrada"] != ENTRADA_ESPERADA:
            erros.append(f"@entrada mudou (esperado {ENTRADA_ESPERADA}, veio {rotas['entrada']})")
        if rotas["target"] != TARGET:
            erros.append(f"alvo do redir deve ser literal {TARGET} (veio {rotas['target']!r})")
        if rotas["code"] != CODE:
            erros.append(f"redir deve ser {CODE} (veio {rotas['code']})")
        if any(ch in rotas["target"] for ch in ("{", "}", "*")):
            erros.append("alvo do redir não pode conter placeholder/glob (open redirect)")

    txt = sem_comentarios(texto)
    # Nada de console/sessão no host da zona: sem proxy para console:4200/alias,
    # sem Domain=.billhigiene.tech / Set-Cookie no ingress.
    if re.search(r"console:4200|expedicao-console", txt):
        erros.append("ingress não pode apontar para o console da zona")
    if re.search(r"\.billhigiene\.tech", "\n".join(re.findall(r"(?i)set-cookie[^\n]*", txt))):
        erros.append("ingress não pode emitir cookie para .billhigiene.tech")

    if erros:
        return erros

    esperado = {
        # Entrada canônica: 302 fixo, sem refletir path/query.
        "/": ("redirect", f"{TARGET} 302"),
        "/?x=1": ("redirect", f"{TARGET} 302"),
        "/console": ("redirect", f"{TARGET} 302"),
        "/console?x=1": ("redirect", f"{TARGET} 302"),
        "/console/": ("redirect", f"{TARGET} 302"),
        "/console/pedidos?next=https://evil.example": ("redirect", f"{TARGET} 302"),
        "/console/../app/ingua": ("redirect", f"{TARGET} 302"),
        "/app": ("redirect", f"{TARGET} 302"),
        "/app/": ("redirect", f"{TARGET} 302"),
        "/app/expedicao": ("redirect", f"{TARGET} 302"),
        "/app/expedicao?x=1": ("redirect", f"{TARGET} 302"),
        "/app/expedicao/": ("redirect", f"{TARGET} 302"),
        "/app/expedicao/console": ("redirect", f"{TARGET} 302"),
        "/app/expedicao/console/": ("redirect", f"{TARGET} 302"),
        "/app/expedicao/console?next=https://evil.example": ("redirect", f"{TARGET} 302"),
        "/app/expedicao/pedidos?x=1": ("redirect", f"{TARGET} 302"),
        "/app/qualquer?x=//evil.example": ("redirect", f"{TARGET} 302"),
        # Oferta AGPL preservada na zona.
        "/source": ("source", ""),
        "/source/": ("source", ""),
        "/source.json": ("source", ""),
        "/source.json?x=1": ("source", ""),
        "/source/license": ("source", ""),
        "/source/notice": ("source", ""),
        "/source/third-party": ("source", ""),
        "/licenses": ("source", ""),
        "/licenses/": ("source", ""),
        "/legal/privacy": ("source", ""),
        "/legal/terms": ("source", ""),
        # Resto: 404 (inclusive quase-prefixos e rotas da API/console).
        "/health": ("404", ""),
        "/v1": ("404", ""),
        "/v1/version": ("404", ""),
        "/int/v1/x": ("404", ""),
        "/api/x": ("404", ""),
        "/api/v1/expedicao/console/bootstrap": ("404", ""),
        "/socket": ("404", ""),
        "/consolex": ("404", ""),
        "/console-interno": ("404", ""),
        "/appx": ("404", ""),
        "/application": ("404", ""),
        "/licenses.json": ("404", ""),
        "/legal/privacy/x": ("404", ""),
    }
    for alvo, esperado_rota in esperado.items():
        obtido = avaliar(rotas, alvo)
        if obtido != esperado_rota:
            erros.append(f"rota {alvo}: esperado {esperado_rota}, obtido {obtido}")
    return erros


def self_test() -> int:
    base = (ROOT / CADDYFILE).read_text(encoding="utf-8")
    if validar(base):
        raise AssertionError("self-test: Caddyfile íntegro reprovou: " + "; ".join(validar(base)))
    mutacoes = {
        "sem-entrada": lambda t: t.replace("@entrada path / /console /console/* /app /app/*", "@entrada path /nada"),
        "sem-app": lambda t: t.replace("@entrada path / /console /console/* /app /app/*", "@entrada path / /console /console/*"),
        "sem-console": lambda t: t.replace("@entrada path / /console /console/* /app /app/*", "@entrada path / /app /app/*"),
        "alvo-com-uri": lambda t: t.replace(f"redir {TARGET} 302", "redir " + TARGET + "{uri} 302"),
        "alvo-externo": lambda t: t.replace(f"redir {TARGET} 302", "redir https://evil.example/ 302"),
        "codigo-301": lambda t: t.replace(f"redir {TARGET} 302", f"redir {TARGET} 301"),
        "source-sem-source-json": lambda t: t.replace("/source.json ", " "),
        "source-com-health": lambda t: t.replace("@source path ", "@source path /health "),
        "sem-fallback-404": lambda t: t.replace('respond "Not Found" 404', "respond \"Not Found\" 200"),
        "proxy-console": lambda t: t.replace("reverse_proxy application:8000", "reverse_proxy console:4200"),
    }
    for nome, mutacao in mutacoes.items():
        mutado = mutacao(base)
        if mutado == base:
            raise AssertionError(f"self-test: mutação {nome!r} não alterou o texto")
        if not validar(mutado):
            raise AssertionError(f"self-test: mutação {nome!r} não foi reprovada")
        print(f"  autoteste OK ({nome})")
    print(f"caddy_ingress_test self-test OK: íntegro passa; {len(mutacoes)} mutações reprovam.")
    return 0


def main() -> int:
    if "--self-test" in sys.argv:
        return self_test()
    problemas = validar((ROOT / CADDYFILE).read_text(encoding="utf-8"))
    if problemas:
        for p in problemas:
            print(f"FAIL caddy_ingress_test: {p}", file=sys.stderr)
        return 1
    print("OK caddy_ingress_test: 302 fixo de /, /console*, /app*; fonte/legal preservados; resto 404.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
