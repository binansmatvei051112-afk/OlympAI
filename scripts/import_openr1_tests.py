
import argparse
import json
import os
import re
import sys
import tempfile
from collections import defaultdict
from pathlib import Path

import psycopg2
from dotenv import load_dotenv
from psycopg2.extras import execute_values

PROJECT_ROOT = Path(__file__).resolve().parent.parent
load_dotenv(PROJECT_ROOT / ".env")

PROBLEMS_DIR = Path(os.getenv("PROBLEMS_DIR_HOST") or (PROJECT_ROOT / "problems"))
DB_CONFIG = os.getenv("DB_CONFIG")
DATASET_REPO = "open-r1/codeforces"
DATASET_LICENSE = "CC-BY-4.0"
CF_ID_PATTERN = re.compile(r"^[0-9]{1,5}[A-Z][0-9]?$")

def normalize_cf_id(raw_id: str | None, contest_id: str | None = None, index: str | None = None) -> str | None:
    if contest_id is not None and index is not None:
        candidate = f"{str(contest_id).strip()}{str(index).strip()}".upper()
        if CF_ID_PATTERN.match(candidate):
            return candidate
    if raw_id:
        candidate = str(raw_id).strip().replace("/", "").replace("_", "").upper()
        if CF_ID_PATTERN.match(candidate):
            return candidate
    return None

def extract_candidate_ids(row: dict) -> list[str]:
    found: list[str] = []
    primary = normalize_cf_id(row.get("id"), row.get("contest_id"), row.get("index"))
    if primary:
        found.append(primary)

    aliases = row.get("aliases") or []
    if isinstance(aliases, list):
        for alias in aliases:
            if isinstance(alias, str):
                norm = normalize_cf_id(alias)
                if norm and norm not in found:
                    found.append(norm)
            elif isinstance(alias, dict):
                norm = normalize_cf_id(alias.get("id"), alias.get("contest_id"), alias.get("index"))
                if norm and norm not in found:
                    found.append(norm)
    return found

def normalize_text(value: object) -> str | None:
    if not isinstance(value, str):
        return None
    text = value.replace("\r\n", "\n").replace("\r", "\n")
    if not text.strip():
        return None
    return text if text.endswith("\n") else text + "\n"

def is_valid_test_pair(inp: object, out: object, max_bytes: int) -> tuple[str, str] | None:
    norm_in = normalize_text(inp)
    norm_out = normalize_text(out)
    if norm_in is None or norm_out is None:
        return None
    if len(norm_in.encode("utf-8")) > max_bytes or len(norm_out.encode("utf-8")) > max_bytes:
        return None
    return norm_in, norm_out

def load_local_problem_ids() -> set[str]:
    if not PROBLEMS_DIR.exists():
        raise RuntimeError(f"Папка задач не найдена: {PROBLEMS_DIR}")
    result: set[str] = set()
    for pdir in PROBLEMS_DIR.glob("problem_*"):
        if not pdir.is_dir():
            continue
        cf_id = pdir.name.removeprefix("problem_")
        if CF_ID_PATTERN.match(cf_id):
            result.add(cf_id)
    return result

def read_existing_tests(cf_id: str) -> list[tuple[str, str]]:
    tests_dir = PROBLEMS_DIR / f"problem_{cf_id}" / "tests"
    if not tests_dir.exists():
        return []
    pairs: list[tuple[str, str]] = []
    for in_file in sorted(tests_dir.glob("*.in")):
        out_file = in_file.with_suffix(".out")
        if not out_file.exists():
            continue
        try:
            inp = in_file.read_text(encoding="utf-8", errors="replace")
            out = out_file.read_text(encoding="utf-8", errors="replace")
        except OSError:
            continue
        norm_in = normalize_text(inp)
        norm_out = normalize_text(out)
        if norm_in is not None and norm_out is not None:
            pairs.append((norm_in, norm_out))
    return pairs

