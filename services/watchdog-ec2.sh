#!/bin/bash
# Crash/hang watchdog — installed as a cron job on the EC2 box (see setup
# in deploy docs). `--restart unless-stopped` on the container only fires
# when the process actually exits; it does nothing for a service that's
# still running but wedged (DB pool exhaustion, event-loop stall, etc —
# the exact failure mode chased for most of this session), since from
# Docker's point of view the container is alive. This checks the real
# health endpoint through the same path a user's request takes and
# restarts the container if it's unresponsive, closing that gap.
LOG=~/watchdog.log

# `http://localhost/health` 301-redirects to https — plain `curl -sf` treats
# a 301 as success (never follows it, never sees the real response), so this
# check was passing unconditionally regardless of whether the backend behind
# it was actually up. Confirmed via an empty watchdog.log despite a real
# OOM-killed service earlier the same day: this had never fired even once.
# `-L` follows the redirect, `-k` skips cert validation (self-signed/internal,
# irrelevant for a localhost liveness probe), and the body is checked for the
# real health payload rather than trusting the status code alone.
RESPONSE=$(curl -sL -k --max-time 8 https://localhost/health 2>/dev/null)
if [ "$?" -ne 0 ] || ! echo "$RESPONSE" | grep -q '"status":"ok"'; then
  echo "$(date -u +%Y-%m-%dT%H:%M:%SZ) health check failed (response: $RESPONSE), restarting flextudy-backend" >> "$LOG"
  docker restart flextudy-backend >> "$LOG" 2>&1
fi
