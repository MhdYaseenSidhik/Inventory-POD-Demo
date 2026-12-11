# Operations: HZL AI Inventory Dashboard

Everything here is a **working demo on simulated data**. The HZL environment, PR, mail and push are **Simulated - not connected**. Items marked `*` are assumed and for HZL to confirm.

## 1. What runs where

| Part | What it is | Where |
|---|---|---|
| Data layer | Neon `neondb.public` read through Context Flow, published as validated JSON | `public/data/` (SCHEMA.md v5, manifest.json) |
| Dashboard | Static single-page app (Vite, React, TypeScript, Tailwind, ECharts) | `npm run build` produces `dist/` |
| Server | Python server that adds sign-in to pages and data and serves the last good data | `server/serve.py` |
| Refresh | Rebuilds the data files, validates, keeps three versions | `scripts/refresh.sh` |

The dashboard reads only `public/data/`. It never queries a database and holds no credentials, personal data or SQL.

## 2. HZL deployment

1. Provide a Linux host or container platform inside the HZL network. No inbound internet is needed.
2. `npm ci && npm run build` (Node 20). Output: `dist/`.
3. Set `DASH_USER` and `DASH_PASSWORD` (from HZL's secret store, never in the repository) and `PORT`.
4. Start `python3 server/serve.py`. It refuses to start without credentials, so pages and data are never served publicly. `/health` answers without sign-in for the load balancer.
5. Put HZL single sign-on or a reverse proxy in front for production; the Basic-auth server is the minimum, not the target*.
6. The Docker image is defined in `Dockerfile`. This workspace has no Docker daemon, so the image is built by HZL CI.

**Security.** Server authentication on pages and on `/data/`; if it is not set, the server does not start and says so. Path traversal on `/data/` is blocked. Data files carry no credentials or personal data (checked by the data validation). Owner role titles in alerts are roles, not people.

## 3. Integration plan (Month 1 of the milestones)

| Step | What | Who* | Status |
|---|---|---|---|
| 1 | Read-only database account for the HZL source (replaces Neon demo) | HZL IT | Not started: Simulated - not connected |
| 2 | Map HZL tables to the demo tables in `data_dictionary` | AI COE + HZL stores | Not started |
| 3 | Run the refresh against HZL, compare totals with the demo reconciliation checks | AI COE | Not started |
| 4 | Single sign-on in front of the server | HZL IT | Not started |
| 5 | Switch PR, mail and push from preview to live | HZL IT + Stores | Not started: Simulated - not connected |
| 6 | Confirm every `*` assumption in `docs/DASHBOARD_PLAN.md` | HZL stores + finance | Open |

The only place that knows where data lives is `src/data/loader.ts`. Moving to Cloud Storage or an API is a change to `loadDataset(name)` only.

## 4. Refresh and recovery

- **Schedule.** Daily at 06:00 IST*. `manifest.json` carries `refresh.lastRefresh` and `refresh.nextRefresh`, and every screen shows both under "Data as of". The demo has no scheduler attached, so if the times shown are older than a day the refresh did not run.
- **Steps.** Fresh sync of the source, rebuild the files, validate (schema version, row counts, duplicates, reconciliation: All plants equals the plant sum for quantities and values, ratios from totals), then publish.
- **Stop rules.** If a required table or column is missing, or All plants does not equal the plants, the refresh stops and publishes nothing.
- **Versions.** `scripts/build_data.py` writes to a staging folder, validates, rotates the last three versions into `data_versions/`, then swaps. On failure the last good `public/data/` stays served and the failure is appended to `logs/refresh.log`. `scripts/refresh.sh` stops at the raw download step if Context Flow's fresh sync output cannot be fetched.
- **Recovery.** Roll back by copying a version from `data_versions/` over `public/data/`. No restart is needed: the server reads files per request and sends `Cache-Control: no-store`.
- **Forecast files.** `scripts/forecast_publish.py` republishes `forecast.json`, `forecast_holdout.json`, `forecast_adjustment.json` and `requirement_forecast.json` after each retrain.
- **Rules beat flags.** Where the source flag disagrees with the rule (idle-day bands, overstock above 1.5 × max), the rule is used and the mismatch is reported in the data profile.

## 5. Maintenance

| Task | How often | How |
|---|---|---|
| Confirm the daily refresh ran | Daily | Check "Last refresh" on any screen |
| Review `*` assumptions | Quarterly | List in `docs/DASHBOARD_PLAN.md`, section "Assumptions" |
| Retrain the forecast | Monthly* | New Context Flow time-series experiment; compare against the naive and seasonal-naive baselines before publishing |
| Re-check band coverage (P10-P90 target 75-85%) | With each retrain | `forecast_holdout.json` coverage block |
| Dependency updates | Monthly | `npm audit`, `npm outdated`; tests must pass |
| Tests | Every change | `npm test` (vitest), `pytest` for the data scripts |
| Data contract change | When SCHEMA.md changes | Bump `SUPPORTED_SCHEMA` in `src/data/types.ts`. A mismatch shows an error screen naming both versions |

## 6. Run it locally

```
npm ci
npm run dev        # development
npm run build      # type-check and build dist/
npm test           # unit and screen tests
DASH_USER=... DASH_PASSWORD=... python3 server/serve.py   # authenticated server on $PORT
```

For GitHub Pages or a sub-path, build with `PAGES_BASE=/<repo>/ npm run build`. Routing uses the URL hash, so no server rewrite rules are needed.
