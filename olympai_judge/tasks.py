import os
import sys
from datetime import UTC, datetime, timedelta
from pathlib import Path

CURRENT_DIR = os.path.dirname(os.path.abspath(__file__))
if CURRENT_DIR not in sys.path:
    sys.path.insert(0, CURRENT_DIR)

import glob
import traceback

import psycopg2
from dotenv import load_dotenv
from run_judge import compile_source, judge_submission, make_tmp_dir

load_dotenv()
PROBLEMS_DIR_HOST = Path(os.getenv("PROBLEMS_DIR_HOST"))
DB_CONFIG = os.getenv("DB_CONFIG")

def get_db_connection():
    return psycopg2.connect(DB_CONFIG)

def update_submission_status(submission_id: int, query: str, params: tuple):
    with get_db_connection() as conn, conn.cursor() as cursor:
        cursor.execute(query, params)
        conn.commit()

def update_user_streak(user_id: int):
    with get_db_connection() as conn, conn.cursor() as cursor:
        cursor.execute("SELECT current_streak, last_solved_date FROM users WHERE id = %s", (user_id,))
        user = cursor.fetchone()
        
        if not user:
            return

        streak, last_date = user
        today = datetime.now(UTC).date()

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
    
    with get_db_connection() as conn, conn.cursor() as cursor:
        cursor.execute("SELECT user_id FROM submissions WHERE id = %s", (submission_id,))
        row = cursor.fetchone()
        user_id = row[0] if row else None
    
    try:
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
            update_user_streak(user_id)
        
        if res.get("verdict") == "OK":
            update_user_streak()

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