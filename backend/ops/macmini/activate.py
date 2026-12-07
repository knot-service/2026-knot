"""Switch both loopback services together and restore the previous release on failure."""

import json
import os
import re
import subprocess
import sys
import time
import urllib.error
import urllib.request
from pathlib import Path

from service import HOME

DOMAIN = f"gui/{os.getuid()}"


def select_release(directory):
    tmp = HOME / ".next-release"
    tmp.unlink(missing_ok=True)
    tmp.symlink_to(directory, target_is_directory=True)
    tmp.replace(HOME / "current")


def restart():
    for service in ("ai", "backend"):
        label = "kr.knot.production." + service
        target = f"{DOMAIN}/{label}"
        if subprocess.run(["launchctl", "print", target], capture_output=True).returncode:
            plist = Path.home() / "Library/LaunchAgents" / (label + ".plist")
            subprocess.run(["launchctl", "bootstrap", DOMAIN, str(plist)], check=True)
        subprocess.run(["launchctl", "kickstart", "-k", target], check=True)


def wait_for_services():
    token = json.loads((HOME / "config/ai.json").read_text())["AI_APP_TOKEN"]
    pending = {
        "backend": urllib.request.Request("http://127.0.0.1:18080/actuator/health"),
        "ai": urllib.request.Request("http://127.0.0.1:18768/health", headers={"Authorization": "Bearer " + token}),
    }
    deadline = time.monotonic() + 100
    while pending and time.monotonic() < deadline:
        for service, request in list(pending.items()):
            try:
                with urllib.request.urlopen(request, timeout=3) as response:
                    if json.load(response).get("status") == "UP":
                        del pending[service]
            except (OSError, ValueError):
                pass
        if pending:
            time.sleep(2)
    if pending:
        raise RuntimeError("Health check failed for " + ", ".join(pending))


def activate(sha):
    if not re.fullmatch("[0-9a-f]{40}", sha):
        raise ValueError("invalid commit SHA")
    release = HOME / "releases" / sha
    for required in ("backend.jar", "ai.jar", "runner/package.json"):
        if not (release / required).is_file():
            raise RuntimeError("incomplete release")
    current = HOME / "current"
    previous = current.resolve() if current.is_symlink() else None
    select_release(release)
    try:
        restart()
        wait_for_services()
    except Exception:
        if previous and previous != release:
            select_release(previous)
            restart()
            wait_for_services()
        else:
            for service in ("ai", "backend"):
                subprocess.run(["launchctl", "bootout", f"{DOMAIN}/kr.knot.production.{service}"], check=False)
            if previous is None:
                current.unlink(missing_ok=True)
        raise
    print(f"Backend and AI are healthy at {sha}", flush=True)


if __name__ == "__main__":
    activate(sys.argv[1])
