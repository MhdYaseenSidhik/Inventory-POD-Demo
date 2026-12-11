# Inventory-POD-Demo — HZL AI inventory dashboard (data layer, T1)

Working demo on **simulated** data (Neon `neondb.public` read through Context Flow). PR, mail, push and HZL environments are "Simulated - not connected".
Scope: `HZL_DEMO_01`, `HZL_DEMO_02`, All Plants; material types ZSPR / ZSPN.

## Layout
- `scripts/` — `fetch_raw.py` + `raw_sources.json` (re-download `raw/` from Context Flow), `build_data.py` (build + validate + 3-version rotation), `build_core.py`, `build_extra.py`, `build_more.py`, `validate.py`, `lib.py`, `refresh.sh`, `sync_ids.json` (sync/asset ids per file)
- `public/data/` — published JSON + `SCHEMA.md` + `manifest.json` (schemaVersion 5)
- `docs/SCHEMA.md` — data contract (copied into `public/data/`)
- `server/serve.py` — authenticated static server (refuses to start without credentials)
- `tests/` — pytest suite; `raw/` (git-ignored, re-downloaded by `fetch_raw.py`) holds the Context Flow sync CSVs; `scoring/` (repository root, never served) holds the scoring-only test-case labels

## Commands
```
pip install -r requirements.txt
python3 scripts/fetch_raw.py   # needs RAW_URI_MASTERS/TRANSACTIONS/CONSUMPTION/KPIS: signed Context Flow download URIs
python3 scripts/build_data.py --sync-ids scripts/sync_ids.json   # needs raw/*.csv from Context Flow syncs
python3 scripts/validate.py public/data
python3 -m pytest -q tests
DASH_USER=... DASH_PASSWORD=... PORT=8080 python3 server/serve.py
docker compose up --build   # needs DASH_USER / DASH_PASSWORD in .env
```
`make install|build|test|serve` wrap the same commands.

## Refresh and safety
Planned daily 06:00 IST* (`scripts/refresh.sh`); last and next refresh are in `manifest.json`. A refresh builds into a staging directory, validates (including the ALL_PLANTS = plant-sum check), keeps the last 3 versions in `data_versions/`, then swaps. On failure the last good `public/data` stays and the failure is logged to `logs/refresh.log`.
No credentials, personal data or SQL are stored in the data. Pages and data are only served behind server authentication; otherwise they are not public.
