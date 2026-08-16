#!/usr/bin/env bash
# Update an already provisioned host. This script intentionally does not install
# system packages, create users, copy secrets, or bypass SSH host verification.

set -euo pipefail

APP_DIR="${XAI_APP_DIR:-/opt/xai-recommender}"
COMPOSE_FILE="docker-compose.prod.yml"

if [[ "$(id -u)" -eq 0 ]]; then
  echo "Run this script as the non-root deployment user." >&2
  exit 1
fi
if [[ ! -d "$APP_DIR/.git" ]]; then
  echo "$APP_DIR is not a Git checkout. Provision the host first." >&2
  exit 1
fi
if [[ ! -f "$APP_DIR/backend/.env" ]]; then
  echo "$APP_DIR/backend/.env is missing. Keep production secrets on the host." >&2
  exit 1
fi

cd "$APP_DIR"
git fetch --prune origin
git pull --ff-only

required_files=(
  "backend/models/saved_model.pkl"
  "backend/models/shap_background.pkl"
  "backend/models/feature_columns.pkl"
  "backend/models/model_metadata.json"
)
for file in "${required_files[@]}"; do
  if [[ ! -f "$file" ]]; then
    echo "Missing $file. Upload verified artifacts before deployment." >&2
    exit 1
  fi
done

sudo -n docker compose -f "$COMPOSE_FILE" build
sudo -n docker compose -f "$COMPOSE_FILE" up -d --remove-orphans

for attempt in {1..12}; do
  if curl --fail --silent http://127.0.0.1:8000/health \
    | grep --quiet '"status":"healthy"'; then
    echo "Deployment healthy."
    exit 0
  fi
  sleep 5
done

echo "Health check failed. Review the backend container logs." >&2
exit 1
