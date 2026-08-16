#!/usr/bin/env bash
# Upload locally generated model artifacts using key-only SSH.

set -euo pipefail

DEPLOY_HOST="${XAI_DEPLOY_HOST:-}"
DEPLOY_USER="${XAI_DEPLOY_USER:-sahiladmin}"
APP_DIR="${XAI_APP_DIR:-/opt/xai-recommender}"
LOCAL_MODELS_DIR="backend/models"
REMOTE_MODELS_DIR="$APP_DIR/backend/models"

if [[ -z "$DEPLOY_HOST" ]]; then
  echo "Set XAI_DEPLOY_HOST before running this script." >&2
  exit 1
fi
if [[ -z "$DEPLOY_USER" || "$DEPLOY_USER" == "root" ]]; then
  echo "XAI_DEPLOY_USER must be a non-root account." >&2
  exit 1
fi

required_files=(
  "saved_model.pkl"
  "shap_background.pkl"
  "feature_columns.pkl"
  "model_metadata.json"
)

for file in "${required_files[@]}"; do
  if [[ ! -f "$LOCAL_MODELS_DIR/$file" ]]; then
    echo "Missing $LOCAL_MODELS_DIR/$file. Run scripts/train_local.py first." >&2
    exit 1
  fi
done

SSH_OPTIONS=(
  -o BatchMode=yes
  -o StrictHostKeyChecking=yes
)

ssh "${SSH_OPTIONS[@]}" "$DEPLOY_USER@$DEPLOY_HOST" \
  "mkdir -p '$REMOTE_MODELS_DIR'"

for file in "${required_files[@]}"; do
  scp "${SSH_OPTIONS[@]}" \
    "$LOCAL_MODELS_DIR/$file" \
    "$DEPLOY_USER@$DEPLOY_HOST:$REMOTE_MODELS_DIR/$file"
done

ssh "${SSH_OPTIONS[@]}" "$DEPLOY_USER@$DEPLOY_HOST" \
  "cd '$APP_DIR' && sudo -n docker compose -f docker-compose.prod.yml restart backend"

echo "Model artifacts uploaded. Verify the authenticated dashboard before publishing metrics."
