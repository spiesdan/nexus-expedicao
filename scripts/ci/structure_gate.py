#!/usr/bin/env python3
"""Gate de estrutura/links/segurança estática do repo nexus-expedicao (F-Z2).

Uso:
  python3 scripts/ci/structure_gate.py             # valida o repositório atual
  python3 scripts/ci/structure_gate.py --self-test # prova que mutações reprovam

Valida:
  - docs/* e .github/workflows/ci.yml presentes; links docs/ do README resolvem;
  - Dockerfile/compose: imagens fixadas por digest; downloads de build com
    sha256sum -c; sem pnpm solto; portas só em 127.0.0.1;
  - .gitignore ignora compose/staging/.env.staging e mantém o .example;
  - CORS restrito ao BFF (sem localhost:4200/CONSOLE_HOST/FRONTEND_HOSTS/`*`);
  - SECURITY.md sem marca/canal Fleetbase; docs com conteúdo mínimo;
  - .env.staging.example só com placeholders.
"""
from __future__ import annotations

import fnmatch
import json
import re
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent.parent

REQUIRED_DOCS = [
    "docs/SELF-HOST.md",
    "docs/STAGING-SYNTHETIC.md",
    "docs/SECURITY-DEFAULTS.md",
    "docs/BACKUP-RESTORE.md",
    "docs/EGRESS-ALLOWLIST.md",
    "docs/SIZING.md",
    "docs/SOURCE-OFFER.md",
    "docs/GATE-C08.md",
]

REQUIRED_PATHS = [
    ".dockerignore",
    ".github/workflows/ci.yml",
    "THIRD_PARTY_NOTICES.md",
    "SECURITY.md",
    "LICENSE",
    "NOTICE",
    "README.md",
    "docker/Dockerfile",
    "socket/Dockerfile",
    "docker/httpd/Dockerfile",
    "docker/console/Dockerfile",
    "docker/console/nginx.conf",
    "console/package.json",
    "console/pnpm-lock.yaml",
    "console/app/router.js",
    "console/app/index.html",
    "console/config/environment.js",
    "console/scripts/sanitize-dist-hosts.mjs",
    "console/licenses-inventory.json",
    "console/fleetbase.config.json",
    "console/public/favicon/site.webmanifest",
    "scripts/ci/sbom-console.py",
    "console/scripts/smoke-console-boot.mjs",
    "compose/staging/docker-compose.yml",
    "compose/production/docker-compose.yml",
    "compose/production/Caddyfile",
    "docs/RUNBOOK-PRODUCAO.md",
    "scripts/ci/caddy_ingress_test.py",
    "compose/staging/.env.staging.example",
    "api/config/expedicao.php",
    "api/config/cors.php",
    "api/app/Support/LegalIdentity.php",
    "api/app/Support/GateVerifier.php",
    "api/app/Support/EgressAllowlist.php",
    "api/app/Support/UploadPolicy.php",
    "api/app/Http/Middleware/BlockDisabledOnboarding.php",
    "api/tests/Feature/OnboardingDisabledTest.php",
    "scripts/notices.py",
    ".gitleaks.toml",
    "scripts/ci/license_gate.py",
    "scripts/ci/g2-rota-caso.mjs",
    "scripts/staging/g2-seed.sh",
    "scripts/staging/g2-contagens.sh",
    "api/app/Console/Commands/ExpedicaoSeedG2Command.php",
    "api/app/Console/Commands/ExpedicaoContagensG2Command.php",
    "api/app/Console/Commands/ExpedicaoRefsG2Command.php",
    "api/app/Support/G2Contagens.php",
    "api/app/Support/G2Config.php",
    "api/tests/Feature/G2ZonaTest.php",
    "qa/expedicao-p1-g2/catalogo/validar_suite_g2.mjs",
    "qa/expedicao-p1-g2/catalogo/casos-g2.json",
    "qa/expedicao-p1-g2/catalogo/fixtures-g2.json",
    "qa/expedicao-p1-g2/catalogo/mapa-rotas-g2.json",
    "qa/expedicao-p1-g2/catalogo/rotas-planejadas-g2.json",
    "qa/expedicao-p1-g2/catalogo/PROVENIENCIA.json",
    "scripts/egress-lockdown.sh",
    "docker/scripts/run-scheduler.sh",
]

DIGEST_RE = re.compile(r"@sha256:[0-9a-f]{64}\b")
FROM_RE = re.compile(r"^\s*FROM\s+(\S+)", re.MULTILINE)
IMAGE_RE = re.compile(r"^\s*image:\s*(.+?)\s*$", re.MULTILINE)
PORT_RE = re.compile(r"^\s*-\s*[\"']?([^\"']+)[\"']?\s*$", re.MULTILINE)

