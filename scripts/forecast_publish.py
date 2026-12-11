"""T2 publisher, part 1: forecast.json, forecast_holdout.json, forecast_adjustment.json.
Inputs: raw/forecast/*.csv (Context Flow downloads of the experiment in scripts/forecast_experiment.json) + public/data/*.json.
Nothing here predicts: the daily forecast is what Context Flow returned; baselines are the naive / seasonal-naive / SBA rules in forecast_lib."""
import json, os
import numpy as np
import pandas as pd
import forecast_lib as fl
import forecast_analysis as fa

ROOT, D, RAW = fa.ROOT, fa.D, fa.RAW
EXP = json.load(open(os.path.join(ROOT, "scripts", "forecast_experiment.json")))
LABEL = "Simulated data - not connected to any live system."
ADJ_MONTHS = ["2025-10", "2025-11", "2025-12"]
KEEP = ["forecast.json", "forecast_holdout.json", "forecast_adjustment.json", "requirement_forecast.json"]


def dump(name, obj):
    p = os.path.join(D, name)
    with open(p, "w") as f:
        json.dump(obj, f, separators=(",", ":"), default=lambda o: None if o != o else float(o) if isinstance(o, (np.floating, np.integer)) else str(o))
    return os.path.getsize(p)


def r(x, n=3):
    return None if x is None or (isinstance(x, float) and x != x) else round(float(x), n)


def load_forecast(meta, choice, off_full, tr):
    f = pd.read_csv(os.path.join(RAW, "forecast.csv"))
    f = f.rename(columns={"net_consumption_forecast": "predicted", "0.1": "q10", "0.9": "q90"})[["series_id", "ds", "predicted", "q10", "q90"]]
    f["dayAhead"] = (pd.to_datetime(f["ds"]) - pd.Timestamp("2025-12-31")).dt.days
    assert f["dayAhead"].min() == 1 and f["dayAhead"].max() == 365, "forecast must start the day after history and last 365 days"
    assert f.groupby("series_id").size().eq(365).all() and not f.duplicated(["series_id", "ds"]).any()
    for c in ("materialId", "plantId", "uom", "materialGroup", "materialType", "xyzClass"):
        f[c] = f["series_id"].map(meta[c])
    f["xyz"] = f["xyzClass"]
    f["method"] = f["xyz"].map(lambda x: choice[x]["method"])
    f["final"] = f["predicted"]
    for x, c in choice.items():  # classes where a baseline beat the model use the baseline for 2026
        if c["col"] != "predicted":
            kind = {"naive": "naive", "snaive": "snaive", "sba": "sba"}[c["col"]]
            for sid in f.loc[f["xyz"] == x, "series_id"].unique():
                m = f["series_id"] == sid
                f.loc[m, "final"] = fl.baseline_future(tr[tr["series_id"] == sid], kind, f.loc[m, "ds"].tolist())[sid]
    f["lower"], f["upper"] = fl.apply_rel(f, "final", off_full)
    return f


def by_plant(df, col, key):
    """Sum per plant x UoM x day/month. Never across UoM."""
    g = df.groupby(["plantId", "uom", key])[col if isinstance(col, list) else [col]].sum().reset_index()
    return g


