#!/usr/bin/env python3
"""Guarda das tags imutáveis do GHCR e publicação do release-map.

Regra: o run de `main` é o único que publica as tags de digest/commit
(`sha-<commit>` e `sha-<commit>-<arch>`). O run de tag (`vX.Y.Z`) nunca
recompila nem re-tagueia `sha-<commit>`: apenas confere o digest real do GHCR
contra `release-map/sha-<commit>.json`, cria a tag de versão a partir desse
digest (ou confirma que já aponta para o mesmo digest) e grava o mapa da tag.

Uso:
  python3 scripts/ci/ghcr_release.py --self-test
  python3 scripts/ci/ghcr_release.py verify-and-tag ...
  python3 scripts/ci/ghcr_release.py guard-absent ...
  python3 scripts/ci/ghcr_release.py guard-map ...
  python3 scripts/ci/ghcr_release.py sync-commit-map ...
"""
from __future__ import annotations

import argparse
import datetime
import json
import os
import re
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent.parent
DEFAULT_REPO_URL = "https://github.com/spiesdan/nexus-expedicao"
DIGEST_RE = re.compile(r"^sha256:[0-9a-f]{64}$")
COMMIT_RE = re.compile(r"^[0-9a-f]{40}$")
NOTES = "Imagens publicadas pelo CI do repositorio; deploy fixa o digest (@sha256). Nunca usar latest."


class ReleaseError(RuntimeError):
    """Erro de guarda: a operação recusada não deve seguir."""


class DockerRegistry:
    """Acesso ao GHCR via `docker buildx imagetools` (inspect/create)."""

    def inspect(self, ref: str):
        proc = subprocess.run(
            ["docker", "buildx", "imagetools", "inspect", ref, "--format", "{{.Manifest.Digest}}"],
            capture_output=True,
            text=True,
        )
        if proc.returncode != 0:
            err = (proc.stderr or proc.stdout or "").lower()
            missing = (
                "not found",
                "manifest unknown",
                "manifest invalid",
                "no such manifest",
                "404",
                "name unknown",
            )
            if any(token in err for token in missing):
                return None
            raise ReleaseError("falha ao inspecionar %s: %s" % (ref, proc.stderr.strip()))
        digest = proc.stdout.strip()
        validate_digest(digest, "digest de %s" % ref)
        return digest

    def tag_from_digest(self, repo: str, tag: str, digest: str) -> None:
        validate_digest(digest, "digest de origem")
        guard_target_version(tag)
        proc = subprocess.run(
            [
                "docker",
                "buildx",
                "imagetools",
                "create",
                "-t",
                "%s:%s" % (repo, tag),
                "%s@%s" % (repo, digest),
            ],
            capture_output=True,
            text=True,
        )
        if proc.returncode != 0:
            raise ReleaseError(
                "falha ao apontar %s:%s para %s: %s"
                % (repo, tag, digest, proc.stderr.strip())
            )


def validate_digest(value, label: str) -> str:
    if not isinstance(value, str) or not DIGEST_RE.match(value):
        raise ReleaseError("%s inválido: %r" % (label, value))
    return value


def validate_commit(commit_sha: str) -> str:
    if not isinstance(commit_sha, str) or not COMMIT_RE.match(commit_sha):
        raise ReleaseError("commit sha inválido: %r" % (commit_sha,))
    return commit_sha


def guard_target_version(tag: str, commit_sha: str = "") -> str:
    """Recusa qualquer tentativa de criar/mover tag de digest/commit."""
    if not isinstance(tag, str) or not tag:
        raise ReleaseError("tag de destino vazia")
    if tag.startswith("sha-") or (commit_sha and tag == "sha-%s" % commit_sha):
        raise ReleaseError(
            "recusado: %s é tag de digest/commit e não pode ser re-tagueada" % tag
        )
    if not re.match(r"^v[0-9][0-9A-Za-z._-]*$", tag):
        raise ReleaseError("tag de versão fora do padrão vX.Y.Z: %r" % (tag,))
    return tag


def guard_absent(registry, images, tags) -> None:
    """Falha se qualquer tag imutável já existir no GHCR."""
    found = []
    for image in images:
        for tag in tags:
            ref = "%s:%s" % (image, tag)
            if registry.inspect(ref) is not None:
                found.append(ref)
    if found:
        raise ReleaseError(
            "tag(s) imutável(is) já existe(m) no GHCR; não sobrescreve: %s"
            % ", ".join(found)
        )


