"""T3 slice B: item 6 (H/M/L criticality score) and item 11 (savings: current vs advised quantity, PR count, 8%/yr holding)."""
import math
from collections import defaultdict
import insights_lib as L

CRIT_W = {"VITAL": 1.0, "ESSENTIAL": 0.67, "DESIRABLE": 0.33}
WEIGHTS = {"materialCriticality": 30, "equipmentCriticality": 20, "stockoutRisk": 25, "coverVsLeadTime": 15, "shutdown": 10}
HIGH, MED = 60, 35  # score bands*
HOLDING = 0.08  # 8% per year holding cost


def equipment_criticality():
    m = L.J("maintenance")
    eq = {e["equipmentId"]: e["criticality"] for e in m["equipment"]}
    order_eq = {o["maintenanceOrderId"]: eq.get(o["equipmentId"]) for o in m["orders"]}
    out = defaultdict(set)
    for l in m["lines"]:
        c = order_eq.get(l["maintenanceOrderId"])
        if c:
            out[(l["materialId"], l["plantId"])].add(c)
    return {k: max(v, key=lambda c: CRIT_W[c]) for k, v in out.items()}


def criticality():
    eqc = equipment_criticality()
    inv = {(r["materialId"], r["plantId"]): r for r in L.J("inventory_forecast")["rows"]}
    fc = defaultdict(list)
    for r in sorted(L.J("forecast")["rows"], key=lambda r: r["date"]):
        fc[(r["materialId"], r["plantId"])].append(r["adjusted"])
    sd_flag = defaultdict(int)
    for r in L.J("purchase_requisitions")["rows"]:
        if r["shutdownFlag"]:
            sd_flag[(r["materialId"], r["plantId"])] += 1
    planned = {s["plantId"] for s in L.J("shutdowns")["rows"] if s["endDate"] >= "2026-01-01" and s["startDate"] <= "2026-06-30"}
    rows = []
    for m in L.stock_lines():
        k = (m["materialId"], m["plantId"])
        parts, why = {}, []
        parts["materialCriticality"] = CRIT_W[m["criticality"]]
        ec = eqc.get(k)
        parts["equipmentCriticality"] = CRIT_W[ec] if ec else 0.0
        if not ec:
            why.append("equipment criticality Not available: no maintenance requirement links this material to equipment")
        floored = [p["floored"] for p in inv[k]["periods"]]
        st = {"CRITICAL_SHORTAGE": 1.0, "UNDERSTOCK": 0.8}.get(m["inventoryStatus"], 0.0)
        if not st:
            st = 0.6 if floored[0] else 0.4 if floored[1] else 0.2 if floored[2] else 0.0
        parts["stockoutRisk"] = st
        rate = sum(fc[k][:90]) / 90 if fc.get(k) else 0.0
        lt = m.get("leadTimeDays")
        cover = round(m["availableQty"] / rate) if rate > 0 else None
        ratio = cover / lt if cover is not None and lt else None
        parts["coverVsLeadTime"] = 0.0 if ratio is None else 1.0 if ratio <= 1 else 0.5 if ratio <= 2 else 0.25 if ratio <= 3 else 0.0
        if ratio is None:
            why.append("cover vs lead time Not available: no forecast demand or no lead time")
        sdv = 1.0 if sd_flag[k] and m["plantId"] in planned else 0.5 if sd_flag[k] else 0.0
        parts["shutdown"] = sdv
        score = round(sum(WEIGHTS[n] * v for n, v in parts.items()), 1)
        level = "High" if score >= HIGH else "Medium" if score >= MED else "Low"
        top = sorted(parts, key=lambda n: -WEIGHTS[n] * parts[n])[:2]
        rows.append({"materialId": k[0], "plantId": k[1], "uom": m["uom"], "materialGroup": m["materialGroup"], "materialType": m["materialType"],
                     "materialCriticality": m["criticality"], "equipmentCriticality": ec or "Not available", "stockoutRisk": parts["stockoutRisk"],
                     "coverDays": cover if cover is not None else "Not available", "leadTimeDays": lt, "coverToLeadTimeRatio": L.r1(ratio, 2) if ratio is not None else "Not available",
                     "shutdownLinked": bool(sd_flag[k]), "plannedShutdownH1": m["plantId"] in planned, "score": score, "level": level,
                     "scoreParts": {n: round(WEIGHTS[n] * v, 1) for n, v in parts.items()}, "basis": "Rule",
                     "reason": "Score %.1f (%s) driven by %s and %s%s." % (score, level, top[0], top[1], ("; " + "; ".join(why)) if why else "")})
    rows.sort(key=lambda r: -r["score"])
    return rows


def savings():
    """Advised stock = current clipped to [safety stock, max]; obsolete items advised 0*; holding saving = reduction x unit value x 8%."""
    pr25 = defaultdict(int)
    for r in L.J("purchase_requisitions")["rows"]:
        if r["status"] != "CANCELLED" and r["requestDate"][:4] == "2025":
            pr25[(r["materialId"], r["plantId"])] += 1
    rows = []
    for m in L.stock_lines():
        k = (m["materialId"], m["plantId"])
        cur, ss, mx = m["availableQty"], m["safetyStockQty"] or 0, m["maxStockQty"] or 0
        cls = L.idle_class(m["daysSinceLastConsumption"])
        adv = 0.0 if cls == "OBSOLETE" else min(max(cur, ss), mx) if mx else cur
        uv = L.unit_value(m) or 0
        moq = 1
        order_q = max(moq, (mx - (m["reorderPointQty"] or 0))) if mx else None
        dem = m["trailing12mDemandQty"] or 0
        adv_prs = math.ceil(dem / order_q) if order_q and dem else 0
        cur_prs = pr25[k]
        red = cur - adv
        rows.append({"materialId": k[0], "plantId": k[1], "uom": m["uom"], "materialGroup": m["materialGroup"], "materialType": m["materialType"], "movementClass": cls,
                     "currentQty": cur, "advisedQty": round(adv, 1), "differenceQty": round(red, 1), "unitValueInr": L.r1(uv, 2),
                     "currentValueInr": m["valueInr"], "advisedValueInr": L.r1(adv * uv, 2), "holdingSavingPerYearInr": L.r1(max(red, 0) * uv * HOLDING, 2),
                     "holdingCostIncreasePerYearInr": L.r1(max(-red, 0) * uv * HOLDING, 2), "currentPrCount2025": cur_prs, "advisedPrCount": adv_prs,
                     "prCountDifference": cur_prs - adv_prs, "basis": "Rule",
                     "reason": "Advised stock = current held within safety stock %.0f and max %.0f%s; holding cost 8%%/yr*. Advised PR count = 12-month demand / order-up-to-max quantity (MOQ 1 assumed*)." % (
                         ss, mx, "; obsolete advised 0* (disposal)" if cls == "OBSOLETE" else "")})
    return rows
