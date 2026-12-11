import json, os, sys
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, "scripts"))
D = os.path.join(ROOT, "public", "data")
J = lambda n: json.load(open(os.path.join(D, n + ".json")))
import insights_c as C, insights_e as E, insights_lib as L, validate

FILES = ["future_slow_moving", "criticality_score", "alerts", "duplicates", "savings"]
SCORES = os.path.join(ROOT, "scoring", "label_scores.json")


def test_files_labelled_and_in_manifest():
    names = {f["name"]: f["rows"] for f in J("manifest")["files"]}
    for n in FILES:
        j = J(n)
        assert j["dataLabel"] == "SIMULATED" and j["reason"] and len(j["rows"]) == names[n + ".json"] > 0
    assert {4, 6, 7, 10, 11} <= set(J("manifest")["insights"]["items"])


def test_labels_stay_out_of_public():
    assert not any("test_case_labels" in f or "label_scores" in f for f in os.listdir(D))
    for n in FILES:
        assert "test_case_labels" not in open(os.path.join(D, n + ".json")).read()
    assert os.path.exists(SCORES)


def test_future_slow_moving_backtest_per_horizon():
    bt = J("future_slow_moving")["backtest"]
    assert [b["days"] for b in bt] == [90, 180, 365] and all(b["outcomeDate"] <= "2025-12-31" and b["originDate"] == "2024-12-31" for b in bt)
    for b in bt:
        assert b["truePositive"] + b["falsePositive"] + b["falseNegative"] + b["trueNegative"] == b["activeAtOrigin"]
    for r in J("future_slow_moving")["rows"]:
        assert r["currentClass"] == "ACTIVE" and r["reason"] and len(r["horizons"]) == 3


def test_prior_stats_use_only_data_up_to_origin():
    s = {"2024-12-30": 5.0, "2025-01-05": 99.0}
    st = C.prior_stats(s, "2024-12-31")
    assert st["issueDays"] == 1 and st["idleDays"] == 1 and abs(st["rate"] - 5 / 365) < 1e-9


def test_going_slow_rule():
    assert C.going_slow(91, 10, 10)[0] == "SLOW_MOVING" and C.going_slow(200, 10, 10)[0] == "NON_MOVING"
    assert C.going_slow(10, 1, 10)[0] == "DEMAND_COLLAPSE" and C.going_slow(10, 9, 10)[0] is None


def test_labelled_scores_item4_item10():
    s = json.load(open(SCORES))
    assert s["item4"]["missed"] == [] and len(s["item4"]["found"]) == 4
    assert s["item10"]["missed"] == [] and len(s["item10"]["found"]) == 5
    assert "falseAlarms" in s["item4"] and "falseAlarms" in s["item10"]


def test_duplicates_ignore_case_order_typos_and_sizes():
    assert E.similarity("NEEDLE ROLLER BEARING 22MM XP", "Needle Roller Bearing 22MM XP") == 1.0
    assert E.similarity("Collector Bag 318MM PRO Dust", "Dust Collector Bag 318MM PRO") == 1.0
    assert E.similarity("Ovrload Rlay 74MM GR-A", "Overload Relay 74MM GR-A") >= E.THRESHOLD
    assert E.similarity("Overload Relay 74MM GR-A", "Overload Relay 75MM GR-A") == 0.0
    assert all(d["status"] == "Needs review" for d in J("duplicates")["rows"])


def test_criticality_levels_follow_bands_and_parts_sum():
    for r in J("criticality_score")["rows"]:
        assert abs(sum(r["scoreParts"].values()) - r["score"]) < 0.2
        assert r["level"] == ("High" if r["score"] >= 60 else "Medium" if r["score"] >= 35 else "Low")
        assert r["materialCriticality"] in ("VITAL", "ESSENTIAL", "DESIRABLE") and r["reason"]


def test_alerts_have_severity_owner_action_basis():
    rows = J("alerts")["rows"]
    types = {r["alertType"] for r in rows}
    assert {"Understock", "Overstock", "Overdue PO", "Predicted SM/NM", "Forecast shortage", "Excess on order"} <= types
    for r in rows:
        assert r["severity"] in ("Critical", "High", "Medium", "Low") and r["owner"] and r["action"] and r["basis"] in ("Rule", "Prediction") and r["reason"]


def test_savings_math():
    for r in J("savings")["rows"]:
        assert abs(r["differenceQty"] - (r["currentQty"] - r["advisedQty"])) < 0.2
        if r["differenceQty"] > 0:
            assert abs(r["holdingSavingPerYearInr"] - r["differenceQty"] * r["unitValueInr"] * 0.08) <= max(2, 0.001 * r["holdingSavingPerYearInr"])
        assert r["currentValueInr"] is not None and r["uom"]


def test_validate_still_ok():
    assert validate.run(D) is True