def validate_commit_map(commit_map, commit_sha: str) -> dict:
    if not isinstance(commit_map, dict) or commit_map.get("schema") != 1:
        raise ReleaseError("mapa do commit com schema inválido")
    if commit_map.get("commit") != commit_sha:
        raise ReleaseError(
            "mapa pertence a outro commit: %r != %s"
            % (commit_map.get("commit"), commit_sha)
        )
    if commit_map.get("version") != "sha-%s" % commit_sha:
        raise ReleaseError(
            "mapa do commit com version inesperada: %r" % (commit_map.get("version"),)
        )
    images = commit_map.get("images")
    if not isinstance(images, dict):
        raise ReleaseError("mapa do commit sem campo images")
    for key in ("api", "socket", "console"):
        entry = images.get(key)
        if not isinstance(entry, dict):
            raise ReleaseError("mapa do commit sem imagem %s" % key)
        validate_digest(entry.get("digest"), "digest %s do mapa" % key)
    return commit_map


def verify_and_tag(
    version: str,
    commit_sha: str,
    commit_map: dict,
    api_repo: str,
    socket_repo: str,
    console_repo: str,
    registry,
    run_id: str,
    run_url: str,
    repo_url: str = DEFAULT_REPO_URL,
    now: str | None = None,
) -> dict:
    """Confere GHCR contra o mapa sha-<commit> e aponta a tag de versão."""
    validate_commit(commit_sha)
    guard_target_version(version, commit_sha)
    commit_map = validate_commit_map(commit_map, commit_sha)
    commit_tag = "sha-%s" % commit_sha
    repos = {"api": api_repo, "socket": socket_repo, "console": console_repo}
    expected = {
        "api": commit_map["images"]["api"]["digest"],
        "socket": commit_map["images"]["socket"]["digest"],
        "console": commit_map["images"]["console"]["digest"],
    }
    actual = {}
    for key, repo in repos.items():
        digest = registry.inspect("%s:%s" % (repo, commit_tag))
        if digest is None:
            raise ReleaseError(
                "tag %s:%s não existe no GHCR; o build da main precisa publicá-la antes"
                % (repo, commit_tag)
            )
        if digest != expected[key]:
            raise ReleaseError(
                "digest divergente para %s: GHCR=%s mapa=%s"
                % (repo + ":" + commit_tag, digest, expected[key])
            )
        actual[key] = digest

    for key, repo in repos.items():
        digest = actual[key]
        version_ref = "%s:%s" % (repo, version)
        current = registry.inspect(version_ref)
        if current is None:
            registry.tag_from_digest(repo, version, digest)
        elif current != digest:
            raise ReleaseError(
                "tag de versão %s já existe com outro digest (%s != %s); não move tag"
                % (version_ref, current, digest)
            )
        after = registry.inspect(version_ref)
        if after != digest:
            raise ReleaseError(
                "tag de versão %s não confirma o digest %s (obtido %r)"
                % (version_ref, digest, after)
            )
        # Prova que a tag de commit continua no mesmo digest (nunca foi reescrita).
        if registry.inspect("%s:%s" % (repo, commit_tag)) != digest:
            raise ReleaseError(
                "a tag imutável %s:%s mudou de digest durante a publicação"
                % (repo, commit_tag)
            )

    built_at = now or datetime.datetime.now(datetime.timezone.utc).strftime(
        "%Y-%m-%dT%H:%M:%SZ"
    )
    images = {}
    for key, repo in repos.items():
        digest = actual[key]
        images[key] = {
            "tags": [
                "%s:%s" % (repo, commit_tag),
                "%s:%s" % (repo, version),
            ],
            "digest": digest,
            "image": "%s@%s" % (repo, digest),
            "sbom": "sbom-%s.cyclonedx.json" % key,
        }
    return {
        "schema": 1,
        "repo": repo_url,
        "version": version,
        "git_tag": version,
        "commit": commit_sha,
        "ref": "refs/tags/%s" % version,
        "run_id": str(run_id),
        "run_url": run_url,
        "built_at": built_at,
        "images": images,
        "notes": NOTES,
    }


def canonical_json(data) -> str:
    return json.dumps(data, sort_keys=True, ensure_ascii=False, separators=(",", ":"))


