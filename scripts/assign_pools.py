
import argparse
import json
import os
import random
from collections import Counter
from pathlib import Path

import psycopg2
from dotenv import load_dotenv
from psycopg2.extras import execute_values

PROJECT_ROOT = Path(__file__).resolve().parent.parent
load_dotenv(PROJECT_ROOT / ".env")

PROBLEMS_DIR = Path(os.getenv("PROBLEMS_DIR_HOST") or (PROJECT_ROOT / "problems"))
DB_CONFIG = os.getenv("DB_CONFIG")

PROTECTED_PRACTICE_IDS = {"1A", "4A", "50A", "71A", "231A", "282A"}

CONTEST_QUOTAS: list[tuple[int, int, int]] = [
    (800, 800, 90),
    (900, 1000, 115),
    (1100, 1200, 110),
    (1300, 1400, 76),
    (1500, 1600, 70),
    (1700, 2400, 39),
]

def fetch_submitted_problem_ids() -> set[str]:
    if not DB_CONFIG:
        return set()
    try:
        conn = psycopg2.connect(DB_CONFIG)
    except psycopg2.OperationalError:
        return set()
    try:
        with conn, conn.cursor() as cur:
            cur.execute("SELECT DISTINCT problem_id FROM submissions;")
            return {row[0] for row in cur.fetchall() if row[0]}
    finally:
        conn.close()

def select_contest_ids(
    records: list[dict],
    protected_ids: set[str],
    min_tests: int = 10,
    seed: int = 2026,
) -> set[str]:
    rng = random.Random(seed)
    eligible = [
        r
        for r in records
        if r["has_special_judge"] is False
        and r["tests_count"] >= min_tests
        and r["has_ru"]
        and r["cf_id"] not in protected_ids
        and r["rating"] is not None
    ]

    selected: set[str] = set()
    for lo, hi, quota in CONTEST_QUOTAS:
        bucket = [r for r in eligible if lo <= r["rating"] <= hi and r["cf_id"] not in selected]
        rng.shuffle(bucket)

        bucket.sort(key=lambda r: (0 if r["tests_count"] >= 20 else 1, -r["tests_count"]))
        for item in bucket[:quota]:
            selected.add(item["cf_id"])

    target_total = sum(q for _, _, q in CONTEST_QUOTAS)
    if len(selected) < target_total:
        leftovers = [r for r in eligible if r["cf_id"] not in selected]
        rng.shuffle(leftovers)
        leftovers.sort(key=lambda r: (0 if r["tests_count"] >= 20 else 1, -r["tests_count"]))
        for item in leftovers[: target_total - len(selected)]:
            selected.add(item["cf_id"])

    return selected

def sync_pools_to_db(updates: list[tuple[str, str, bool]]) -> int:
    if not DB_CONFIG:
        raise RuntimeError("DB_CONFIG не найден в .env")
    sql = """
        UPDATE problems AS p
        SET pool = v.pool,
            is_public = v.is_public,
            updated_at = CURRENT_TIMESTAMP
        FROM (VALUES %s) AS v(cf_id, pool, is_public)
        WHERE p.cf_id = v.cf_id
        RETURNING 1
    """
    conn = psycopg2.connect(DB_CONFIG)
    try:
        with conn, conn.cursor() as cur:
            res = execute_values(cur, sql, updates, fetch=True)
            return len(res)
    finally:
        conn.close()

def main() -> None:
    parser = argparse.ArgumentParser(description="Разметка pool ('practice'/'contest') и is_public.")
    parser.add_argument("--dry-run", action="store_true", help="Показать распределение без записи")
    parser.add_argument("--min-tests", type=int, default=10, help="Мин. тестов для пула contest")
    parser.add_argument("--seed", type=int, default=2026, help="Seed для воспроизводимого отбора")
    parser.add_argument("--no-db", action="store_true", help="Не обновлять PostgreSQL")
    args = parser.parse_args()

    submitted_ids = fetch_submitted_problem_ids()
    protected_ids = PROTECTED_PRACTICE_IDS | submitted_ids

    records: list[dict] = []
    for pdir in sorted(PROBLEMS_DIR.glob("problem_*")):
        meta_path = pdir / "meta.json"
        if not meta_path.exists():
            continue
        meta = json.loads(meta_path.read_text(encoding="utf-8"))
        tests_dir = pdir / "tests"
        tests_count = len(list(tests_dir.glob("*.in"))) if tests_dir.exists() else 0
        records.append(
            {
                "cf_id": meta["cf_id"],
                "rating": meta.get("rating"),
                "tests_count": tests_count,
                "has_special_judge": meta.get("has_special_judge"),
                "has_ru": (pdir / "statement_ru.md").exists(),
                "meta_path": meta_path,
                "meta": meta,
            }
        )

    contest_ids = select_contest_ids(
        records,
        protected_ids=protected_ids,
        min_tests=args.min_tests,
        seed=args.seed,
    )

    updates: list[tuple[str, str, bool]] = []
    contest_ratings: Counter[int] = Counter()
    practice_public = 0
    practice_full = 0
    hidden_sj = 0

    for rec in records:
        cf_id = rec["cf_id"]
        if rec["has_special_judge"] is True:
            pool = "practice"
            is_public = False
            hidden_sj += 1
        elif cf_id in contest_ids:
            pool = "contest"
            is_public = True
            contest_ratings[rec["rating"] or 0] += 1
        else:
            pool = "practice"
            is_public = True
            practice_public += 1
            if rec["tests_count"] >= args.min_tests:
                practice_full += 1

        updates.append((cf_id, pool, is_public))
        if not args.dry_run:
            meta = rec["meta"]
            meta["pool"] = pool
            meta["is_public"] = is_public
            meta["tests_count"] = rec["tests_count"]
            rec["meta_path"].write_text(
                json.dumps(meta, ensure_ascii=False, indent=2) + "\n",
                encoding="utf-8",
            )

    updated_db = 0
    if not args.dry_run and not args.no_db:
        updated_db = sync_pools_to_db(updates)

    print("=" * 60)
    print(f"РАЗМЕТКА ПУЛОВ ({'DRY RUN' if args.dry_run else 'LIVE'})")
    print("=" * 60)
    print(f"Защищено в practice (классика + посылки): {len(protected_ids)}")
    print(f"Скрыто Special Judge (is_public=FALSE):   {hidden_sj}")
    print(f"Открытый каталог (pool='practice'):       {practice_public} (с >={args.min_tests} тестами: {practice_full})")
    print(f"Скрытый пул раундов (pool='contest'):     {len(contest_ids)}")
    print("\nРаспределение pool='contest' по рейтингу:")
    for rating in sorted(contest_ratings):
        print(f"  {rating:4d}: {contest_ratings[rating]}")
    if not args.dry_run and not args.no_db:
        print(f"\nОбновлено строк в PostgreSQL: {updated_db}")
    print("=" * 60)

if __name__ == "__main__":
    main()
