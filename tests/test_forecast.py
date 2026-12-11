import json, os, sys
import numpy as np
import pandas as pd
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, "scripts"))
D = os.path.join(ROOT, "public", "data")
J = lambda n: json.load(open(os.path.join(D, n)))
import forecast_lib as fl, validate


def test_wape_and_totals():
    assert fl.wape([10, 10], [12, 8]) == 0.2
    df = pd.DataFrame({"series_id": ["a"] * 4, "dayNo": [1, 2, 3, 4], "actual": [1, 1, 1, 1], "p": [2, 2, 0, 0]})
    assert fl.totals_wape(df, "p", 2) == 1.0 and fl.totals_wape(df, "p", 4) == 0.0  # totals offset over the longer window


def test_correction_rule_uses_prior_month_only():
    mon = pd.DataFrame({"series_id": ["s"] * 3, "month": ["2025-09", "2025-10", "2025-11"], "orig": [100.0, 100.0, 100.0], "actual": [200.0, 110.0, 90.0]})
    rows = {x["month"]: x for x in fl.correct_months(mon, ["2025-10", "2025-11"])}
    assert rows["2025-10"]["corrected"] and rows["2025-10"]["factor"] == 2.0 and rows["2025-10"]["adjusted"] == 200.0  # Sep off by 50%
    assert not rows["2025-11"]["corrected"] and rows["2025-11"]["factor"] == 1.0  # Oct off by 9%: under the 20% threshold


def test_relative_interval_calibration_hits_target():
    rng = np.random.default_rng(1)
    p = rng.uniform(10, 100, 4000)
    a = p * rng.normal(1, 0.3, 4000)
    df = pd.DataFrame({"xyz": "X", "actual": a, "final": p})
    off = fl.rel_offsets(df, "final")
    lo, hi = fl.apply_rel(df, "final", off)
    cov = float(((df["actual"] >= lo) & (df["actual"] <= hi)).mean())
    assert 0.78 <= cov <= 0.82


def test_baselines_naive_and_seasonal():
    days = pd.date_range("2024-01-01", "2025-01-10").strftime("%Y-%m-%d")
    tr = pd.DataFrame({"series_id": "s", "ds": days, "net_consumption": np.arange(len(days), dtype=float)})
    ho = pd.DataFrame({"series_id": "s", "ds": ["2025-01-01", "2025-01-02"]})
    out = fl.add_baselines(ho, tr[tr["ds"] < "2025-01-01"])
    assert (out["naive"] == 365.0).all()  # 2024-12-31 is day index 365 (leap year)
    assert out["snaive"].tolist() == [1.0, 2.0]  # 2025-01-01 minus 365 days = 2024-01-02 (2024 is a leap year)


def test_published_forecast_files():
    m = J("manifest.json")
    fc = m["forecast"]
    assert fc["problemType"] == "time_series" and fc["predictionLength"] == 365 and fc["preset"] == "fast" and fc["metric"]["name"] == "RMSE"
    assert fc["forecastFrom"] == "2026-01-01" and fc["forecastTo"] == "2026-12-31" and fc["dataLabel"] == "SIMULATED"
    assert set(fc["knownCovariateColumns"]) == {"shutdown_day", "planned_maintenance_qty", "season_index"} and "material_type" in fc["covariateColumns"]
    assert fc["checks"]["monthly_totals_match"] and fc["checks"]["duplicate_series_days"] == 0 and fc["checks"]["rows_equal_series_x_days"]
    names = {f["name"]: f["rows"] for f in m["files"]}
    f = J("forecast.json")
    assert names["forecast.json"] == len(f["rows"]) == 82 * 365 and f["available"] and f["kind"] == "forecast"
    assert len({(r["seriesId"], r["date"]) for r in f["rows"]}) == len(f["rows"])
    assert min(r["dayAhead"] for r in f["rows"]) == 1 and max(r["dayAhead"] for r in f["rows"]) == 365
    assert {r["plantId"] for r in f["rows"]} <= {"HZL_DEMO_01", "HZL_DEMO_02"} and all(r["uom"] for r in f["rows"])
    assert {t["days"] for t in f["totals"]} == {90, 180, 365} and f["plannedShutdownDays"]


