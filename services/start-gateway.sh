#!/bin/sh

# Render assigns the gateway's own public PORT dynamically - same
# swap-in-place trick services/start.sh used for the old monolith.
export NGINX_PORT=${PORT:-3101}
sed -i "s/listen 3101;/listen $NGINX_PORT;/g" /etc/nginx/nginx.conf

echo "Starting gateway Nginx on port $NGINX_PORT..."
exec nginx -g "daemon off;"
