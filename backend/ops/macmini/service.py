"""Launch one service using the selected release and host-owned configuration."""

import json
import os
import sys
import socket
import subprocess
import time
from pathlib import Path

HOME = Path.home() / "Library/Application Support/KnotProduction"
REGION = "ap-northeast-2"


def wait_for_database():
    for attempt in range(60):
        try:
            with socket.create_connection(("127.0.0.1", 25432), timeout=2):
                return
        except OSError:
            if attempt == 0:
                subprocess.run(["/Applications/Docker.app/Contents/Resources/bin/docker",
                                "desktop", "start", "--detach"], check=False, timeout=45)
            time.sleep(2)
    raise RuntimeError("local Docker database did not start")


def main(service):
    release = (HOME / "current").resolve(strict=True)
    config = HOME / "config"
    settings = json.loads((config / (service + ".json")).read_text())
    if service == "backend":
        wait_for_database()
        settings.update({
            key: (config / "db" / key).read_text().rstrip("\n")
            for key in ("DB_URL", "DB_USERNAME", "DB_PASSWORD")
        })
        settings.update({
            "SERVER_ADDRESS": "127.0.0.1",
            "SERVER_PORT": "18080",
            "AWS_PROFILE": "knot-production",
            "AWS_SHARED_CREDENTIALS_FILE": str(HOME / "aws/credentials"),
            "AWS_REGION": REGION,
            "AWS_EC2_METADATA_DISABLED": "true",
            "TRANSCRIPTION_BASE_URL": "http://127.0.0.1:18768",
        })
    elif service == "ai":
        settings.update({
            "AI_PORT": "18768",
            "AI_WORK_DIRECTORY": str(HOME / "ai-work"),
            "AI_RUNNER_DIRECTORY": str(release / "runner"),
        })
    else:
        raise ValueError("unknown service")
    os.chdir(release)
    env = dict(os.environ, **settings)
    os.execve("/usr/bin/java", ["java", "-jar", str(release / (service + ".jar"))], env)


if __name__ == "__main__":
    main(sys.argv[1])
