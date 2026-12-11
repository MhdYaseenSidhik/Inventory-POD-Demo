"""Core files: dims, kpis, inventory_summary, materials, reorder, plan_vs_actual, consumption_daily."""
import pandas as pd
from lib import *

ADDITIVE = ["ACTIVE_VALUE_INR", "AVG_INVENTORY_VALUE_12M_INR", "CONSUMPTION_QTY", "CONSUMPTION_VALUE_INR",
            "GROSS_INVENTORY_QTY", "GROSS_INVENTORY_VALUE_INR", "MAINTENANCE_CONSUMPTION_VALUE_INR",
            "NON_MOVING_VALUE_INR", "OBSOLETE_VALUE_INR", "ON_ORDER_VALUE_INR", "PR_COUNT", "RECEIPT_VALUE_INR",
            "SHUTDOWN_CONSUMPTION_VALUE_INR", "SLOW_MOVING_VALUE_INR", "STOCKOUT_LINES", "STOCK_LINES",
            "T12M_CONSUMPTION_VALUE_INR", "UNRESTRICTED_INVENTORY_VALUE_INR", "VITAL_LINES_WITH_DEMAND"]
RATIOS = {  # recomputed from totals
    "NON_MOVING_SHARE_PCT": lambda r: 100 * r.NON_MOVING_VALUE_INR / r.GROSS_INVENTORY_VALUE_INR,
    "SLOW_MOVING_SHARE_PCT": lambda r: 100 * r.SLOW_MOVING_VALUE_INR / r.GROSS_INVENTORY_VALUE_INR,
    "OBSOLETE_SHARE_PCT": lambda r: 100 * r.OBSOLETE_VALUE_INR / r.GROSS_INVENTORY_VALUE_INR,
    "DAYS_ON_HAND": lambda r: r.GROSS_INVENTORY_VALUE_INR / (r.T12M_CONSUMPTION_VALUE_INR / 365),
    "INVENTORY_TURNOVER": lambda r: r.T12M_CONSUMPTION_VALUE_INR / r.AVG_INVENTORY_VALUE_12M_INR}
LOWER = ["VALUE", "DAYS_ON_HAND", "SHARE", "STOCKOUT", "BACKORDER"]
MIXED_UOM = ["GROSS_INVENTORY_QTY", "CONSUMPTION_QTY"]


def direction(code):
    if code in ("INVENTORY_TURNOVER", "CRITICAL_SPARE_AVAILABILITY_PCT"):
        return "higher_is_better"
    if code in ("ACTIVE_VALUE_INR", "CONSUMPTION_VALUE_INR", "CONSUMPTION_QTY", "PR_COUNT", "STOCK_LINES",
                "RECEIPT_VALUE_INR", "ON_ORDER_VALUE_INR", "VITAL_LINES_WITH_DEMAND",
                "MAINTENANCE_CONSUMPTION_VALUE_INR", "SHUTDOWN_CONSUMPTION_VALUE_INR", "T12M_CONSUMPTION_VALUE_INR"):
        return "neutral"
    return "lower_is_better"


def build_kpis(out, checks):
    k = pd.read_csv(os.path.join(RAW, "kpis.csv"))
    w = k.pivot_table(index=["month", "plant_id"], columns="kpi_code", values="value")
    bad = []
    for code in ADDITIVE:
        a = w[code].xs(ALL, level="plant_id")
        s = w[code].drop(ALL, level="plant_id").groupby("month").sum(min_count=1)
        d = ((s - a).abs() - 1e-6 - 1e-9 * a.abs()).dropna()
        if len(d) and d.max() > 0:
            bad.append(code)
    for code, f in RATIOS.items():
        r = w.apply(f, axis=1)
        d = ((r - w[code]).abs() - 1e-6 - 1e-9 * w[code].abs()).dropna()
        if len(d) and d.max() > 0:
            bad.append(code)
    checks["all_plants_reconciliation"] = {"additive_codes": len(ADDITIVE), "ratio_codes_from_totals": list(RATIOS),
                                           "failures": bad, "ok": not bad}
    if bad:
        raise SystemExit(f"ALL_PLANTS check failed for {bad}")
    uom = k.groupby("kpi_code").uom.first().to_dict()
    cat = [{"code": c, "label": c.replace("_INR", "").replace("_", " ").title(), "uom": uom[c],
            "direction": direction(c), "definition": f"{c.replace('_', ' ').title()} per month, as published by the simulated source.",
            "mixedUom": c in MIXED_UOM} for c in sorted(uom)]
    rows = [{"month": r.month, "plantId": r.plant_id, "kpiCode": r.kpi_code, "value": clean(float(r.value)),
             "scenario": r.scenario} for r in k.itertuples()]
    out["kpis.json"] = {"catalog": cat, "rows": rows, "note": "ALL_PLANTS verified = plant sum for additive KPIs and recomputed from totals for ratios. Qty KPIs mixed UoM: shown as published, not comparable across UoM."}
    return k.month.max()


