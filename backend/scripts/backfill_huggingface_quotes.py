"""Backfill quotes from Hugging Face dataset asuender/motivational-quotes.

Viewer: https://huggingface.co/datasets/asuender/motivational-quotes/viewer
Dataset: asuender/motivational-quotes — ~4262 motivational quotes scraped from Goodreads.

STRICT COLUMN ALLOWLIST — do not widen this without re-reading why.
The raw dataset has configs:
  - quotes:           quote, author
  - quotes_extended:  quote, author, prompt
We only ever read those allowlisted columns. No other metadata or
generated fields are carried beyond this allowlist line.

Primary: direct raw jsonl download from huggingface.co (single HTTP, no pagination)
Fallback: datasets-server API pagination (huggingface's viewer backend)
         https://datasets-server.huggingface.co/rows?dataset=asuender/motivational-quotes&config=quotes&split=train

Follows the existing backfill pattern (retry/allowlist conventions from kaggle backfills):
  - Strict allowlist enforced immediately after load
  - Idempotent via natural key (quote, author) — rerun without --force skips existing
  - Completion flag via SyncState (avoids network + DB loop on every boot)
  - Preloaded dedup set + batch commits (cuts 4262 round trips to ~21)
  - --force re-upserts everything
  - Dry-run mode for eyeballing without DB writes
"""
import os as _os
import sys as _sys

# Runnable as `python scripts/x.py` or `python -m scripts.x` from backend/.
_sys.path.insert(0, _os.path.dirname(_os.path.dirname(_os.path.abspath(__file__))))
import json
import time
import requests
from datetime import datetime, timezone
from typing import List, Dict, Any, Optional

from app.core.database import SessionLocal, engine, wait_for_db, Base
from app.models import Quote, SyncState
from sqlalchemy import inspect, text

# ---------------------------------------------------------------------------
# Dataset constants — viewer: https://huggingface.co/datasets/asuender/motivational-quotes/viewer
# ---------------------------------------------------------------------------
HF_DATASET = "asuender/motivational-quotes"
HF_VIEWER_URL = "https://huggingface.co/datasets/asuender/motivational-quotes/viewer"
# raw jsonl is the simplest stable endpoint — same file the viewer paginates
HF_RAW_URL_TMPL = "https://huggingface.co/datasets/{dataset}/resolve/main/{config}.jsonl"
# datasets-server is the viewer's API backend — paginated, used as fallback
DATASETS_SERVER_URL = "https://datasets-server.huggingface.co/rows"
MAX_NUM_QUOTES = 5000

# Only these columns are ever read from the dataset.
ALLOWED_COLUMNS = ["quote", "author"]
ALLOWED_COLUMNS_EXTENDED = ["quote", "author", "prompt"]
CONFIG_TO_ALLOWED = {
    "quotes": ALLOWED_COLUMNS,
    "quotes_extended": ALLOWED_COLUMNS_EXTENDED,
}

# Conservative rate limit for datasets-server pagination fallback
RATE_LIMIT_SECONDS = 0.8
# Batch commit size — cuts 4262 individual commits to ~22
BATCH_SIZE = 200

HEADERS = {
    "User-Agent": "Mozilla/5.0 (LeetCode tracker quote backfill; contact: ascent-log@example.com)",
    "Accept": "application/json",
}


# ---------------------------------------------------------------------------
# Shared retry helper — retry with exponential backoff for HF endpoints
# ---------------------------------------------------------------------------
def _with_retries(fn, *, max_retries: int = 3):
    delay = 2.0
    last_exc: Optional[Exception] = None
    for attempt in range(max_retries + 1):
        try:
            return fn()
        except requests.HTTPError as e:
            status = e.response.status_code if e.response is not None else None
            if status == 429 or (status and 500 <= status < 600):
                last_exc = e
                if attempt < max_retries:
                    time.sleep(delay)
                    delay *= 2
                    continue
            raise
        except (requests.ConnectionError, requests.Timeout) as exc:
            last_exc = exc
            if attempt < max_retries:
                time.sleep(delay)
                delay *= 2
                continue
            raise
    if last_exc:
        raise last_exc
    raise RuntimeError("unreachable retry path")


def _ensure_quotes_table():
    """Idempotent table creation. Handles old DBs that predate quotes/sync_state."""
    try:
        Base.metadata.create_all(bind=engine)
    except Exception:
        pass
    # ensure via inspector fallback — create_all already handled, but keep explicit
    try:
        inspector = inspect(engine)
        tables = inspector.get_table_names()
        if "quotes" not in tables or "sync_state" not in tables:
            print("Creating missing tables (quotes/sync_state)...")
            Base.metadata.create_all(bind=engine)
            print("  -> tables created")
    except Exception as e:
        print(f"Quotes table check skipped: {e}")


