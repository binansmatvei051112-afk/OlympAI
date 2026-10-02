import os
import sys
import random

PROJECT_ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
if PROJECT_ROOT not in sys.path:
    sys.path.insert(0, PROJECT_ROOT)

JUDGE_DIR = os.path.join(PROJECT_ROOT, "olympai_judge")
if JUDGE_DIR not in sys.path:
    sys.path.insert(0, JUDGE_DIR)

from contextlib import asynccontextmanager

import psycopg2
from dotenv import load_dotenv
from fastapi import FastAPI, HTTPException, status
from fastapi.concurrency import run_in_threadpool
from openai import OpenAI
from pydantic import BaseModel, field_validator
from redis import Redis
from rq import Queue

from init_db import init_db


@asynccontextmanager
async def lifespan(app: FastAPI):
    await run_in_threadpool(init_db)
    yield

PROBLEMS_DIR = "/app/problems"
ALLOWED_LANGUAGES = {"cpp", "c++", "python", "py"}
MAX_CODE_SIZE_BYTES = 256 * 1024

load_dotenv()

app = FastAPI(title="OlympAI Backend API", lifespan=lifespan)

ai_client = OpenAI(
    base_url="https://openrouter.ai/api/v1",
    api_key=os.getenv("OPENROUTER_API_KEY")
)

DB_CONFIG = os.getenv("DB_CONFIG")
REDIS_HOST = os.getenv("REDIS_HOST", "localhost")
REDIS_PORT = int(os.getenv("REDIS_PORT", 6379))

redis_conn = Redis(host=REDIS_HOST, port=REDIS_PORT, socket_timeout=1.0)
queue = Queue("default", connection=redis_conn)

class SubmitRequest(BaseModel):
    user_id: int
    problem_id: str
    language: str
    code: str

    @field_validator("language")
    @classmethod
    def validate_language(cls, v: str) -> str:
        v_clean = v.strip().lower()
        if v_clean not in ALLOWED_LANGUAGES:
            raise ValueError(f"Неподдерживаемый язык: '{v}'. Разрешены: {', '.join(sorted(ALLOWED_LANGUAGES))}")
        return v_clean

    @field_validator("code")
    @classmethod
    def validate_code(cls, v: str) -> str:
        if not v.strip():
            raise ValueError("Исходный код не может быть пустым.")
        if len(v.encode("utf-8")) > MAX_CODE_SIZE_BYTES:
            raise ValueError("Размер исходного кода превышает лимит 256 КБ.")
        return v

class ProblemBrief(BaseModel):
    cf_id: str
    slug: str
    name_en: str
    name_ru: str | None
    rating: int | None
    tags_ru: list[str]
    tests_count: int

class ProblemFull(ProblemBrief):
    time_limit_ms: int
    memory_limit_mb: int
    source: str
    statement_ru: str | None
    statement_en: str | None

class ProblemsListResponse(BaseModel):
    problems: list[ProblemBrief]
    total: int
    page: int
    per_page: int
    
    

def get_db_connection():
    return psycopg2.connect(DB_CONFIG)

def _db_submit_solution(data: SubmitRequest):
    with get_db_connection() as conn, conn.cursor() as cursor:
        cursor.execute(
            """
            INSERT INTO submissions (user_id, problem_id, language, source_code, status, verdict)
            VALUES (%s, %s, %s, %s, 'queued', 'PD')
            RETURNING id;
            """,
            (data.user_id, data.problem_id, data.language, data.code)
        )
        return cursor.fetchone()[0]

def _db_get_random_problem(rating_min, rating_max):
    where = ["is_public = TRUE"]
    params = []

    if rating_min is not None:
        where.append("rating >= %s")
        params.append(rating_min)
    if rating_max is not None:
        where.append("rating <= %s")
        params.append(rating_max)

    where_sql = " AND ".join(where)

    with get_db_connection() as conn, conn.cursor() as cursor:
        cursor.execute(
            f"""
            SELECT cf_id, slug, name_en, name_ru, rating, tags_ru, tests_count
            FROM problems
            WHERE {where_sql}
            ORDER BY RANDOM()
            LIMIT 1
            """,
            params,
        )
        return cursor.fetchone()
    
@app.post("/submit", status_code=status.HTTP_201_CREATED)
async def submit_solution(data: SubmitRequest):
    problem_path = os.path.join(PROBLEMS_DIR, f"problem_{data.problem_id}")
    limits_path = os.path.join(problem_path, "meta.json")

    if not os.path.exists(limits_path):
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Задача #{data.problem_id} не найдена или не имеет meta.json"
        )

    try:
        submission_id = await run_in_threadpool(_db_submit_solution, data)

        from olympai_judge.tasks import judge_task

        queue.enqueue(
            judge_task,
            submission_id=submission_id,
            source_code=data.code,
            problem_id=data.problem_id,
            language=data.language,
            job_id=f"sub_{submission_id}",
            result_ttl=5
        )

        return {"submission_id": submission_id}

    except Exception as e:

        import traceback
        traceback.print_exc()
        raise HTTPException(status_code=500, detail=str(e))