def holdout_file(tr, ho, res, meta):
    ov = res["overall"]
    ho = ho.copy()
    ho["month"] = ho["ds"].str[:7]
    sd = res["shutdownDays"]
    series = [{"seriesId": a, "materialId": b, "plantId": c, "uom": u, "materialGroup": g, "materialType": t, "xyzClass": x, "date": d, "actual": r(ac, 1), "predicted": r(p, 1),
               "naive": r(n, 1), "seasonalNaive": r(s, 1), "sba": r(sb, 1), "chosen": r(fi, 1), "method": mth, "lower": r(lo, 1), "upper": r(hi, 1), "shutdownDay": bool(sh)}
              for a, b, c, u, g, t, x, d, ac, p, n, s, sb, fi, mth, lo, hi, sh in zip(
                  ho["series_id"], ho["materialId"], ho["plantId"], ho["uom"], ho["materialGroup"], ho["materialType"], ho["xyz"], ho["ds"], ho["actual"], ho["predicted"],
                  ho["naive"], ho["snaive"], ho["sba"], ho["final"], ho["method"], ho["lo"], ho["hi"], ho["shut"])]
    pd_ = by_plant(ho, ["actual", "predicted", "final"], "ds").rename(columns={"ds": "date"})
    pm = by_plant(ho, ["actual", "predicted", "final"], "month")
    def pack(g, k):
        return [{"plantId": a, "uom": u, k: d, "actual": r(x, 1), "predicted": r(p, 1), "chosen": r(f, 1)} for a, u, d, x, p, f in zip(g["plantId"], g["uom"], g[k], g["actual"], g["predicted"], g["final"])]
    def grp(name):
        return [{"key": x["key"], "series": x["series"], "wape": {k: r(v, 4) for k, v in x["wape"].items()}} for x in res[name]]
    mats = [{**{k: x[k] for k in ("seriesId", "materialId", "plantId", "uom", "xyzClass")}, "wape": {k: r(v, 4) for k, v in x["wape"].items()}} for x in res["byMaterial"]]
    return {
        "kind": "backtest", "granularity": "day", "dataLabel": "SIMULATED",
        "note": "BACKTEST on held-out days (2025-01-01 to 2025-12-31) the model did not see; not a forecast of future days. Quantities are in each material's base UoM and are never summed across UoM.",
        "experimentId": EXP["experimentId"], "predictionLength": 365, "holdoutFrom": res["holdoutFrom"], "holdoutTo": res["holdoutTo"],
        "metric": EXP["metric"], "targetTransform": EXP["targetTransform"], "contextFlowBacktestMetrics": EXP["contextFlowBacktestMetrics"],
        "error": {"mae": r(ov["predicted"]["mae"]), "wape": r(ov["predicted"]["wape"], 4), "bias": r(ov["predicted"]["bias"]), "biasPct": r(ov["predicted"]["biasPct"], 4),
                  "totals": [{"days": d, "wape": r(ov["predicted"]["totalsWape"][str(d)], 4)} for d in (90, 180, 365)],
                  "shutdownDays": {"actualAvg": r(sd["actualAvgPerSeriesDay"]), "predictedAvg": r(sd["predictedAvgPerSeriesDay"]), "days": sd["days"], "seriesDays": sd["seriesDays"],
                                   "nonShutdownActualAvg": r(sd["nonShutdownActualAvg"]), "nonShutdownPredictedAvg": r(sd["nonShutdownPredictedAvg"]),
                                   "wapeShutdown": r(sd["wapeShutdown"], 4), "wapeNonShutdown": r(sd["wapeNonShutdown"], 4)}},
        "baselines": {k: {"mae": r(v["mae"]), "wape": r(v["wape"], 4), "bias": r(v["bias"]), "totals": [{"days": d, "wape": r(v["totalsWape"][str(d)], 4)} for d in (90, 180, 365)]}
                      for k, v in ov.items() if k != "predicted"},
        "baselineDefinitions": {"naive": "last observed day before the holdout, repeated", "snaive": "same calendar day one year earlier (365-day lag)", "sba": "Syntetos-Boylan-adjusted Croston level, alpha 0.1 (intermittent demand)"},
        "leaderboard": EXP["leaderboard"], "byXyz": grp("byXyz"), "byUom": [{"uom": u, "series": int(g["series_id"].nunique()), "wape": {c: r(fl.wape(g["actual"], g[c]), 4) for c in ["predicted", "naive", "snaive", "sba", "final"]}} for u, g in ho.groupby("uom")],
        "overallWapeNote": "Overall WAPE is a unitless ratio over all series (EA dominates the volume); per-UoM WAPE is in byUom. Quantities are never summed across UoM in any published total.",
        "byGroup": grp("byGroup"), "byType": grp("byType"), "byMaterial": mats,
        "methodByXyz": res["methodByXyz"], "chosenOverall": res["final"], "coverage": res["coverage"],
        "byPlantDay": pack(pd_, "date"), "byPlantMonth": pack(pm, "month"), "series": series}