def _is_complete(db, config: str) -> bool:
    """Check SyncState marker — the actual wall against repopulation at every start."""
    try:
        row = db.query(SyncState).filter_by(key=f"quotes_backfill:{config}").first()
        return bool(row and row.value == "done")
    except Exception:
        # table may not exist yet on very old DBs before migration
        return False


def _mark_complete(db, config: str):
    """Set SyncState marker after a clean full pass."""
    try:
        key = f"quotes_backfill:{config}"
        row = db.query(SyncState).filter_by(key=key).first()
        if row:
            row.value = "done"
        else:
            row = SyncState(key=key, value="done")
            db.add(row)
        db.commit()
        print(f"  marked complete: {key}=done")
    except Exception as e:
        try:
            db.rollback()
        except:
            pass
        print(f"  WARN could not mark complete ({e})")


# ---------------------------------------------------------------------------
# Primary: raw jsonl download
# ---------------------------------------------------------------------------
def _fetch_raw(config: str) -> List[Dict[str, Any]]:
    """Download raw jsonl from huggingface.co — one request, full dataset."""
    url = HF_RAW_URL_TMPL.format(dataset=HF_DATASET, config=config)
    print(f"  fetching raw jsonl: {url}")

    def _do():
        resp = requests.get(url, headers=HEADERS, timeout=30)
        resp.raise_for_status()
        # raw jsonl is text with one JSON per line
        lines = resp.text.strip().splitlines()
        records = []
        allowed = CONFIG_TO_ALLOWED.get(config, ALLOWED_COLUMNS)
        for i, line in enumerate(lines):
            if not line.strip():
                continue
            try:
                obj = json.loads(line)
            except json.JSONDecodeError as e:
                print(f"  WARN line {i}: JSON parse failed {e} — skipping")
                continue
            # Strict allowlist enforcement — immediately slice to allowed cols
            rec = {col: obj.get(col) for col in allowed}
            # Validate minimal required field: quote must be non-empty
            if not rec.get("quote"):
                continue
            records.append(rec)
        return records

    return _with_retries(_do)


# ---------------------------------------------------------------------------
# Fallback: datasets-server pagination
# ---------------------------------------------------------------------------
def _fetch_via_api(config: str) -> List[Dict[str, Any]]:
    """Paginate datasets-server rows endpoint. Used only if raw jsonl fails."""
    print(f"  raw failed — falling back to datasets-server pagination for config={config}")
    allowed = CONFIG_TO_ALLOWED.get(config, ALLOWED_COLUMNS)
    records: List[Dict[str, Any]] = []
    offset = 0
    length = 100  # max per page
    total = None

    while True:
        params = {
            "dataset": HF_DATASET,
            "config": config,
            "split": "train",
            "offset": offset,
            "length": length,
        }

        def _do_page():
            resp = requests.get(DATASETS_SERVER_URL, params=params, headers=HEADERS, timeout=15)
            resp.raise_for_status()
            return resp.json()

        data = _with_retries(_do_page)
        if "error" in data:
            raise RuntimeError(f"datasets-server error: {data['error']}")
        features = data.get("features", [])
        # Validate that expected columns exist — strict check like migrate_seed
        feature_names = {f["name"] for f in features}
        missing = [c for c in allowed if c not in feature_names]
        if missing:
            raise ValueError(f"datasets-server missing expected columns {missing}, got {feature_names}")
        rows = data.get("rows", [])
        if not rows:
            break
        for r in rows:
            row = r.get("row", {})
            # Strict allowlist slice
            rec = {col: row.get(col) for col in allowed}
            if not rec.get("quote"):
                continue
            records.append(rec)
        if total is None:
            total = data.get("num_rows_total", 0)
            print(f"  datasets-server reports total={total} rows for config={config}")
        offset += len(rows)
        # progress
        print(f"  fetched {len(records)}/{total} rows (offset {offset})")
        if len(rows) < length:
            break
        if total and offset >= total:
            break
        if len(records) >= MAX_NUM_QUOTES:
            print(f"  hit MAX_NUM_QUOTES={MAX_NUM_QUOTES} — stopping")
            break
        time.sleep(RATE_LIMIT_SECONDS)

    return records


