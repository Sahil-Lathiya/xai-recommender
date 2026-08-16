# Deployment notes

The public deployment uses a Vercel frontend and a separately provisioned FastAPI host.

## Security requirements

- use a named non-root administrator account;
- permit SSH public-key authentication only;
- disable SSH password authentication and direct root login;
- keep the production `.env` only on the server or in a secret manager;
- configure a unique JWT signing key of at least 32 characters;
- restrict CORS to the deployed frontend origins;
- terminate TLS before the FastAPI service;
- run the API as a non-root service user;
- verify `/health` after every deployment.

## Build and check

```bash
cd frontend
npm ci
npm run lint
npm run build

cd ../backend
python -m compileall -q app tests
pytest -q
```

## Key-only deployment helper

The helper assumes the server is already provisioned and its service/environment configuration already exists.

```bash
export XAI_DEPLOY_HOST=your-hostname
export XAI_DEPLOY_USER=sahiladmin
python scripts/remote_deploy.py
```

Optionally set `XAI_DEPLOY_KEY` to a local private-key path. The helper rejects root deployment, uses strict host-key verification and excludes every `.env` file from its archive.

## Release verification

1. Backend health returns HTTP 200.
2. A normal request without a JWT receives HTTP 401.
3. A normal user requesting another persona receives HTTP 403.
4. Demo persona switching succeeds and cannot mutate interaction history.
5. Admin navigation is absent for normal users.
6. Product card and explanation show the same match value and product rating.

Do not place IP addresses, passwords, API keys, database URLs or private-key material in this document or any deployment script.