def adjustment(ho, f):
    """Oct-Dec 2025 monthly correction using prior data only, then the same rule applied to 2026 (only Jan 2026 has a prior actual month)."""
    h = ho.rename(columns={"final": "orig"})
    mon = fl.monthly(h, ["orig", "actual"])
    fm = fl.monthly(f.rename(columns={"final": "orig"}), ["orig"])
    fm["actual"] = np.nan
    allm = pd.concat([mon, fm], ignore_index=True)
    months = ADJ_MONTHS + sorted(fm["month"].unique())
    rows = fl.correct_months(allm, months)
    meta = f.drop_duplicates("series_id").set_index("series_id")
    out = []
    for x in rows:
        m = meta.loc[x["seriesId"]]
        a = x["actual"]
        x.update({"materialId": m["materialId"], "plantId": m["plantId"], "uom": m["uom"], "materialGroup": m["materialGroup"], "materialType": m["materialType"], "xyzClass": m["xyz"]})
        x["period"] = "backtest-2025" if x["month"] in ADJ_MONTHS else "forecast-2026"
        x["absErrorOriginal"] = None if a is None else abs(x["original"] - a)
        x["absErrorAdjusted"] = None if a is None else abs(x["adjusted"] - a)
        x["gain"] = None if a is None else x["absErrorOriginal"] - x["absErrorAdjusted"]
        x["prevMonthDeviation"] = None if x["prevMonthDeviationInf"] else x["prevMonthDeviation"]
        out.append(x)
    return pd.DataFrame(out)


def adjustment_file(adj):
    bt = adj[adj["period"] == "backtest-2025"]
    summ = []
    for (mth, u), g in bt.groupby(["month", "uom"]):
        a = g["actual"].sum()
        summ.append({"month": mth, "uom": u, "series": int(len(g)), "corrected": int(g["corrected"].sum()), "original": r(g["original"].sum(), 1), "actual": r(a, 1),
                     "adjusted": r(g["adjusted"].sum(), 1), "wapeOriginal": r(g["absErrorOriginal"].sum() / a, 4) if a else None,
                     "wapeAdjusted": r(g["absErrorAdjusted"].sum() / a, 4) if a else None, "gainAbsQty": r(g["gain"].sum(), 1)})
    tot = []
    for u, g in bt.groupby("uom"):
        a = g["actual"].sum()
        tot.append({"uom": u, "wapeOriginal": r(g["absErrorOriginal"].sum() / a, 4), "wapeAdjusted": r(g["absErrorAdjusted"].sum() / a, 4), "gainAbsQty": r(g["gain"].sum(), 1),
                    "correctedSeriesMonths": int(g["corrected"].sum()), "seriesMonths": int(len(g))})
    a = bt["actual"].sum()
    cols = ["seriesId", "materialId", "plantId", "uom", "materialGroup", "materialType", "xyzClass", "month", "period", "original", "actual", "prevMonthDeviation", "corrected", "factor", "adjusted", "gain"]
    rows = [{k: (r(v, 4) if isinstance(v, (float, np.floating)) else (bool(v) if isinstance(v, (np.bool_, bool)) else v)) for k, v in rec.items()} for rec in adj[cols].to_dict("records")]
    return {"kind": "monthly-correction", "dataLabel": "SIMULATED", "experimentId": EXP["experimentId"],
            "rule": "Prior data only. For each series and month M: deviation(M-1) = (original(M-1) - actual(M-1)) / actual(M-1). If |deviation| > 20% the original forecast of month M is multiplied by actual(M-1)/original(M-1), limited to 0.25-4.0; otherwise factor 1. Original = the chosen backtest forecast (model, or the better baseline for its XYZ class).",
            "backtestMonths": ADJ_MONTHS, "threshold": 0.20, "factorLimits": [0.25, 4.0],
            "repeat": "python3 scripts/forecast_publish.py re-applies the rule; for 2026 each month becomes correctable once the previous month's actual consumption is in the daily history (next refresh). Only 2026-01 has a prior actual month today.",
            "summaryByMonthUom": summ, "totalsByUom": tot, "rows": rows,
            "corrections2026": [x for x in rows if x["period"] == "forecast-2026" and x["corrected"]]}


