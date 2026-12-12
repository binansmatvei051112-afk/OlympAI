import glob
import os
import re
import shutil
import sys
import traceback
from datetime import UTC, datetime, timedelta, timezone
from pathlib import Path
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

CURRENT_DIR = os.path.dirname(os.path.abspath(__file__))
if CURRENT_DIR not in sys.path:
    sys.path.insert(0, CURRENT_DIR)

import psycopg2
from dotenv import load_dotenv
from run_judge import (
    compile_source,
    determine_verdict,
    judge_submission,
    make_tmp_dir,
    run_custom_test,
)

load_dotenv()
_DEFAULT_PROBLEMS_DIR = Path(CURRENT_DIR).parent / "problems"
PROBLEMS_DIR_HOST = Path(
    os.getenv("PROBLEMS_DIR_HOST") or os.getenv("PROBLEMS_DIR") or _DEFAULT_PROBLEMS_DIR
)
DB_CONFIG = os.getenv("DB_CONFIG")
CF_ID_PATTERN = re.compile(r"^[0-9]{1,5}[A-Z][0-9]?$")

def get_db_connection():
    return psycopg2.connect(DB_CONFIG)

def update_submission_status(submission_id: int, query: str, params: tuple):
    with get_db_connection() as conn, conn.cursor() as cursor:
        cursor.execute(query, params)
        conn.commit()

def _get_app_tz():
    tz_name = os.getenv("APP_TIMEZONE", "Asia/Irkutsk")
    try:
        return ZoneInfo(tz_name)
    except ZoneInfoNotFoundError:
        return timezone(timedelta(hours=8)) if tz_name == "Asia/Irkutsk" else UTC


def update_user_streak(user_id: int):
    with get_db_connection() as conn, conn.cursor() as cursor:
        cursor.execute("SELECT current_streak, last_solved_date FROM users WHERE id = %s", (user_id,))
        user = cursor.fetchone()

        if not user:
            return

        streak, last_date = user
        today = datetime.now(tz=_get_app_tz()).date()

        if last_date is None:
            new_streak = 1
        elif last_date == today:
            return
        elif last_date == today - timedelta(days=1):
            new_streak = streak + 1
        else:
            new_streak = 1

        cursor.execute(
            "UPDATE users SET current_streak = %s, last_solved_date = %s WHERE id = %s",
            (new_streak, today, user_id)
        )

        conn.commit()

