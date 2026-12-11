"""T3 slice B: item 10 (duplicate detection by description) and label scoring for items 4 and 10 (scoring only, never published)."""
import difflib, json, os, re
from collections import defaultdict
import insights_lib as L

THRESHOLD = 0.86  # similarity of normalised descriptions*; below 0.97 is "Needs review"
CERTAIN = 0.97
LABELS = os.path.join(L.ROOT, "scoring", "test_case_labels.json")


def tokens(text):
    """Ignore case, word order, punctuation and spacing between digits and letters ('307 MM' == '307MM')."""
    t = re.sub(r"(\d)\s+(mm|l|kg|v|a|kw)\b", r"\1\2", text.lower())
    return sorted(re.findall(r"[a-z]+|\d+[a-z]*", t.replace("-", " ")))


def numbers(toks):
    return [t for t in toks if t[0].isdigit()]


def similarity(a, b):
    ta, tb = tokens(a), tokens(b)
    if numbers(ta) != numbers(tb):
        return 0.0  # different size/rating = different item
    s = difflib.SequenceMatcher(None, " ".join(ta), " ".join(tb)).ratio()
    # typo-tolerant token match: every token of the shorter side finds a close partner
    close = sum(1 for x in ta if difflib.get_close_matches(x, tb, n=1, cutoff=0.75))
    return round(max(s, close / max(len(ta), len(tb)) * 0.98 if close == len(ta) == len(tb) else 0), 3)


def duplicates():
    mats = {}
    for r in L.J("materials")["rows"]:
        mats.setdefault(r["materialId"], r)
    by_group = defaultdict(list)
    for m in mats.values():
        by_group[(m["materialGroup"], m["uom"])].append(m)
    rows = []
    for (grp, uom), ms in by_group.items():
        for i in range(len(ms)):
            for j in range(i + 1, len(ms)):
                a, b = ms[i], ms[j]
                sc = similarity(a["description"], b["description"])
                if sc >= THRESHOLD:
                    rows.append({"materialIdA": a["materialId"], "descriptionA": a["description"], "materialIdB": b["materialId"], "descriptionB": b["description"],
                                 "materialGroup": grp, "uom": uom, "materialType": a["materialType"], "score": sc,
                                 "status": "Needs review", "stockA": a["availableQty"], "stockB": b["availableQty"], "basis": "Rule",
                                 "reason": "Same group and UoM; descriptions match ignoring case, word order and typos (score %.2f, threshold %.2f*); a person must confirm before merging." % (sc, THRESHOLD)})
    rows.sort(key=lambda r: -r["score"])
    return rows


def _labels():
    return json.load(open(LABELS))["rows"]


def score_item4(pred_rows):
    """Labelled expectation: DECLINING materials should be predicted as future SM/NM. Other flagged materials are false alarms against the labels."""
    want = {r["material_id"] for r in _labels() if r["test_case"] == "DECLINING"}
    flagged = {r["materialId"] for r in pred_rows if r["flaggedHorizons"]}
    return {"item": 4, "expected": sorted(want), "found": sorted(want & flagged), "missed": sorted(want - flagged), "falseAlarms": sorted(flagged - want),
            "note": "False alarms are flagged materials the label file does not list as DECLINING; they are reported, not hidden."}


def score_item10(dups):
    want = {}
    for r in _labels():
        if r["test_case"] == "DUPLICATE":
            want[r["material_id"]] = re.search(r"Duplicate of (HZL\d+)", r["detail"]).group(1)
    got = {frozenset((d["materialIdA"], d["materialIdB"])) for d in dups}
    exp = {frozenset((k, v)) for k, v in want.items()}
    fmt = lambda s: sorted("|".join(sorted(x)) for x in s)
    return {"item": 10, "expected": fmt(exp), "found": fmt(exp & got), "missed": fmt(exp - got), "falseAlarms": fmt(got - exp)}


def write_scores(s4, s10):
    out = {"usage": "SCORING ONLY - results of comparing outputs with scoring/test_case_labels.json; never served from public/.", "asOf": L.ASOF,
           "dataLabel": L.LABEL, "item4": s4, "item10": s10}
    with open(os.path.join(L.ROOT, "scoring", "label_scores.json"), "w") as f:
        json.dump(out, f, indent=1)
    return out