def test_totals_are_sums_of_daily_rows_per_uom():
    f = J("forecast.json")
    s = {}
    for r in f["rows"]:
        if r["dayAhead"] <= 90:
            s[r["seriesId"]] = s.get(r["seriesId"], 0) + r["predicted"]
    for t in f["totals"]:
        if t["days"] == 90:
            assert abs(t["predicted"] - s[t["seriesId"]]) < 0.2 * 90 / 90 + 1
    pm = {}
    for r in f["byPlantMonth"]:
        pm[(r["plantId"], r["uom"])] = pm.get((r["plantId"], r["uom"]), 0) + r["predicted"]
    pr = {}
    for r in f["rows"]:
        pr[(r["plantId"], r["uom"])] = pr.get((r["plantId"], r["uom"]), 0) + r["predicted"]
    for k, v in pm.items():
        assert abs(v - pr[k]) / max(abs(pr[k]), 1) < 1e-3


def test_holdout_is_labelled_backtest():
    h = J("forecast_holdout.json")
    assert h["kind"] == "backtest" and "not a forecast" in h["note"] and h["holdoutFrom"] == "2025-01-01" and h["holdoutTo"] == "2025-12-31"
    for k in ("naive", "snaive", "sba"):
        assert k in h["baselines"]
    assert set(h["methodByXyz"]) == {"X", "Y", "Z"} and {x["key"] for x in h["byXyz"]} == {"X", "Y", "Z"}
    c = h["coverage"]
    assert c["before"]["all"] > 0.85 and 0.75 <= c["afterOutOfSample"]["all"] <= 0.85
    assert len(h["series"]) == 82 * 365 and h["error"]["shutdownDays"]["days"] > 0


def test_adjustment_backtest_months_and_gain():
    a = J("forecast_adjustment.json")
    assert a["backtestMonths"] == ["2025-10", "2025-11", "2025-12"]
    bt = [r for r in a["rows"] if r["period"] == "backtest-2025"]
    assert len(bt) == 82 * 3
    for r in bt:
        if r["corrected"]:
            assert r["prevMonthDeviation"] is None or abs(r["prevMonthDeviation"]) > 0.20  # None = previous actual was 0
        else:
            assert r["factor"] == 1.0 and r["adjusted"] == r["original"]
    assert all(t["wapeAdjusted"] < t["wapeOriginal"] for t in a["totalsByUom"])


def test_requirement_forecast_formula():
    q = J("requirement_forecast.json")
    assert q["periods"] == ["to 31 Mar 2026", "to 30 Jun 2026", "to 31 Dec 2026"]
    mats = {(r["materialId"], r["plantId"]) for r in J("materials.json")["rows"] if r["stockLine"]}
    assert {(r["materialId"], r["plantId"]) for r in q["rows"]} == mats
    for r in q["rows"]:
        assert len(r["periods"]) == 3
        for p in r["periods"]:
            assert p["grossQty"] >= 0 and p["netQty"] >= 0
            want = max(0.0, p["grossQty"] + p["safetyStockQty"] - p["stockQty"] - p["openPoDueQty"])
            assert abs(p["netQty"] - want) < 0.3
            assert abs(p["grossQty"] - max(0.0, p["forecastQty"] + p["projectQty"] + p["plannedMaintenanceAddedQty"])) < 0.3
        if r["inModel"]:
            assert all(p["plannedMaintenanceAddedQty"] == 0 for p in r["periods"])  # no double count of maintenance
        else:
            assert r["reason"] and all(p["forecastQty"] == 0 for p in r["periods"])  # still listed, zero consumption, with a reason
    assert sum(1 for r in q["rows"] if not r["inModel"]) == 18


def test_forecast_files_pass_validation():
    assert validate.run(D)