def judge_task(submission_id: int, source_code: str, problem_id: str, language: str = "cpp"):
    if isinstance(submission_id, (tuple, list)):
        submission_id = submission_id[0]
    submission_id = int(submission_id)

    if "BOX_ID" not in os.environ:
        raise KeyError("CRITICAL: Environment variable BOX_ID is missing!")

    BOX_ID = int(os.environ["BOX_ID"])

    update_submission_status(
        submission_id,
        "UPDATE submissions SET status = 'running' WHERE id = %s;",
        (submission_id,)
    )

    run_dir = make_tmp_dir(prefix=f"sub_{submission_id}_")

    try:
        with get_db_connection() as conn, conn.cursor() as cursor:
            cursor.execute("SELECT user_id FROM submissions WHERE id = %s", (submission_id,))
            row = cursor.fetchone()
            user_id = row[0] if row else None

        ext = ".cpp" if language.lower() in ("cpp", "c++") else ".py"
        src_path = os.path.join(run_dir, f"solution{ext}")

        with open(src_path, "w", encoding="utf-8") as f:
            f.write(source_code)

        binary_path = src_path

        if language.lower() in ("cpp", "c++"):
            ok, compile_res = compile_source(BOX_ID, src_path, language, run_dir)
            if not ok:
                update_submission_status(
                    submission_id,
                    "UPDATE submissions SET status = 'done', verdict = 'CE', compile_error = %s WHERE id = %s;",
                    (compile_res, submission_id)
                )
                return {"status": "done", "verdict": "CE", "compile_error": compile_res}

            binary_path = compile_res

        if not isinstance(problem_id, str) or not CF_ID_PATTERN.match(problem_id):
            raise ValueError(f"Invalid problem_id: {problem_id!r}")

        problem_dir = PROBLEMS_DIR_HOST / f"problem_{problem_id}"
        count_tests = len(glob.glob(os.path.join(problem_dir, "tests", "*.in")))
        if count_tests <= 0:
            update_submission_status(
                submission_id,
                "UPDATE submissions SET status='done', verdict='SE' WHERE id=%s;",
                (submission_id,)
            )
            return {
                'status': "done",
                'verdict': "SE",
                'failed_test': 0,
                'max_time': None,
                'max_memory_kb': None
            }

        res = judge_submission(
            binary_path=binary_path,
            problem_dir=problem_dir,
            box_id=BOX_ID,
            count_tests=count_tests
        )

        update_submission_status(
            submission_id,
            """
            UPDATE submissions
            SET status = 'done',
                verdict = %s,
                failed_test = %s,
                max_time = %s,
                max_memory_kb = %s
            WHERE id = %s;
            """,
            (
                res["verdict"],
                res.get("failed_test"),
                res.get("max_time"),
                res.get("max_memory_kb"),
                submission_id,
            )
        )

        if res.get("verdict") == "OK":
            try:
                update_user_streak(user_id)
            except Exception:
                # Never overwrite an already-committed OK verdict with SE
                traceback.print_exc()

        return {
            'status': 'done',
            "verdict": res.get("verdict"),
            "failed_test": res.get('failed_test'),
            "max_time": res.get('max_time'),
            "max_memory_kb": res.get('max_memory_kb')
        }

    except Exception:
        traceback.print_exc()
        try:
            update_submission_status(
                submission_id,
                "UPDATE submissions SET status = 'done', verdict = 'SE' WHERE id = %s;",
                (submission_id,)
            )
        except Exception:
            traceback.print_exc()

        return {"status": "done", "verdict": "SE"}
    finally:
        shutil.rmtree(run_dir, ignore_errors=True)


def custom_run_task(
    source_code: str,
    language: str = "cpp",
    stdin_data: str = "",
    time_limit: float = 2.0,
    memory_limit_mb: int = 256,
) -> dict:
    if "BOX_ID" not in os.environ:
        raise KeyError("CRITICAL: Environment variable BOX_ID is missing!")

    box_id = int(os.environ["BOX_ID"])
    run_dir = make_tmp_dir(prefix="custom_")

    try:
        safe_time = max(0.5, min(float(time_limit), 3.0))
        safe_mem_kb = max(32, min(int(memory_limit_mb), 256)) * 1024

        is_cpp = language.lower() in ("cpp", "c++")
        ext = ".cpp" if is_cpp else ".py"
        src_path = os.path.join(run_dir, f"solution{ext}")

        with open(src_path, "w", encoding="utf-8") as f:
            f.write(source_code)

        binary_path = src_path
        if is_cpp:
            ok, compile_res = compile_source(box_id, src_path, language, run_dir)
            if not ok:
                return {
                    "status": "done",
                    "verdict": "CE",
                    "compile_error": compile_res,
                    "stdout": "",
                    "stderr": "",
                    "time": 0.0,
                    "memory_kb": 0,
                }
            binary_path = compile_res

        input_path = os.path.join(run_dir, "input.txt")
        with open(input_path, "w", encoding="utf-8") as f:
            f.write(stdin_data or "")

        res = run_custom_test(
            box_id=box_id,
            binary_path=binary_path,
            input_file=input_path,
            time_limit=safe_time,
            memory_limit_kb=safe_mem_kb,
            run_dir=run_dir,
        )
        meta = res["meta"]
        verdict = determine_verdict(meta, True)

        return {
            "status": "done",
            "verdict": verdict,
            "stdout": res["stdout"],
            "stderr": res["stderr"],
            "time": float(meta.get("time", 0)),
            "memory_kb": int(meta.get("cg-mem", 0)),
        }
    except Exception:
        traceback.print_exc()
        return {
            "status": "done",
            "verdict": "SE",
            "stdout": "",
            "stderr": "Системная ошибка при запуске в песочнице.",
            "time": 0.0,
            "memory_kb": 0,
        }
    finally:
        shutil.rmtree(run_dir, ignore_errors=True)