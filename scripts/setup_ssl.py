#!/usr/bin/env python3
"""Enable HTTPS on an already provisioned host using key-only SSH.

Required environment variables:
  XAI_DEPLOY_HOST   Server hostname or IP address
  XAI_TLS_EMAIL     Let's Encrypt account email

Optional environment variables:
  XAI_DEPLOY_USER   Non-root SSH user (default: sahiladmin)
  XAI_API_DOMAIN    API hostname (default: api.xairecommender.me)

The host must already have Nginx, Certbot, a matching DNS record, and
passwordless sudo permission for Certbot. Host-key verification is mandatory.
"""

import os
import shlex
import sys


def required_env(name: str) -> str:
    value = os.environ.get(name, "").strip()
    if not value:
        raise SystemExit(f"Missing required environment variable: {name}")
    return value


def main() -> None:
    try:
        import paramiko
    except ImportError as exc:
        raise SystemExit("Install paramiko before running this helper.") from exc

    host = required_env("XAI_DEPLOY_HOST")
    email = required_env("XAI_TLS_EMAIL")
    user = os.environ.get("XAI_DEPLOY_USER", "sahiladmin").strip()
    domain = os.environ.get("XAI_API_DOMAIN", "api.xairecommender.me").strip()
    if not user or user == "root":
        raise SystemExit("XAI_DEPLOY_USER must be a non-root account.")

    ssh = paramiko.SSHClient()
    ssh.load_system_host_keys()
    ssh.set_missing_host_key_policy(paramiko.RejectPolicy())
    ssh.connect(
        host,
        username=user,
        look_for_keys=True,
        allow_agent=True,
        timeout=30,
    )

    command = " ".join(
        [
            "sudo -n certbot --nginx --non-interactive --agree-tos --redirect",
            "--email",
            shlex.quote(email),
            "-d",
            shlex.quote(domain),
        ]
    )
    _, stdout, stderr = ssh.exec_command(command, timeout=300)
    output = stdout.read().decode(errors="replace")
    error = stderr.read().decode(errors="replace")
    exit_code = stdout.channel.recv_exit_status()
    ssh.close()

    if output:
        print(output.rstrip())
    if error:
        print(error.rstrip(), file=sys.stderr)
    if exit_code:
        raise SystemExit(exit_code)

    print(f"HTTPS enabled for https://{domain}")


if __name__ == "__main__":
    main()
