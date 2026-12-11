"""T2 forecast maths: backtest metrics, baselines, interval recalibration, monthly correction. Pure pandas/numpy, no I/O."""
import numpy as np
import pandas as pd

Z90 = 1.2816  # P10-P90 half-width in sigmas


def wape(a, p):
    a, p = np.asarray(a, float), np.asarray(p, float)
    s = np.abs(a).sum()
    return float(np.abs(p - a).sum() / s) if s else None


def basic(a, p):
    a, p = np.asarray(a, float), np.asarray(p, float)
    return {"mae": float(np.abs(p - a).mean()), "wape": wape(a, p), "bias": float((p - a).mean()),
            "biasPct": float((p - a).sum() / a.sum()) if a.sum() else None}


def totals_wape(df, col, days):
    """Per series sum actual/predicted over the first `days` held-out days, then WAPE of the totals."""
    d = df[df["dayNo"] <= days].groupby("series_id")[["actual", col]].sum()
    return wape(d["actual"], d[col])


def add_baselines(ho, tr):
    """naive = last history value before the holdout; seasonal naive = same date one year earlier (365 d lag);
    sba = Croston/SBA level (alpha 0.1) for intermittent series. History before the holdout only."""
    start = ho["ds"].min()
    hist = tr[tr["ds"] < start]
    piv = hist.pivot(index="ds", columns="series_id", values="net_consumption")
    last = piv.iloc[-1]
    out = ho.copy()
    out["naive"] = out["series_id"].map(last)
    lag = pd.to_datetime(out["ds"]) - pd.Timedelta(days=365)
    look = piv.stack().rename("v")
    keys = list(zip(lag.dt.strftime("%Y-%m-%d"), out["series_id"]))
    out["snaive"] = [look.get(k, np.nan) for k in keys]
    out["snaive"] = out["snaive"].fillna(out["naive"])
    sba = {}
    for sid, s in piv.items():
        z, p, q = None, None, 1
        a = 0.1
        for v in s.values:
            if v > 0:
                z = v if z is None else z + a * (v - z)
                iv = q
                p = iv if p is None else p + a * (iv - p)
                q = 1
            else:
                q += 1
        sba[sid] = 0.0 if not z else float((1 - a / 2) * z / p)
    out["sba"] = out["series_id"].map(sba)
    return out


def calibrate(ho, target=0.80):
    """Residual-quantile offsets per XYZ class: lower = pred + q10(actual-pred), upper = pred + q90."""
    off = {}
    for k, g in ho.groupby("xyz"):
        r = (g["actual"] - g["predicted"]).values
        off[k] = (float(np.quantile(r, (1 - target) / 2)), float(np.quantile(r, 1 - (1 - target) / 2)))
    return off


def coverage(df, lo, hi):
    return float(((df["actual"] >= df[lo]) & (df["actual"] <= df[hi])).mean())


def monthly(df, cols):
    d = df.copy()
    d["month"] = d["ds"].str[:7]
    return d.groupby(["series_id", "month"])[cols].sum().reset_index()


def correct_months(mon, months, thr=0.20, lo=0.25, hi=4.0):
    """Rule (prior data only): if last month's |orig-actual|/actual > thr, scale the NEXT month's original by
    actual/orig of last month (clipped lo..hi). `mon` has series_id, month, orig, actual."""
    rows = []
    idx = mon.set_index(["series_id", "month"])
    for sid in mon["series_id"].unique():
        for m in months:
            prev = (pd.Period(m) - 1).strftime("%Y-%m")
            if (sid, m) not in idx.index:
                continue
            cur = idx.loc[(sid, m)]
            f, dev, corrected = 1.0, None, False
            if (sid, prev) in idx.index:
                pr = idx.loc[(sid, prev)]
                dev = (pr["orig"] - pr["actual"]) / pr["actual"] if pr["actual"] else (None if not pr["orig"] else float("inf"))
                if dev is not None and abs(dev) > thr and pr["orig"] > 0:
                    f, corrected = float(np.clip(pr["actual"] / pr["orig"], lo, hi)), True
            rows.append({"seriesId": sid, "month": m, "original": float(cur["orig"]), "actual": None if pd.isna(cur.get("actual", np.nan)) else float(cur["actual"]),
                         "prevMonthDeviation": None if dev is None or dev == float("inf") else float(dev), "prevMonthDeviationInf": dev == float("inf"),
                         "corrected": corrected, "factor": f, "adjusted": float(cur["orig"] * f)})
    return rows


def scale_scores(g):
    """Per row, the smallest factor s so that [pred - s*(pred-lower), pred + s*(upper-pred)] covers the actual."""
    a, p = g["actual"].values.astype(float), g["predicted"].values.astype(float)
    lo, hi = g["lower"].values.astype(float), g["upper"].values.astype(float)
    dn, up = np.maximum(p - lo, 1e-9), np.maximum(hi - p, 1e-9)
    return np.where(a < p, (p - a) / dn, np.where(a > p, (a - p) / up, 0.0))


def fit_scale(df, group="xyz", target=0.80):
    """One interval scale factor per group: the `target` quantile of the per-row scores (so coverage on the fit data = target)."""
    return {k: float(np.quantile(scale_scores(g), target)) for k, g in df.groupby(group)}


def apply_scale(df, factors, group="xyz"):
    s = df[group].map(factors).astype(float)
    return df["predicted"] - s * (df["predicted"] - df["lower"]), df["predicted"] + s * (df["upper"] - df["predicted"])


def baseline_future(tr, kind, dates):
    """2026 baseline for series: naive = last day of history, snaive = same date one year earlier, sba = Croston/SBA level."""
    piv = tr.pivot(index="ds", columns="series_id", values="net_consumption")
    out = {}
    if kind == "naive":
        for sid in piv.columns:
            out[sid] = np.full(len(dates), float(piv[sid].iloc[-1]))
    elif kind == "snaive":
        for sid in piv.columns:
            out[sid] = np.array([float(piv[sid].get((pd.Timestamp(d) - pd.Timedelta(days=365)).strftime("%Y-%m-%d"), piv[sid].iloc[-1])) for d in dates])
    else:
        probe = pd.DataFrame({"ds": ["2999-01-01"], "series_id": [None]})
        for sid in piv.columns:
            h = pd.DataFrame({"ds": piv.index, "series_id": sid, "net_consumption": piv[sid].values})
            lvl = add_baselines(pd.DataFrame({"ds": ["2999-01-01"], "series_id": [sid]}), h)["sba"].iloc[0]
            out[sid] = np.full(len(dates), float(lvl))
    return out


def rel_offsets(df, col, group="xyz", q=0.80):
    """Relative residual quantiles per group: r = (actual - col) / max(|col|, 1). Interval = col +- r-quantiles * max(|col|, 1)."""
    off = {}
    for k, g in df.groupby(group):
        r = ((g["actual"] - g[col]) / np.maximum(g[col].abs(), 1.0)).values
        off[k] = (float(np.quantile(r, (1 - q) / 2)), float(np.quantile(r, 1 - (1 - q) / 2)))
    return off


def apply_rel(df, col, off, group="xyz"):
    s = np.maximum(df[col].abs(), 1.0)
    lo = df[col] + s * df[group].map(lambda k: off[k][0])
    hi = df[col] + s * df[group].map(lambda k: off[k][1])
    return lo, hi