def forecast_file(f, adj, tr):
    fa_ = adj[adj["period"] == "forecast-2026"][["seriesId", "month", "factor", "corrected"]].rename(columns={"seriesId": "series_id"})
    f = f.assign(month=f["ds"].str[:7]).merge(fa_, on=["series_id", "month"], how="left")
    f["adjusted"] = f["final"] * f["factor"].fillna(1.0)
    shut = []
    for s in fa.J("shutdowns.json")["rows"]:
        for d in pd.date_range(s["startDate"], s["endDate"]):
            if "2026-01-01" <= d.strftime("%Y-%m-%d") <= "2026-12-31":
                shut.append({"plantId": s["plantId"], "date": d.strftime("%Y-%m-%d"), "shutdownId": s["shutdownId"]})
    tot = []
    for sid, g in f.groupby("series_id"):
        g = g.sort_values("dayAhead")
        for d in (90, 180, 365):
            x = g[g["dayAhead"] <= d]
            tot.append({"seriesId": sid, "materialId": g["materialId"].iloc[0], "plantId": g["plantId"].iloc[0], "uom": g["uom"].iloc[0], "materialGroup": g["materialGroup"].iloc[0],
                        "materialType": g["materialType"].iloc[0], "days": d, "predicted": r(x["final"].sum(), 1), "modelPredicted": r(x["predicted"].sum(), 1), "adjusted": r(x["adjusted"].sum(), 1)})
    f["month"] = f["ds"].str[:7]
    pdy = by_plant(f, ["final", "adjusted"], "ds").rename(columns={"ds": "date"})
    pmo = by_plant(f, ["final", "adjusted"], "month")
    cnt = f.groupby("month")["ds"].nunique()
    da = f.drop_duplicates("ds").set_index("ds")["dayAhead"]
    rows = [{"seriesId": a, "materialId": b, "plantId": c, "uom": u, "materialGroup": g, "materialType": t, "xyzClass": x, "method": m, "date": d, "dayAhead": int(k),
             "predicted": r(p, 2), "adjusted": r(ad, 2), "modelPredicted": r(mp, 2), "lower": r(lo, 2), "upper": r(hi, 2)}
            for a, b, c, u, g, t, x, m, d, k, p, ad, mp, lo, hi in zip(f["series_id"], f["materialId"], f["plantId"], f["uom"], f["materialGroup"], f["materialType"], f["xyz"], f["method"],
                                                                      f["ds"], f["dayAhead"], f["final"], f["adjusted"], f["predicted"], f["lower"], f["upper"])]
    return f, {
        "available": True, "reason": None, "kind": "forecast", "granularity": "day", "dataLabel": "SIMULATED", "experimentId": EXP["experimentId"], "assetId": EXP["forecastAssetId"],
        "predictionLength": 365, "forecastFrom": "2026-01-01", "forecastTo": "2026-12-31",
        "horizons": [{"label": "3 months", "days": 90}, {"label": "6 months", "days": 180}, {"label": "12 months", "days": 365}],
        "note": ("Daily net consumption forecast per material and plant (series_id = material|plant) for 2026 from Context Flow (time_series, fast preset, RMSE, onprem, "
                 f"best model {EXP['bestModel']}). Covariates: material_type; known in advance and passed for 2026 via the future values file: {', '.join(EXP['knownCovariateColumns'])}. "
                 "The model was trained on 2022-2025 including past shutdowns and was given the planned 2026 shutdown days (shutdown_day). "
                 "predicted = chosen method per XYZ class (see forecast_holdout.json methodByXyz); modelPredicted = Context Flow mean; adjusted = predicted x Oct-Dec rule monthly correction (forecast_adjustment.json), "
                 "which feeds requirement_forecast.json. lower/upper = recalibrated P10-P90. Project requirements are NOT included here. Quantities in base UoM; never summed across UoM."),
        "plannedShutdownDays": shut, "totals": tot,
        "byPlantDay": [{"plantId": a, "uom": u, "date": d, "dayAhead": int(da[d]), "predicted": r(p, 1), "adjusted": r(ad, 1)} for a, u, d, p, ad in zip(pdy["plantId"], pdy["uom"], pdy["date"], pdy["final"], pdy["adjusted"])],
        "byPlantMonth": [{"plantId": a, "uom": u, "month": m, "predicted": r(p, 1), "adjusted": r(ad, 1), "days": int(cnt[m])} for a, u, m, p, ad in zip(pmo["plantId"], pmo["uom"], pmo["month"], pmo["final"], pmo["adjusted"])],
        "rows": rows}


