#!/bin/sh

echo "Starting all microservices..."

# Save Render's PORT for Nginx, default to 3101 if not set
export NGINX_PORT=${PORT:-3101}

# Per-service DB pool sizes, not one blanket DB_POOL_MAX for all five —
# scheduling-service owns the admin dashboard/batches/options routes and
# regularly fires several queries concurrently per request (see
# getAdminDashboardStats' 7-way Promise.all), so it gets the lion's share.
# Total (25 + 4*7 = 53) stays under the real Postgres max_connections (60,
# confirmed via `show max_connections`), leaving headroom for Supabase's
# own internal connections and ad hoc tooling.

# Minimal in-shell supervisor: if a service process dies (uncaught exception,
# OOM kill, etc.) it silently stays dead otherwise — plain `&` gives no
# restart, and the container itself never notices since nginx (PID 1) keeps
# running, so Docker's --restart never fires either. Bit us in prod once:
# chat-webhook-service crashed, everything else stayed healthy, /health
# (scheduling-service only) kept reporting green for hours. This loop
# respawns the named command after a short backoff instead.
run_service() {
  name="$1"
  shift
  while true; do
    "$@"
    code=$?
    echo "[supervisor] $name exited (code $code), restarting in 2s..." >&2
    sleep 2
  done &
}

run_service auth-service        env PORT=3111 DB_POOL_MAX=7  bun run auth-service/src/index.ts
run_service scheduling-service  env PORT=3112 DB_POOL_MAX=25 bun run scheduling-service/src/index.ts
run_service chat-webhook-service env PORT=3113 DB_POOL_MAX=7 bun run chat-webhook-service/src/index.ts
run_service exam-service        env PORT=3114 DB_POOL_MAX=7  bun run exam-service/src/index.ts
run_service recording-service   env PORT=3115 DB_POOL_MAX=7  bun run recording-service/src/index.ts

echo "All microservices launched (with auto-restart supervisor). Configuring Nginx to listen on $NGINX_PORT..."

# Replace the hardcoded listen port in Nginx with the Render provided port
sed -i "s/listen 3101;/listen $NGINX_PORT;/g" /etc/nginx/nginx.conf

echo "Starting Nginx..."
# Start Nginx in the foreground to keep container alive
exec nginx -g "daemon off;"
