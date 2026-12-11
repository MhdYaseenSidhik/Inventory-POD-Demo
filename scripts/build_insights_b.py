"""Build T3 slice B files (items 4, 6, 7, 10, 11) into public/data, register in manifest.json, write scoring/label_scores.json.
Run: python3 scripts/build_insights_b.py"""
import json, os, datetime as dt
import insights_lib as L
import insights_c as C
import insights_d as Dd
import insights_e as E
import insights_f as F


def main():
    pred = C.predictions()
    bt, per = C.backtest()
    crit = Dd.criticality()
    sav = Dd.savings()
    dups = E.duplicates()
    alerts = F.alerts(pred)
    s4, s10 = E.score_item4(pred), E.score_item10(dups)
    E.write_scores(s4, s10)
    tot = lambda k: round(sum(r[k] for r in sav), 2)
    out = {
        "future_slow_moving": {"rows": pred, "backtest": bt, "backtestDetail": per, "note": "Active items predicted to become SM/NM/obsolete within 3, 6 and 12 months: idle-day rule on predicted days between issues, or demand below 50% of the prior 12 months*. "
                               "Backtest: origin 2024-12-31, prior data only, outcomes to 31 Dec 2025."},
        "criticality_score": {"rows": crit, "weights": Dd.WEIGHTS, "bands": {"High": ">=%d" % Dd.HIGH, "Medium": ">=%d" % Dd.MED, "Low": "below"},
                              "note": "Score 0-100 from material criticality, equipment criticality, stockout risk, cover vs lead time and shutdown link; weights and bands are assumed*."},
        "alerts": {"rows": alerts, "note": "Severity, owner*, action and basis (Rule or Prediction). Email/push: Simulated - not connected."},
        "duplicates": {"rows": dups, "note": "Same group and UoM; descriptions compared ignoring case, word order and typos. Every pair is 'Needs review'; nothing is merged automatically."},
        "savings": {"rows": sav, "summary": {"holdingRatePerYear": Dd.HOLDING, "holdingSavingPerYearInr": tot("holdingSavingPerYearInr"), "holdingCostIncreasePerYearInr": tot("holdingCostIncreasePerYearInr"),
                    "currentPrCount2025": sum(r["currentPrCount2025"] for r in sav), "advisedPrCount": sum(r["advisedPrCount"] for r in sav), "note": "Quantities are per base UoM and are not summed; INR and PR counts are."},
                    "note": "Advised stock = current within safety stock and max (obsolete 0*); holding cost 8% a year*."},
    }
    counts = {}
    for k, v in out.items():
        v["reason"] = "Every row carries its reason; see rows[].reason and note."
        counts[k] = L.write(k, v)
    man = L.J("manifest")
    now = dt.datetime.now(dt.timezone.utc).isoformat()
    names = {f["name"] for f in man["files"]}
    msrc = next(f["source"] for f in man["files"] if f["name"] == "materials.json")
    for k in out:
        e = {"name": k + ".json", "rows": counts[k], "bytes": os.path.getsize(os.path.join(L.D, k + ".json")), "generatedAt": now,
             "source": {"integrationId": msrc.get("integrationId"), "syncId": msrc.get("syncId"), "assetId": msrc.get("assetId"), "experimentId": man["forecast"]["experimentId"],
                        "derivedFrom": ["materials", "forecast", "forecast_holdout", "consumption_daily", "inventory_forecast", "purchase_requisitions", "pipeline_open_po", "maintenance"]}}
        man["files"] = [e if f["name"] == k + ".json" else f for f in man["files"]] if k + ".json" in names else man["files"] + [e]
    ins = man.get("insights", {})
    ins["slice"] = "A+B"
    ins["items"] = sorted(set(ins.get("items", [])) | {4, 6, 7, 10, 11})
    ins["files"] = sorted(set(ins.get("files", [])) | {k + ".json" for k in out})
    man["insights"] = ins
    with open(os.path.join(L.D, "manifest.json"), "w") as f:
        json.dump(man, f, indent=1)
    return counts, s4, s10


if __name__ == "__main__":
    print(main())
