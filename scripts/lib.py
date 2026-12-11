"""Shared loaders and helpers for the data layer build. Reads Context Flow sync output from raw/."""
import json, math, os
import pandas as pd

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
RAW = os.environ.get("RAW_DIR", os.path.join(ROOT, "raw"))
PLANTS = ["HZL_DEMO_01", "HZL_DEMO_02"]
ALL = "ALL_PLANTS"
ASOF_DEFAULT = "2025-12-31"


def read_payload(fname):
    df = pd.read_csv(os.path.join(RAW, fname), dtype=str, keep_default_na=False)
    out = {}
    for tbl, g in df.groupby("tbl"):
        out[tbl] = pd.DataFrame([json.loads(x) for x in g.payload])
    return out


def clean(v):
    """JSON-safe scalar: NaN/None -> None, numpy -> python."""
    if v is None:
        return None
    if isinstance(v, float):
        if math.isnan(v) or math.isinf(v):
            return None
        return round(v, 4)
    if hasattr(v, "item"):
        return clean(v.item())
    return v


def records(df, cols=None):
    cols = cols or list(df.columns)
    return [{c: clean(r[c]) for c in cols} for r in df.to_dict("records")]


def camel(s):
    p = s.split("_")
    return p[0] + "".join(x.title() for x in p[1:])


def rename_camel(df):
    return df.rename(columns={c: camel(c) for c in df.columns})


def fiscal(month):
    """FY Apr-Mar. month 'YYYY-MM' -> (FY label, half label, fiscal month 1-12)."""
    y, m = int(month[:4]), int(month[5:7])
    start = y if m >= 4 else y - 1
    fy = f"FY{start}-{str(start + 1)[2:]}"
    half = "H1" if 4 <= m <= 9 else "H2"
    return fy, half, (m - 3) if m >= 4 else (m + 9)


def band(days):
    """Idle-day rule: Active 0-90, SM 91-180, NM 181-365, Obs >365."""
    if days is None or (isinstance(days, float) and math.isnan(days)):
        return None
    d = float(days)
    if d <= 90:
        return "ACTIVE"
    if d <= 180:
        return "SLOW_MOVING"
    if d <= 365:
        return "NON_MOVING"
    return "OBSOLETE"


def num(df, cols):
    for c in cols:
        df[c] = pd.to_numeric(df[c], errors="coerce")
    return df


def _san(o):
    if isinstance(o, dict):
        return {k: _san(v) for k, v in o.items()}
    if isinstance(o, (list, tuple)):
        return [_san(v) for v in o]
    if isinstance(o, bool):
        return o
    if hasattr(o, "item") and not isinstance(o, (str, bytes)):
        o = o.item()
    if isinstance(o, float):
        return None if (math.isnan(o) or math.isinf(o)) else o
    return o


def dump(path, obj, compact=True):
    obj = _san(obj)
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "w") as f:
        json.dump(obj, f, separators=(",", ":") if compact else None, indent=None if compact else 1, allow_nan=False)
    return os.path.getsize(path)