def _db_get_hint_data(submission_id: int):
    with get_db_connection() as conn, conn.cursor() as cursor:
        cursor.execute(
            """
                SELECT source_code, verdict, compile_error, language, problem_id
                FROM submissions
                WHERE id = %s;
                """,
            (submission_id,)
        )
        return cursor.fetchone()

@app.post("/submission/{id}/hint")
async def get_ai_hint(id: int):
    try:
        row = await run_in_threadpool(_db_get_hint_data, id)

        if not row:
            raise HTTPException(status_code=404, detail="Посылка не найдена")

        source_code, verdict, compile_error, language, problem_id = row

        if verdict in ("PD", "queued", "running") or not verdict:
            return {"status": "waiting", "message": "Посылка еще тестируется. Пожалуйста, подождите."}

        if verdict == "OK":
            return {
                "submission_id": id,
                "verdict": "OK",
                "hint": "🏆 Твой код полностью верный и успешно прошёл все тесты задачи! Ты отличный программист. Помощь ИИ-наставника здесь не требуется — смело переходи к следующей задаче!"
            }

        problem_path = os.path.join(PROBLEMS_DIR, f"problem_{problem_id}")
        statement_path = os.path.join(problem_path, "statement_ru.md")

        problem_statement = "Описание задачи отсутствует."
        if os.path.exists(statement_path):
            with open(statement_path, "r", encoding="utf-8") as f:
                problem_statement = f.read()

        system_prompt = """
        Ты — опытный, поддерживающий и дружелюбный ИИ-наставник по олимпиадному программированию в проекте OlympAI.
        Твоя цель — помочь ученику (12-17 лет) самостоятельно найти и осознать ошибку в его коде, сопоставив его решение с условием задачи.

        СТРОГИЕ ПРАВИЛА:
        1. КАТЕГОРИЧЕСКИ ЗАПРЕЩЕНО писать готовый или исправленный код/строчки кода на C++ или Python.
        2. Описывай логику решения и алгоритмические баги только человеческим языком.
        3. Задавай наводящие вопросы, подталкивая ученика к верному направлению мысли.
        4. Отвечай строго на русском языке, лаконично (не более 3 абзацев).
        5. Если вердикт CE — переведи хардкорный лог компилятора g++ на простой язык новичка.
        6. Если вердикт WA — внимательно сравни логику кода ученика с текстом условия задачи (statement) и укажи ученику, какое именно требование условия он нарушил или не учел (например: переполнение типов, неверный знак, не учел отрицательные числа), не раскрывая скрытые тесты задачи.
        """

        user_content = (
            f"--- УСЛОВИЕ ЗАДАЧИ ---\n{problem_statement}\n\n"
            f"--- МЕТАДАННЫЕ ПОСЫЛКИ ---\n"
            f"Язык: {language}\n"
            f"Вердикт судьи: {verdict}\n"
        )
        if verdict == "CE" and compile_error:
            user_content += f"Лог компилятора:\n{compile_error}\n"
        user_content += f"\n--- ИСХОДНЫЙ КОД УЧЕНИКА ---\n{source_code}"

        response = await run_in_threadpool(
            ai_client.chat.completions.create,
            model="deepseek/deepseek-chat",
            max_tokens=400,
            messages=[
                {"role": "system", "content": system_prompt},
                {"role": "user", "content": user_content}
            ],

        )

        return {
            "submission_id": id,
            "verdict": verdict,
            "hint": response.choices[0].message.content
        }

    except Exception as e:

        import traceback
        traceback.print_exc()
        raise HTTPException(status_code=500, detail=str(e))

def _db_get_submission(submission_id: int):
    with get_db_connection() as conn, conn.cursor() as cursor:
        cursor.execute(
            """
                SELECT id, user_id, problem_id, language, status, verdict,
                       failed_test, max_time, max_memory_kb, compile_error
                FROM submissions
                WHERE id = %s;
                """,
            (submission_id,)
        )
        return cursor.fetchone()

@app.get("/submission/{id}")
async def get_submission(id: int):
    try:
        row = await run_in_threadpool(_db_get_submission, id)

        if not row:
            raise HTTPException(status_code=404, detail="Посылка не найдена")

        return {
            "id": row[0],
            "user_id": row[1],
            "problem_id": row[2],
            "language": row[3],
            "status": row[4],
            "verdict": row[5],
            "failed_test": row[6],
            "max_time": row[7],
            "max_memory_kb": row[8],
            "compile_error": row[9]
        }

    except Exception as e:
        if isinstance(e, HTTPException):
            raise e
        raise HTTPException(status_code=500, detail=str(e))

@app.get("/problems/random", response_model=ProblemBrief)
async def get_random_problem(
    rating_min: int | None = None,
    rating_max: int | None = None,
):
    try:
        row = await run_in_threadpool(_db_get_random_problem, rating_min, rating_max)
        if not row:
            raise HTTPException(status_code=404, detail="Задач по фильтру не найдено")
        return {
            "cf_id": row[0], "slug": row[1], "name_en": row[2], "name_ru": row[3],
            "rating": row[4], "tags_ru": row[5] or [], "tests_count": row[6],
        }
    except HTTPException:
        raise
    except Exception as e:
        import traceback
        traceback.print_exc()
        raise HTTPException(status_code=500, detail=str(e))