ENDS = [("2026-03-31", "to 31 Mar 2026"), ("2026-06-30", "to 30 Jun 2026"), ("2026-12-31", "to 31 Dec 2026")]
Z = {"VITAL": 2.33, "ESSENTIAL": 1.645, "DESIRABLE": 1.28}  # service levels 99 / 95 / 90 % from dims.criticality


def lead_stats():
    lt = pd.DataFrame(fa.J("lead_times.json")["rows"])
    out = {}
    for (m, p), g in lt.groupby(["materialId", "plantId"]):
        n = g["orders"].sum()
        mean = float((g["meanDays"] * g["orders"]).sum() / n)
        var = float(((g["stdDays"].fillna(0) ** 2 + (g["meanDays"] - mean) ** 2) * g["orders"]).sum() / n)
        out[(m, p)] = (mean, var ** 0.5, int(n))
    return out


def requirement_file(f, tr):
    meta = fa.load_series_meta()
    mat = fa.J("materials.json")["rows"]
    lt = lead_stats()
    proj = pd.DataFrame(fa.J("projects.json")["rows"])
    po = pd.DataFrame(fa.J("pipeline_open_po.json")["rows"])
    po_price = pd.DataFrame(fa.J("purchase_orders.json")["rows"])
    price_fb = po_price.sort_values("poDate").groupby(["materialId", "plantId"])["unitPriceInr"].last().to_dict()
    ml = pd.DataFrame(fa.J("maintenance.json")["lines"])
    ml = ml[(ml["requirementDate"] >= "2026-01-01") & (ml["requirementDate"] <= "2026-12-31")]
    fc = {k: g.sort_values("dayAhead") for k, g in f.groupby("series_id")}
    rows, notes = [], []
    for m in mat:
        if not m["stockLine"]:
            continue
        sid = m["materialId"] + "|" + m["plantId"]
        mid, pl = m["materialId"], m["plantId"]
        price = (m["valueInr"] / m["availableQty"]) if m["availableQty"] else price_fb.get((mid, pl))
        mean, sd, n = lt.get((mid, pl), (m.get("leadTimeDays"), 0.0, 0))
        in_model = sid in fc
        if in_model:
            g = fc[sid]; days = g["ds"].tolist(); daily = g["adjusted"].values
            reason = None
        else:
            days = [d.strftime("%Y-%m-%d") for d in pd.date_range("2026-01-01", "2026-12-31")]; daily = np.zeros(len(days))
            reason = (f"{m['movementClass'].replace('_', '-').title()} item (idle {m['daysSinceLastConsumption']} days): consumption forecast is 0; only planned maintenance and project requirements are listed. "
                      "Not in the daily model (moving items only).")
        mp = ml[(ml["materialId"] == mid) & (ml["plantId"] == pl)]
        pr = proj[(proj["materialId"] == mid) & (proj["plantId"] == pl)]
        pos = po[(po["materialId"] == mid) & (po["plantId"] == pl)]
        cum = np.cumsum(daily)
        dem_sd = float(tr[tr["series_id"] == sid]["net_consumption"].tail(365).std()) if in_model else 0.0
        dmean = float(daily.mean()) if len(daily) else 0.0
        ss_lt = None
        if mean is not None:
            ss_lt = Z[m["criticality"]] * (((mean * dem_sd ** 2) + (dmean * sd) ** 2) ** 0.5)
        per = []
        for end, label in ENDS:
            k = days.index(end) + 1
            fq = float(cum[k - 1])
            mq = float(mp[mp["requirementDate"] <= end]["requiredQty"].sum())
            pq = float(pr[pr["requiredDate"] <= end]["requiredQty"].sum())
            plan_added = 0.0 if in_model else mq  # modelled series already carry planned maintenance as a covariate: not added twice
            gross = max(0.0, fq + pq + plan_added)  # a requirement cannot be negative (more reversals than issues expected = 0 required)
            due = float(pos[pos["promisedDate"] <= end]["openQty"].sum())
            ss = m["safetyStockQty"] or 0.0
            net = max(0.0, gross + ss - m["availableQty"] - due)
            per.append({"period": label, "periodEnd": end, "forecastQty": r(fq, 1), "plannedMaintenanceQty": r(mq, 1), "plannedMaintenanceAddedQty": r(plan_added, 1),
                        "projectQty": r(pq, 1), "grossQty": r(gross, 1), "safetyStockQty": r(ss, 1), "stockQty": r(m["availableQty"], 1), "openPoDueQty": r(due, 1),
                        "netQty": r(net, 1), "netValueInr": None if price is None else r(net * price, 0), "grossValueInr": None if price is None else r(gross * price, 0)})
        # PR timing: first day projected position (stock + open PO due by then - cumulative demand incl. projects) falls to safety stock
        need, prd, status = None, None, "No requirement in 2026"
        pdte = pd.DataFrame({"d": days, "cum": cum})
        for i, d in enumerate(days):
            pcum = cum[i] + float(pr[pr["requiredDate"] <= d]["requiredQty"].sum()) + (0.0 if in_model else float(mp[mp["requirementDate"] <= d]["requiredQty"].sum()))
            dueq = float(pos[pos["promisedDate"] <= d]["openQty"].sum())
            if m["availableQty"] + dueq - pcum <= (m["safetyStockQty"] or 0.0):
                need = d; break
        if need:
            if mean is None:
                status, prd = "Not available: no lead time in the source", None
            else:
                prd = (pd.Timestamp(need) - pd.Timedelta(days=int(round(mean + sd)))).strftime("%Y-%m-%d")
                status = "Raise now" if prd <= "2026-01-01" else "Planned"
        rows.append({"seriesId": sid, "materialId": mid, "plantId": pl, "uom": m["uom"], "description": m["description"], "materialGroup": m["materialGroup"], "materialType": m["materialType"],
                     "criticality": m["criticality"], "xyzClass": m["xyzClass"], "movementClass": m["movementClass"], "inModel": in_model, "reason": reason,
                     "unitValueInr": None if price is None else r(price, 2), "leadTimeMeanDays": r(mean, 1), "leadTimeStdDays": r(sd, 1), "leadTimeOrders": n,
                     "suggestedSafetyStockQty": r(ss_lt, 1), "stockoutNeedDate": need, "recommendedPrDate": prd, "prStatus": status, "periods": per})
    return rows


