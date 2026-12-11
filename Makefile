.PHONY: install fetch-raw build test serve
install:
	pip install -r requirements.txt
fetch-raw:
	python3 scripts/fetch_raw.py
build:
	python3 scripts/build_data.py --sync-ids scripts/sync_ids.json
test:
	python3 scripts/validate.py public/data && python3 -m pytest -q tests
serve:
	python3 server/serve.py