def build_masters(M, out, checks):
    dm = M["dim_material"].copy(); ic = M["inventory_classification"].copy(); grp = M["ref_material_group"]
    num(ic, ["available_qty", "inventory_value_inr", "days_since_last_consumption", "days_on_hand", "safety_stock_qty",
             "reorder_point_qty", "max_stock_qty", "trailing_12m_demand_qty"])
    ic = ic.merge(dm[["material_id", "material_description", "material_group", "material_type", "insurance_spare_flag",
                      "obsolete_since_date", "planned_delivery_days", "unit_cost_inr"]], on="material_id").merge(grp, on="material_group")
    ic["uom"] = ic.base_uom
    g = ic.groupby(["material_id", "plant_id"], as_index=False).agg(
        description=("material_description", "first"), materialGroup=("material_group", "first"),
        materialType=("material_type", "first"), uom=("uom", "first"), criticality=("criticality", "first"),
        abcClass=("abc_class", "first"), xyzClass=("xyz_class", "first"), sourceClass=("movement_class", "first"),
        sourceStatus=("inventory_status", "first"), availableQty=("available_qty", "sum"),
        valueInr=("inventory_value_inr", "sum"), daysOnHand=("days_on_hand", "max"),
        daysSinceLastConsumption=("days_since_last_consumption", "max"), safetyStockQty=("safety_stock_qty", "sum"),
        reorderPointQty=("reorder_point_qty", "sum"), maxStockQty=("max_stock_qty", "sum"),
        trailing12mDemandQty=("trailing_12m_demand_qty", "sum"), insuranceSpare=("insurance_spare_flag", "first"),
        obsoleteSince=("obsolete_since_date", "first"), leadTimeDays=("planned_delivery_days", "first"),
        asOf=("as_of_date", "first"))
    g["movementClass"] = g.daysSinceLastConsumption.map(band)
    ratio = g.availableQty / g.maxStockQty.replace(0, float("nan"))
    g["overstock"] = ratio > 1.5
    g["excessQty"] = (g.availableQty - g.maxStockQty).clip(lower=0).where(g.overstock, 0)
    g["excessValueInr"] = (g.excessQty * g.valueInr / g.availableQty.replace(0, float("nan"))).fillna(0)
    def status(r):
        if r.overstock: return "OVERSTOCK"
        return "NORMAL" if r.sourceStatus == "OVERSTOCK" else r.sourceStatus
    g["inventoryStatus"] = g.apply(status, axis=1)
    mm_class = g[g.movementClass != g.sourceClass]
    mm_stat = g[(g.sourceStatus == "OVERSTOCK") != g.overstock]
    checks["rules_vs_flags_mismatches"] = {"movement_class": records(mm_class, ["material_id", "plant_id", "sourceClass", "movementClass"]),
                                           "overstock": records(mm_stat, ["material_id", "plant_id", "sourceStatus", "inventoryStatus"])}
    g["obsoleteSince"] = g.obsoleteSince.replace("", None)
    return dm, ic, g


