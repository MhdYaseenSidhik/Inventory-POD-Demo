"""T3 slice A: items 1 (inventory forecast + backtest), 2 (stock lists), 3 (SM/NM/obsolete value, obsolete conversion by FY)."""
import datetime as dt
from collections import defaultdict
import insights_lib as L

ENDS = [("2026-03-31", "to 31 Mar 2026"), ("2026-06-30", "to 30 Jun 2026"), ("2026-12-31", "to 31 Dec 2026")]
BT_ENDS = [("2025-03-31", "Mar 2025"), ("2025-06-30", "Jun 2025"), ("2025-12-31", "Dec 2025")]


def _open_po_by_series():
    out = defaultdict(list)
    for p in L.J("pipeline_open_po")["rows"]:
        out[(p["materialId"], p["plantId"])].append((p["promisedDate"], p["openQty"] or 0))
    return out


def inventory_forecast():
    """Item 1: closing stock at 3 month-ends = opening + receipts (open POs promised by then) - adjusted forecast, minimum 0."""
    fc = L.J("forecast")
    cum = defaultdict(list)  # series -> [(date, cumulative adjusted)]
    run = defaultdict(float)
    for r in sorted(fc["rows"], key=lambda r: (r["seriesId"], r["date"])):
        run[r["seriesId"]] += r["adjusted"]
        cum[r["seriesId"]].append((r["date"], run[r["seriesId"]]))
    pos = _open_po_by_series()
    rows = []
    for m in L.stock_lines():
        sid = m["materialId"] + "|" + m["plantId"]
        row = {"materialId": m["materialId"], "plantId": m["plantId"], "uom": m["uom"], "materialGroup": m["materialGroup"],
               "materialType": m["materialType"], "openingQty": m["availableQty"], "openingDate": L.ASOF, "unitValueInr": L.r1(L.unit_value(m), 2)}
        if sid not in cum:
            row["reason"] = "Not in the forecast model (%s); consumption forecast 0, receipts counted." % m["movementClass"]
        periods = []
        for end, label in ENDS:
            f = max([c for d, c in cum.get(sid, []) if d <= end] or [0.0])
            rec = sum(q for d, q in pos.get((m["materialId"], m["plantId"]), []) if d <= end)
            raw = m["availableQty"] + rec - f
            closing = max(0.0, raw)
            periods.append({"period": label, "periodEnd": end, "receiptsQty": L.r1(rec), "forecastQty": L.r1(f), "closingQty": L.r1(closing),
                            "closingValueInr": L.r1(closing * (L.unit_value(m) or 0)), "floored": raw < 0})
        row["periods"] = periods
        rows.append(row)
    return rows


def inventory_backtest():
    """Backtest of item 1 over 2025 (held-out): opening reconstructed = current stock + 2025 consumption - 2025 receipts; receipts = actual GRs."""
    ho = L.J("forecast_holdout")["series"]
    gr = defaultdict(list)
    for g in L.J("goods_receipts")["rows"]:
        if g["postingDate"] >= "2025-01-01":
            gr[(g["materialId"], g["plantId"])].append((g["postingDate"], g["receivedQty"] or 0))
    act = defaultdict(float); pred = defaultdict(float); acum = {}; pcum = {}
    for r in sorted(ho, key=lambda r: (r["seriesId"], r["date"])):
        s = r["seriesId"]
        act[s] += r["actual"]; pred[s] += r.get("chosen", r["predicted"])
        acum.setdefault(s, []).append((r["date"], act[s])); pcum.setdefault(s, []).append((r["date"], pred[s]))
    stock = {(m["materialId"], m["plantId"]): m for m in L.stock_lines()}
    res = defaultdict(lambda: defaultdict(lambda: [0.0, 0.0, 0]))  # uom -> label -> [sum|err|, sum actual closing, n]
    for s in acum:
        mid, pid = s.split("|")
        m = stock.get((mid, pid))
        if not m:
            continue
        total_gr = sum(q for d, q in gr.get((mid, pid), []))
        opening = m["availableQty"] + act[s] - total_gr
        for end, label in BT_ENDS:
            rec = sum(q for d, q in gr.get((mid, pid), []) if d <= end)
            a = max(0.0, opening + rec - max(c for d, c in acum[s] if d <= end))
            p = max(0.0, opening + rec - max(c for d, c in pcum[s] if d <= end))
            x = res[m["uom"]][label]; x[0] += abs(p - a); x[1] += a; x[2] += 1
    out = []
    for u, d in res.items():
        for end, label in BT_ENDS:
            e, a, n = d[label]
            out.append({"uom": u, "monthEnd": label, "series": n, "wape": L.r1(e / a, 4) if a else None, "actualClosingQty": L.r1(a), "absErrorQty": L.r1(e)})
    return out


