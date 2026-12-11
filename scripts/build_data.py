"""Build the T1 data layer into public/data/ from the Context Flow sync output in raw/.
Usage: python3 scripts/build_data.py [--sync-ids path/to/sync_ids.json]
Atomic: writes to a staging dir, validates, rotates versions (keep 3), then swaps. On failure the last good set stays served."""
import datetime as dt, json, os, shutil, sys, traceback
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from lib import *
import build_core, build_extra, build_more

DATA = os.path.join(ROOT, "public", "data")
VERS = os.path.join(ROOT, "data_versions")
LOG = os.path.join(ROOT, "logs", "refresh.log")
SCORING = os.path.join(ROOT, "scoring")  # outside public/: never served
DISCLAIMER = "Simulated data - not connected to any live system. Assumed items marked * are for HZL to confirm."
SCHEDULE = "Daily 06:00 IST*"


def log(msg):
    os.makedirs(os.path.dirname(LOG), exist_ok=True)
    with open(LOG, "a") as f:
        f.write(f"{dt.datetime.utcnow().isoformat()}Z {msg}\n")


def next_refresh(now):
    ist = now + dt.timedelta(hours=5, minutes=30)
    nxt = ist.replace(hour=6, minute=0, second=0, microsecond=0)
    if nxt <= ist:
        nxt += dt.timedelta(days=1)
    return (nxt - dt.timedelta(hours=5, minutes=30)).replace(tzinfo=dt.timezone.utc).isoformat()


def carry_forecast(stage):
    """The four T2 forecast files are produced by scripts/forecast_publish.py, not by this refresh. Carry the published set (and the manifest
    forecast block and file entries) from the live folder into the staging folder so a data refresh never drops them."""
    names = ["forecast.json", "forecast_holdout.json", "forecast_adjustment.json", "requirement_forecast.json"]
    live = os.path.join(DATA, "manifest.json")
    if not os.path.exists(live) or not all(os.path.exists(os.path.join(DATA, n)) for n in names):
        return
    old = json.load(open(live))
    if not old.get("forecast"):
        return
    for n in names:
        shutil.copy(os.path.join(DATA, n), os.path.join(stage, n))
    mp = os.path.join(stage, "manifest.json")
    m = json.load(open(mp))
    m["forecast"] = old["forecast"]
    m["files"] += [x for x in old["files"] if x["name"] in names]
    json.dump(m, open(mp, "w"), indent=1)


def main():
    now = dt.datetime.utcnow()
    stage = os.path.join(ROOT, ".stage_data")
    shutil.rmtree(stage, ignore_errors=True); os.makedirs(stage)
    syncs = {}
    if "--sync-ids" in sys.argv:
        syncs = json.load(open(sys.argv[sys.argv.index("--sync-ids") + 1]))
    out, checks = {}, {}
    M = read_payload("masters.csv"); T = read_payload("transactions.csv")
    required = ["fact_project_requirement", "fact_rop_change_history", "budget_consumption_pr", "fact_hzl_initiative", "test_case_labels"]
    missing = [t for t in required if t not in M or not len(M[t])]
    dmc = M["dim_material"].columns
    missing += [c for c in ("obsolete_since_date", "insurance_spare_flag") if c not in dmc]
    cls = M["inventory_classification"]
    for p in PLANTS:
        have = set(cls[cls.plant_id == p].movement_class)
        missing += [f"class_row:{p}:{c}" for c in ("ACTIVE", "SLOW_MOVING", "NON_MOVING", "OBSOLETE") if c not in have]
    if missing:
        raise SystemExit(f"STOP: missing {missing}")
    checks["stop_rule_inputs_present"] = True
    kmax = build_core.build_kpis(out, checks)
    asof, mat = build_core.write_core(M, out, checks)
    build_extra.write_pva(M, out)
    build_extra.write_dims(M, out, mat)
    labels = build_more.write_more(M, T, out, mat, asof)
    cons = build_extra.write_consumption(stage, checks)
    sizes = {}
    for name, obj in out.items():
        sizes[name] = dump(os.path.join(stage, name), obj)
    sizes["consumption_daily.json"] = dump(os.path.join(stage, "consumption_daily.json"), cons)
    out["consumption_daily.json"] = cons
    # Test-case labels are scoring-only: written OUTSIDE public/ (never served, never in the manifest), after validation passes.
    lab = M["test_case_labels"]
    scoring = {"usage": "SCORING ONLY - never a model input, a dashboard filter or a served file.", "asOf": asof, "dataLabel": "SIMULATED",
               "rows": records(lab, ["material_id", "test_case", "detail"])}
    gen = now.replace(tzinfo=dt.timezone.utc).isoformat()
    files = []
    for name in sorted(sizes):
        o = out[name]
        n = len(o["rows"]) if isinstance(o, dict) and "rows" in o else (len(o.get("orders", [])) if name == "maintenance.json" else len(o.get("plants", [])))
        files.append({"name": name, "rows": n, "bytes": sizes[name], "generatedAt": gen, "source": syncs.get(name.split("/")[-1].replace(".json", ""), syncs.get("default", {}))})
    manifest = {"schemaVersion": 5, "generatedAt": gen, "asOf": asof, "kpisThrough": kmax, "dataLabel": "SIMULATED", "disclaimer": DISCLAIMER,
                "source": "Neon neondb.public via Context Flow", "backcastIncluded": False, "materialScope": ["ZSPR", "ZSPN"],
                "plants": PLANTS + [ALL], "refresh": {"schedule": SCHEDULE, "lastRefresh": gen, "nextRefresh": next_refresh(now),
                "note": "Schedule is assumed* (HZL to confirm). Not scheduled by this repo until the deploy target runs scripts/refresh.sh."},
                "versionsKept": 3, "checks": checks, "labels": labels,
                "security": "Pages and data are served only behind server authentication (server/serve.py); without credentials the server refuses to start. Not public.",
                "files": files, "forecast": None}
    dump(os.path.join(stage, "manifest.json"), manifest, compact=False)
    shutil.copy(os.path.join(ROOT, "docs", "SCHEMA.md"), os.path.join(stage, "SCHEMA.md"))
    carry_forecast(stage)
    import validate
    validate.run(stage)
    sizes_scoring = dump(os.path.join(SCORING, "test_case_labels.json.new"), scoring)
    os.replace(os.path.join(SCORING, "test_case_labels.json.new"), os.path.join(SCORING, "test_case_labels.json"))
    # rotate: keep 3 versions, then swap in
    os.makedirs(VERS, exist_ok=True)
    if os.path.isdir(DATA) and os.path.exists(os.path.join(DATA, "manifest.json")):
        shutil.copytree(DATA, os.path.join(VERS, now.strftime("%Y%m%dT%H%M%S")))
    for old in sorted(os.listdir(VERS))[:-3]:
        shutil.rmtree(os.path.join(VERS, old))
    shutil.rmtree(DATA, ignore_errors=True); shutil.move(stage, DATA)
    log(f"refresh OK asOf={asof} files={len(files)}")
    print(json.dumps({"asOf": asof, "files": [(f["name"], f["rows"]) for f in files], "checks": checks}, default=str)[:3000])


if __name__ == "__main__":
    try:
        main()
    except BaseException as e:
        log(f"refresh FAILED, serving last good version: {e!r}")
        shutil.rmtree(os.path.join(ROOT, ".stage_data"), ignore_errors=True)
        traceback.print_exc(); sys.exit(1)
