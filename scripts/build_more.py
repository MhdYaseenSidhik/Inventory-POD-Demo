"""Additional T1 datasets: warehouse stock, lead times, PRs, POs, GRs, pipeline, shutdowns, categories, seasonality,
maintenance, projects, ROP history, budgets, initiatives, insurance, obsolete-since."""
import pandas as pd
from lib import *
from build_extra import nn


def f(v):
    return None if v in ("", None) else clean(float(v))


def write_more(M, T, out, mat, asof):
    dm = M["dim_material"]; uom = M["ref_material_group"].set_index("material_group").base_uom
    muom = dm.set_index("material_id").material_group.map(uom).to_dict()
    mtype = dm.set_index("material_id").material_type.to_dict()
    mgrp = dm.set_index("material_id").material_group.to_dict()
    # warehouse stock (one row per material x plant x storage location)
    ic = M["inventory_classification"]
    out["warehouse_stock.json"] = {"asOf": asof, "note": "Stock per warehouse (storage location). Qty in base UoM first, INR second; do not sum qty across UoM.", "rows": [
        {"warehouseId": r.storage_location_id, "plantId": r.plant_id, "materialId": r.material_id, "uom": muom[r.material_id],
         "materialGroup": mgrp[r.material_id], "materialType": mtype[r.material_id], "availableQty": f(r.available_qty),
         "valueInr": f(r.inventory_value_inr), "daysOnHand": f(r.days_on_hand)} for r in ic.itertuples()]}
    pr, po, gr = T["pr"], T["po"], T["gr"]
    num(gr, ["received_qty", "rejected_qty"]); num(po, ["ordered_qty", "unit_price_inr"]); num(pr, ["requested_qty", "approved_qty", "stock_plus_on_order_qty", "reorder_point_at_request"])
    # POs / GRs
    grs = gr.groupby(["po_number", "po_item"]).agg(receivedQty=("received_qty", "sum"), firstGr=("posting_date", "min"), lastGr=("posting_date", "max"), grCount=("gr_number", "count")).reset_index()
    po = po.merge(grs, on=["po_number", "po_item"], how="left")
    po["receivedQty"] = po.receivedQty.fillna(0)
    po["openQty"] = (po.ordered_qty - po.receivedQty).clip(lower=0)
    po.loc[po.status == "RECEIVED", "openQty"] = 0
    out["purchase_orders.json"] = {"asOf": asof, "rows": [
        {"poNumber": r.po_number, "poItem": r.po_item, "prNumber": r.pr_number, "supplierId": r.supplier_id, "materialId": r.material_id,
         "plantId": r.plant_id, "uom": muom[r.material_id], "materialType": mtype[r.material_id], "prType": r.pr_type, "poDate": r.po_date,
         "promisedDate": r.promised_delivery_date, "status": r.status, "expedited": r.expedited_flag == "Y", "orderedQty": f(r.ordered_qty),
         "receivedQty": f(r.receivedQty), "openQty": f(r.openQty), "unitPriceInr": f(r.unit_price_inr),
         "orderValueInr": f(r.ordered_qty * r.unit_price_inr)} for r in po.itertuples()]}
    gx = gr.merge(po[["po_number", "po_item", "material_id", "plant_id"]], on=["po_number", "po_item"], how="left")
    out["goods_receipts.json"] = {"asOf": asof, "rows": [
        {"grNumber": r.gr_number, "poNumber": r.po_number, "poItem": r.po_item, "materialId": r.material_id, "plantId": r.plant_id,
         "uom": muom.get(r.material_id), "postingDate": r.posting_date, "receivedQty": f(r.received_qty), "rejectedQty": f(r.rejected_qty), "status": r.status} for r in gx.itertuples()]}
    # pipeline: open POs with promised dates
    op = po[po.openQty > 0]
    out["pipeline_open_po.json"] = {"asOf": asof, "note": "Open and delayed purchase orders with promised delivery dates; open qty = ordered minus goods received.", "rows": [
        {"poNumber": r.po_number, "materialId": r.material_id, "plantId": r.plant_id, "supplierId": r.supplier_id, "uom": muom[r.material_id],
         "promisedDate": r.promised_delivery_date, "openQty": f(r.openQty), "openValueInr": f(r.openQty * r.unit_price_inr), "status": r.status,
         "overdue": r.promised_delivery_date < asof, "daysOverdue": max(0, (pd.Timestamp(asof) - pd.Timestamp(r.promised_delivery_date)).days)} for r in op.itertuples()]}
    # PRs
    out["purchase_requisitions.json"] = {"asOf": asof, "rows": [
        {"prNumber": r.pr_number, "prItem": r.pr_item, "prType": r.pr_type, "materialId": r.material_id, "plantId": r.plant_id, "uom": muom[r.material_id],
         "materialType": mtype[r.material_id], "requestDate": r.request_date, "approvalDate": nn(r.approval_date), "requiredDate": r.required_date,
         "requestedQty": f(r.requested_qty), "approvedQty": f(r.approved_qty), "priority": r.priority, "status": r.status,
         "shutdownId": nn(r.shutdown_id), "shutdownFlag": nn(r.shutdown_id) is not None, "stockPlusOnOrderQty": f(r.stock_plus_on_order_qty),
         "reorderPointAtRequest": f(r.reorder_point_at_request)} for r in pr.itertuples()]}
    # lead times: material x supplier, PO date to first GR
    lt = po.dropna(subset=["firstGr"]).copy()
    lt["days"] = (pd.to_datetime(lt.firstGr) - pd.to_datetime(lt.po_date)).dt.days
    lt["promisedDays"] = (pd.to_datetime(lt.promised_delivery_date) - pd.to_datetime(lt.po_date)).dt.days
    g = lt.groupby(["material_id", "plant_id", "supplier_id"]).agg(orders=("days", "count"), meanDays=("days", "mean"), stdDays=("days", "std"),
        minDays=("days", "min"), maxDays=("days", "max"), meanPromisedDays=("promisedDays", "mean")).reset_index()
    pdd = dm.set_index("material_id").planned_delivery_days.to_dict()
    out["lead_times.json"] = {"asOf": asof, "note": "Actual lead time = PO date to first goods receipt. stdDays null where only one order.", "rows": [
        {"materialId": r.material_id, "plantId": r.plant_id, "supplierId": r.supplier_id, "orders": int(r.orders), "meanDays": clean(r.meanDays),
         "stdDays": clean(r.stdDays) if r.orders > 1 else None, "minDays": int(r.minDays), "maxDays": int(r.maxDays),
         "meanPromisedDays": clean(r.meanPromisedDays), "plannedDeliveryDays": int(float(pdd[r.material_id]))} for r in g.itertuples()],
        "suppliers": [{"supplierId": r.supplier_id, "name": r.supplier_name, "category": r.supplier_category, "region": r.region,
                       "standardLeadTimeDays": int(float(r.standard_lead_time_days)), "onTimeDeliveryRate": f(r.on_time_delivery_rate),
                       "qualityAcceptanceRate": f(r.quality_acceptance_rate)} for r in M["dim_supplier"].itertuples()]}
    # shutdowns 2022-26
    sd = M["dim_shutdown_event"]
    out["shutdowns.json"] = {"rows": [{"shutdownId": r.shutdown_id, "plantId": r.plant_id, "startDate": r.planned_start_date, "endDate": r.planned_end_date,
        "days": (pd.Timestamp(r.planned_end_date) - pd.Timestamp(r.planned_start_date)).days + 1, "status": r.status} for r in sd.itertuples()],
        "prTypes": [{"prType": r.pr_type, "description": r.pr_type_desc, "shutdownDriven": r.shutdown_driven, "note": "Descriptions proposed*; HZL to confirm before go-live."} for r in M["dim_pr_type"].itertuples()]}
    # categories (proposed), seasonality
    out["categories.json"] = {"status": "PROPOSED* - business to confirm", "rows": [{"materialGroup": r.material_group, "businessCategory": r.business_category,
        "mappingStatus": r.mapping_status} for r in M["category_map"].itertuples()]}
    s = M["seasonality_monthly"]
    out["seasonality.json"] = {"rows": [{"plantId": r.plant_id, "materialGroup": r.material_group, "month": r.calendar_month, "seasonFactor": f(r.season_factor),
        "trendFactor": f(r.trend_factor), "expectedLevelFactor": f(r.expected_level_factor), "isForecastPeriod": r.is_forecast_period == "Y"} for r in s.itertuples()]}
    # maintenance orders with requirement lines
    mo, mr = T["maint_order"], T["maint_req"]; num(mr, ["required_qty"])
    mx = mr.merge(mo, on="maintenance_order_id")
    out["maintenance.json"] = {"asOf": asof, "orders": [{"maintenanceOrderId": r.maintenance_order_id, "plantId": r.plant_id, "equipmentId": r.equipment_id,
        "type": r.maintenance_type, "plannedStart": r.planned_start_date, "plannedEnd": r.planned_end_date, "requirementDate": r.requirement_date, "priority": r.priority} for r in mo.itertuples()],
        "lines": [{"maintenanceOrderId": r.maintenance_order_id, "materialId": r.material_id, "plantId": r.plant_id, "uom": muom.get(r.material_id),
        "requiredQty": f(r.required_qty), "prType": r.pr_type, "status": r.status, "plannedMonth": r.planned_month, "requirementDate": r.requirement_date} for r in mx.itertuples()],
        "equipment": [{"equipmentId": r.equipment_id, "plantId": r.plant_id, "type": r.equipment_type, "criticality": r.criticality} for r in M["dim_equipment"].itertuples()]}
    # projects, ROP history, budgets, initiatives
    pj = M["fact_project_requirement"]
    out["projects.json"] = {"note": "Project requirements are kept separate from the consumption forecast.", "rows": [{"projectId": r.project_id, "projectName": r.project_name,
        "plantId": r.plant_id, "materialId": r.material_id, "uom": muom.get(r.material_id), "requiredQty": f(r.required_qty), "requiredDate": r.required_date} for r in pj.itertuples()]}
    rh = M["fact_rop_change_history"]
    out["rop_history.json"] = {"rows": [{"materialId": r.material_id, "plantId": r.plant_id, "uom": muom.get(r.material_id), "changeDate": r.change_date, "mrpType": r.mrp_type,
        "oldRopQty": f(r.old_reorder_point_qty), "newRopQty": f(r.new_reorder_point_qty), "avgDailyDemandAtChange": f(r.avg_daily_demand_at_change),
        "leadTimeDays": f(r.lead_time_days), "reason": r.change_reason} for r in rh.itertuples()]}
    b = M["budget_consumption_pr"]
    out["budgets.json"] = {"note": "Budget vs actual for consumption and PR (INR; plant > material type > group; warehouse and material not available in the source).",
        "rows": [{"month": r.calendar_month, "fiscalYear": fiscal(r.calendar_month)[0], "plantId": r.plant_id, "materialGroup": r.material_group, "materialType": r.material_type,
        "consumptionBudgetInr": f(r.consumption_budget_inr), "actualConsumptionInr": f(r.actual_consumption_inr), "prBudgetInr": f(r.pr_budget_inr), "actualPrInr": f(r.actual_pr_inr)} for r in b.itertuples()]}
    out["initiatives.json"] = {"rows": [{"initiativeId": r.initiative_id, "name": r.initiative_name, "plantId": r.plant_id, "materialId": r.material_id, "effectiveDate": r.effective_date,
        "effect": r.effect, "inventoryValueImpactInr": f(r.inventory_value_impact_inr)} for r in M["fact_hzl_initiative"].itertuples()]}
    ins = dm[dm.insurance_spare_flag == "Y"]
    out["insurance_spares.json"] = {"asOf": asof, "rows": [{"materialId": r.material_id, "description": r.material_description, "criticality": r.criticality,
        "uom": muom[r.material_id], "plants": [{"plantId": m.plantId, "availableQty": m.availableQty, "safetyStockQty": m.safetyStockQty, "belowSafetyStock": m.availableQty < m.safetyStockQty}
        for m in mat[mat.materialId == r.material_id].itertuples()]} for r in ins.itertuples()]}
    # obsolete_since: only obsolete materials (idle-day rule on stock rows, or source obsolete flag) and materials that carry an obsolete-since date
    rule_obs = set(mat[mat.movementClass == "OBSOLETE"].materialId)
    has_date = dm.obsolete_since_date.map(lambda v: nn(v) is not None)
    ob = dm[dm.material_id.isin(rule_obs) | (dm.nm_sm_class == "OBSOLETE") | has_date]
    def basis(r):
        b = []
        if r.material_id in rule_obs: b.append("idle-day rule (>365 days)")
        if r.nm_sm_class == "OBSOLETE": b.append("source obsolete flag")
        if nn(r.obsolete_since_date): b.append("obsolete-since date")
        return b
    out["obsolete_since.json"] = {"asOf": asof, "note": "Only obsolete materials and materials with an obsolete-since date. Obsolete-since is \"Not available\" where the source has no date.",
        "rows": [{"materialId": r.material_id, "description": r.material_description, "uom": muom[r.material_id],
        "obsoleteSince": nn(r.obsolete_since_date) or "Not available",
        "reason": None if nn(r.obsolete_since_date) else "Not available: source holds no obsolete-since date for this material" + (" and it has no stock row" if r.material_id not in set(mat.materialId) else "") + ".",
        "lastConsumptionDate": nn(r.last_consumption_date), "sourceClass": r.nm_sm_class, "basis": basis(r)} for r in ob.itertuples()]}
    # test labels: scoring only, NOT exposed as model input; counts only here
    lab = M["test_case_labels"]
    return {"test_case_labels_rows": int(len(lab)), "labels_scoring_only": True, "location": "scoring/test_case_labels.json (repository root, outside public/, never served)"}