def load_allowed_records(config: str = "quotes") -> List[Dict[str, Any]]:
    """Load dataset records with strict allowlist, primary raw then fallback API."""
    if config not in CONFIG_TO_ALLOWED:
        raise ValueError(f"Unknown config {config!r}, expected one of {list(CONFIG_TO_ALLOWED)}")
    try:
        records = _fetch_raw(config)
        print(f"  raw jsonl loaded {len(records)} records for config={config}")
        if not records:
            raise ValueError("raw jsonl returned 0 records — falling back")
        return records
    except Exception as e:
        print(f"  raw fetch failed ({e}) — trying fallback")
        return _fetch_via_api(config)


def run(
    force: bool = False,
    config: str = "quotes",
    limit: int | None = None,
    dry_run: bool = False,
) -> Dict[str, Any]:
    """Backfill quotes into DB. Idempotent on (quote, author) natural key."""
    wait_for_db(retries=30, interval=2)
    _ensure_quotes_table()

    allowed = CONFIG_TO_ALLOWED.get(config)
    if allowed is None:
        raise ValueError(f"Unknown config {config!r}")

    db = SessionLocal()
    try:
        # Real wall against repopulation: check SyncState BEFORE any network call.
        # The previous count-only check only printed; this actually short-circuits.
        if not force and not dry_run and limit is None and _is_complete(db, config):
            print(f"Quotes backfill already completed for config={config} — skipping (use --force to redo)")
            return {"created": 0, "updated": 0, "skipped": 0, "total": 0, "already_complete": True}

        print(f"Loading dataset {HF_DATASET} config={config} via huggingface ...")
        print(f"  viewer: {HF_VIEWER_URL} (config={config})")
        records = load_allowed_records(config=config)

        if limit is not None:
            records = records[:limit]
            print(f"  --limit {limit} applied, {len(records)} records to process")

        if not records:
            print("No records fetched from dataset — aborting")
            return {"created": 0, "updated": 0, "skipped": 0, "total": 0}

        print(f"Backfilling {len(records)} quotes from HF dataset (force={force}, dry_run={dry_run})...")

        created = updated = skipped = 0
        errors = 0

        # Preload existing keys once — cuts 4262 SELECTs to 1.
        # Natural key is global (quote, author) across configs — prevents
        # duplicate rows when both `quotes` and `quotes_extended` share the same quotes.
        existing_keys: set = set()
        existing_map: dict = {}
        if not force:
            try:
                rows = db.query(Quote.quote, Quote.author).all()
                existing_keys = {(r[0], r[1]) for r in rows}
                print(f"  preloaded {len(existing_keys)} existing keys for dedup (global)")
            except Exception as e:
                print(f"  WARN preload failed ({e}) — falling back to per-row checks")
                existing_keys = set()
        else:
            try:
                # For force, need mutable objects for updates (global)
                for q in db.query(Quote).all():
                    existing_map[(q.quote, q.author)] = q
                print(f"  preloaded {len(existing_map)} existing keys for force update (global)")
            except Exception as e:
                print(f"  WARN preload map failed ({e})")
                existing_map = {}

        pending = 0  # rows added to session since last commit

        for idx, rec in enumerate(records, 1):
            quote_text = rec.get("quote")
            author = rec.get("author")
            prompt = rec.get("prompt") if "prompt" in allowed else None

            if not quote_text or not isinstance(quote_text, str):
                skipped += 1
                continue
            # Trim whitespace for dedup stability but preserve original unicode quotes
            quote_text_stripped = quote_text.strip()
            if not quote_text_stripped:
                skipped += 1
                continue
            # Normalize author: allow None but strip if string
            if isinstance(author, str):
                author = author.strip() or None
            else:
                author = None

            if dry_run:
                if idx <= 5 or idx % 500 == 0:
                    preview = quote_text_stripped[:60].replace("\n", " ")
                    print(f"  [{idx}/{len(records)}] DRY RUN — \"{preview}...\" — {author or '?'}")
                continue

            key = (quote_text_stripped, author)

            if not force:
                # Fast path: set lookup, no DB query
                if key in existing_keys:
                    skipped += 1
                    if idx % 1000 == 0:
                        print(f"  [{idx}/{len(records)}] skipped {skipped} existing so far...")
                    continue
                # Also check stripped vs unstripped legacy handled via set already (we only store stripped)
                # Create new
                q = Quote(
                    quote=quote_text_stripped,
                    author=author,
                    prompt=prompt if prompt is not None else None,
                    dataset_config=config,
                    fetch_source="huggingface-raw",
                    source_fetched_at=datetime.now(timezone.utc),
                )
                db.add(q)
                pending += 1
                created += 1
                existing_keys.add(key)
                if pending % BATCH_SIZE == 0:
                    try:
                        db.commit()
                        print(f"  committed batch {pending} (created {created} so far, idx {idx}/{len(records)})")
                    except Exception as e:
                        db.rollback()
                        print(f"  ERROR batch commit at idx {idx}: {e}")
                        errors += 1
                    # periodic progress for non-batch boundaries
                elif idx <= 5:
                    preview = quote_text_stripped[:50].replace("\n", " ")
                    print(f"  [{idx}/{len(records)}] queued: \"{preview}...\" — {author or '?'}")
                continue
            else:
                # force path: update if exists else create
                existing = existing_map.get(key)
                # fallback for legacy unstripped if not found
                if not existing and quote_text_stripped != (rec.get("quote") or ""):
                    existing = existing_map.get((rec.get("quote"), author))
                if existing:
                    existing.quote = quote_text_stripped
                    existing.author = author
                    existing.prompt = prompt  # None for quotes, value for quotes_extended
                    existing.dataset_config = config
                    existing.fetch_source = "huggingface-raw"
                    existing.source_fetched_at = datetime.now(timezone.utc)
                    db.add(existing)
                    pending += 1
                    updated += 1
                    # keep map consistent
                    if key not in existing_map:
                        existing_map[key] = existing
                else:
                    q = Quote(
                        quote=quote_text_stripped,
                        author=author,
                        prompt=prompt if prompt is not None else None,
                        dataset_config=config,
                        fetch_source="huggingface-raw",
                        source_fetched_at=datetime.now(timezone.utc),
                    )
                    db.add(q)
                    pending += 1
                    created += 1
                    existing_map[key] = q
                if pending % BATCH_SIZE == 0:
                    try:
                        db.commit()
                        print(f"  committed batch {pending} (updated {updated} created {created} so far, idx {idx}/{len(records)})")
                    except Exception as e:
                        db.rollback()
                        print(f"  ERROR force batch commit at idx {idx}: {e}")
                        errors += 1
                continue

        # Dry run already returned earlier; this is real run tail
        if dry_run:
            # should not reach here due to early continue, but keep for safety
            print(f"\nDry run complete — would process {len(records)} records")
            return {"created": 0, "updated": 0, "skipped": 0, "total": len(records), "dry_run": True}

        # Commit remaining pending rows
        if pending % BATCH_SIZE != 0 and pending > 0:
            try:
                db.commit()
                print(f"  committed final batch {pending % BATCH_SIZE} rows")
            except Exception as e:
                db.rollback()
                print(f"  ERROR final commit: {e}")
                errors += 1

        print(f"\nDone. created={created} updated={updated} skipped_existing={skipped} errors={errors} total_fetched={len(records)}")
        final_count = db.query(Quote).count()
        print(f"DB now has {final_count} total quotes")

        # Mark complete only on clean full pass (no limit, no dry_run, no errors)
        if not dry_run and errors == 0 and limit is None:
            _mark_complete(db, config)
        elif limit is not None:
            print("  not marking complete — --limit was used (partial run)")

        return {"created": created, "updated": updated, "skipped": skipped, "errors": errors, "total": len(records), "final_count": final_count}

    finally:
        db.close()


