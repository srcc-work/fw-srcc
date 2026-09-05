#!/bin/bash
# Idempotent deploy script, run on the EC2 box itself (by the GitHub Actions
# workflow over SSH, or by hand). Pulls latest main, rebuilds the image, and
# fully recreates the container — never just `docker restart`, since that
# reuses the ORIGINAL env vars the container was created with and silently
# ignores any changes to .env.docker (this bit us once already this session:
# a pool-size bump sat unapplied for hours because restart doesn't re-read
# --env-file).
set -euo pipefail

cd ~/flextudy
git fetch origin main
git reset --hard origin/main

# Re-exec on the just-pulled copy of THIS SAME FILE. Without this, an edit to
# deploy-ec2.sh itself silently doesn't take effect on the deploy that ships
# it: bash reads/buffers a running script's remaining lines from the file
# descriptor as it goes, and git reset --hard above rewrites this file out
# from under that same fd mid-execution -- confirmed live via a real deploy
# where the git-committed gotrue env-var fix was correctly on disk
# immediately afterward, but the docker run a few lines below still used the
# OLD values for that entire run. The guard env var stops infinite re-exec
# if this file is ever run standalone (not via bash's argv0/$0 path).
if [ -z "${DEPLOY_EC2_REEXECED:-}" ]; then
  export DEPLOY_EC2_REEXECED=1
  exec bash ~/flextudy/services/deploy-ec2.sh
fi

echo "Checking Redis container status..."
if ! docker ps --format '{{.Names}}' | grep -q '^redis$'; then
  echo "Redis is not running! Cleaning up any old containers and starting a fresh one..."
  docker rm -f redis 2>/dev/null || true
  docker run -d --name redis --restart unless-stopped --network flextudy-net redis:7-alpine
fi

echo "Recreating GoTrue container..."
docker rm -f gotrue 2>/dev/null || true
JWT_SEC=$(grep '^SUPABASE_JWT_SECRET=' ~/flextudy/services/.env.docker | cut -d '=' -f 2-)
DB_URL=$(grep '^DATABASE_URL=' ~/flextudy/services/.env.docker | cut -d '=' -f 2-)
GOOGLE_CLIENT_ID=$(grep '^GOOGLE_CLIENT_ID=' ~/flextudy/services/.env.docker | cut -d '=' -f 2-)
GOOGLE_CLIENT_SECRET=$(grep '^GOOGLE_CLIENT_SECRET=' ~/flextudy/services/.env.docker | cut -d '=' -f 2-)
GMAIL_APP_PASS=$(grep '^GMAIL_APP_PASSWORD=' ~/flextudy/services/.env.docker | cut -d '=' -f 2-)

# GOTRUE_MAILER_URLPATHS_* below are absolute URLs, not paths -- GoTrue
# resolves a bare path there against API_EXTERNAL_URL (the backend API
# domain), not GOTRUE_SITE_URL, so a relative path silently pointed every
# mailer link at api.flextudy.in instead of the actual frontend page on
# auth.flextudy.in. Confirmed via a real generated recovery link resolving
# to a blank page (auth-service has no route at that path) -- neither of two
# real users who requested a password reset in prod could have completed it.
docker run -d --name gotrue --restart unless-stopped --network flextudy-net \
  --env-file ~/flextudy/services/.env.docker \
  -e GOTRUE_JWT_SECRET="${JWT_SEC}" \
  -e GOTRUE_JWT_AUD=authenticated \
  -e GOTRUE_DB_DATABASE_URL="${DB_URL}?search_path=auth" \
  -e GOTRUE_DB_DRIVER=postgres \
  -e GOTRUE_SITE_URL=https://auth.flextudy.in \
  -e API_EXTERNAL_URL=https://api.flextudy.in \
  -e GOTRUE_EXTERNAL_GOOGLE_ENABLED=true \
  -e GOTRUE_EXTERNAL_GOOGLE_CLIENT_ID="${GOOGLE_CLIENT_ID:-}" \
  -e GOTRUE_EXTERNAL_GOOGLE_SECRET="${GOOGLE_CLIENT_SECRET:-}" \
  -e GOTRUE_EXTERNAL_GOOGLE_REDIRECT_URI="https://api.flextudy.in/auth/v1/callback" \
  -e GOTRUE_SMTP_HOST=smtp.gmail.com \
  -e GOTRUE_SMTP_PORT=465 \
  -e GOTRUE_SMTP_USER=flextudy.official@gmail.com \
  -e "GOTRUE_SMTP_PASS=${GMAIL_APP_PASS}" \
  -e GOTRUE_SMTP_ADMIN_EMAIL="noreply@flextudy.in" \
  -e GOTRUE_SMTP_SENDER_NAME="Flextudy" \
  -e GOTRUE_MAILER_AUTOCONFIRM=true \
  -e GOTRUE_MAILER_URLPATHS_CONFIRMATION="https://auth.flextudy.in/auth/callback" \
  -e GOTRUE_MAILER_URLPATHS_RECOVERY="https://auth.flextudy.in/auth/reset-password" \
  -e GOTRUE_MAILER_URLPATHS_INVITE="https://auth.flextudy.in/auth/callback" \
  -e GOTRUE_MAILER_URLPATHS_EMAIL_CHANGE="https://auth.flextudy.in/auth/callback" \
  -e PORT=9999 \
  supabase/gotrue:v2.196.0

cd services
docker build -f Dockerfile.ec2 -t flextudy-backend:latest .

docker rm -f flextudy-backend 2>/dev/null || true
# Ships stdout/stderr to CloudWatch (log group "flextudy-backend", stream
# named per container start) instead of the default json-file driver, whose
# log file dies with the container on every deploy's `docker rm` above —
# confirmed useless post-incident once, investigating a real prod bug with
# zero surviving logs from the day it happened. Needs the
# flextudy-backend-logs-role instance profile attached to this box (logs:
# CreateLogStream/PutLogEvents/DescribeLogStreams on that one log group,
# nothing broader).
docker run -d --name flextudy-backend --restart unless-stopped --network flextudy-net \
  -p 80:80 -p 443:443 \
  --env-file ~/flextudy/services/.env.docker \
  -e REDIS_URL=redis://redis:6379 \
  -v ~/certs:/etc/nginx/certs:ro \
  --log-driver=awslogs \
  --log-opt awslogs-region=ap-south-1 \
  --log-opt awslogs-group=flextudy-backend \
  --log-opt awslogs-create-group=false \
  --log-opt awslogs-stream="backend-$(date +%Y%m%d-%H%M%S)" \
  flextudy-backend:latest

# Wait for the app to actually come up before declaring success — a build
# that produces a container which immediately crash-loops should fail the
# deploy, not silently leave the old (now-removed) container's replacement
# broken.
for i in $(seq 1 15); do
  sleep 2
  if curl -sf --max-time 3 http://localhost/health > /dev/null; then
    echo "Deploy succeeded, backend healthy."
    exit 0
  fi
done

echo "Deploy FAILED: backend did not become healthy within 30s." >&2
# `docker logs` doesn't work against the awslogs driver (nothing kept
# locally) — check the CloudWatch log group instead:
#   aws logs tail flextudy-backend --since 5m --region ap-south-1
echo "Check CloudWatch instead: aws logs tail flextudy-backend --since 5m --region ap-south-1" >&2
exit 1
