"""Plan-vs-actual, consumption_daily, dims and the additional T1 datasets."""
import pandas as pd
from lib import *


def nn(v):
    return None if v in ("", None) or (isinstance(v, float) and math.isnan(v)) else v


def write_pva(M, out):
    b = M["business_plan_vs_actual"].copy()
    num(b, ["plan_value_inr", "actual_po_value_inr", "actual_gr_value_inr", "variance_inr", "variance_pct"])
    b = b[b.plant_id.isin(PLANTS)]
    b["fy"] = b.calendar_month.map(lambda m: fiscal(m)[0]); b["half"] = b.calendar_month.map(lambda m: fiscal(m)[1])
    rows = [{"month": r.calendar_month, "fiscalYear": r.fy, "half": r.half, "plantId": r.plant_id, "materialGroup": r.material_group,
             "materialType": r.material_type, "shutdownDriven": r.shutdown_driven == "Y",
             "planValueInr": clean(r.plan_value_inr), "actualPoValueInr": clean(r.actual_po_value_inr),
             "actualGrValueInr": clean(r.actual_gr_value_inr), "varianceInr": clean(r.variance_inr),
             "variancePct": clean(r.variance_pct)} for r in b.itertuples()]
    out["plan_vs_actual.json"] = {"note": "variance = plan - PO per source; positive = under plan (*assumed, HZL to confirm).", "rows": rows}


def write_consumption(out_dir, checks):
    c = pd.read_csv(os.path.join(RAW, "consumption.csv"), dtype={"material_id": str})
    days = c.date.nunique()
    n_series = c.groupby(["plant_id", "material_id"]).ngroups
    dup = int(c.duplicated(["plant_id", "material_id", "date"]).sum())
    checks["consumption_daily"] = {"from": c.date.min(), "to": c.date.max(), "days": int(days), "series": int(n_series),
                                   "rows": int(len(c)), "rows_equal_series_x_days": len(c) == n_series * days,
                                   "duplicate_series_days": dup, "grand_total_net_qty_all_uom_not_summable": None,
                                   "totals_by_uom": {k: float(v) for k, v in c.groupby("uom").net_consumption.sum().items()}}
    if dup or len(c) != n_series * days:
        raise SystemExit("consumption_daily spine check failed")
    rows = [[r.plant_id, r.material_id, r.uom, r.date, clean(float(r.net_consumption))] for r in c.itertuples()]
    obj = {"from": c.date.min(), "to": c.date.max(), "fields": ["plantId", "materialId", "uom", "date", "netConsumption"],
           "note": "Net consumption = issues (261) minus reversals (262), daily, 0 where no movement. Rows are positional arrays in `fields` order (size). Quantities are per base UoM; never sum across UoM.",
           "rows": rows}
    return obj


def write_dims(M, out, mat):
    p = M["dim_plant"]; p = p[p.plant_id.isin(PLANTS)]
    cat = M["category_map"]
    dims = {"plants": [{"plantId": r.plant_id, "name": r.plant_name, "type": r.plant_type, "region": r.region_label} for r in p.itertuples()],
            "allPlantsId": ALL, "allPlantsName": "All Plants (plant sum; ratios from totals)",
            "materialGroups": [{"code": r.material_group, "name": r.material_group.replace("_", " ").title(), "uom": r.base_uom,
                                "proposedCategory": (cat[cat.material_group == r.material_group].business_category.iloc[0] if (cat.material_group == r.material_group).any() else None)}
                               for r in M["ref_material_group"].itertuples()],
            "materialTypes": [{"code": "ZSPR", "name": "ZSPR"}, {"code": "ZSPN", "name": "ZSPN"}],
            "criticality": [{"code": r.criticality, "name": r.criticality.title(), "servicePct": clean(float(r.service_level_pct))} for r in M["ref_criticality"].itertuples()],
            "movementClasses": ["ACTIVE", "SLOW_MOVING", "NON_MOVING", "OBSOLETE"],
            "idleDayBands": {"ACTIVE": "0-90", "SLOW_MOVING": "91-180", "NON_MOVING": "181-365", "OBSOLETE": ">365"},
            "inventoryStatuses": sorted(mat.inventoryStatus.unique().tolist()),
            "warehouses": [{"warehouseId": r.storage_location_id, "plantId": r.plant_id, "code": r.storage_location_code} for r in M["dim_storage_location"].itertuples()],
            "prTypes": [{"prType": r.pr_type, "description": r.pr_type_desc, "shutdownDriven": r.shutdown_driven, "status": "PROPOSED*"} for r in M["dim_pr_type"].itertuples()],
            "fiscalYear": {"start": "April", "halves": {"H1": "Apr-Sep", "H2": "Oct-Mar"}}}
    out["dims.json"] = dims
