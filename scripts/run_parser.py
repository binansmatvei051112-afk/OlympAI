
import argparse
import sys
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent.parent))

from scripts.cf_api import fetch_problemset, filter_problems
from scripts.cf_scraper import parse_problem_bilingual
from scripts.problem_builder import save_problem
from scripts.tags_ru import translate_tags


def parse_cf_id(cf_id: str) -> tuple[int, str]:
    import re
    m = re.match(r"^(\d+)([A-Z]\d*)$", cf_id)
    if not m:
        raise ValueError(f"Неверный CF ID: {cf_id}")
    return int(m.group(1)), m.group(2)

def process_one(problem: dict) -> dict:
    cf_id = problem["cf_id"]
    contest_id = problem["contestId"]
    index = problem["index"]

    print(f"\n{'─' * 70}")
    print(f"📥 {cf_id}  (rating {problem['rating']}, {problem['solved_count']} решений)")
    print(f"{'─' * 70}")

    bilingual = parse_problem_bilingual(contest_id, index)

    meta = {
        "cf_id": cf_id,
        "rating": problem["rating"],
        "tags_en": problem["tags"],
        "tags_ru": translate_tags(problem["tags"]),
        "solved_count": problem["solved_count"],
    }

    problem_dir = save_problem(bilingual, meta)
    print(f"  💾 Сохранено: {problem_dir.name}/")
    print("     ├── meta.json")
    print(f"     ├── statement_en.md ({len(bilingual['en']['statement'])} симв.)")
    print(f"     ├── statement_ru.md ({len(bilingual['ru']['statement'])} симв.)")
    print(f"     └── tests/ ({len(bilingual['en']['samples'])} тестов)")

    return {
        "cf_id": cf_id,
        "problem_dir": problem_dir,
        "meta": meta,
        "bilingual": bilingual,
    }

def main():
    parser = argparse.ArgumentParser(description="Парсер задач Codeforces для OlympAI")
    parser.add_argument("--limit", type=int, default=10, help="Сколько задач импортировать")
    parser.add_argument("--rating-min", type=int, default=800)
    parser.add_argument("--rating-max", type=int, default=1400)
    parser.add_argument("--cf-id", type=str, help="Обработать только одну задачу (например, 4A)")
    parser.add_argument("--dry-run", action="store_true", help="Не сохранять, только показать")
    args = parser.parse_args()

    if args.cf_id:
        contest_id, index = parse_cf_id(args.cf_id)
        print(f"Режим: одна задача {args.cf_id}")

        problem = {
            "cf_id": args.cf_id,
            "contestId": contest_id,
            "index": index,
            "rating": None,
            "tags": [],
            "solved_count": 0,
        }

        result = process_one(problem)
        print(f"\n✅ Готово: {result['problem_dir']}")
        return

    problems, stats = fetch_problemset()
    filtered = filter_problems(
        problems, stats,
        rating_min=args.rating_min,
        rating_max=args.rating_max,
    )

    PROBLEMS_DIR = Path(__file__).parent.parent / "problems"
    filtered = [
        p for p in filtered
        if not (PROBLEMS_DIR / f"problem_{p['cf_id']}" / "meta.json").exists()
    ]
    to_process = filtered[: args.limit]
    print(f"⏭️  Пропущено уже существующих: {len(filtered) - len(to_process) + len(to_process) - len(to_process)}")
    
    print(f"\n🚀 К обработке: {len(to_process)} задач (из {len(filtered)} подходящих)")

    if args.dry_run:
        print("\n[DRY RUN] Задачи, которые были бы обработаны:")
        for p in to_process:
            print(f"  {p['cf_id']:<6} rating={p['rating']:<5} solved={p['solved_count']:<8} {p['name']}")
        return

    success = 0
    failed = 0
    start = time.time()

    for i, problem in enumerate(to_process, 1):
        print(f"\n[{i}/{len(to_process)}]", end=" ")
        try:
            process_one(problem)
            success += 1
        except Exception as e:
            print(f"  ❌ Ошибка: {e}")
            failed += 1

    elapsed = time.time() - start
    print(f"\n{'═' * 70}")
    print(f"✅ Успешно: {success}")
    print(f"❌ Ошибок:  {failed}")
    print(f"⏱️  Время:   {elapsed:.1f} сек")
    print(f"{'═' * 70}")

if __name__ == "__main__":
    main()
