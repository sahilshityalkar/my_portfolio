#!/bin/bash
# Rebuild and restart the production server on :3100 (the dev server on :3000 is left alone).
# Usage: bash docs/tools/restart-prod.sh [log dir]
LOG=${1:-${TMPDIR:-/tmp}}
cd "$(dirname "$0")/../.."
for p in $(pgrep -f "next start"); do kill "$p"; done
for p in $(pgrep -f next-server); do tr '\0' '\n' < /proc/$p/environ 2>/dev/null | grep -q NODE_ENV=development || kill "$p"; done
sleep 1
npx next build 2>&1 | grep -E "✓ Gen|rror|Error"
(setsid npx next start -p 3100 > "$LOG/prod.log" 2>&1 &)
for i in $(seq 1 90); do curl -s -o /dev/null localhost:3100 && break; sleep 1; done
curl -s -o /dev/null -w "prod %{http_code}\n" localhost:3100