FORBIDDEN_CORS_PATTERNS = [
    "localhost:4200",
    "CONSOLE_HOST",
    "FRONTEND_HOSTS",
    "'allowed_methods' => ['*']",
    "'allowed_headers' => ['*']",
    "'paths' => ['*'",
]
FORBIDDEN_SECURITY_PATTERNS = ["hello@fleetbase.io", "At Fleetbase"]
PLACEHOLDER_ALLOWED_PREFIXES = (
    "http://127.0.0.1:8088",
    "http://valhalla:8002",
    "8088",
    "http://bff",
    "https://bff",
)


def git_check_ignore(root: Path, rel: str) -> bool:
    proc = subprocess.run(
        ["git", "-C", str(root), "check-ignore", "-q", "--no-index", rel],
        capture_output=True,
    )
    return proc.returncode == 0


def dockerignore_allows(patterns: list[str], rel: str) -> bool:
    """Última regra que casa decide, como no .dockerignore do Docker."""
    allowed = True
    for raw in patterns:
        line = raw.strip()
        if not line or line.startswith("#"):
            continue
        negated = line.startswith("!")
        pat = line[1:] if negated else line
        if fnmatch.fnmatchcase(rel, pat.lstrip("/")):
            allowed = negated
    return allowed


def check(root: Path) -> list[str]:
    errors: list[str] = []

    for rel in REQUIRED_PATHS + REQUIRED_DOCS:
        if not (root / rel).is_file():
            errors.append(f"arquivo obrigatório ausente: {rel}")
    if errors:
        return errors

    for doc in REQUIRED_DOCS:
        size = len((root / doc).read_text(encoding="utf-8").strip())
        if size < 300:
            errors.append(f"doc muito curto ({size} chars): {doc}")

    readme = (root / "README.md").read_text(encoding="utf-8")
    for doc_ref in sorted(set(re.findall(r"docs/[A-Za-z0-9._-]+\.md", readme))):
        if not (root / doc_ref).is_file():
            errors.append(f"README cita {doc_ref}, que não existe")

    # Dockerfiles: FROM por digest (ou estágio alias) e downloads com checksum.
    for rel in ("docker/Dockerfile", "socket/Dockerfile", "docker/httpd/Dockerfile", "docker/console/Dockerfile"):
        text = (root / rel).read_text(encoding="utf-8")
        for image in FROM_RE.findall(text):
            if image.startswith("base") or image in ("scheduler", "queue", "app"):
                continue
            if not DIGEST_RE.search(image):
                errors.append(f"{rel}: FROM sem digest: {image}")
        lines = text.splitlines()
        for i, line in enumerate(lines):
            remote_curl = re.search(r"curl\s+.*https?://", line) and not re.search(r"https?://(127\.0\.0\.1|localhost)", line)
            remote_wget = re.search(r"wget\s+.*https?://", line) and not re.search(r"https?://(127\.0\.0\.1|localhost)", line)
            if remote_curl or remote_wget:
                window = "\n".join(lines[i : i + 4])
                if "sha256sum -c" not in window:
                    errors.append(f"{rel}:{i + 1}: download sem verificação sha256sum -c")
        if "npm install -g pnpm" in text:
            errors.append(f"{rel}: pnpm instalado sem versão/checksum")

    # docker/console/Dockerfile copia os arquivos legais do contexto raiz; o
    # .dockerignore ignora *.md e precisa reabrir cada um. Sem isso o build do
    # console falha com "not found" e a imagem não é publicada no GHCR.
    dockerignore = (root / ".dockerignore").read_text(encoding="utf-8").splitlines()
    console_df = (root / "docker/console/Dockerfile").read_text(encoding="utf-8")
    for line in console_df.splitlines():
        copy = re.match(r"^\s*COPY\s+(.+?)\s+/fleetbase/licenses/?\s*$", line)
        if not copy:
            continue
        for rel in copy.group(1).split():
            if rel.startswith("--") or rel.startswith("/"):
                continue
            if not (root / rel).is_file():
                errors.append(f"docker/console/Dockerfile copia arquivo ausente: {rel}")
            elif not dockerignore_allows(dockerignore, rel):
                errors.append(f".dockerignore ignora {rel} exigido pelo docker/console/Dockerfile")

    # O Dockerfile do console roda pnpm install --frozen-lockfile antes de copiar
    # o código; todo patch declarado em pnpm-workspace.yaml precisa existir e ser
    # copiado (COPY console/patches) antes dessa camada.
    console_ws = (root / "console/pnpm-workspace.yaml").read_text(encoding="utf-8")
    patch_refs = sorted(set(re.findall(r"patches/[A-Za-z0-9._@-]+\.patch", console_ws)))
    if patch_refs:
        df_lines = console_df.splitlines()
        install_idx = next((i for i, line in enumerate(df_lines) if "pnpm install" in line), None)
        copy_patches_idx = next(
            (i for i, line in enumerate(df_lines) if re.match(r"^\s*COPY\s+console/patches(?:/|\s)", line)),
            None,
        )
        if install_idx is None:
            errors.append("docker/console/Dockerfile sem RUN pnpm install")
        elif copy_patches_idx is None or copy_patches_idx > install_idx:
            errors.append("docker/console/Dockerfile não copia console/patches antes do pnpm install")
        for ref in patch_refs:
            if not (root / "console" / ref).is_file():
                errors.append(f"pnpm-workspace.yaml referencia patch ausente: console/{ref}")

    compose = (root / "compose/staging/docker-compose.yml").read_text(encoding="utf-8")
    env_example = (root / "compose/staging/.env.staging.example").read_text(encoding="utf-8")
    for image in IMAGE_RE.findall(compose):
        if image.startswith("${"):
            var = image[2:].split(":")[0].split("}")[0]
            if var not in env_example:
                errors.append(f"compose: variável de imagem {var} sem definição no .env.staging.example")
            if f"{var}=" not in env_example or "@sha256:" not in env_example.split(f"{var}=", 1)[1].splitlines()[0]:
                errors.append(f"compose: {var} não aponta para imagem por @sha256 no exemplo")
        elif not DIGEST_RE.search(image):
            errors.append(f"compose: imagem sem digest: {image}")
    if "internal: true" not in compose:
        errors.append("compose: rede internal (internal: true) ausente")
    if "127.0.0.1:${INGRESS_PORT" not in compose:
        errors.append("compose: publicação do ingress não está restrita a 127.0.0.1")
    for match in re.finditer(r"^\s*ports:\s*\n((?:\s+-.*\n)+)", compose, re.MULTILINE):
        for port in PORT_RE.findall(match.group(1)):
            if not port.startswith("127.0.0.1:"):
                errors.append(f"compose: porta não restrita a loopback: {port}")
    for forbidden in ("privileged: true", "network_mode: host"):
        if forbidden in compose:
            errors.append(f"compose: configuração proibida presente: {forbidden}")
    if "EXPEDICAO_SYNTHETIC_STAGING: \"true\"" not in compose:
        errors.append("compose: staging sintético sem EXPEDICAO_SYNTHETIC_STAGING=true explícito")
    for required_env in ("EXPEDICAO_GATE_SECRET", "EGRESS_ALLOWLIST", "EGRESS_ALLOWLIST_ENABLED", "EXPEDICAO_BFF_ORIGINS"):
        if required_env not in compose:
            errors.append(f"compose: variável obrigatória ausente: {required_env}")

    # .env.staging.example: sem segredo com cara de real.
    for i, line in enumerate(env_example.splitlines(), 1):
        line = line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, value = line.split("=", 1)
        if value and not any(tag in value for tag in ("GERAR", "SUBSTITUIR")) and not value.startswith(PLACEHOLDER_ALLOWED_PREFIXES) and value not in ("", "sha-SUBSTITUIR"):
            errors.append(f".env.staging.example:{i}: valor não-placeholder em {key}")

    # .gitignore
    gitignore = (root / ".gitignore").read_text(encoding="utf-8")
    if "compose/staging/.env.staging" not in gitignore:
        errors.append(".gitignore não ignora compose/staging/.env.staging")
    else:
        if not git_check_ignore(root, "compose/staging/.env.staging"):
            errors.append("git check-ignore deveria ignorar compose/staging/.env.staging")
        if git_check_ignore(root, "compose/staging/.env.staging.example"):
            errors.append("git check-ignore não deveria ignorar compose/staging/.env.staging.example")

    # CORS (avalia só o código, sem comentários)
    cors_raw = (root / "api/config/cors.php").read_text(encoding="utf-8")
    cors = re.sub(r"/\*.*?\*/", "", cors_raw, flags=re.DOTALL)
    cors = re.sub(r"^\s*//[^\n]*", "", cors, flags=re.MULTILINE)
    for bad in FORBIDDEN_CORS_PATTERNS:
        if bad in cors:
            errors.append(f"api/config/cors.php contém padrão permissivo proibido: {bad}")
    if "EXPEDICAO_BFF_ORIGINS" not in cors:
        errors.append("api/config/cors.php deve ler EXPEDICAO_BFF_ORIGINS")

    caddyfile = (root / "compose/staging/Caddyfile").read_text(encoding="utf-8")
    global_opts = re.search(r"^\{\s*$.*?^\}", caddyfile, flags=re.MULTILINE | re.DOTALL)
    if not global_opts or "admin off" not in global_opts.group(0):
        errors.append("compose/staging/Caddyfile: admin off deve estar no bloco global de opções (antes do site :8080), não dentro do site")
    if re.search(r"^:8080\s*\{[^}]*admin\s+off", caddyfile, flags=re.MULTILINE | re.DOTALL):
        errors.append("compose/staging/Caddyfile: admin off dentro do bloco do site não é aceito pelo Caddy 2.10")

    security = (root / "SECURITY.md").read_text(encoding="utf-8")
    for bad in FORBIDDEN_SECURITY_PATTERNS:
        if bad in security:
            errors.append(f"SECURITY.md contém marca/canal herdado: {bad}")

    # P3.0: console Ember — rotas self-service/social desligadas, marca/hosted
    # defaults removidos, CSP/headers estritos e imagem interna no compose.
    console_router = (root / "console/app/router.js").read_text(encoding="utf-8")
    for route in ("this.route('install'", "this.route('onboard'", "this.route('invite'", "this.route('oauth'"):
        if route in console_router:
            errors.append(f"console/app/router.js ainda expõe rota desligada: {route}")
    console_index = (root / "console/app/index.html").read_text(encoding="utf-8")
    if "Fleetbase Console" in console_index or "fleetbase-loader" in console_index:
        errors.append("console/app/index.html ainda tem marca Fleetbase visível")
    console_env = (root / "console/config/environment.js").read_text(encoding="utf-8")
    for bad in ("flb-assets", "router.project-osrm.org", "api.fleetbase.io", "registry.fleetbase.io"):
        if bad in console_env:
            errors.append(f"console/config/environment.js ainda tem default hospedado: {bad}")
    if not (root / "console/scripts/sanitize-dist-hosts.mjs").is_file():
        errors.append("console/scripts/sanitize-dist-hosts.mjs ausente (limpeza de hosts hospedados herdados no dist)")
    console_dockerfile = (root / "docker/console/Dockerfile").read_text(encoding="utf-8")
    if "sanitize-dist-hosts.mjs" not in console_dockerfile:
        errors.append("docker/console/Dockerfile não roda sanitize-dist-hosts.mjs antes da precompressão")
    console_sanitize = (root / "console/scripts/sanitize-dist-hosts.mjs").read_text(encoding="utf-8")
    for bad in ("fleetbase\\.io", "updates\\/status", "ember_simple_auth-session"):
        if bad not in console_sanitize:
            errors.append(f"console/scripts/sanitize-dist-hosts.mjs não cobre o padrão proibido: {bad}")
    console_nginx = (root / "docker/console/nginx.conf").read_text(encoding="utf-8")
    for token in (
        "Content-Security-Policy",
        "default-src 'self'",
        "frame-ancestors 'none'",
        "base-uri 'none'",
        "script-src 'self'",
        "X-Content-Type-Options",
        "X-Frame-Options",
        "Referrer-Policy",
        "server_tokens off",
    ):
        if token not in console_nginx:
            errors.append(f"docker/console/nginx.conf sem header/política: {token}")
    if "unsafe-eval" in console_nginx:
        errors.append("docker/console/nginx.conf contém unsafe-eval")
    if "NEXUS_EXPEDICAO_CONSOLE_IMAGE" not in compose or "NEXUS_EXPEDICAO_CONSOLE_IMAGE" not in env_example:
        errors.append("compose/env de staging sem a imagem interna do console (NEXUS_EXPEDICAO_CONSOLE_IMAGE)")

    # PR-Z: console Ember servível sob prefixo (/app/expedicao/console/) e
    # alcançável SÓ pelo BFF do Nexus. Build com ROOT_URL, meta nexus-root-url
    # no index (sem tag base: HistoryLocation do Ember soma baseURL + rootURL e
    # duplicaria o prefixo), Dockerfile/CI aceitando o build arg, SRI garantido
    # no build prefixado e, em produção, console na rede interna +
    # expedicao-bff (alias expedicao-console, :4200) — nunca em
    # edge/expedicao-public-edge nem com porta pública; ingress continua 404 em /.
    if "rootURL: getenv('ROOT_URL', '/')" not in console_env:
        errors.append("console/config/environment.js: rootURL deve ser getenv('ROOT_URL', '/')")
    if '<meta name="nexus-root-url" content="{{rootURL}}"' not in console_index:
        errors.append('console/app/index.html: meta nexus-root-url com {{rootURL}} ausente')
    if re.search(r"<base\b", console_index, re.IGNORECASE):
        errors.append("console/app/index.html: não pode ter tag base (HistoryLocation do Ember soma baseURL + rootURL e duplica o prefixo)")
    if "ARG ROOT_URL=/" not in console_dockerfile or "ROOT_URL=" not in console_dockerfile:
        errors.append("docker/console/Dockerfile: não aceita o build arg ROOT_URL (ARG/ENV ROOT_URL)")
    ci_txt = (root / ".github/workflows/ci.yml").read_text(encoding="utf-8")
    for token in (
        "ROOT_URL: /app/expedicao/console/",
        "ROOT_URL=/app/expedicao/console/",
        "nexus-root-url",
        "integrity",
        "sanitize-dist-hosts.mjs dist",
        "verify-index-sri.mjs dist",
        "verify-dist-hosts.mjs dist",
    ):
        if token not in ci_txt:
            errors.append(f"ci.yml: build do console sem o token esperado ({token})")
    if re.search(r"^\s*!\s*grep\b", ci_txt, re.IGNORECASE | re.MULTILINE):
        errors.append("ci.yml: '! grep' sob bash -e não reprova (use 'if grep ...; then echo ...; exit 1; fi')")
    smoke_path = root / "console/scripts/smoke-console-boot.mjs"
    smoke_txt = smoke_path.read_text(encoding="utf-8") if smoke_path.is_file() else ""
    for token in ("nexus-root-url", "indexAssetsHaveIntegrity", "localAssetTags", "failedAssets"):
        if token not in smoke_txt:
            errors.append(f"console/scripts/smoke-console-boot.mjs: falta {token} (smoke do build prefixado/SRI)")
    for token in ("nexus-root-url", "rootPathFromHtml", "asset local sem integrity", "fora do rootURL"):
        if token not in console_sanitize:
            errors.append(f"console/scripts/sanitize-dist-hosts.mjs: falta {token} (SRI fail-closed no build prefixado)")
    verify_sri_path = root / "console/scripts/verify-index-sri.mjs"
    if not verify_sri_path.is_file():
        errors.append("console/scripts/verify-index-sri.mjs: ausente (verificação independente do SRI no job console)")
    else:
        verify_sri_txt = verify_sri_path.read_text(encoding="utf-8")
        for token in ("verifyIndexIntegrity", "sem integrity", "não confere", "fora do rootURL"):
            if token not in verify_sri_txt:
                errors.append(f"console/scripts/verify-index-sri.mjs: falta {token} (SRI não vazio e válido em todo asset local)")
    verify_hosts_path = root / "console/scripts/verify-dist-hosts.mjs"
    if not verify_hosts_path.is_file():
        errors.append("console/scripts/verify-dist-hosts.mjs: ausente (verificação de hosts proibidos no job console)")
    elif "findForbiddenHosts" not in verify_hosts_path.read_text(encoding="utf-8"):
        errors.append("console/scripts/verify-dist-hosts.mjs: não usa findForbiddenHosts do sanitize")
    for rel in (
        "console/lib/boot-screen/index.js",
        "console/app/initializers/load-socketcluster-client.js",
        "console/app/instance-initializers/load-leaflet.js",
        "console/app/utils/marca.js",
    ):
        path = root / rel
        if not path.is_file():
            errors.append(f"{rel}: ausente (asset precisa respeitar rootURL)")
        elif "config.rootURL" not in path.read_text(encoding="utf-8"):
            errors.append(f"{rel}: não usa config.rootURL (asset sairia na raiz do host, fora do prefixo)")
    if '"../favicon.svg"' not in (root / "console/public/favicon/site.webmanifest").read_text(encoding="utf-8"):
        errors.append("console/public/favicon/site.webmanifest: ícone deve ser relativo ao manifest (../favicon.svg) para funcionar sob prefixo")

    def _sem_comentarios(texto: str) -> str:
        return "\n".join(ln for ln in texto.splitlines() if not ln.lstrip().startswith("#"))

    prod_compose = (root / "compose/production/docker-compose.yml").read_text(encoding="utf-8")
    m_console = re.search(
        r"^  console:\n(.*?)(?=^  [A-Za-z0-9_.-]+:\n|\Z)",
        prod_compose,
        flags=re.MULTILINE | re.DOTALL,
    )
    console_srv = _sem_comentarios(m_console.group(1)) if m_console else ""
    if not console_srv:
        errors.append("compose/production/docker-compose.yml: serviço console ausente")
    else:
        if not re.search(r"^\s+expedicao-bff:\s*$", console_srv, re.MULTILINE):
            errors.append("compose/production: console sem a rede expedicao-bff")
        if not re.search(r"^\s+aliases:\s*\n\s+-\s+expedicao-console\s*$", console_srv, re.MULTILINE):
            errors.append("compose/production: console sem o alias fixo expedicao-console")
        if not re.search(r"^\s+internal:", console_srv, re.MULTILINE):
            errors.append("compose/production: console sem a rede internal")
        if re.search(r"^\s+(edge|expedicao-public-edge):", console_srv, re.MULTILINE):
            errors.append("compose/production: console NÃO pode entrar em edge/expedicao-public-edge")
        if re.search(r"^\s+ports:", console_srv, re.MULTILINE):
            errors.append("compose/production: console NÃO pode publicar porta no host")
    if not re.search(r"^  expedicao-bff:\n(?:.*\n)*?\s+internal:\s+true", prod_compose, re.MULTILINE):
        errors.append("compose/production: rede expedicao-bff precisa continuar internal: true")
    m_ingress = re.search(
        r"^  ingress:\n(.*?)(?=^  [A-Za-z0-9_.-]+:\n|\Z)",
        prod_compose,
        flags=re.MULTILINE | re.DOTALL,
    )
    if m_ingress and "console" in _sem_comentarios(m_ingress.group(1)):
        errors.append("compose/production: ingress não pode rotear/expor o console")

    # P3.2/O1: o console Nexus não registra rotas legadas de admin, auth/2FA,
    # onboarding/convite/oauth nem organizações (router.js e router.map.js).
    rotas_proibidas = (
        "admin",
        "install",
        "onboard",
        "invite",
        "oauth",
        "oauth-callback",
        "portal-login",
        "forgot-password",
        "reset-password",
        "two-fa",
        "two-fa-settings",
        "oauth-settings",
        "oauth-apps",
        "verification",
        "confirm-email-change",
        "verify-contact",
        "organizations",
    )
    for rel_router in ("console/app/router.js", "console/router.map.js"):
        router_txt = (root / rel_router).read_text(encoding="utf-8")
        for rota in rotas_proibidas:
            if re.search(rf"this\.route\(\s*['\"]{re.escape(rota)}['\"]", router_txt):
                errors.append(f"{rel_router}: rota proibida registrada no console Nexus: {rota}")

    # JSON/manifest do console precisam ser JSON válido (não regredir com aviso
    # em comentário "//" ou vírgula final).
    console_dir = root / "console"
    for path in sorted(console_dir.rglob("*")):
        if not path.is_file() or path.suffix not in (".json", ".webmanifest"):
            continue
        if "node_modules" in path.parts or "dist" in path.parts:
            continue
        rel = path.relative_to(root).as_posix()
        try:
            json.loads(path.read_text(encoding="utf-8"))
        except json.JSONDecodeError as exc:
            errors.append(f"{rel}: JSON/manifest inválido ({exc.msg} linha {exc.lineno})")

    workflow = (root / ".github/workflows/ci.yml").read_text(encoding="utf-8")
    for needle in ("license_gate.py", "structure_gate.py", "caddy_ingress_test.py", "notices.py --check", "gitleaks", "g2-rota-caso.mjs", "validar_suite_g2.mjs --self-test", "sanitize-dist-hosts.mjs", "sbom-console.py", "linux/amd64", "linux/arm64", "ubuntu-24.04-arm", "sbom", "release-map"):
        if needle not in workflow:
            errors.append(f"ci.yml não contém o gate/etapa esperada: {needle}")
    use_re = re.compile(r"^\s*uses:\s*([^\s@]+)@([0-9a-f]{40})\b", re.MULTILINE)
    for line_no, line in enumerate(workflow.splitlines(), 1):
        if re.match(r"^\s*uses:\s*", line) and not use_re.match(line):
            errors.append(f"ci.yml:{line_no}: action não fixada por SHA de commit: {line.strip()}")

    return errors