def _map_identity(data: dict) -> str:
    """Campos imutáveis do mapa (ignora run_id/run_url/built_at de um re-run)."""
    images = {}
    for key in ("api", "socket", "console"):
        entry = (data.get("images") or {}).get(key) or {}
        images[key] = {
            field: entry.get(field)
            for field in ("tags", "digest", "image", "sbom")
        }
    return canonical_json(
        {
            "schema": data.get("schema"),
            "repo": data.get("repo"),
            "version": data.get("version"),
            "git_tag": data.get("git_tag"),
            "commit": data.get("commit"),
            "ref": data.get("ref"),
            "images": images,
        }
    )


def guard_map(existing_path: Path, incoming_path: Path) -> None:
    if not existing_path.exists():
        return
    try:
        existing = json.loads(existing_path.read_text(encoding="utf-8"))
        incoming = json.loads(incoming_path.read_text(encoding="utf-8"))
    except Exception as exc:  # noqa: BLE001
        raise ReleaseError("falha ao ler mapa existente/novo: %s" % exc)
    if _map_identity(existing) != _map_identity(incoming):
        raise ReleaseError(
            "mapa %s já existe com conteúdo diferente; não sobrescreve"
            % existing_path.name
        )


def sync_commit_map(
    existing: dict,
    api_repo: str,
    socket_repo: str,
    console_repo: str,
    registry,
    note: str = "",
) -> dict:
    """Atualiza um mapa de commit com o estado real das tags sha-<commit> no GHCR."""
    commit_sha = validate_commit(existing.get("commit", ""))
    version = "sha-%s" % commit_sha
    if existing.get("version") != version:
        raise ReleaseError("sync-commit-map só aceita mapa version %s" % version)
    updated = json.loads(json.dumps(existing))
    for key, repo in (("api", api_repo), ("socket", socket_repo), ("console", console_repo)):
        digest = registry.inspect("%s:%s" % (repo, version))
        if digest is None:
            raise ReleaseError("tag %s:%s não existe no GHCR" % (repo, version))
        entry = updated.setdefault("images", {}).setdefault(key, {})
        entry["tags"] = ["%s:%s" % (repo, version)]
        entry["digest"] = digest
        entry["image"] = "%s@%s" % (repo, digest)
        entry.setdefault("sbom", "sbom-%s.cyclonedx.json" % key)
    if note:
        notes = updated.get("notes") or ""
        updated["notes"] = "%s %s" % (notes, note) if notes else note
    return updated


def _job_block(workflow: str, name: str) -> str:
    lines = workflow.splitlines()
    start = None
    for idx, line in enumerate(lines):
        if re.match(r"^  %s:\s*$" % re.escape(name), line):
            start = idx
            break
    if start is None:
        raise ReleaseError("job %s não encontrado no workflow" % name)
    end = len(lines)
    for idx in range(start + 1, len(lines)):
        if re.match(r"^  [A-Za-z0-9_-][A-Za-z0-9_-]*:\s*$", lines[idx]):
            end = idx
            break
    return "\n".join(lines[start:end])


def _job_conditions(block: str) -> list:
    return [
        line.strip()
        for line in block.splitlines()
        if re.match(r"^    if:", line)
    ]


def check_workflow_safety(path: Path | None = None) -> None:
    """Guarda estática: build/tag de commit só em main; tag run só verifica/aponta."""
    path = path or (ROOT / ".github/workflows/ci.yml")
    workflow = path.read_text(encoding="utf-8")
    images = _job_block(workflow, "images")
    merge = _job_block(workflow, "merge")
    main_map = _job_block(workflow, "release-map")
    tag_verify = _job_block(workflow, "tag-verify")
    tag_map = _job_block(workflow, "release-map-tag")

    for name, block in (("images", images), ("merge", merge), ("release-map", main_map)):
        conds = _job_conditions(block)
        if not conds or any("refs/tags/v" in cond for cond in conds):
            raise ReleaseError("job %s ainda pode rodar em tag e recompilar/re-taguear" % name)
        if not all("refs/heads/main" in cond for cond in conds):
            raise ReleaseError("job %s precisa ficar restrito à main" % name)
    for name, block in (("tag-verify", tag_verify), ("release-map-tag", tag_map)):
        if "build-push-action" in block:
            raise ReleaseError("job %s não pode recompilar imagem" % name)
        for line in block.splitlines():
            if "imagetools create" in line and ":sha-" in line:
                raise ReleaseError("job %s tenta criar/re-taguear tag sha-*" % name)
    conds = _job_conditions(tag_verify)
    if not conds or not all(
        "startsWith(github.ref, 'refs/tags/v')" in cond for cond in conds
    ):
        raise ReleaseError("job tag-verify precisa rodar somente em tag v*")
    if "release-map/${COMMIT_TAG}.json" not in tag_verify:
        raise ReleaseError("tag-verify precisa ler o mapa sha-<commit> publicado pela main")
    if "imagetools inspect" not in tag_verify or "imagetools create" not in tag_verify:
        raise ReleaseError("tag-verify precisa verificar o GHCR e apontar só a tag de versão")
    if "ghcr_release.py guard-absent" not in images or "ghcr_release.py guard-absent" not in merge:
        raise ReleaseError("build da main precisa da guarda guard-absent antes de publicar")
    if "ghcr_release.py --self-test" not in workflow:
        raise ReleaseError("CI precisa rodar o autoteste negativo de ghcr_release.py")


