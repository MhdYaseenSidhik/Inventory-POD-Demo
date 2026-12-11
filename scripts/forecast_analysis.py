"""T2 analysis: backtest vs baselines, per-XYZ method choice, P10-P90 recalibration, Oct-Dec 2025 correction.
Reads raw/forecast/*.csv (Context Flow downloads) and public/data/*.json. Pure functions + analyse()."""
import json, os
import numpy as np
import pandas as pd
import forecast_lib as fl

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
RAW = os.path.join(ROOT, "raw", "forecast")
D = os.path.join(ROOT, "public", "data")
BASES = ["naive", "snaive", "sba"]


def J(n):
    return json.load(open(os.path.join(D, n)))


def load_series_meta():
    m = pd.DataFrame(J("materials.json")["rows"])
    m = m[m["stockLine"]].copy()
    m["series_id"] = m["materialId"] + "|" + m["plantId"]
    return m.set_index("series_id")


def shutdown_days():
    out = set()
    for r in J("shutdowns.json")["rows"]:
        for d in pd.date_range(r["startDate"], r["endDate"]):
            out.add((r["plantId"], d.strftime("%Y-%m-%d")))
    return out


def load_holdout():
    tr = pd.read_csv(os.path.join(RAW, "train.csv"))
    ho = pd.read_csv(os.path.join(RAW, "holdout.csv")).rename(columns={"item_id": "series_id", "timestamp": "ds"})
    ho = ho[["series_id", "ds", "actual", "predicted", "lower", "upper"]].copy()
    ho["dayNo"] = ho.groupby("series_id")["ds"].rank(method="first").astype(int)
    ho = fl.add_baselines(ho, tr)
    meta = load_series_meta()
    for c in ("materialId", "plantId", "uom", "materialGroup", "materialType", "xyzClass"):
        ho[c] = ho["series_id"].map(meta[c])
    ho["xyz"] = ho["xyzClass"]
    return tr, ho


def metrics_for(df, cols):
    out = {}
    for c in cols:
        b = fl.basic(df["actual"], df[c])
        b["totalsWape"] = {str(d): fl.totals_wape(df, c, d) for d in (90, 180, 365)}
        out[c] = b
    return out


def analyse():
    tr, ho = load_holdout()
    cols = ["predicted"] + BASES
    res = {"holdoutFrom": ho["ds"].min(), "holdoutTo": ho["ds"].max(), "rows": int(len(ho)), "series": int(ho["series_id"].nunique())}
    res["overall"] = metrics_for(ho, cols)
    # by group / XYZ / material (each ratio from totals inside the group; qty not summed across UoM for per-material rows)
    for key, name in (("materialGroup", "byGroup"), ("xyz", "byXyz"), ("materialType", "byType")):
        res[name] = []
        for k, g in ho.groupby(key):
            res[name].append({"key": k, "series": int(g["series_id"].nunique()), "wape": {c: fl.wape(g["actual"], g[c]) for c in cols}})
    res["byMaterial"] = []
    for sid, g in ho.groupby("series_id"):
        res["byMaterial"].append({"seriesId": sid, "materialId": g["materialId"].iloc[0], "plantId": g["plantId"].iloc[0], "uom": g["uom"].iloc[0],
                                  "xyzClass": g["xyz"].iloc[0], "wape": {c: fl.wape(g["actual"], g[c]) for c in cols}})
    # per-XYZ method choice: model unless a baseline is better; Z competes with the intermittent baseline (sba) only
    choice = {}
    for k, g in ho.groupby("xyz"):
        w = {c: fl.wape(g["actual"], g[c]) for c in cols}
        cands = ["sba"] if k == "Z" else ["naive", "snaive"]
        best = min(cands, key=lambda c: w[c])
        use = best if w[best] < w["predicted"] else "predicted"
        choice[k] = {"method": {"predicted": "model", "naive": "naive", "snaive": "seasonal_naive", "sba": "intermittent_sba"}[use], "col": use,
                     "wape": w, "modelLoses": use != "predicted", "bestBaseline": best,
                     "note": ("Z class: intermittent baseline (SBA) is the competing baseline" if k == "Z" else "X/Y class: naive and seasonal naive compete")}
    res["methodByXyz"] = choice
    ho["final"] = [r[choice[x]["col"]] for r, x in zip(ho[cols].to_dict("records"), ho["xyz"])]
    ho["method"] = ho["xyz"].map(lambda x: choice[x]["method"])
    res["final"] = {"modelOnly": fl.basic(ho["actual"], ho["predicted"]), "chosen": fl.basic(ho["actual"], ho["final"]),
                    "chosenTotalsWape": {str(d): fl.totals_wape(ho.assign(final=ho["final"]), "final", d) for d in (90, 180, 365)}}
    # P10-P90 coverage: fit relative-residual offsets per XYZ class on holdout days 1-182, test on days 183-365 (no look-ahead);
    # then fit on the full year for the 2026 intervals.
    h1, h2 = ho[ho["dayNo"] <= 182], ho[ho["dayNo"] > 182]
    rawcov = {"all": fl.coverage(ho, "lower", "upper"), "secondHalf": fl.coverage(h2, "lower", "upper"),
              "byXyz": {k: fl.coverage(g, "lower", "upper") for k, g in ho.groupby("xyz")}}
    off_h1 = fl.rel_offsets(h1, "final")
    lo2, hi2 = fl.apply_rel(h2, "final", off_h1)
    h2 = h2.assign(lo=lo2, hi=hi2)
    after = {"all": fl.coverage(h2, "lo", "hi"), "byXyz": {k: fl.coverage(g, "lo", "hi") for k, g in h2.groupby("xyz")}}
    ok = 0.75 <= after["all"] <= 0.85
    off_full = fl.rel_offsets(ho, "final")
    ho["lo"], ho["hi"] = fl.apply_rel(ho, "final", off_full)
    res["coverage"] = {"target": "75-85%", "before": rawcov, "afterOutOfSample": after, "fitWindow": "holdout days 1-182", "testWindow": "holdout days 183-365",
                       "afterWithinTarget": ok, "offsetsByXyz": {k: list(v) for k, v in off_full.items()}, "fullYearCoverageAfterInSample": fl.coverage(ho, "lo", "hi"),
                       "note": "Raw = Context Flow P10-P90. After = per-XYZ relative residual quantiles (P10/P90 of (actual-predicted)/max(|predicted|,1)) fitted on days 1-182 and tested on days 183-365."}
    res["_off_full"] = off_full
    # shutdown days
    sd = shutdown_days()
    ho["shut"] = [(p, d) in sd for p, d in zip(ho["plantId"], ho["ds"])]
    s = ho[ho["shut"]]
    n = ho[~ho["shut"]]
    res["shutdownDays"] = {"days": int(s.groupby(["plantId", "ds"]).ngroups), "seriesDays": int(len(s)),
                           "actualAvgPerSeriesDay": float(s["actual"].mean()) if len(s) else None, "predictedAvgPerSeriesDay": float(s["predicted"].mean()) if len(s) else None,
                           "chosenAvgPerSeriesDay": float(s["final"].mean()) if len(s) else None,
                           "nonShutdownActualAvg": float(n["actual"].mean()), "nonShutdownPredictedAvg": float(n["predicted"].mean()),
                           "wapeShutdown": fl.wape(s["actual"], s["predicted"]) if len(s) else None, "wapeNonShutdown": fl.wape(n["actual"], n["predicted"])}
    return tr, ho, res
