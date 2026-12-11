"""Validate a data directory: parse, contract fields, counts, ALL_PLANTS rule, uom on qty rows, no secrets/SQL/source-system names."""
import json, os, re, sys

REAL_ONLY = ["inventory_summary", "materials", "reorder", "plan_vs_actual", "warehouse_stock", "purchase_orders", "purchase_requisitions",
             "pipeline_open_po", "maintenance", "projects", "rop_history", "budgets", "initiatives"]
FIELDS = {
    "materials": ["materialId", "plantId", "description", "uom", "materialGroup", "materialType", "criticality", "abcClass", "xyzClass", "movementClass",
                  "inventoryStatus", "availableQty", "valueInr", "daysOnHand", "daysSinceLastConsumption", "safetyStockQty", "reorderPointQty",
                  "maxStockQty", "trailing12mDemandQty", "excessQty", "excessValueInr"],
    "reorder": ["recommendationId", "materialId", "plantId", "uom", "materialGroup", "materialType", "criticality", "priority", "recommendedPrDate",
                "recommendedQty", "estimatedValueInr", "availableQty", "openPrQty", "openPoQty", "safetyStockQty", "reorderPointQty", "reason", "shutdownId"],
    "inventory_summary": ["plantId", "uom", "materialGroup", "materialType", "criticality", "movementClass", "inventoryStatus", "abcClass", "materials",
                          "availableQty", "valueInr"],
    "plan_vs_actual": ["month", "plantId", "materialGroup", "materialType", "shutdownDriven", "planValueInr", "actualPoValueInr", "actualGrValueInr", "varianceInr", "variancePct"],
    "kpis": ["month", "plantId", "kpiCode", "value", "scenario"],
    "purchase_orders": ["poNumber", "materialId", "plantId", "uom", "promisedDate", "status", "orderedQty", "openQty"],
    "purchase_requisitions": ["prNumber", "prType", "materialId", "plantId", "uom", "status", "requestDate", "shutdownId"],
    "lead_times": ["materialId", "supplierId", "meanDays", "stdDays"],
    "warehouse_stock": ["warehouseId", "plantId", "materialId", "uom", "availableQty", "valueInr"],
}
BANNED = [r"postgres(ql)?://", r"password\s*[:=]", r"api[_-]?key", r"\bSELECT\b.+\bFROM\b", r"\bS" r"AP\b", r"\bHA" r"NA\b", r"\bE" r"RP\b",
          r"[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[a-z]{2,}"]


def run(d):
    errs = []
    man = json.load(open(os.path.join(d, "manifest.json")))
    plants = set(man["plants"])
    for f in man["files"]:
        p = os.path.join(d, f["name"])
        if not os.path.exists(p):
            errs.append(f"missing {f['name']}"); continue
        txt = open(p).read()
        o = json.loads(txt)
        base = os.path.basename(f["name"]).replace(".json", "")
        rows = o.get("rows") if isinstance(o, dict) else None
        if base == "maintenance": rows = o["orders"]
        if base == "dims": rows = o["plants"]
        if rows is not None and len(rows) != f["rows"]:
            errs.append(f"{f['name']} rows {len(rows)} != manifest {f['rows']}")
        for pat in BANNED:
            m = re.search(pat, txt, re.I | re.S) if len(txt) < 3_000_000 else re.search(pat, txt[:3_000_000], re.I | re.S)
            if m: errs.append(f"{f['name']} matches banned pattern {pat!r}")
        if base in FIELDS and rows:
            for i, r in enumerate(rows[:5000]):
                miss = [k for k in FIELDS[base] if k not in r]
                if miss: errs.append(f"{f['name']} row {i} missing {miss}"); break
        if base in REAL_ONLY and rows:
            bad = [r for r in rows if r.get("plantId") == "ALL_PLANTS"]
            if bad: errs.append(f"{f['name']} has ALL_PLANTS rows")
        if base == "consumption_daily":
            if any(r[0] == "ALL_PLANTS" for r in rows): errs.append("consumption has ALL_PLANTS")
            if any(len(r) != 5 or not r[2] for r in rows): errs.append("consumption row without uom")
    # scoring-only labels must never sit under the served directory or in the manifest
    for root, _, fs in os.walk(d):
        for fn in fs:
            if "test_case_labels" in fn or os.path.basename(root) == "scoring":
                errs.append(f"scoring-only file under served data dir: {os.path.join(root, fn)}")
    if any("test_case" in f["name"] for f in man["files"]): errs.append("manifest lists a scoring file")
    # materials: stock lines vs "No stock" rows
    mp = os.path.join(d, "materials.json")
    if os.path.exists(mp):
        mrows = json.load(open(mp))["rows"]
        ns = [r for r in mrows if not r.get("stockLine", True)]
        for r in ns:
            if r.get("inventoryStatus") != "No stock" or r.get("plantId") is not None or any(r.get(k) is not None for k in ("availableQty", "valueInr")):
                errs.append(f"No-stock row {r.get('materialId')} carries stock figures or a plant")
        want = man.get("checks", {}).get("no_stock_materials", {}).get("count")
        if want is not None and want != len(ns): errs.append(f"no-stock rows {len(ns)} != checks {want}")
        sp = os.path.join(d, "inventory_summary.json")
        if os.path.exists(sp):
            sm = sum(r["materials"] for r in json.load(open(sp))["rows"])
            if sm != len(mrows) - len(ns): errs.append(f"inventory_summary materials {sm} != stock lines {len(mrows) - len(ns)}")
    # obsolete_since: only obsolete materials or ones with a date
    op = os.path.join(d, "obsolete_since.json")
    if os.path.exists(op):
        for r in json.load(open(op))["rows"]:
            if not (r["sourceClass"] == "OBSOLETE" or r["obsoleteSince"] != "Not available" or "idle-day rule (>365 days)" in r.get("basis", [])):
                errs.append(f"obsolete_since lists non-obsolete material {r['materialId']}")
    if not man.get("dataLabel") == "SIMULATED": errs.append("manifest not labelled simulated")
    if not man["refresh"].get("lastRefresh") or not man["refresh"].get("nextRefresh"): errs.append("manifest refresh times missing")
    if not man["checks"].get("all_plants_reconciliation", {}).get("ok"): errs.append("ALL_PLANTS check not ok")
    if not os.path.exists(os.path.join(d, "SCHEMA.md")): errs.append("SCHEMA.md missing")
    if errs:
        raise SystemExit("VALIDATION FAILED:\n" + "\n".join(errs[:30]))
    return True


if __name__ == "__main__":
    run(sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "public", "data"))
    print("validation OK")