def self_test() -> int:
    root = Path(__file__).resolve().parent.parent.parent
    copy_paths = (
        REQUIRED_PATHS
        + REQUIRED_DOCS
        + ["README.md", ".gitignore", ".dockerignore", "LICENSE", "NOTICE", "MODIFICATIONS.md", "UPSTREAM.md", "THIRD_PARTY_NOTICES.md", "compose/staging/Caddyfile", "console/app/router.js", "console/router.map.js", "console/pnpm-workspace.yaml", "console/lib/boot-screen/index.js", "console/app/initializers/load-socketcluster-client.js", "console/app/instance-initializers/load-leaflet.js", "console/app/utils/marca.js", "console/scripts/verify-index-sri.mjs", "console/scripts/verify-dist-hosts.mjs"]
        + [str(p.relative_to(root)) for p in sorted((root / "console/patches").glob("*.patch"))]
    )
    with tempfile.TemporaryDirectory() as tmp:
        work = Path(tmp) / "repo"
        work.mkdir()
        for rel in copy_paths:
            src = root / rel
            if not src.is_file():
                raise AssertionError(f"autoteste: arquivo base ausente {rel}")
            dst = work / rel
            dst.parent.mkdir(parents=True, exist_ok=True)
            shutil.copy2(src, dst)

        subprocess.run(["git", "init", "-q"], cwd=work, check=True)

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
            raise AssertionError("autoteste falhou: cópia íntegra deveria passar: " + "; ".join(check(work)))

        def caddy_admin_bad(r: Path) -> None:
            p = r / "compose/staging/Caddyfile"
            p.write_text(":8080 {\n\tadmin off\n\trespond \"x\" 200\n}\n", encoding="utf-8")

        must_fail("caddy-admin-no-site", caddy_admin_bad)

        must_fail(
            "from-sem-digest",
            lambda r: (r / "docker/Dockerfile").write_text(
                (r / "docker/Dockerfile").read_text(encoding="utf-8") + "\nFROM alpine:3.20 AS extra\n",
                encoding="utf-8",
            ),
        )
        must_fail("doc-ausente", lambda r: (r / "docs/SELF-HOST.md").unlink())

        def cors_bad(r: Path) -> None:
            p = r / "api/config/cors.php"
            text = p.read_text(encoding="utf-8")
            text2 = text.replace("'allowed_origins' => $bffOrigins,", "'allowed_origins' => ['http://localhost:4200'],")
            if text2 == text:
                raise AssertionError("autoteste: não achei allowed_origins para mutar")
            p.write_text(text2, encoding="utf-8")

        must_fail("cors-localhost", cors_bad)

        def docker_download_bad(r: Path) -> None:
            p = r / "docker/Dockerfile"
            p.write_text(p.read_text(encoding="utf-8") + "\nRUN curl -fsSL https://example.com/x.tgz -o /tmp/x.tgz\n", encoding="utf-8")

        must_fail("download-sem-checksum", docker_download_bad)

        def compose_tag_bad(r: Path) -> None:
            p = r / "compose/staging/docker-compose.yml"
            p.write_text(p.read_text(encoding="utf-8") + "\n  extra:\n    image: redis:7.4-alpine\n", encoding="utf-8")

        must_fail("imagem-sem-digest", compose_tag_bad)

        def compose_port_bad(r: Path) -> None:
            p = r / "compose/staging/docker-compose.yml"
            p.write_text(p.read_text(encoding="utf-8").replace("127.0.0.1:${INGRESS_PORT:-8088}:8080", "0.0.0.0:8088:8080"), encoding="utf-8")

        must_fail("porta-fora-de-loopback", compose_port_bad)

        def gitignore_bad(r: Path) -> None:
            p = r / ".gitignore"
            p.write_text(p.read_text(encoding="utf-8").replace("compose/staging/.env.staging\n", ""), encoding="utf-8")

        must_fail("env-staging-nao-ignorado", gitignore_bad)

        def workflow_unpinned(r: Path) -> None:
            p = r / ".github/workflows/ci.yml"
            p.write_text(p.read_text(encoding="utf-8") + "\n# uses: actions/checkout@v4\n", encoding="utf-8")

        # Linha comentada não conta; mutação real é trocar um uses por @v4.
        def workflow_unpinned_real(r: Path) -> None:
            p = r / ".github/workflows/ci.yml"
            text = p.read_text(encoding="utf-8")
            text2 = re.sub(r"(uses:\s*[^\s@]+)@[0-9a-f]{40}", r"\1@v4", text, count=1)
            if text2 == text:
                raise AssertionError("autoteste: não achei uses para mutar")
            p.write_text(text2, encoding="utf-8")

        must_fail("action-sem-sha", workflow_unpinned_real)

        def env_secret_real(r: Path) -> None:
            p = r / "compose/staging/.env.staging.example"
            p.write_text(p.read_text(encoding="utf-8") + "\nDB_PASSWORD=SenhaRealMuitoSecreta123\n", encoding="utf-8")

        must_fail("env-segredo-real", env_secret_real)

        def json_config_bad(r: Path) -> None:
            p = r / "console/fleetbase.config.json"
            p.write_text('{"_modificacao": "x",}\n', encoding="utf-8")

        must_fail("json-config-invalido", json_config_bad)

        def manifest_bad(r: Path) -> None:
            p = r / "console/public/favicon/site.webmanifest"
            p.write_text('// comentário\n{"name": "Expedição"}\n', encoding="utf-8")

        must_fail("manifest-com-comentario", manifest_bad)

        def router_admin_bad(r: Path) -> None:
            p = r / "console/app/router.js"
            p.write_text(p.read_text(encoding="utf-8") + "\nRouter.map(function () { this.route('admin'); });\n", encoding="utf-8")

        must_fail("router-admin-proibido", router_admin_bad)

        def dockerignore_upstream_bad(r: Path) -> None:
            p = r / ".dockerignore"
            p.write_text(p.read_text(encoding="utf-8").replace("!UPSTREAM.md\n", ""), encoding="utf-8")

        must_fail("dockerignore-ignora-upstream", dockerignore_upstream_bad)

        def dockerfile_sem_patches(r: Path) -> None:
            p = r / "docker/console/Dockerfile"
            text = p.read_text(encoding="utf-8")
            text2 = text.replace("COPY console/patches ./patches\n", "")
            if text2 == text:
                raise AssertionError("autoteste: não achei COPY console/patches para mutar")
            p.write_text(text2, encoding="utf-8")

        must_fail("console-sem-patches-antes-do-install", dockerfile_sem_patches)

        def console_rooturl_fixo(r: Path) -> None:
            p = r / "console/config/environment.js"
            text = p.read_text(encoding="utf-8")
            text2 = text.replace("rootURL: getenv('ROOT_URL', '/')", "rootURL: '/'")
            if text2 == text:
                raise AssertionError("autoteste: não achei rootURL para mutar")
            p.write_text(text2, encoding="utf-8")

        must_fail("console-rooturl-fixo", console_rooturl_fixo)

        def console_sem_alias(r: Path) -> None:
            p = r / "compose/production/docker-compose.yml"
            text = p.read_text(encoding="utf-8")
            text2 = text.replace("- expedicao-console", "- console-sem-alias")
            if text2 == text:
                raise AssertionError("autoteste: não achei o alias expedicao-console para mutar")
            p.write_text(text2, encoding="utf-8")

        must_fail("console-compose-sem-alias", console_sem_alias)

        def console_em_rede_publica(r: Path) -> None:
            p = r / "compose/production/docker-compose.yml"
            text = p.read_text(encoding="utf-8")
            marker = "          - expedicao-console\n"
            if marker not in text:
                raise AssertionError("autoteste: não achei o bloco de networks do console para mutar")
            p.write_text(text.replace(marker, marker + "      expedicao-public-edge: {}\n", 1), encoding="utf-8")

        must_fail("console-compose-rede-publica", console_em_rede_publica)

        def console_porta_publica(r: Path) -> None:
            p = r / "compose/production/docker-compose.yml"
            text = p.read_text(encoding="utf-8")
            marker = "          - expedicao-console\n"
            if marker not in text:
                raise AssertionError("autoteste: não achei o bloco de networks do console para mutar")
            p.write_text(text.replace(marker, marker + "    ports:\n      - \"4200:4200\"\n", 1), encoding="utf-8")

        must_fail("console-compose-porta-publica", console_porta_publica)

        def ci_sem_prefixo(r: Path) -> None:
            p = r / ".github/workflows/ci.yml"
            text = p.read_text(encoding="utf-8")
            text2 = text.replace("ROOT_URL: /app/expedicao/console/", "ROOT_URL: /").replace("ROOT_URL=/app/expedicao/console/", "ROOT_URL=/")
            if text2 == text:
                raise AssertionError("autoteste: não achei ROOT_URL no ci.yml para mutar")
            p.write_text(text2, encoding="utf-8")

        must_fail("ci-console-sem-prefixo", ci_sem_prefixo)

        def dockerfile_sem_root_url(r: Path) -> None:
            p = r / "docker/console/Dockerfile"
            text = p.read_text(encoding="utf-8")
            text2 = text.replace("ARG ROOT_URL=/\n", "")
            if text2 == text:
                raise AssertionError("autoteste: não achei ARG ROOT_URL para mutar")
            p.write_text(text2, encoding="utf-8")

        must_fail("dockerfile-sem-root-url", dockerfile_sem_root_url)

        def console_com_base(r: Path) -> None:
            p = r / "console/app/index.html"
            text = p.read_text(encoding="utf-8")
            marker = '<meta name="nexus-root-url"'
            if marker not in text:
                raise AssertionError("autoteste: não achei o meta nexus-root-url para mutar")
            p.write_text(text.replace(marker, '<base href="{{rootURL}}" />\n    ' + marker, 1), encoding="utf-8")

        must_fail("console-com-base-href", console_com_base)

        def boot_screen_sem_rooturl(r: Path) -> None:
            p = r / "console/lib/boot-screen/index.js"
            text = p.read_text(encoding="utf-8")
            text2 = text.replace("const rootPrefix = String(config.rootURL || '/').replace(/\\/+$/, '');", "const rootPrefix = '';")
            if text2 == text:
                raise AssertionError("autoteste: não achei rootPrefix no boot-screen para mutar")
            p.write_text(text2, encoding="utf-8")

        must_fail("boot-screen-sem-rooturl", boot_screen_sem_rooturl)

        def ci_com_negacao_grep(r: Path) -> None:
            p = r / ".github/workflows/ci.yml"
            text = p.read_text(encoding="utf-8")
            p.write_text(text + "\n          ! grep -q x dist/index.html\n", encoding="utf-8")

        must_fail("ci-negacao-grep", ci_com_negacao_grep)

        def sanitize_sem_gate_integrity(r: Path) -> None:
            p = r / "console/scripts/sanitize-dist-hosts.mjs"
            text = p.read_text(encoding="utf-8")
            text2 = text.replace("asset local sem integrity", "asset local x")
            if text2 == text:
                raise AssertionError("autoteste: não achei o gate de integrity no sanitize para mutar")
            p.write_text(text2, encoding="utf-8")

        must_fail("sanitize-sem-gate-integrity", sanitize_sem_gate_integrity)

    print("structure_gate self-test OK: cópia íntegra passa; 25 mutações proibidas reprovam.")
    return 0


def main() -> int:
    if "--self-test" in sys.argv:
        return self_test()
    root = Path(sys.argv[1]).resolve() if len(sys.argv) > 1 else ROOT
    problems = check(root)
    if problems:
        for p in problems:
            print(f"FAIL structure_gate: {p}", file=sys.stderr)
        return 1
    print(f"OK structure_gate: {len(REQUIRED_DOCS)} docs, digests, checksums, gitignore, CORS, SECURITY e ci.yml conferem.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