class FakeRegistry:
    """Registro em memória para o autoteste negativo (sem rede/GHCR)."""

    def __init__(self, refs=None):
        self.refs = dict(refs or {})
        self.created = []
        self.deleted = []

    def inspect(self, ref: str):
        return self.refs.get(ref)

    def tag_from_digest(self, repo: str, tag: str, digest: str) -> None:
        validate_digest(digest, "digest de origem")
        guard_target_version(tag)
        self.refs["%s:%s" % (repo, tag)] = digest
        self.created.append((repo, tag, digest))


def _assert_raises(fn, label: str) -> None:
    try:
        fn()
    except ReleaseError:
        return
    raise AssertionError("autoteste falhou: esperava recusa em %s" % label)


def run_self_test() -> None:
    commit = "a" * 40
    api_repo = "ghcr.io/spiesdan/nexus-expedicao-api"
    socket_repo = "ghcr.io/spiesdan/nexus-expedicao-socket"
    console_repo = "ghcr.io/spiesdan/nexus-expedicao-console"
    api_digest = "sha256:" + "1" * 64
    socket_digest = "sha256:" + "2" * 64
    console_digest = "sha256:" + "7" * 64
    commit_tag = "sha-%s" % commit
    base_map = {
        "schema": 1,
        "version": commit_tag,
        "commit": commit,
        "images": {
            "api": {"digest": api_digest, "tags": ["%s:%s" % (api_repo, commit_tag)]},
            "socket": {"digest": socket_digest, "tags": ["%s:%s" % (socket_repo, commit_tag)]},
            "console": {"digest": console_digest, "tags": ["%s:%s" % (console_repo, commit_tag)]},
        },
    }

    # 1) Caminho feliz: só cria a tag de versão a partir do digest e preserva sha-<commit>.
    reg = FakeRegistry(
        {
            "%s:%s" % (api_repo, commit_tag): api_digest,
            "%s:%s" % (socket_repo, commit_tag): socket_digest,
            "%s:%s" % (console_repo, commit_tag): console_digest,
        }
    )
    out = verify_and_tag(
        "v1.2.3", commit, base_map, api_repo, socket_repo, console_repo, reg,
        run_id="123", run_url="https://example/run/123", now="2026-01-01T00:00:00Z",
    )
    assert out["images"]["api"]["digest"] == api_digest
    assert reg.refs["%s:v1.2.3" % api_repo] == api_digest
    assert reg.refs["%s:v1.2.3" % socket_repo] == socket_digest
    assert reg.refs["%s:v1.2.3" % console_repo] == console_digest
    assert reg.refs["%s:%s" % (api_repo, commit_tag)] == api_digest
    assert reg.created == [
        (api_repo, "v1.2.3", api_digest),
        (socket_repo, "v1.2.3", socket_digest),
        (console_repo, "v1.2.3", console_digest),
    ]

    # 2) NEGATIVO: tentativa de re-taguear sha-<commit> falha e não cria nada.
    created_before = list(reg.created)
    _assert_raises(
        lambda: verify_and_tag(
            commit_tag, commit, base_map, api_repo, socket_repo, console_repo, reg,
            run_id="123", run_url="https://example/run/123",
        ),
        "re-taguear sha-<commit> via verify-and-tag",
    )
    _assert_raises(
        lambda: reg.tag_from_digest(api_repo, commit_tag, api_digest),
        "re-taguear sha-<commit> via tag_from_digest",
    )
    assert reg.created == created_before

    # 3) NEGATIVO: tag de versão já existente com outro digest não é movida.
    reg2 = FakeRegistry(
        {
            "%s:%s" % (api_repo, commit_tag): api_digest,
            "%s:%s" % (socket_repo, commit_tag): socket_digest,
            "%s:%s" % (console_repo, commit_tag): console_digest,
            "%s:v1.2.3" % api_repo: "sha256:" + "9" * 64,
        }
    )
    _assert_raises(
        lambda: verify_and_tag(
            "v1.2.3", commit, base_map, api_repo, socket_repo, console_repo, reg2,
            run_id="123", run_url="https://example/run/123",
        ),
        "mover tag de versão para outro digest",
    )
    assert reg2.created == []

    # 4) NEGATIVO: digest do GHCR divergente do mapa sha-<commit> falha antes de tag.
    reg3 = FakeRegistry(
        {
            "%s:%s" % (api_repo, commit_tag): "sha256:" + "3" * 64,
            "%s:%s" % (socket_repo, commit_tag): socket_digest,
            "%s:%s" % (console_repo, commit_tag): console_digest,
            "%s:v1.2.3" % api_repo: api_digest,
        }
    )
    _assert_raises(
        lambda: verify_and_tag(
            "v1.2.3", commit, base_map, api_repo, socket_repo, console_repo, reg3,
            run_id="123", run_url="https://example/run/123",
        ),
        "digest divergente do mapa",
    )
    assert reg3.created == []

    # 5) Idempotente: tag de versão já no mesmo digest não recria.
    reg4 = FakeRegistry(
        {
            "%s:%s" % (api_repo, commit_tag): api_digest,
            "%s:%s" % (socket_repo, commit_tag): socket_digest,
            "%s:%s" % (console_repo, commit_tag): console_digest,
            "%s:v1.2.3" % api_repo: api_digest,
            "%s:v1.2.3" % socket_repo: socket_digest,
            "%s:v1.2.3" % console_repo: console_digest,
        }
    )
    verify_and_tag(
        "v1.2.3", commit, base_map, api_repo, socket_repo, console_repo, reg4,
        run_id="123", run_url="https://example/run/123",
    )
    assert reg4.created == []

    # 6) Guarda de presença: main não sobrescreve sha-<commit> já publicado.
    reg5 = FakeRegistry({"%s:%s" % (api_repo, commit_tag): api_digest})
    _assert_raises(
        lambda: guard_absent(reg5, [api_repo, socket_repo, console_repo], [commit_tag]),
        "publicar sha-<commit> já existente",
    )
    guard_absent(FakeRegistry(), [api_repo, socket_repo, console_repo], [commit_tag])

    # 7) Mapa imutável: existente igual passa; diferente falha.
    import tempfile

    with tempfile.TemporaryDirectory() as tmp:
        existing = Path(tmp) / "existing.json"
        incoming = Path(tmp) / "incoming.json"
        incoming.write_text(json.dumps(base_map), encoding="utf-8")
        guard_map(existing, incoming)  # ausente = ok
        existing.write_text(json.dumps(base_map), encoding="utf-8")
        guard_map(existing, incoming)
        rerun = dict(base_map)
        rerun["built_at"] = "2026-12-31T00:00:00Z"
        rerun["run_id"] = "999"
        rerun["run_url"] = "https://example/run/999"
        incoming.write_text(json.dumps(rerun), encoding="utf-8")
        guard_map(existing, incoming)  # re-run com mesmo digest pode repetir
        changed = dict(base_map)
        changed["images"] = json.loads(json.dumps(base_map["images"]))
        changed["images"]["api"]["digest"] = "sha256:" + "4" * 64
        incoming.write_text(json.dumps(changed), encoding="utf-8")
        _assert_raises(lambda: guard_map(existing, incoming), "sobrescrever mapa divergente")

    # 8) sync-commit-map regenera a partir do estado real do GHCR.
    reg6 = FakeRegistry(
        {
            "%s:%s" % (api_repo, commit_tag): "sha256:" + "5" * 64,
            "%s:%s" % (socket_repo, commit_tag): "sha256:" + "6" * 64,
            "%s:%s" % (console_repo, commit_tag): "sha256:" + "8" * 64,
        }
    )
    synced = sync_commit_map(base_map, api_repo, socket_repo, console_repo, reg6, note="realinhado")
    assert synced["images"]["api"]["digest"] == "sha256:" + "5" * 64
    assert synced["images"]["socket"]["image"].endswith("sha256:" + "6" * 64)
    assert synced["images"]["console"]["image"].endswith("sha256:" + "8" * 64)
    assert "realinhado" in synced["notes"]

    # 9) Guarda estática do workflow.
    check_workflow_safety()
    print("autoteste ghcr_release OK: re-taguear sha-<commit> é recusado e testado")