def stock_lists():
    """Item 2 by rule (rules beat flags); mismatches with the source status flag are reported."""
    rows, mism = [], []
    for m in L.stock_lines():
        a, mx, ss = m["availableQty"] or 0, m["maxStockQty"] or 0, m["safetyStockQty"] or 0
        tags = []
        if a > 1.5 * mx > 0:
            tags.append("OVERSTOCK")
        elif ss and a < ss:
            tags.append("CRITICAL_SHORTAGE" if m["criticality"] == "VITAL" else "UNDERSTOCK")
        if (m["daysOnHand"] or 0) > 180:
            tags.append("DOH_OVER_180")
        flag = m["inventoryStatus"]
        rule_status = "OVERSTOCK" if "OVERSTOCK" in tags else next((t for t in tags if t in ("UNDERSTOCK", "CRITICAL_SHORTAGE")), "NORMAL")
        if rule_status != flag:
            mism.append({"materialId": m["materialId"], "plantId": m["plantId"], "ruleStatus": rule_status, "sourceFlag": flag})
        if not tags:
            continue
        reasons = []
        if "OVERSTOCK" in tags:
            reasons.append("Available %.0f %s is %.2fx max stock %.0f (rule > 1.5x); excess above max %.0f." % (a, m["uom"], a / mx, mx, a - mx))
        if "UNDERSTOCK" in tags or "CRITICAL_SHORTAGE" in tags:
            reasons.append("Available %.0f %s is below safety stock %.0f (%.0f%% of it)%s." % (a, m["uom"], ss, 100 * a / ss, "; vital item" if m["criticality"] == "VITAL" else ""))
        if "DOH_OVER_180" in tags:
            reasons.append("Days on hand %.0f exceeds 180." % m["daysOnHand"])
        exq = max(0.0, a - mx) if "OVERSTOCK" in tags else 0.0
        rows.append({"materialId": m["materialId"], "plantId": m["plantId"], "uom": m["uom"], "description": m["description"], "materialGroup": m["materialGroup"],
                     "materialType": m["materialType"], "criticality": m["criticality"], "tags": tags, "availableQty": a, "safetyStockQty": ss, "maxStockQty": mx,
                     "daysOnHand": m["daysOnHand"], "excessQty": L.r1(exq), "excessValueInr": L.r1(exq * (L.unit_value(m) or 0)), "valueInr": m["valueInr"],
                     "reason": " ".join(reasons)})
    return rows, mism


def sm_nm_obs():
    """Item 3: value by idle-day class (rule), by plant; obsolete conversion = value of items becoming obsolete per FY (obsolete-since date)."""
    by = defaultdict(lambda: {"items": 0, "valueInr": 0.0})
    mism = []
    for m in L.stock_lines():
        c = L.idle_class(m["daysSinceLastConsumption"])
        k = (m["plantId"], c)
        by[k]["items"] += 1; by[k]["valueInr"] += m["valueInr"] or 0
        if c != m["movementClass"]:
            mism.append({"materialId": m["materialId"], "plantId": m["plantId"], "rule": c, "sourceFlag": m["movementClass"], "daysSinceLastConsumption": m["daysSinceLastConsumption"]})
    rows = [{"plantId": p, "class": c, "items": v["items"], "valueInr": L.r1(v["valueInr"], 2),
             "reason": "Idle-day rule on days since last consumption (Active 0-90, SM 91-180, NM 181-365, Obsolete >365)."} for (p, c), v in sorted(by.items())]
    for c in sorted({c for _, c in by}):
        rows.append({"plantId": "ALL_PLANTS", "class": c, "items": sum(v["items"] for (p, k), v in by.items() if k == c),
                     "valueInr": L.r1(sum(v["valueInr"] for (p, k), v in by.items() if k == c), 2), "reason": "Plant sum."})
    val = {(m["materialId"]): 0.0 for m in L.stock_lines()}
    for m in L.stock_lines():
        val[m["materialId"]] += m["valueInr"] or 0
    conv = defaultdict(lambda: {"items": 0, "valueInr": 0.0, "materials": []})
    na = []
    for o in L.J("obsolete_since")["rows"]:
        d = o["obsoleteSince"]
        if not d or d == "Not available" or o["materialId"] not in val or not val[o["materialId"]]:
            na.append({"materialId": o["materialId"], "value": "Not available", "reason": o.get("reason") or "No stock row or no obsolete-since date; excluded from conversion value."})
            continue
        f = L.fy(d)
        conv[f]["items"] += 1; conv[f]["valueInr"] += val[o["materialId"]]; conv[f]["materials"].append(o["materialId"])
    conversion = [{"fy": f, "newlyObsoleteItems": v["items"], "newlyObsoleteValueInr": L.r1(v["valueInr"], 2), "materials": v["materials"],
                   "reason": "Value at as-of stock of items whose obsolete-since date falls in the FY (FY Apr-Mar*; value is current, history of value not stored)."} for f, v in sorted(conv.items())]
    return rows, mism, conversion, na