def checks(tr, ho, f, adj, req):
    cd = fa.J("consumption_daily.json")
    c = pd.DataFrame(cd["rows"], columns=cd["fields"])
    c["series_id"] = c["materialId"] + "|" + c["plantId"]
    t = tr.copy()
    t["month"] = t["ds"].str[:7]
    c["month"] = c["date"].str[:7]
    cm = c[c["series_id"].isin(t["series_id"].unique())].groupby(["series_id", "month"])["netConsumption"].sum()
    tm = t.groupby(["series_id", "month"])["net_consumption"].sum()
    diff = float((cm - tm).abs().max())
    return {"train_rows": int(len(tr)), "series": int(tr["series_id"].nunique()), "days": int(tr["ds"].nunique()), "duplicate_series_days": int(tr.duplicated(["series_id", "ds"]).sum()),
            "rows_equal_series_x_days": bool(len(tr) == tr["series_id"].nunique() * tr["ds"].nunique()),
            "train_vs_consumption_daily_max_abs_monthly_diff": diff, "monthly_totals_match": diff < 0.5,
            "holdout_rows": int(len(ho)), "forecast_rows": int(len(f)), "forecast_series": int(f["series_id"].nunique()),
            "forecast_first_day": f["ds"].min(), "forecast_last_day": f["ds"].max(), "forecast_duplicate_series_days": int(f.duplicated(["series_id", "ds"]).sum()),
            "forecast_days_per_series": int(f.groupby("series_id").size().iloc[0]), "requirement_rows": len(req),
            "correction_rows_backtest": int((adj["period"] == "backtest-2025").sum())}


