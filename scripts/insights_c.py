"""T3 slice B, item 4: active items predicted to go slow/non-moving in 3/6/12 months, with a backtest per horizon to 31 Dec 2025."""
import datetime as dt
from collections import defaultdict
import insights_lib as L

HORIZONS = [(90, "3 months"), (180, "6 months"), (365, "12 months")]
DECLINE_RATIO = 0.5  # demand rate below 50% of the prior 12-month rate counts as a collapse*
CONTINUOUS_DAYS = 300  # issue days in the prior 12 months at/above which demand is treated as continuous


def issue_series():
    c = L.J("consumption_daily")
    out = defaultdict(dict)
    for p, m, _u, d, q in c["rows"]:
        out[(m, p)][d] = q
    return out


def prior_stats(s, end):
    """Statistics from data up to and including `end` only (prior data)."""
    e = dt.date.fromisoformat(end)
    a = (e - dt.timedelta(days=364)).isoformat()
    window = [q for d, q in s.items() if a <= d <= end]
    nz = sorted(q for q in window if q > 0)
    last = max([d for d, q in s.items() if d <= end and q > 0] or [None], key=lambda x: x or "")
    return {"rate": sum(window) / 365.0, "issueDays": len(nz), "medianIssue": nz[len(nz) // 2] if nz else 0.0,
            "idleDays": (e - dt.date.fromisoformat(last)).days if last else None}


def rate_for(st, model_rate):
    """Intermittent series (few issue days): the daily model under-forecasts them (backtest), so the prior 12-month level (Croston-style) is used."""
    return st["rate"] if 0 < st["issueDays"] < CONTINUOUS_DAYS else model_rate


def predicted_idle(st, fc_rate):
    """Expected days between issues in the horizon. Continuous items: median issue / forecast rate. Intermittent items: the observed gap."""
    if st["issueDays"] == 0:
        return None
    if st["issueDays"] < CONTINUOUS_DAYS:
        return round(365.0 / st["issueDays"]), "observed gap between issues (intermittent item)"
    if fc_rate <= 0:
        return 9999, "forecast demand is zero"
    return round(st["medianIssue"] / fc_rate), "median issue / forecast daily demand"


def going_slow(idle, rate, prior_rate):
    cls = L.idle_class(idle)
    if cls in ("SLOW_MOVING", "NON_MOVING", "OBSOLETE"):
        return cls, "idle-day rule"
    if prior_rate > 0 and rate < DECLINE_RATIO * prior_rate:
        return "DEMAND_COLLAPSE", "demand below %d%% of the prior 12-month rate" % (DECLINE_RATIO * 100)
    return None, None


def _risk(m, thresholds):
    v = m["valueInr"] or 0
    return "High" if v >= thresholds[1] else "Medium" if v >= thresholds[0] else "Low"


def predictions():
    ser = issue_series()
    fc = defaultdict(list)
    for r in sorted(L.J("forecast")["rows"], key=lambda r: r["date"]):
        fc[(r["materialId"], r["plantId"])].append(r["adjusted"])
    act = [m for m in L.stock_lines() if m["movementClass"] == "ACTIVE"]
    vals = sorted(m["valueInr"] or 0 for m in act)
    th = (vals[len(vals) // 3], vals[2 * len(vals) // 3])
    rows = []
    for m in act:
        k = (m["materialId"], m["plantId"])
        st = prior_stats(ser[k], L.ASOF)
        row = {"materialId": k[0], "plantId": k[1], "uom": m["uom"], "materialGroup": m["materialGroup"], "materialType": m["materialType"],
               "criticality": m["criticality"], "xyzClass": m["xyzClass"], "currentClass": "ACTIVE", "availableQty": m["availableQty"],
               "valueInr": m["valueInr"], "risk": _risk(m, th), "priorRatePerDay": L.r1(st["rate"], 2), "horizons": []}
        for days, lab in HORIZONS:
            rates = fc.get(k, [])[max(0, days - 90):days]
            fr = rate_for(st, sum(rates) / len(rates) if rates else 0.0)
            idle, how = predicted_idle(st, fr) or (None, "no issues in the prior 12 months")
            cls, basis = going_slow(idle, fr, st["rate"])
            row["horizons"].append({"horizon": lab, "days": days, "forecastRatePerDay": L.r1(fr, 2), "predictedIdleDays": idle,
                                    "predictedClass": cls or "ACTIVE", "goingSlowOrNon": cls is not None, "basis": basis or how})
        flagged = [h["horizon"] for h in row["horizons"] if h["goingSlowOrNon"]]
        row["flaggedHorizons"] = flagged
        row["reason"] = ("Predicted %s within %s (%s). Stock value at risk INR %.0f; risk %s." % (
            row["horizons"][[h["goingSlowOrNon"] for h in row["horizons"]].index(True)]["predictedClass"].replace("_", "-"), flagged[0],
            row["horizons"][[h["goingSlowOrNon"] for h in row["horizons"]].index(True)]["basis"], m["valueInr"] or 0, row["risk"])
            if flagged else "Stays Active at 3, 6 and 12 months on the adjusted forecast; no demand collapse.")
        row["basisType"] = "Prediction"
        rows.append(row)
    return rows


def backtest():
    """Origin 2024-12-31 using prior data only; the 2025 held-out predictions stand in for the forecast; outcome = what actually happened."""
    ser = issue_series()
    hp = defaultdict(list)
    for r in sorted(L.J("forecast_holdout")["series"], key=lambda r: r["date"]):
        hp[(r["materialId"], r["plantId"])].append(r["chosen"])
    out, per = [], []
    for days, lab in HORIZONS:
        end = (dt.date(2024, 12, 31) + dt.timedelta(days=days)).isoformat()
        tp = fp = fn = tn = 0
        fl_ids = []
        for k, preds in hp.items():
            st0 = prior_stats(ser[k], "2024-12-31")
            if st0["idleDays"] is None or st0["idleDays"] > 90:
                continue  # not Active at the origin
            rates = preds[max(0, days - 90):days]
            fr = rate_for(st0, sum(rates) / len(rates))
            idle, _ = predicted_idle(st0, fr) or (None, None)
            pcls, _ = going_slow(idle, fr, st0["rate"]) if idle is not None else (None, None)
            st1 = prior_stats(ser[k], end)
            a90 = sum(ser[k].get(d.isoformat(), 0) for d in (dt.date.fromisoformat(end) - dt.timedelta(days=i) for i in range(90))) / 90
            acls, _ = going_slow(st1["idleDays"] if st1["idleDays"] is not None else 9999, a90, st0["rate"])
            p, a = pcls is not None, acls is not None
            tp, fp, fn, tn = tp + (p and a), fp + (p and not a), fn + (a and not p), tn + (not p and not a)
            per.append({"materialId": k[0], "plantId": k[1], "horizon": lab, "predicted": p, "actual": a})
        n = tp + fp + fn + tn
        out.append({"horizon": lab, "days": days, "originDate": "2024-12-31", "outcomeDate": end, "activeAtOrigin": n, "truePositive": tp, "falsePositive": fp,
                    "falseNegative": fn, "trueNegative": tn, "precision": L.r1(tp / (tp + fp), 3) if tp + fp else None,
                    "recall": L.r1(tp / (tp + fn), 3) if tp + fn else None,
                    "note": "Prior data to 2024-12-31 only; prediction from the held-out 2025 model output; outcome from actual 2025 issues."})
    return out, per