def merge_tests(
    existing: list[tuple[str, str]],
    incoming: list[tuple[str, str]],
    max_tests: int,
) -> list[tuple[str, str]]:
    merged: list[tuple[str, str]] = []
    seen: set[tuple[str, str]] = set()
    for inp, out in existing:
        key = (inp.strip(), out.strip())
        if key not in seen:
            seen.add(key)
            merged.append((inp, out))

    for inp, out in incoming:
        if len(merged) >= max_tests:
            break
        key = (inp.strip(), out.strip())
        if key not in seen:
            seen.add(key)
            merged.append((inp, out))

    return merged

def write_problem_tests(cf_id: str, tests: list[tuple[str, str]]) -> None:
    tests_dir = PROBLEMS_DIR / f"problem_{cf_id}" / "tests"
    tests_dir.mkdir(parents=True, exist_ok=True)

    for idx, (inp, out) in enumerate(tests, start=1):
        stem = f"{idx:02d}"
        (tests_dir / f"{stem}.in").write_text(inp, encoding="utf-8")
        (tests_dir / f"{stem}.out").write_text(out, encoding="utf-8")

def update_problem_meta(
    cf_id: str,
    *,
    tests_count: int | None = None,
    has_special_judge: bool | None = None,
    mark_openr1_source: bool = False,
) -> None:
    meta_path = PROBLEMS_DIR / f"problem_{cf_id}" / "meta.json"
    if not meta_path.exists():
        return
    try:
        meta = json.loads(meta_path.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError):
        return

    if tests_count is not None:
        meta["tests_count"] = tests_count
    if has_special_judge is not None:
        meta["has_special_judge"] = has_special_judge
    if mark_openr1_source:
        meta["tests_source"] = DATASET_REPO
        meta["tests_license"] = DATASET_LICENSE

    meta_path.write_text(json.dumps(meta, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

def update_db_tests_count(updates: dict[str, int]) -> int:
    if not updates:
        return 0
    if not DB_CONFIG:
        print("[WARN] DB_CONFIG не задан в .env — пропуск обновления PostgreSQL.")
        return 0

    rows = [(cf_id, int(cnt)) for cf_id, cnt in updates.items()]
    sql = """
        UPDATE problems AS p
        SET tests_count = v.tests_count,
            updated_at = CURRENT_TIMESTAMP
        FROM (VALUES %s) AS v(cf_id, tests_count)
        WHERE p.cf_id = v.cf_id
    """
    try:
        conn = psycopg2.connect(DB_CONFIG)
    except psycopg2.OperationalError as exc:
        print(
            f"[WARN] PostgreSQL недоступен ({exc}). Файлы и meta.json сохранены; "
            "синхронизируй БД позже через: .venv/bin/python scripts/writer_db.py"
        )
        return 0
    try:
        with conn, conn.cursor() as cur:
            execute_values(cur, sql, rows)
            return cur.rowcount
    finally:
        conn.close()

def classify_skip_reason(row: dict) -> str | None:
    if row.get("executable") is False:
        return "not_executable"

    input_mode = row.get("input_mode")
    if input_mode and str(input_mode).strip().lower() != "stdio":
        return "non_stdio"

    if row.get("interaction_format"):
        return "interactive"
    tags = row.get("tags") or []
    if any(str(t).strip().lower() == "interactive" for t in tags):
        return "interactive"

    checker = row.get("generated_checker") or row.get("checker")
    if isinstance(checker, str) and checker.strip():
        return "special_judge"

    return None

def import_generated_for_contests(
    *,
    needed_by_contest: dict[str, dict[str, str]],
    current_tests_map: dict[str, list[tuple[str, str]]],
    max_tests: int,
    max_bytes: int,
    dry_run: bool,
    max_contests: int | None,
) -> tuple[dict[str, int], dict[str, int]]:
    import pyarrow.parquet as pq
    from huggingface_hub import HfApi, hf_hub_download

    stats = {
        "contests_available": 0,
        "contests_processed": 0,
        "problems_enriched": 0,
        "tests_added": 0,
    }
    db_updates: dict[str, int] = {}

    if not needed_by_contest:
        return stats, db_updates

    print("\n[Фаза 2] Индексация файлов generated_tests/ на Hugging Face...")
    api = HfApi()
    repo_files = api.list_repo_files(DATASET_REPO, repo_type="dataset")
    contest_files: dict[str, str] = {}
    for rel_path in repo_files:
        m = re.match(r"^generated_tests/test_cases_0*([0-9]+)\.parquet$", rel_path)
        if m:
            contest_files[m.group(1)] = rel_path

    target_contests = [
        cid
        for cid in sorted(
            needed_by_contest,
            key=lambda c: (-len(needed_by_contest[c]), int(c)),
        )
        if cid in contest_files
    ]
    stats["contests_available"] = len(target_contests)
    if max_contests is not None:
        target_contests = target_contests[:max_contests]

    print(
        f"[Фаза 2] Найдено подходящих контестов с generated_tests: {stats['contests_available']} "
        f"(к обработке: {len(target_contests)})"
    )

    for idx, cid in enumerate(target_contests, start=1):
        rel_path = contest_files[cid]
        hf_id_to_local = needed_by_contest[cid]
        wanted_norm_ids = {normalize_cf_id(hf_id): local_cf for hf_id, local_cf in hf_id_to_local.items()}

        try:
            with tempfile.TemporaryDirectory(prefix=f"openr1_c{cid}_") as tmp_dir:
                local_parquet = hf_hub_download(
                    repo_id=DATASET_REPO,
                    filename=rel_path,
                    repo_type="dataset",
                    local_dir=tmp_dir,
                )
                pf = pq.ParquetFile(local_parquet)
                incoming_by_cf: dict[str, list[tuple[str, str]]] = defaultdict(list)
                remaining_needed = {
                    local_cf
                    for local_cf in wanted_norm_ids.values()
                    if len(current_tests_map[local_cf]) < max_tests
                }

                for batch in pf.iter_batches(batch_size=32, columns=["problem_id", "input", "output"]):
                    if not remaining_needed:
                        break
                    col_pid = batch.column(0).to_pylist()
                    col_in = batch.column(1).to_pylist()
                    col_out = batch.column(2).to_pylist()

                    for raw_pid, raw_in, raw_out in zip(col_pid, col_in, col_out):
                        norm_pid = normalize_cf_id(raw_pid)
                        local_cf = wanted_norm_ids.get(norm_pid)
                        if not local_cf or local_cf not in remaining_needed:
                            continue
                        pair = is_valid_test_pair(raw_in, raw_out, max_bytes)
                        if pair is not None:
                            incoming_by_cf[local_cf].append(pair)
                            if len(current_tests_map[local_cf]) + len(incoming_by_cf[local_cf]) >= max_tests * 2:
                                remaining_needed.discard(local_cf)

                del pf

                for local_cf, new_pairs in incoming_by_cf.items():
                    before = current_tests_map[local_cf]
                    merged = merge_tests(before, new_pairs, max_tests=max_tests)
                    if len(merged) > len(before):
                        added = len(merged) - len(before)
                        current_tests_map[local_cf] = merged
                        stats["problems_enriched"] += 1
                        stats["tests_added"] += added
                        db_updates[local_cf] = len(merged)
                        if not dry_run:
                            write_problem_tests(local_cf, merged)
                            update_problem_meta(
                                local_cf,
                                tests_count=len(merged),
                                has_special_judge=False,
                                mark_openr1_source=True,
                            )
            stats["contests_processed"] += 1
            if idx % 25 == 0 or idx == len(target_contests):
                print(
                    f"  [Фаза 2] {idx}/{len(target_contests)} контестов | "
                    f"обогащено задач: {stats['problems_enriched']}, добавлено тестов: {stats['tests_added']}",
                    flush=True,
                )
        except Exception as exc:
            print(f"  [WARN] Контест {cid} ({rel_path}): пропуск из-за ошибки: {exc}", flush=True)

    return stats, db_updates

def main() -> None:
    parser = argparse.ArgumentParser(
        description="Потоковый импорт проверенных тестов из open-r1/codeforces (CC-BY-4.0)."
    )
    parser.add_argument("--dry-run", action="store_true", help="Только разведка, без записи на диск и в БД")
    parser.add_argument("--max-tests", type=int, default=25, help="Макс. тестов на задачу (по умолчанию: 25)")
    parser.add_argument("--target-tests", type=int, default=15, help="Порог тестов, ниже которого добирать generated_tests")
    parser.add_argument("--max-file-kb", type=int, default=256, help="Макс. размер одного .in/.out в КБ (по умолчанию: 256)")
    parser.add_argument("--with-generated", action="store_true", help="Подгружать generated_tests по контестам")
    parser.add_argument("--max-contests", type=int, default=None, help="Лимит контестов для Фазы 2")
    parser.add_argument("--splits", default="train,test", help="Сплиты verifiable через запятую (по умолчанию: train,test)")
    parser.add_argument("--limit", type=int, default=None, help="Ограничить число строк стрима (для быстрой проверки)")
    parser.add_argument("--no-db", action="store_true", help="Не обновлять PostgreSQL")
    parser.add_argument("--proxy", default=None, help="HTTP/HTTPS прокси (опционально)")
    args = parser.parse_args()

    if args.proxy:
        os.environ["HTTP_PROXY"] = args.proxy
        os.environ["HTTPS_PROXY"] = args.proxy

    from datasets import load_dataset

    max_bytes = max(1, args.max_file_kb) * 1024
    local_ids = load_local_problem_ids()
    print(f"Локальных задач в {PROBLEMS_DIR}: {len(local_ids)}")

    splits = [s.strip() for s in args.splits.split(",") if s.strip()]
    stats = {
        "rows_scanned": 0,
        "matched_local": 0,
        "skipped_special_judge": 0,
        "skipped_interactive": 0,
        "skipped_non_stdio": 0,
        "skipped_not_executable": 0,
        "eligible": 0,
        "phase1_upgraded": 0,
        "phase1_tests_added": 0,
    }

    matched_seen: set[str] = set()
    current_tests_map: dict[str, list[tuple[str, str]]] = {}
    needed_by_contest: dict[str, dict[str, str]] = defaultdict(dict)
    db_updates: dict[str, int] = {}

    for split_name in splits:
        print(f"\n[Фаза 1] Стриминг {DATASET_REPO} (subset='verifiable', split='{split_name}')...")
        try:
            ds = load_dataset(DATASET_REPO, "verifiable", split=split_name, streaming=True)
        except Exception as exc:
            print(f"[WARN] Не удалось открыть split='{split_name}': {exc}")
            continue

        for row in ds:
            stats["rows_scanned"] += 1
            if args.limit is not None and stats["rows_scanned"] > args.limit:
                break

            candidates = extract_candidate_ids(row)
            local_cf = next((cid for cid in candidates if cid in local_ids and cid not in matched_seen), None)
            if not local_cf:
                continue

            matched_seen.add(local_cf)
            stats["matched_local"] += 1

            skip_reason = classify_skip_reason(row)
            if skip_reason is not None:
                stats[f"skipped_{skip_reason}"] += 1
                if skip_reason == "special_judge" and not args.dry_run:
                    update_problem_meta(local_cf, has_special_judge=True)
                continue

            stats["eligible"] += 1
            existing = read_existing_tests(local_cf)
            official_raw = row.get("official_tests") or []
            incoming: list[tuple[str, str]] = []
            for item in official_raw:
                if isinstance(item, dict):
                    pair = is_valid_test_pair(item.get("input"), item.get("output"), max_bytes)
                    if pair is not None:
                        incoming.append(pair)

            merged = merge_tests(existing, incoming, max_tests=args.max_tests)
            current_tests_map[local_cf] = merged

            if len(merged) > len(existing):
                stats["phase1_upgraded"] += 1
                stats["phase1_tests_added"] += len(merged) - len(existing)
                db_updates[local_cf] = len(merged)
                if not args.dry_run:
                    write_problem_tests(local_cf, merged)
                    update_problem_meta(
                        local_cf,
                        tests_count=len(merged),
                        has_special_judge=False,
                        mark_openr1_source=True,
                    )
            elif not args.dry_run:
                update_problem_meta(local_cf, has_special_judge=False)

            gen_count = row.get("generated_tests") or 0
            contest_id = str(row.get("contest_id") or "").strip()
            hf_id = str(row.get("id") or local_cf).strip()
            if len(merged) < args.target_tests and gen_count and contest_id.isdigit():
                needed_by_contest[contest_id][hf_id] = local_cf

            if stats["matched_local"] % 250 == 0:
                print(
                    f"  [Фаза 1] просмотрено={stats['rows_scanned']}, совпало={stats['matched_local']}, "
                    f"годных={stats['eligible']}, Special Judge={stats['skipped_special_judge']}, "
                    f"обновлено={stats['phase1_upgraded']}",
                    flush=True,
                )

    phase2_stats = None
    if args.with_generated:
        phase2_stats, p2_updates = import_generated_for_contests(
            needed_by_contest=needed_by_contest,
            current_tests_map=current_tests_map,
            max_tests=args.max_tests,
            max_bytes=max_bytes,
            dry_run=args.dry_run,
            max_contests=args.max_contests,
        )
        db_updates.update(p2_updates)

    ge_10 = sum(1 for tests in current_tests_map.values() if len(tests) >= 10)
    ge_20 = sum(1 for tests in current_tests_map.values() if len(tests) >= 20)

    db_updated_rows = 0
    if not args.dry_run and not args.no_db and db_updates:
        print(f"\nОбновление tests_count в PostgreSQL для {len(db_updates)} задач...")
        db_updated_rows = update_db_tests_count(db_updates)

    print("\n" + "=" * 62)
    print(f"ИТОГИ ИМПОРТА ({'DRY RUN' if args.dry_run else 'LIVE'}) · {DATASET_REPO} ({DATASET_LICENSE})")
    print("=" * 62)
    print(f"Просмотрено строк verifiable:   {stats['rows_scanned']}")
    print(f"Совпало с локальной базой:      {stats['matched_local']} / {len(local_ids)}")
    print(f"Отсеяно (Special Judge):        {stats['skipped_special_judge']}")
    print(f"Отсеяно (интерактивные):        {stats['skipped_interactive']}")
    print(f"Отсеяно (не stdio / non-exec):  {stats['skipped_non_stdio'] + stats['skipped_not_executable']}")
    print(f"Годных (однозначный чекер):     {stats['eligible']}")
    print(f"Фаза 1 (official) обновлено:    {stats['phase1_upgraded']} (+{stats['phase1_tests_added']} тестов)")
    print(f"Контестов требуют Фазу 2:       {len(needed_by_contest)}")
    if phase2_stats is not None:
        print(
            f"Фаза 2 (generated) контестов:   {phase2_stats['contests_processed']}/{phase2_stats['contests_available']}"
        )
        print(
            f"Фаза 2 обогащено задач:         {phase2_stats['problems_enriched']} (+{phase2_stats['tests_added']} тестов)"
        )
    print(f"Итого годных с >= 10 тестами:   {ge_10}")
    print(f"Итого годных с >= 20 тестами:   {ge_20}")
    if not args.dry_run and not args.no_db:
        print(f"Обновлено строк в PostgreSQL:   {db_updated_rows}")
    print("=" * 62)

if __name__ == "__main__":
    try:
        main()
    except KeyboardInterrupt:
        print("\nИмпорт прерван пользователем.")
        sys.exit(130)