def main():
    tr, ho, res = fa.analyse()
    meta = fa.load_series_meta()
    f = load_forecast(meta, res["methodByXyz"], res["_off_full"], tr)
    adj = adjustment(ho, f)
    f, fobj = forecast_file(f, adj, tr)
    req = requirement_file(f, tr)
    ck = checks(tr, ho, f, adj, req)
    assert ck["monthly_totals_match"] and ck["rows_equal_series_x_days"] and ck["duplicate_series_days"] == 0, ck
    hobj = holdout_file(tr, ho, res, meta)
    aobj = adjustment_file(adj)
    robj = {"kind": "requirement-forecast", "dataLabel": "SIMULATED", "asOf": "2025-12-31", "experimentId": EXP["experimentId"], "periods": [e[1] for e in ENDS],
            "definition": {"gross": "(floored at 0) adjusted consumption forecast to the period end + project requirements due by the period end (planned maintenance is already a model covariate for modelled series, so it is not added again; it is added only for items outside the model)",
                           "net": "max(0, gross + safety stock - stock on hand - open PO quantity promised by the period end)", "inr": "net and gross x unit value (stock value / available qty)"},
            "note": "Quantities per material and plant in base UoM first, INR second; no sums across UoM. Obsolete, non-moving and no-movement items: consumption 0 plus planned requirements, reason given, still listed.",
            "rows": req}
    sizes = {n: dump(n, o) for n, o in (("forecast.json", fobj), ("forecast_holdout.json", hobj), ("forecast_adjustment.json", aobj), ("requirement_forecast.json", robj))}
    counts = {"forecast.json": len(fobj["rows"]), "forecast_holdout.json": len(hobj["series"]), "forecast_adjustment.json": len(aobj["rows"]), "requirement_forecast.json": len(req)}
    update_manifest(sizes, counts, res, ck, f)
    print(json.dumps({"sizes": sizes, "counts": counts, "checks": ck}, default=str))


def update_manifest(sizes, counts, res, ck, f):
    import datetime as dt
    p = os.path.join(D, "manifest.json")
    m = json.load(open(p))
    gen = dt.datetime.now(dt.timezone.utc).isoformat()
    src = {"integrationId": EXP["integrationId"], "experimentId": EXP["experimentId"], "syncId": EXP["trainSyncId"], "assetId": EXP["trainAssetId"], "trainAssetId": EXP["trainAssetId"], "trainSyncId": EXP["trainSyncId"], "futureSyncId": EXP["futureSyncId"],
           "futureAssetId": EXP["futureAssetId"], "forecastAssetId": EXP["forecastAssetId"]}
    m["files"] = [x for x in m["files"] if x["name"] not in KEEP] + [{"name": n, "rows": counts[n], "bytes": sizes[n], "generatedAt": gen, "source": src} for n in KEEP]
    ov = res["overall"]["predicted"]
    m["forecast"] = {"experimentId": EXP["experimentId"], "experimentCreatedAt": EXP["experimentCreatedAt"], "problemType": "time_series", "granularity": "day", "predictionLength": 365,
                     "seriesCount": EXP["seriesCount"], "preset": "fast", "engine": "onprem", "knownCovariateColumns": EXP["knownCovariateColumns"], "covariateColumns": EXP["covariateColumns"],
                     "targetTransform": EXP["targetTransform"], "futureAssetId": EXP["futureAssetId"], "bestModel": EXP["bestModel"], "metric": EXP["metric"],
                     "backtestError": {"mae": r(ov["mae"]), "wape": r(ov["wape"], 4), "totalsWape": {k: r(v, 4) for k, v in ov["totalsWape"].items()}},
                     "verdict": EXP["verdict"], "verdictReasons": EXP["verdictReasons"], "forecastAssetId": EXP["forecastAssetId"], "forecastFrom": "2026-01-01", "forecastTo": "2026-12-31",
                     "methodByXyz": {k: v["method"] for k, v in res["methodByXyz"].items()}, "intervalCoverage": {"before": res["coverage"]["before"]["all"], "afterOutOfSample": res["coverage"]["afterOutOfSample"]["all"]},
                     "checks": ck, "dataLabel": "SIMULATED"}
    json.dump(m, open(p, "w"), indent=1)


if __name__ == "__main__":
    main()
