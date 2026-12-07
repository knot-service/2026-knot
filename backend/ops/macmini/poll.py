"""Deploy a commit only when CI has marked the current main revision as verified."""

import fcntl
import os
from pathlib import Path
import re
import shlex
import shutil
import subprocess
import tempfile

from activate import activate
from service import HOME

REPOSITORY = "git@github.com:knot-service/2026-knot.git"
MAIN = "refs/heads/main"
VERIFIED = "refs/heads/production/macmini-verified"


def git(*args, cwd=None):
    return subprocess.check_output(["git", *args], text=True, cwd=cwd).strip()


def stage_release(sha):
    cache = HOME / "deploy/source"
    if not cache.exists():
        # Keep incomplete downloads retryable without modifying any running release.
        with tempfile.TemporaryDirectory(dir=cache.parent) as staging:
            clone = Path(staging) / "source"
            git("clone", "--filter=blob:none", "--no-checkout", "--single-branch", "--depth=1",
                "--branch", "main", REPOSITORY, str(clone))
            git("sparse-checkout", "set", "backend", "ai-server", cwd=clone)
            clone.rename(cache)
    git("fetch", "--depth=1", "origin", MAIN, cwd=cache)
    if git("rev-parse", "FETCH_HEAD", cwd=cache) != sha:
        return False
    git("checkout", "--detach", sha, cwd=cache)
    target = HOME / "releases" / sha
    if target.exists():
        return True
    with tempfile.TemporaryDirectory(dir=target.parent) as staging:
        release = Path(staging) / "release"
        release.mkdir()
        for module, artifact in (("backend", "backend.jar"), ("ai-server", "ai.jar")):
            work = cache / module
            subprocess.run(["./gradlew", "--max-workers=2", "clean", "bootJar"], cwd=work, check=True)
            jars = [p for p in (work / "build/libs").glob("*.jar") if not p.name.endswith("-plain.jar")]
            if len(jars) != 1:
                raise RuntimeError("expected one boot jar for " + module)
            shutil.copyfile(jars[0], release / artifact)
        runner = release / "runner"
        shutil.copytree(cache / "ai-server/runner", runner, ignore=shutil.ignore_patterns("node_modules"))
        subprocess.run(["corepack", "pnpm", "install", "--frozen-lockfile"], cwd=runner, check=True)
        release.rename(target)
    return True


def poll():
    os.umask(0o077)
    deploy = HOME / "deploy"
    os.environ["GIT_SSH_COMMAND"] = shlex.join([
        "ssh", "-F", "/dev/null", "-o", "BatchMode=yes", "-o", "IdentitiesOnly=yes",
        "-o", "StrictHostKeyChecking=yes", "-o", f'UserKnownHostsFile="{deploy / "github-known-hosts"}"',
        "-i", str(deploy / "github-readonly"),
    ])
    with (deploy / "poll.lock").open("a") as lock:
        try:
            fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        except BlockingIOError:
            return
        tips = {ref: sha for sha, ref in (line.split() for line in git("ls-remote", REPOSITORY, MAIN, VERIFIED).splitlines())}
        sha = tips.get(VERIFIED)
        if not sha or sha != tips.get(MAIN) or not re.fullmatch("[0-9a-f]{40}", sha):
            return
        marker = deploy / "healthy-sha"
        if marker.exists() and marker.read_text().strip() == sha and (HOME / "current").resolve() == HOME / "releases" / sha:
            return
        if stage_release(sha) and git("ls-remote", REPOSITORY, MAIN).split()[0] == sha:
            activate(sha)
            temporary = marker.with_suffix(".tmp")
            temporary.write_text(sha + "\n")
            temporary.replace(marker)


if __name__ == "__main__":
    poll()
