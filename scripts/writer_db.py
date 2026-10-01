"""
Заливка задач из problems/*/meta.json в PostgreSQL.

Использование:
    python scripts/db_writer.py --stats      # только статистика
    python scripts/db_writer.py --dry-run    # показать, не писать
    python scripts/db_writer.py              # реальная заливка
"""

import argparse
import json
import os
import sys
from pathlib import Path

import psycopg2
from dotenv import load_dotenv
from psycopg2.extras import execute_values

PROJECT_ROOT = Path(__file__).parent.parent
load_dotenv(PROJECT_ROOT / ".env")

DB_CONFIG = os.getenv("DB_CONFIG")
PROBLEMS_DIR = PROJECT_ROOT / "problems"


def load_all_meta() -> list[dict]:
    """Читает все meta.json из problems/*/."""
    if not PROBLEMS_DIR.exists():
        raise RuntimeError(f"Папка {PROBLEMS_DIR} не найдена")

    metas = []
    for problem_dir in sorted(PROBLEMS_DIR.glob("problem_*")):
        meta_file = problem_dir / "meta.json"
        if not meta_file.exists():
            print(f"[SKIP] {problem_dir.name}: нет meta.json")
            continue

        try:
            meta = json.loads(meta_file.read_text(encoding="utf-8"))
        except json.JSONDecodeError as e:
            print(f"[SKIP] {problem_dir.name}: битый JSON ({e})")
            continue

        meta["statement_en_path"] = f"problems/{problem_dir.name}/statement_en.md"
        meta["statement_ru_path"] = f"problems/{problem_dir.name}/statement_ru.md"

        tests_dir = problem_dir / "tests"
        meta["tests_count"] = (
            len(list(tests_dir.glob("*.in"))) if tests_dir.exists() else 0
        )

        metas.append(meta)

    return metas


def get_connection():
    if not DB_CONFIG:
        raise RuntimeError("DB_CONFIG не найден в .env")
    return psycopg2.connect(DB_CONFIG)


def upsert_problems(metas: list[dict], dry_run: bool = False) -> tuple[int, int]:
    if not metas:
        return 0, 0

    rows = [
        (
            m["cf_id"],
            m["slug"],
            m["name_en"],
            m.get("name_ru"),
            m.get("rating"),
            m.get("tags_en", []),
            m.get("tags_ru", []),
            m.get("time_limit_ms", 1000),
            m.get("memory_limit_mb", 256),
            m.get("source", "codeforces"),
            m["statement_en_path"],
            m["statement_ru_path"],
            m.get("tests_count", 0),
            True,
        )
        for m in metas
    ]

    sql = """
        INSERT INTO problems (
            cf_id, slug, name_en, name_ru, rating,
            tags_en, tags_ru, time_limit_ms, memory_limit_mb,
            source, statement_en_path, statement_ru_path,
            tests_count, is_public
        ) VALUES %s
        ON CONFLICT (cf_id) DO UPDATE SET
            slug = EXCLUDED.slug,
            name_en = EXCLUDED.name_en,
            name_ru = EXCLUDED.name_ru,
            rating = EXCLUDED.rating,
            tags_en = EXCLUDED.tags_en,
            tags_ru = EXCLUDED.tags_ru,
            time_limit_ms = EXCLUDED.time_limit_ms,
            memory_limit_mb = EXCLUDED.memory_limit_mb,
            statement_en_path = EXCLUDED.statement_en_path,
            statement_ru_path = EXCLUDED.statement_ru_path,
            tests_count = EXCLUDED.tests_count,
            updated_at = CURRENT_TIMESTAMP
        RETURNING (xmax = 0) AS inserted
    """

    if dry_run:
        print(f"\n[DRY RUN] Было бы залито {len(rows)} задач:")
        for r in rows[:5]:
            print(f"  {r[0]:<8} rating={r[4]:<5} {r[2]}")
        if len(rows) > 5:
            print(f"  ... и ещё {len(rows) - 5}")
        return len(rows), 0

    conn = get_connection()
    try:
        with conn, conn.cursor() as cur:
            results = execute_values(cur, sql, rows, fetch=True)
            inserted = sum(1 for r in results if r[0])
            updated = len(results) - inserted
        return inserted, updated
    finally:
        conn.close()


def print_stats(metas: list[dict]):
    total = len(metas)
    with_ru = sum(1 for m in metas if m.get("has_official_ru"))
    total_tests = sum(m.get("tests_count", 0) for m in metas)
    ratings = [m.get("rating") for m in metas if m.get("rating")]

    print(f"\n{'═' * 60}")
    print("📊 СТАТИСТИКА ПО ЛОКАЛЬНЫМ ФАЙЛАМ")
    print(f"{'═' * 60}")
    print(f"Всего задач:            {total}")
    print(f"С русским переводом:    {with_ru} ({with_ru * 100 // total}%)")
    print(f"Всего тестов:           {total_tests}")
    if ratings:
        print(f"Диапазон сложности:     {min(ratings)}–{max(ratings)}")
        print(f"Средняя сложность:      {sum(ratings) // len(ratings)}")
    print(f"{'═' * 60}")


def main():
    parser = argparse.ArgumentParser(description="Заливка задач в PostgreSQL")
    parser.add_argument("--dry-run", action="store_true")
    parser.add_argument("--stats", action="store_true")
    args = parser.parse_args()

    print(f"📂 Папка задач: {PROBLEMS_DIR}")
    metas = load_all_meta()
    print(f"📖 Найдено meta.json: {len(metas)}")

    if not metas:
        print("❌ Нет задач для заливки")
        sys.exit(1)

    print_stats(metas)

    if args.stats:
        return

    inserted, updated = upsert_problems(metas, dry_run=args.dry_run)

    if args.dry_run:
        print("\n✅ DRY RUN завершён (в БД ничего не записано)")
    else:
        print(f"\n{'═' * 60}")
        print("✅ ЗАЛИВКА ЗАВЕРШЕНА")
        print(f"{'═' * 60}")
        print(f"🆕 Вставлено новых:     {inserted}")
        print(f"🔄 Обновлено:           {updated}")
        print(f"{'═' * 60}")


if __name__ == "__main__":
    main()