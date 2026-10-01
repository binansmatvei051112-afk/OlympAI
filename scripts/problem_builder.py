
import json
import re
from pathlib import Path

PROBLEMS_DIR = Path(__file__).parent.parent / "problems"

def slugify(text: str) -> str:
    text = text.lower()
    text = re.sub(r"[^a-z0-9]+", "-", text)
    return text.strip("-")

def save_problem(bilingual: dict, meta: dict) -> Path:
    en = bilingual["en"]
    ru = bilingual["ru"]
    has_official_ru = bilingual["has_official_ru"]

    cf_id = meta["cf_id"]
    slug = f"{slugify(en['title'])}-{cf_id.lower()}"

    problem_dir = PROBLEMS_DIR / f"problem_{cf_id}"
    problem_dir.mkdir(parents=True, exist_ok=True)

    meta_full = {
        "cf_id": cf_id,
        "slug": slug,
        "name_en": en["title"],
        "name_ru": ru["title"] if has_official_ru else None,
        "rating": meta["rating"],
        "tags_en": meta["tags_en"],
        "tags_ru": meta["tags_ru"],
        "time_limit_ms": en["time_limit_ms"],
        "memory_limit_mb": en["memory_limit_mb"],
        "source": "codeforces",
        "url": f"https://codeforces.com/problemset/problem/{en['contest_id']}/{en['index']}",
        "solved_count": meta["solved_count"],
        "has_official_ru": has_official_ru,
    }
    (problem_dir / "meta.json").write_text(
        json.dumps(meta_full, ensure_ascii=False, indent=2),
        encoding="utf-8",
    )

    (problem_dir / "statement_en.md").write_text(en["statement"], encoding="utf-8")
    (problem_dir / "statement_ru.md").write_text(ru["statement"], encoding="utf-8")

    tests_dir = problem_dir / "tests"
    tests_dir.mkdir(exist_ok=True)

    for i, sample in enumerate(en["samples"], 1):
        (tests_dir / f"{i:02d}.in").write_text(sample["input"], encoding="utf-8")
        (tests_dir / f"{i:02d}.out").write_text(sample["output"], encoding="utf-8")

    return problem_dir
