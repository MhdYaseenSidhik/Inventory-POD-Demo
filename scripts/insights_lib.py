"""T3 shared helpers: loaders, rule classifiers, writer. Reads only public/data (+ T1/T2 outputs); no database access."""
import json, os, datetime as dt
from collections import defaultdict

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
D = os.environ.get("DATA_DIR", os.path.join(ROOT, "public", "data"))
LABEL = "SIMULATED"
ASOF = "2025-12-31"
PLANTS = ["HZL_DEMO_01", "HZL_DEMO_02"]


def J(name):
    return json.load(open(os.path.join(D, name + ".json")))


def write(name, obj):
    obj.setdefault("kind", name)
    obj.setdefault("dataLabel", LABEL)
    obj.setdefault("asOf", ASOF)
    with open(os.path.join(D, name + ".json"), "w") as f:
        json.dump(obj, f, separators=(",", ":"))
    return len(obj.get("rows", []))


def idle_class(days):
    """Idle-day rule: Active 0-90, SM 91-180, NM 181-365, Obsolete >365. None -> Not available."""
    if days is None:
        return None
    if days <= 90:
        return "ACTIVE"
    if days <= 180:
        return "SLOW_MOVING"
    if days <= 365:
        return "NON_MOVING"
    return "OBSOLETE"


def stock_lines():
    return [r for r in J("materials")["rows"] if r.get("stockLine")]


def unit_value(r):
    q = r.get("availableQty") or 0
    return (r.get("valueInr") or 0) / q if q else None


def fy(date_str):
    """Financial year Apr-Mar, labelled by the ending year: 2024-03-31 -> FY24 (Apr 2023 - Mar 2024)."""
    d = dt.date.fromisoformat(date_str[:10])
    return "FY%02d" % ((d.year + (1 if d.month >= 4 else 0)) % 100)


def r1(x, n=1):
    return None if x is None else round(x, n)


def not_available(reason):
    return {"value": "Not available", "reason": reason}


def consumption_by_series_month():
    c = J("consumption_daily")
    f = c["fields"]
    ip, im, ig, ie = f.index("plantId"), f.index("materialId"), f.index("date"), f.index("netConsumption")
    out = defaultdict(lambda: defaultdict(float))
    for row in c["rows"]:
        out[(row[im], row[ip])][row[ig][:7]] += row[ie]
    return out
