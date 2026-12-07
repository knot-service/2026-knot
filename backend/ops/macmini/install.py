"""Install user launch agents for the release poller and two loopback services."""

import os
import plistlib
import shutil
import subprocess
import sys
from pathlib import Path

from service import HOME


def install(start_poller):
    here = Path(__file__).resolve().parent
    deploy = HOME / "deploy"
    logs = HOME / "logs"
    agents = Path.home() / "Library/LaunchAgents"
    domain = f"gui/{os.getuid()}"
    os.umask(0o077)
    for directory in (deploy, logs, agents, HOME / "ai-work", HOME / "releases"):
        directory.mkdir(exist_ok=True, parents=True)
    for filename in ("activate.py", "service.py", "poll.py"):
        if (here / filename).is_file() and (here / filename) != deploy / filename:
            shutil.copy2(here / filename, deploy / filename)
    names = ["backend", "ai"] + (["deploy"] if start_poller else [])
    for service in names:
        label = f"kr.knot.production.{service}"
        path = agents / (label + ".plist")
        args = [sys.executable, str(deploy / "service.py"), service]
        scheduling = {"RunAtLoad": True, "KeepAlive": True}
        if service == "deploy":
            args = [sys.executable, str(deploy / "poll.py")]
            scheduling = {"RunAtLoad": True, "StartInterval": 30}
        settings = {
            "Label": label, "ProgramArguments": args,
            "EnvironmentVariables": {"PATH": "/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin", "LANG": "en_US.UTF-8"},
            "StandardOutPath": str(logs / (service + ".log")),
            "StandardErrorPath": str(logs / (service + ".log")),
            "ThrottleInterval": 15, "Umask": 0o077, **scheduling,
        }
        data = plistlib.dumps(settings)
        if not path.exists() or path.read_bytes() != data:
            subprocess.run(["launchctl","bootout",f"{domain}/{label}"], capture_output=True)
            path.write_bytes(data)
        loaded = subprocess.run(["launchctl","print",f"{domain}/{label}"],capture_output=True)
        if loaded.returncode:
            subprocess.run(["launchctl","bootstrap",domain,str(path)],check=True)


if __name__ == "__main__":
    install("--enable-pull" in sys.argv)