def _cmd_verify_and_tag(args) -> int:
    commit_map = json.loads(Path(args.map_file).read_text(encoding="utf-8"))
    registry = DockerRegistry()
    out = verify_and_tag(
        args.version,
        args.commit_sha,
        commit_map,
        args.api_repo,
        args.socket_repo,
        args.console_repo,
        registry,
        run_id=args.run_id,
        run_url=args.run_url,
        repo_url=args.repo_url,
    )
    text = json.dumps(out, indent=2, ensure_ascii=False) + "\n"
    Path(args.output).parent.mkdir(parents=True, exist_ok=True)
    Path(args.output).write_text(text, encoding="utf-8")
    print(text)
    return 0


def _cmd_guard_absent(args) -> int:
    guard_absent(DockerRegistry(), args.image, args.tag)
    print("guarda GHCR OK: tags ausentes: %s" % ", ".join(args.tag))
    return 0


def _cmd_guard_map(args) -> int:
    guard_map(Path(args.existing), Path(args.incoming))
    print("mapa imutável OK: %s" % Path(args.existing).name)
    return 0


def _cmd_sync_commit_map(args) -> int:
    existing = json.loads(Path(args.existing).read_text(encoding="utf-8"))
    updated = sync_commit_map(
        existing, args.api_repo, args.socket_repo, args.console_repo, DockerRegistry(), note=args.note
    )
    text = json.dumps(updated, indent=2, ensure_ascii=False) + "\n"
    Path(args.output).parent.mkdir(parents=True, exist_ok=True)
    Path(args.output).write_text(text, encoding="utf-8")
    print(text)
    return 0


