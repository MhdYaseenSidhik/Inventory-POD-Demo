"""T3 slice B: items 5 (PR recommendation), 8 (MRP eligibility), 9 (ROP history), 12 (opportunity)."""
import datetime as dt, math
from collections import defaultdict
import insights_lib as L


def pr_recommendations():
    """Item 5: active, not overstock. Date stock + pipeline reaches ROP at the adjusted forecast rate; qty to max respecting MOQ/multiple."""
    fc = L.J("forecast")["rows"]
    daily = defaultdict(list)
    for r in sorted(fc, key=lambda r: (r["seriesId"], r["date"])):
        daily[r["seriesId"]].append((r["date"], r["adjusted"]))
    pos = defaultdict(float)
    for p in L.J("pipeline_open_po")["rows"]:
        pos[(p["materialId"], p["plantId"])] += p["openQty"] or 0
    rec = {(r["materialId"], r["plantId"]): r for r in L.J("reorder")["rows"]}
    sd = [s for s in L.J("shutdowns")["rows"] if s["endDate"] >= "2026-01-01"]
    asof = dt.date.fromisoformat(L.ASOF)
    rows = []
    for m in L.stock_lines():
        if m["movementClass"] != "ACTIVE" or m["inventoryStatus"] == "OVERSTOCK" or (m["availableQty"] or 0) > 1.5 * (m["maxStockQty"] or 1e18):
            continue
        key = (m["materialId"], m["plantId"])
        pos_q = pos.get(key, 0.0)
        position = m["availableQty"] + pos_q
        rop, mx = m["reorderPointQty"], m["maxStockQty"]
        src = rec.get(key, {})
        moq, mult = src.get("minOrderQty") or 1, src.get("orderMultiple") or 1
        row = {"materialId": m["materialId"], "plantId": m["plantId"], "uom": m["uom"], "materialGroup": m["materialGroup"], "materialType": m["materialType"],
               "criticality": m["criticality"], "availableQty": m["availableQty"], "pipelineQty": pos_q, "stockPlusPipelineQty": position,
               "reorderPointQty": rop, "maxStockQty": mx, "minOrderQty": moq, "orderMultiple": mult}
        if position <= rop:
            # last date the position was at/below ROP is today -> overdue by the lead-time-driven gap
            row["recommendedPrDate"] = "Raise now"
            od = None
            rate = (sum(q for _, q in daily.get(key[0] + "|" + key[1], [])[:90]) / 90) or None
            if rate:
                od = max(0, math.ceil((rop - position) / rate))
            row["daysOverdue"] = od
            row["reasonOverdue"] = "Stock + pipeline %.0f is at or below ROP %.0f." % (position, rop) + ("" if od is not None else " Days overdue Not available: no forecast demand.")
            hit = None
        else:
            cum, hit = position, None
            for d, q in daily.get(key[0] + "|" + key[1], []):
                cum -= q
                if cum <= rop:
                    hit = d
                    break
            row["recommendedPrDate"] = hit or "Not needed in 2026"
            row["daysOverdue"] = 0
        need = max(0.0, mx - position)
        q = max(moq, math.ceil(need / mult) * mult) if need > 0 else 0
        row["recommendedQty"] = float(q)
        row["estimatedValueInr"] = L.r1(q * (L.unit_value(m) or 0), 2)
        sdw = next((s for s in sd if s["plantId"] == m["plantId"] and hit and s["startDate"] <= hit <= s["endDate"]), None)
        row["shutdownFlag"] = bool(sdw)
        row["shutdownId"] = sdw["shutdownId"] if sdw else None
        row["prType"] = "ZSDN" if sdw else "ZSTD"
        row["prTypeNote"] = "PR type proposed*; HZL to confirm."
        row["coveredByPipeline"] = bool(m["availableQty"] <= rop < position)
        row["basis"] = "Rule" if position <= rop else "Prediction"
        row["reason"] = ("Raise now: " if position <= rop else "Stock + pipeline reaches ROP on %s at the adjusted forecast; " % row["recommendedPrDate"]) + \
            "order up to max %.0f, MOQ %s, multiple %s." % (mx, moq, mult)
        rows.append(row)
    return rows


