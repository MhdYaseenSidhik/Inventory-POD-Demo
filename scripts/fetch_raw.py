"""Download raw/*.csv again from Context Flow. raw/ is git-ignored, so every refresh (and every fresh clone) must run this first.

For each file in scripts/raw_sources.json, a signed download URI from Context Flow (prepare_download on
/api/v1/assets/<assetId>/dataset, valid ~10 minutes) must be in the environment variable named by "env"
(RAW_URI_MASTERS, RAW_URI_TRANSACTIONS, RAW_URI_CONSUMPTION, RAW_URI_KPIS). Optional RAW_SHA_<NAME> checks the sha256.
No URI = hard stop: the build never runs on stale or hand-made raw files. The URIs are secrets: never written to a file or logged.
"""
import hashlib, json, os, sys, urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
RAW = os.environ.get("RAW_DIR", os.path.join(ROOT, "raw"))


def main():
    src = json.load(open(os.path.join(ROOT, "scripts", "raw_sources.json")))["files"]
    missing = [v["env"] for v in src.values() if not os.environ.get(v["env"])]
    if missing:
        sys.exit(f"STOP: raw/ must be downloaded from Context Flow before a build; missing {missing} "
                 "(signed asset download URIs from Context Flow prepare_download). Refusing to build on old or missing raw files.")
    os.makedirs(RAW, exist_ok=True)
    for name, v in src.items():
        tmp = os.path.join(RAW, name + ".part")
        h = hashlib.sha256()
        with urllib.request.urlopen(os.environ[v["env"]], timeout=300) as r, open(tmp, "wb") as f:
            while chunk := r.read(1 << 20):
                h.update(chunk); f.write(chunk)
        want = os.environ.get(v["env"].replace("URI", "SHA"))
        if want and want.lower() != h.hexdigest():
            os.remove(tmp); sys.exit(f"STOP: sha256 mismatch for {name}")
        if os.path.getsize(tmp) == 0:
            os.remove(tmp); sys.exit(f"STOP: {name} downloaded empty")
        os.replace(tmp, os.path.join(RAW, name))
        print(f"downloaded {name} ({os.path.getsize(os.path.join(RAW, name))} bytes, sha256 {h.hexdigest()[:12]})")


if __name__ == "__main__":
    main()
