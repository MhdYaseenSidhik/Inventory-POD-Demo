"""Build T3 slice A/B outputs into public/data and register them in manifest.json. Run: python3 scripts/build_insights.py"""
import json, os, datetime as dt
import insights_lib as L
import insights_a as A
import insights_b as B


def main():
    out = {}
    inv = A.inventory_forecast()
    out["inventory_forecast"] = {"rows": inv, "backtest": A.inventory_backtest(),
        "note": "Closing = opening + open-PO receipts promised by the date - adjusted forecast consumption, minimum 0. Quantities per base UoM, INR second, never summed across UoM. "
                "Backtest: 2025 held-out, actual receipts, reconstructed opening; WAPE per UoM and month-end.",
        "valueByMonthEndInr": [{"period": lab, "plantId": p, "closingValueInr": L.r1(sum(x["periods"][i]["closingValueInr"] for x in inv if x["plantId"] == p), 2)}
                               for i, (_, lab) in enumerate(A.ENDS) for p in L.PLANTS]}
    rows, mism = A.stock_lists()
    out["stock_flags"] = {"rows": rows, "ruleVsFlagMismatches": mism, "note": "Rules beat flags: overstock >1.5x max (excess = above max, overstock items only), under/critical below safety stock, DOH >180."}
    cls, cmism, conv, na = A.sm_nm_obs()
    out["idle_value"] = {"rows": cls, "ruleVsFlagMismatches": cmism, "obsoleteConversionByFY": conv, "notAvailable": na, "note": "FY Apr-Mar*; conversion value uses as-of stock value."}
    out["pr_recommendations"] = {"rows": B.pr_recommendations(), "note": "Active, not overstock. PR types and shutdown linkage proposed*; HZL to confirm. PR/mail/push: Simulated - not connected."}
    out["mrp_eligibility"] = {"rows": B.mrp_eligibility(), "note": "MRP Eligible if used in >=9 of the last 12 months (2025) and Active, else Manual."}
    out["rop_review"] = {"rows": B.rop_review(), "note": "Differences above 10% are flagged. ROP review is a suggestion; nothing is written back."}
    orows, summ = B.opportunity()
    base = summ["grossInventoryValueInr"]
    summ["horizons"] = [{"period": lab, "projectedInventoryValueInr": L.r1(sum(x["periods"][i]["closingValueInr"] for x in inv), 2),
                         "workingCapitalReleasedInr": L.r1(base - sum(x["periods"][i]["closingValueInr"] for x in inv), 2)} for i, (_, lab) in enumerate(A.ENDS)]
    summ["horizonNote"] = "Released = as-of gross inventory minus projected closing value (negative = capital absorbed); depends on item 1 forecast."
    out["opportunity"] = {"rows": orows, "summary": summ}
    counts = {}
    for k, v in out.items():
        v["reason"] = "Every row carries its reason; see rows[].reason and note."
        counts[k] = L.write(k, v)
    man = L.J("manifest")
    names = {f["name"] for f in man["files"]}
    msrc = next(f["source"] for f in man["files"] if f["name"] == "materials.json")
    now = dt.datetime.now(dt.timezone.utc).isoformat()
    for k in out:
        e = {"name": k + ".json", "rows": counts[k], "bytes": os.path.getsize(os.path.join(L.D, k + ".json")), "generatedAt": now,
             "source": {"integrationId": msrc.get("integrationId"), "syncId": msrc.get("syncId"), "assetId": msrc.get("assetId"), "experimentId": man["forecast"]["experimentId"], "derivedFrom": ["materials", "forecast", "forecast_holdout", "pipeline_open_po", "goods_receipts", "consumption_daily"]}}
        if k + ".json" in names:
            man["files"] = [e if f["name"] == k + ".json" else f for f in man["files"]]
        else:
            man["files"].append(e)
    man["insights"] = {"ticket": "S-4", "slice": "A", "items": [1, 2, 3, 5, 8, 9, 12], "files": [k + ".json" for k in out]}
    with open(os.path.join(L.D, "manifest.json"), "w") as f:
        json.dump(man, f, indent=1)
    return counts


if __name__ == "__main__":
    print(main())