def mrp_eligibility():
    """Item 8: eligible if consumed in >=9 of the last 12 months and active, else Manual."""
    cons = L.consumption_by_series_month()
    months = ["2025-%02d" % i for i in range(1, 13)]
    rows = []
    for m in L.stock_lines():
        s = cons.get((m["materialId"], m["plantId"]), {})
        used = [1 if s.get(x, 0) > 0 else 0 for x in months]
        n = sum(used)
        h1, h2 = sum(s.get(x, 0) for x in months[:6]), sum(s.get(x, 0) for x in months[6:])
        trend = "Rising" if h2 > h1 * 1.1 else "Falling" if h2 < h1 * 0.9 else "Flat"
        ok = n >= 9 and m["movementClass"] == "ACTIVE"
        rows.append({"materialId": m["materialId"], "plantId": m["plantId"], "uom": m["uom"], "monthsUsedOf12": n, "months": used, "trend": trend,
                     "movementClass": m["movementClass"], "mrpClass": "MRP Eligible" if ok else "Manual",
                     "reason": "Used in %d of 12 months of 2025; movement class %s (rule: >=9 months and Active)." % (n, m["movementClass"])})
    return rows


def rop_review(threshold=0.10):
    """Item 9: latest ROP change per series vs current ROP; suggested ROP = lead-time demand + SS from the data; flag >10% difference."""
    cur = {(m["materialId"], m["plantId"]): m for m in L.stock_lines()}
    lt = defaultdict(list)
    for t in L.J("lead_times")["rows"]:
        if t["meanDays"]:
            lt[(t["materialId"], t["plantId"])].append(t)
    hist = defaultdict(list)
    for h in L.J("rop_history")["rows"]:
        hist[(h["materialId"], h["plantId"])].append(h)
    rows = []
    for k, m in cur.items():
        hs = sorted(hist.get(k, []), key=lambda h: h["changeDate"])
        lts = lt.get(k, [])
        n = sum(t["orders"] for t in lts) or 0
        mean = sum(t["meanDays"] * t["orders"] for t in lts) / n if n else m.get("leadTimeDays")
        dem = (m["trailing12mDemandQty"] or 0) / 365
        row = {"materialId": m["materialId"], "plantId": m["plantId"], "uom": m["uom"], "currentRopQty": m["reorderPointQty"], "currentSafetyStockQty": m["safetyStockQty"],
               "lastChangeDate": hs[-1]["changeDate"] if hs else None, "changes": len(hs),
               "history": [{"date": h["changeDate"], "oldRopQty": h["oldRopQty"], "newRopQty": h["newRopQty"], "reason": h["reason"]} for h in hs]}
        if mean and m["safetyStockQty"] is not None:
            sug = dem * mean + m["safetyStockQty"]
            diff = (sug - m["reorderPointQty"]) / m["reorderPointQty"] if m["reorderPointQty"] else None
            row.update({"suggestedRopQty": L.r1(sug), "leadTimeMeanDays": L.r1(mean), "diffPct": L.r1(100 * diff, 1) if diff is not None else None,
                        "flag": bool(diff is not None and abs(diff) > threshold), "suggestedSafetyStockQty": m["safetyStockQty"],
                        "reason": "Suggested ROP = trailing-12m daily demand x mean lead time + current SS; safety stock kept as published (not re-derived)."})
        else:
            row.update({"suggestedRopQty": "Not available", "flag": False, "reason": "No lead time or safety stock for this item."})
        rows.append(row)
    return rows


def opportunity(target_pct=10.0):
    """Item 12: excess (overstock items only) + SM/NM/obsolete value, each material-plant counted once. INR, % of gross inventory vs editable target."""
    total = sum(m["valueInr"] or 0 for m in L.stock_lines())
    rows, seen = [], set()
    ov = 0.0
    for m in L.stock_lines():
        uv = L.unit_value(m) or 0
        exc = max(0.0, m["availableQty"] - m["maxStockQty"]) * uv if m["inventoryStatus"] == "OVERSTOCK" or m["availableQty"] > 1.5 * m["maxStockQty"] else 0.0
        c = L.idle_class(m["daysSinceLastConsumption"])
        idle = (m["valueInr"] or 0) if c in ("SLOW_MOVING", "NON_MOVING", "OBSOLETE") else 0.0
        val = idle if idle else exc  # idle value includes any excess: counted once
        if val:
            rows.append({"materialId": m["materialId"], "plantId": m["plantId"], "uom": m["uom"], "class": c, "excessValueInr": L.r1(exc, 2),
                         "idleValueInr": L.r1(idle, 2), "opportunityValueInr": L.r1(val, 2),
                         "reason": "Slow/non-moving/obsolete stock counted at full value; otherwise overstock excess above max."
                         if idle else "Overstock excess above max (items with status overstock only)."})
    opp = sum(r["opportunityValueInr"] for r in rows)
    return rows, {"grossInventoryValueInr": L.r1(total, 2), "opportunityValueInr": L.r1(opp, 2), "opportunityPct": L.r1(100 * opp / total, 2) if total else None,
                  "targetPct": target_pct, "targetEditable": True, "targetNote": "10% target is editable in the dashboard; HZL to confirm*.",
                  "holdingCostRatePerYear": 0.08}
