import json, os, sys, base64
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, "scripts")); sys.path.insert(0, os.path.join(ROOT, "server"))
D = os.path.join(ROOT, "public", "data")
J = lambda n: json.load(open(os.path.join(D, n)))
import pytest, validate, lib, serve


def test_validate_passes():
    assert validate.run(D)


def test_manifest():
    m = J("manifest.json")
    assert m["schemaVersion"] == 5 and m["dataLabel"] == "SIMULATED" and m["asOf"] == "2025-12-31"
    assert m["refresh"]["lastRefresh"] and m["refresh"]["nextRefresh"]
    assert m["checks"]["all_plants_reconciliation"]["ok"]
    assert all(f["source"].get("syncId") for f in m["files"])


def test_all_plants_only_in_kpis():
    assert {r["plantId"] for r in J("kpis.json")["rows"]} == {"ALL_PLANTS", "HZL_DEMO_01", "HZL_DEMO_02"}
    for n in ("materials.json", "reorder.json", "inventory_summary.json", "plan_vs_actual.json"):
        assert {r["plantId"] for r in J(n)["rows"] if r.get("stockLine", True)} <= {"HZL_DEMO_01", "HZL_DEMO_02"}


def test_idle_bands_and_overstock():
    assert [lib.band(x) for x in (0, 90, 91, 180, 181, 365, 366)] == ["ACTIVE", "ACTIVE", "SLOW_MOVING", "SLOW_MOVING", "NON_MOVING", "NON_MOVING", "OBSOLETE"]
    for r in J("materials.json")["rows"]:
        if not r["stockLine"]:
            continue
        assert lib.band(r["daysSinceLastConsumption"]) == r["movementClass"]
        over = r["availableQty"] > 1.5 * r["maxStockQty"]
        assert (r["inventoryStatus"] == "OVERSTOCK") == over
        assert (r["excessQty"] > 0) == (over and r["availableQty"] > r["maxStockQty"])


def test_consumption_dense_with_uom():
    c = J("consumption_daily.json")
    assert c["fields"] == ["plantId", "materialId", "uom", "date", "netConsumption"]
    series = {(r[0], r[1]) for r in c["rows"]}
    assert len(c["rows"]) == len(series) * 1461 and all(r[2] for r in c["rows"])


def test_fiscal():
    assert lib.fiscal("2025-04") == ("FY2025-26", "H1", 1) and lib.fiscal("2026-03") == ("FY2025-26", "H2", 12) and lib.fiscal("2025-10")[1] == "H2"


def test_no_labels_in_dashboard_files():
    assert "test_case" not in open(os.path.join(D, "materials.json")).read()


def test_labels_not_served():
    assert not os.path.exists(os.path.join(D, "scoring")) and not os.path.exists(os.path.join(D, "test_case_labels.json"))
    assert not any("test_case_labels" in f["name"] for f in J("manifest.json")["files"])
    assert os.path.exists(os.path.join(ROOT, "scoring", "test_case_labels.json"))
    assert serve.ROOT == os.path.join(ROOT, "public")


def test_no_stock_materials():
    rows = J("materials.json")["rows"]
    ns = [r for r in rows if not r["stockLine"]]
    assert len(ns) == 5 and {r["materialId"] for r in ns} == {f"HZL190000{i}" for i in range(1, 6)}
    assert all(r["inventoryStatus"] == "No stock" and r["plantId"] is None and r["availableQty"] is None and r["valueInr"] is None and r["reason"] for r in ns)
    stock = [r for r in rows if r["stockLine"]]
    assert len(stock) == 100
    assert sum(r["materials"] for r in J("inventory_summary.json")["rows"]) == 100
    assert not {r["materialId"] for r in ns} & {r["materialId"] for r in J("warehouse_stock.json")["rows"]}


def test_obsolete_since_only_obsolete():
    rows = J("obsolete_since.json")["rows"]
    assert len(rows) == 6
    for r in rows:
        assert r["sourceClass"] == "OBSOLETE" or r["obsoleteSince"] != "Not available"
    assert sum(1 for r in rows if r["obsoleteSince"] == "Not available") == 1 and all(r["reason"] for r in rows if r["obsoleteSince"] == "Not available")


def test_raw_not_tracked():
    import subprocess
    tracked = subprocess.run(["git", "ls-files", "raw"], cwd=ROOT, capture_output=True, text=True).stdout.strip()
    assert tracked == ""
    assert "raw/" in open(os.path.join(ROOT, ".gitignore")).read().split()
    assert os.path.exists(os.path.join(ROOT, "scripts", "fetch_raw.py"))


def test_server_auth():
    h = "Basic " + base64.b64encode(b"u:p").decode()
    assert serve.check(h, "u", "p") and not serve.check(None, "u", "p") and not serve.check("Basic " + base64.b64encode(b"u:x").decode(), "u", "p")
    with pytest.raises(SystemExit):
        os.environ.pop("DASH_USER", None); os.environ.pop("DASH_PASSWORD", None); serve.main()
