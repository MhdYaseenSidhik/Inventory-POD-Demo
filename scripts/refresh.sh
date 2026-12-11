#!/usr/bin/env bash
# Daily 06:00 IST* refresh: Context Flow runs fresh Neon syncs (see docs/OPERATIONS.md), raw/ is downloaded again, then rebuild.
# raw/ is NOT in git: fetch_raw.py stops the refresh if it cannot download it. On failure the last good public/data is left
# untouched and the failure is logged to logs/refresh.log.
set -euo pipefail
cd "$(dirname "$0")/.."
python3 scripts/fetch_raw.py || { mkdir -p logs; echo "$(date -u +%FT%TZ) refresh FAILED at raw download, serving last good version" >> logs/refresh.log; exit 1; }
python3 scripts/build_data.py --sync-ids scripts/sync_ids.json
python3 scripts/validate.py public/data
