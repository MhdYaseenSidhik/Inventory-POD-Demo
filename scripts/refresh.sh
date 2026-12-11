#!/usr/bin/env bash
# Daily 06:00 IST* refresh: run the Context Flow syncs (see docs/OPERATIONS.md) to fill raw/, then rebuild.
# On failure the last good public/data is left untouched and the failure is logged to logs/refresh.log.
set -euo pipefail
cd "$(dirname "$0")/.."
python3 scripts/build_data.py --sync-ids scripts/sync_ids.json
python3 scripts/validate.py public/data
