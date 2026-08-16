#!/usr/bin/env python3
"""Deploy an already-provisioned XAI server using SSH keys only.

Required environment variable: XAI_DEPLOY_HOST
Optional variables: XAI_DEPLOY_USER, XAI_DEPLOY_KEY, XAI_DEPLOY_APP_DIR.

The script never reads, packages, prints, or uploads .env files or credentials.
The server must already contain its production .env and systemd service.
"""

from __future__ import annotations

import io
import os
import shlex
import tarfile
from pathlib import Path


REPO_ROOT = Path(__file__).resolve().parent.parent
HOST = os.environ.get("XAI_DEPLOY_HOST", "").strip()
USER = os.environ.get("XAI_DEPLOY_USER", "sahiladmin").strip()
KEY_PATH = os.environ.get("XAI_DEPLOY_KEY", "").strip()
APP_DIR = os.environ.get("XAI_DEPLOY_APP_DIR", "/opt/xai-recommender").strip()

EXCLUDED_PARTS = {
    ".git",
    ".env",
    ".venv",
    "node_modules",
    "__pycache__",
    ".pytest_cache",
}


def build_archive() -> bytes:
    """Create a source archive without secrets, local caches, or dependencies."""
    buffer = io.BytesIO()
    with tarfile.open(fileobj=buffer, mode="w:gz") as archive:
        for path in sorted(REPO_ROOT.rglob("*")):
            relative = path.relative_to(REPO_ROOT)
            if not path.is_file() or any(part in EXCLUDED_PARTS for part in relative.parts):
                continue
            if path.name.startswith(".env"):
                continue
            archive.add(path, arcname=relative.as_posix())
    return buffer.getvalue()


def run(ssh, command: str) -> None:
    stdin, stdout, stderr = ssh.exec_command(command, timeout=600)
    del stdin
    exit_code = stdout.channel.recv_exit_status()
    error = stderr.read().decode("utf-8", errors="replace").strip()
    if exit_code:
        raise RuntimeError(f"Remote command failed ({exit_code}): {error}")


def deploy() -> None:
    if not HOST:
        raise SystemExit("Set XAI_DEPLOY_HOST before running this script")
    if USER == "root":
        raise SystemExit("Root SSH deployment is intentionally disabled")

    import paramiko

    ssh = paramiko.SSHClient()
    ssh.load_system_host_keys()
    ssh.set_missing_host_key_policy(paramiko.RejectPolicy())
    connect_kwargs = {
        "hostname": HOST,
        "username": USER,
        "allow_agent": True,
        "look_for_keys": True,
        "timeout": 30,
    }
    if KEY_PATH:
        connect_kwargs["key_filename"] = KEY_PATH
    ssh.connect(**connect_kwargs)

    remote_archive = f"/tmp/xai-recommender-{os.getpid()}.tar.gz"
    data = build_archive()
    try:
        with ssh.open_sftp() as sftp:
            with sftp.open(remote_archive, "wb") as stream:
                stream.write(data)

        quoted_app = shlex.quote(APP_DIR)
        quoted_archive = shlex.quote(remote_archive)
        quoted_user = shlex.quote(USER)
        run(ssh, f"sudo install -d -o {quoted_user} -g {quoted_user} {quoted_app}")
        run(ssh, f"tar -xzf {quoted_archive} -C {quoted_app}")
        run(ssh, f"rm -f {quoted_archive}")
        run(ssh, f"python3 -m venv {quoted_app}/backend/.venv")
        run(
            ssh,
            f"{quoted_app}/backend/.venv/bin/pip install -r "
            f"{quoted_app}/backend/requirements.txt --quiet",
        )
        run(ssh, "sudo systemctl restart xai-backend")
        run(ssh, "curl -fsS http://127.0.0.1:8000/health >/dev/null")
    finally:
        ssh.close()

    print("Deployment completed and local health check passed")


if __name__ == "__main__":
    deploy()