def no_stock_rows(dm, stocked, grp, asof):
    """Materials in dim_material (in scope) with no inventory_classification row: listed as "No stock", never counted in stock lines or totals."""
    uom = grp.set_index("material_group").base_uom
    miss = dm[~dm.material_id.isin(stocked) & dm.material_type.isin(["ZSPR", "ZSPN"])].sort_values("material_id")
    rows = []
    for r in miss.itertuples():
        pdays = pd.to_numeric(r.planned_delivery_days, errors="coerce")
        rows.append({"materialId": r.material_id, "plantId": None, "description": r.material_description, "uom": uom[r.material_group],
                     "materialGroup": r.material_group, "materialType": r.material_type, "criticality": r.criticality,
                     "abcClass": r.abc_class, "xyzClass": r.xyz_class, "movementClass": "No stock", "inventoryStatus": "No stock",
                     "availableQty": None, "valueInr": None, "daysOnHand": None, "daysSinceLastConsumption": None,
                     "safetyStockQty": None, "reorderPointQty": None, "maxStockQty": None, "trailing12mDemandQty": None,
                     "excessQty": None, "excessValueInr": None, "leadTimeDays": clean(float(pdays)) if pd.notna(pdays) else None,
                     "insuranceSpare": r.insurance_spare_flag, "obsoleteSince": (r.obsolete_since_date or None) if isinstance(r.obsolete_since_date, str) else None,
                     "stockLine": False, "reason": "No stock: the material is in the master but has no stock row in any plant; excluded from stock lines and totals."})
    chk = {"count": len(rows), "materialIds": [x["materialId"] for x in rows],
           "sourceClassFlag": {r.material_id: r.nm_sm_class for r in miss.itertuples()},
           "note": "Source movement-class flag shown for information only; with no consumption or stock the idle-day rule cannot be applied."}
    return rows, chk


def write_core(M, out, checks):
    dm, ic, g = build_masters(M, out, checks)
    asof = ic.as_of_date.max()
    cols = ["materialId", "plantId", "description", "uom", "materialGroup", "materialType", "criticality", "abcClass", "xyzClass",
            "movementClass", "inventoryStatus", "availableQty", "valueInr", "daysOnHand", "daysSinceLastConsumption",
            "safetyStockQty", "reorderPointQty", "maxStockQty", "trailing12mDemandQty", "excessQty", "excessValueInr",
            "leadTimeDays", "insuranceSpare", "obsoleteSince"]
    mat = g.rename(columns={"material_id": "materialId", "plant_id": "plantId"})
    # `mat` stays stock rows only: every total, summary and downstream file is built from it.
    stock_rows = [dict(r, stockLine=True, reason=None) for r in records(mat, cols)]
    nostock_rows, nostock_check = no_stock_rows(dm, set(mat.materialId), M["ref_material_group"], asof)
    checks["no_stock_materials"] = nostock_check
    out["materials.json"] = {"asOf": asof, "note": "Rows with stockLine=false are materials in the master with no stock row in any plant: status \"No stock\", "
                             "plantId and all stock figures null; excluded from stock lines, inventory_summary and every total.",
                             "rows": stock_rows + nostock_rows}
    sm = mat.groupby(["plantId", "uom", "materialGroup", "materialType", "criticality", "movementClass", "inventoryStatus", "abcClass"], as_index=False).agg(
        materials=("materialId", "count"), availableQty=("availableQty", "sum"), valueInr=("valueInr", "sum"),
        excessQty=("excessQty", "sum"), excessValueInr=("excessValueInr", "sum"))
    out["inventory_summary.json"] = {"asOf": asof, "rows": records(sm)}
    # reorder
    r = M["reorder_recommendation"].merge(dm[["material_id", "material_group", "material_type", "criticality"]], on="material_id").merge(M["ref_material_group"], on="material_group")
    rr = [{"recommendationId": x.recommendation_id, "materialId": x.material_id, "plantId": x.plant_id, "uom": x.base_uom,
           "materialGroup": x.material_group, "materialType": x.material_type, "criticality": x.criticality, "priority": x.priority,
           "recommendedPrDate": x.recommended_pr_date or None, "recommendedQty": clean(float(x.recommended_qty)),
           "estimatedValueInr": clean(float(x.estimated_value_inr)), "availableQty": clean(float(x.available_qty)),
           "openPrQty": clean(float(x.open_pr_qty)), "openPoQty": clean(float(x.open_po_qty)),
           "safetyStockQty": clean(float(x.safety_stock_qty)), "reorderPointQty": clean(float(x.reorder_point_qty)),
           "maxStockQty": clean(float(x.max_stock_qty)), "minOrderQty": clean(float(x.min_order_qty)),
           "orderMultiple": clean(float(x.order_multiple)), "reason": x.recommendation_reason,
           "shutdownId": x.shutdown_id or None} for x in r.itertuples()]
    out["reorder.json"] = {"asOf": asof, "rows": rr}
    return asof, mat