if __name__ == "__main__":
    import argparse

    parser = argparse.ArgumentParser(
        description="Backfill quotes from huggingface.co/datasets/asuender/motivational-quotes",
        epilog=f"Viewer: {HF_VIEWER_URL}  |  Example: python backfill_huggingface_quotes.py --force --config quotes_extended --limit 10 --dry-run",
    )
    parser.add_argument("--force", action="store_true", help="re-upsert all quotes, ignoring existing natural key and completion flag")
    parser.add_argument("--config", type=str, default="quotes", choices=["quotes", "quotes_extended"], help="dataset config to backfill (default: quotes)")
    parser.add_argument("--limit", type=int, default=None, help="limit number of quotes (testing)")
    parser.add_argument("--dry-run", action="store_true", help="fetch + print preview, no DB writes")
    parser.add_argument("--viewer", action="store_true", help="print viewer URL and exit")
    args = parser.parse_args()

    if args.viewer:
        print(f"Viewer: {HF_VIEWER_URL}")
        print(f"Dataset: {HF_DATASET}")
        print(f"Configs: {', '.join(CONFIG_TO_ALLOWED)}")
        print(f"API: {DATASETS_SERVER_URL}?dataset={HF_DATASET}&config={args.config}&split=train&offset=0&length=100")
        raise SystemExit(0)

    run(force=args.force, config=args.config, limit=args.limit, dry_run=args.dry_run)