def main(argv=None) -> int:
    if argv is None:
        argv = sys.argv[1:]
    if argv == ["--self-test"]:
        try:
            run_self_test()
        except ReleaseError as exc:
            print("ERRO: %s" % exc, file=sys.stderr)
            return 1
        return 0
    parser = argparse.ArgumentParser(description=__doc__)
    sub = parser.add_subparsers(dest="cmd", required=True)
    sub.add_parser("self-test")

    p_verify = sub.add_parser("verify-and-tag")
    p_verify.add_argument("--version", required=True)
    p_verify.add_argument("--commit-sha", required=True)
    p_verify.add_argument("--map-file", required=True)
    p_verify.add_argument("--api-repo", required=True)
    p_verify.add_argument("--socket-repo", required=True)
    p_verify.add_argument("--console-repo", required=True)
    p_verify.add_argument("--output", required=True)
    p_verify.add_argument("--run-id", default=os.environ.get("GITHUB_RUN_ID", ""))
    p_verify.add_argument("--run-url", default="")
    p_verify.add_argument("--repo-url", default=DEFAULT_REPO_URL)

    p_absent = sub.add_parser("guard-absent")
    p_absent.add_argument("--image", action="append", required=True)
    p_absent.add_argument("--tag", action="append", required=True)

    p_guard = sub.add_parser("guard-map")
    p_guard.add_argument("--existing", required=True)
    p_guard.add_argument("--incoming", required=True)

    p_sync = sub.add_parser("sync-commit-map")
    p_sync.add_argument("--existing", required=True)
    p_sync.add_argument("--output", required=True)
    p_sync.add_argument("--api-repo", required=True)
    p_sync.add_argument("--socket-repo", required=True)
    p_sync.add_argument("--console-repo", required=True)
    p_sync.add_argument("--note", default="")

    args = parser.parse_args(argv)
    try:
        if args.cmd == "self-test":
            run_self_test()
        elif args.cmd == "verify-and-tag":
            _cmd_verify_and_tag(args)
        elif args.cmd == "guard-absent":
            _cmd_guard_absent(args)
        elif args.cmd == "guard-map":
            _cmd_guard_map(args)
        elif args.cmd == "sync-commit-map":
            _cmd_sync_commit_map(args)
        else:
            raise ReleaseError("subcomando desconhecido: %s" % args.cmd)
    except ReleaseError as exc:
        print("ERRO: %s" % exc, file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
