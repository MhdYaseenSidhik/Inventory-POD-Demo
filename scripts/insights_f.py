"""T3 slice B, item 7: alerts with severity, owner, action and Rule/Prediction basis. Owners are role titles* (HZL to confirm)."""
from collections import defaultdict
import insights_lib as L

OWNERS = {"stores": "Stores Manager", "planner": "Materials Planner", "buyer": "Purchase Officer", "maint": "Maintenance Planner"}


def _a(typ, basis, sev, owner, action, key, reason, **extra):
    d = {"alertType": typ, "basis": basis, "severity": sev, "owner": OWNERS[owner] + "*", "action": action, "materialId": key[0], "plantId": key[1],
         "reason": reason, "channel": "In-app; email/push preview Simulated - not connected"}
    d.update(extra)
    return d


def alerts(item4_rows=None):
    out = []
    mats = {(m["materialId"], m["plantId"]): m for m in L.stock_lines()}
    flags = {(r["materialId"], r["plantId"]): r for r in L.J("stock_flags")["rows"]}
    for k, r in flags.items():
        m = mats[k]
        for t in r["tags"]:
            if t == "CRITICAL_SHORTAGE":
                out.append(_a("Critical shortage", "Rule", "Critical", "stores", "Expedite open POs and raise an emergency PR", k, r["reason"], uom=m["uom"], criticality=m["criticality"]))
            elif t == "UNDERSTOCK":
                sev = "High" if m["criticality"] == "VITAL" else "Medium"
                out.append(_a("Understock", "Rule", sev, "planner", "Raise a PR to restore safety stock", k, r["reason"], uom=m["uom"], criticality=m["criticality"]))
            elif t == "OVERSTOCK":
                out.append(_a("Overstock", "Rule", "Medium", "planner", "Hold new orders; review redistribution or return", k, r["reason"], uom=m["uom"], excessQty=r["excessQty"], excessValueInr=r["excessValueInr"]))
    for m in mats.values():
        c = L.idle_class(m["daysSinceLastConsumption"])
        k = (m["materialId"], m["plantId"])
        if c in ("SLOW_MOVING", "NON_MOVING", "OBSOLETE"):
            sev = {"SLOW_MOVING": "Low", "NON_MOVING": "Medium", "OBSOLETE": "High"}[c]
            out.append(_a(c.replace("_", "-").title() + " stock", "Rule", sev, "planner", "Review for use, transfer or disposal", k,
                          "%d days since last consumption (rule: SM 91-180, NM 181-365, obsolete >365); value INR %.0f." % (m["daysSinceLastConsumption"], m["valueInr"] or 0), uom=m["uom"], valueInr=m["valueInr"]))
    for r in (item4_rows or []):
        if r["flaggedHorizons"]:
            k = (r["materialId"], r["plantId"])
            out.append(_a("Predicted SM/NM", "Prediction", "High" if r["risk"] == "High" else "Medium", "planner", "Review demand; stop automatic reorders if the decline is confirmed", k,
                          r["reason"], uom=r["uom"], horizons=r["flaggedHorizons"]))
    for r in L.J("inventory_forecast")["rows"]:
        k = (r["materialId"], r["plantId"])
        m = mats[k]
        for p in r["periods"]:
            if p["floored"]:
                out.append(_a("Forecast shortage", "Prediction", "High" if m["criticality"] == "VITAL" else "Medium", "planner", "Plan a PR before the period starts", k,
                              "Forecast stock runs out %s: opening %.0f + receipts %.0f - forecast %.0f is below 0 (%s)." % (p["period"], r["openingQty"], p["receiptsQty"], p["forecastQty"], r["uom"]), uom=r["uom"], period=p["period"]))
                break
        last = r["periods"][-1]
        if m["maxStockQty"] and last["closingQty"] > 1.5 * m["maxStockQty"]:
            out.append(_a("Forecast excess", "Prediction", "Low", "planner", "Defer orders; closing stock above 1.5 x max", k,
                          "Projected closing %.0f %s %s is above 1.5 x max %.0f." % (last["closingQty"], r["uom"], last["period"], m["maxStockQty"]), uom=r["uom"]))
    for r in L.J("pr_recommendations")["rows"]:
        k = (r["materialId"], r["plantId"])
        if r["recommendedPrDate"] == "Raise now":
            out.append(_a("Overdue PR", "Rule", "High" if r["criticality"] == "VITAL" else "Medium", "buyer", "Raise the PR now", k,
                          "Stock + pipeline is at or below ROP; days overdue %s." % (r["daysOverdue"] if r["daysOverdue"] is not None else "Not available: no forecast demand"), uom=r["uom"], daysOverdue=r["daysOverdue"]))
        elif r["recommendedPrDate"] <= "2026-03-31":
            out.append(_a("PR timing", "Prediction", "Low", "buyer", "Raise the PR on or before %s" % r["recommendedPrDate"], k,
                          "Stock + pipeline reaches ROP on %s%s." % (r["recommendedPrDate"], "; falls in a planned shutdown (%s)" % r["shutdownId"] if r["shutdownId"] else ""), uom=r["uom"], prDate=r["recommendedPrDate"]))
    for p in L.J("pipeline_open_po")["rows"]:
        k = (p["materialId"], p["plantId"])
        if p["overdue"]:
            out.append(_a("Overdue PO", "Rule", "High" if mats[k]["criticality"] == "VITAL" else "Medium", "buyer", "Chase supplier %s for PO %s" % (p["supplierId"], p["poNumber"]), k,
                          "PO %s promised %s, %d days overdue, open %.0f %s." % (p["poNumber"], p["promisedDate"], p["daysOverdue"], p["openQty"], p["uom"]), uom=p["uom"], poNumber=p["poNumber"]))
    pipe = defaultdict(float)
    for p in L.J("pipeline_open_po")["rows"]:
        pipe[(p["materialId"], p["plantId"])] += p["openQty"] or 0
    for k, q in pipe.items():
        m = mats.get(k)
        if m and m["maxStockQty"] and m["availableQty"] + q > m["maxStockQty"]:
            ex = m["availableQty"] + q - m["maxStockQty"]
            out.append(_a("Excess on order", "Rule", "Medium", "buyer", "Review or defer open POs", k,
                          "Stock %.0f + open PO %.0f exceeds max %.0f by %.0f %s." % (m["availableQty"], q, m["maxStockQty"], ex, m["uom"]), uom=m["uom"], excessOnOrderQty=round(ex, 1)))
    order = {"Critical": 0, "High": 1, "Medium": 2, "Low": 3}
    out.sort(key=lambda a: (order[a["severity"]], a["alertType"], a["materialId"]))
    return out
