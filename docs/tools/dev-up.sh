#!/bin/bash
# Start the dev server on :3000 if it is not answering.
LOG=${1:-${TMPDIR:-/tmp}}
cd "$(dirname "$0")/../.."
curl -s -o /dev/null localhost:3000 && { echo "dev up"; exit 0; }
(setsid npm run dev > "$LOG/dev.log" 2>&1 &)
for i in $(seq 1 90); do curl -s -o /dev/null localhost:3000 && break; sleep 1; done
curl -s -o /dev/null -w "dev %{http_code}\n" localhost:3000
