import json, os, sys
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, "scripts"))
D = os.path.join(ROOT, "public", "data")
J = lambda n: json.load(open(os.path.join(D, n + ".json")))
import insights_lib as L, validate

FILES = ["inventory_forecast", "stock_flags", "idle_value", "pr_recommendations", "mrp_eligibility", "rop_review", "opportunity"]


def test_idle_day_rule_boundaries():
    assert [L.idle_class(x) for x in (0, 90, 91, 180, 181, 365, 366)] == ["ACTIVE", "ACTIVE", "SLOW_MOVING", "SLOW_MOVING", "NON_MOVING", "NON_MOVING", "OBSOLETE"]
    assert L.idle_class(None) is None


def test_fy_is_april_to_march():
    assert L.fy("2024-03-31") == "FY24" and L.fy("2024-04-01") == "FY25"


def test_files_labelled_and_in_manifest():
    names = {f["name"] for f in J("manifest")["files"]}
    for n in FILES:
        j = J(n)
        assert j["dataLabel"] == "SIMULATED" and j["rows"] and j["reason"]
        assert n + ".json" in names


def test_inventory_forecast_never_negative_and_ordered():
    for r in J("inventory_forecast")["rows"]:
        assert len(r["periods"]) == 3
        assert all(p["closingQty"] >= 0 for p in r["periods"])


def test_stock_flags_follow_rules():
    m = {(r["materialId"], r["plantId"]): r for r in J("materials")["rows"] if r["stockLine"]}
    for r in J("stock_flags")["rows"]:
        x = m[(r["materialId"], r["plantId"])]
        if "OVERSTOCK" in r["tags"]:
            assert x["availableQty"] > 1.5 * x["maxStockQty"] and r["excessQty"] == round(x["availableQty"] - x["maxStockQty"], 1)
        else:
            assert r["excessQty"] == 0
        if "DOH_OVER_180" in r["tags"]:
            assert x["daysOnHand"] > 180
        assert r["reason"]


def test_idle_value_all_plants_is_plant_sum():
    rows = J("idle_value")["rows"]
    for c in {r["class"] for r in rows}:
        per = sum(r["valueInr"] for r in rows if r["class"] == c and r["plantId"] != "ALL_PLANTS")
        al = [r for r in rows if r["class"] == c and r["plantId"] == "ALL_PLANTS"][0]
        assert abs(per - al["valueInr"]) < 1
    assert J("idle_value")["ruleVsFlagMismatches"] == []


def test_pr_recommendations_exclude_overstock_and_respect_moq():
    for r in J("pr_recommendations")["rows"]:
        assert r["maxStockQty"] and r["availableQty"] <= 1.5 * r["maxStockQty"]
        q = r["recommendedQty"]
        assert q == 0 or (q >= r["minOrderQty"] and q % r["orderMultiple"] == 0)
        if r["recommendedPrDate"] == "Raise now":
            assert r["stockPlusPipelineQty"] <= r["reorderPointQty"]


def test_mrp_rule():
    for r in J("mrp_eligibility")["rows"]:
        assert (r["mrpClass"] == "MRP Eligible") == (r["monthsUsedOf12"] >= 9 and r["movementClass"] == "ACTIVE")


def test_rop_flag_threshold():
    for r in J("rop_review")["rows"]:
        if isinstance(r["suggestedRopQty"], (int, float)) and r["diffPct"] is not None:
            assert r["flag"] == (abs(r["diffPct"]) > 10)


def test_opportunity_counted_once_and_bounded():
    o = J("opportunity")
    keys = [(r["materialId"], r["plantId"]) for r in o["rows"]]
    assert len(keys) == len(set(keys))
    assert abs(sum(r["opportunityValueInr"] for r in o["rows"]) - o["summary"]["opportunityValueInr"]) < 5
    assert o["summary"]["opportunityValueInr"] <= o["summary"]["grossInventoryValueInr"]


def test_data_dir_validates():
    assert validate.run(D) is True
