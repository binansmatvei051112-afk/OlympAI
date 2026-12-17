import os

import psycopg2
from dotenv import load_dotenv

PROJECT_ROOT = os.path.abspath(os.path.dirname(__file__))
load_dotenv(os.path.join(PROJECT_ROOT, ".env"))

DB_CONFIG = os.getenv("DB_CONFIG")

CREATE_USERS_SQL = """
CREATE TABLE IF NOT EXISTS users (
    id SERIAL PRIMARY KEY,
    telegram_id BIGINT UNIQUE,
    username VARCHAR(50) UNIQUE NOT NULL,
    current_streak INT NOT NULL DEFAULT 0,
    last_solved_date DATE,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    password_hash TEXT,
    rating INT DEFAULT NULL,
    contests_played INT NOT NULL DEFAULT 0
);

ALTER TABLE users ADD COLUMN IF NOT EXISTS password_hash TEXT;
ALTER TABLE users ADD COLUMN IF NOT EXISTS rating INT DEFAULT NULL;
ALTER TABLE users ADD COLUMN IF NOT EXISTS contests_played INT NOT NULL DEFAULT 0;
"""

CREATE_CONTESTS_SQL = """
CREATE TABLE IF NOT EXISTS contests (
    id SERIAL PRIMARY KEY,
    title VARCHAR(140) NOT NULL,
    division VARCHAR(20) NOT NULL,
    mode VARCHAR(20) NOT NULL,
    duration_min INT NOT NULL,
    starts_at TIMESTAMPTZ NOT NULL,
    ends_at TIMESTAMPTZ NOT NULL,
    problem_ids TEXT[] NOT NULL,
    created_by INT NULL REFERENCES users(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_contests_mode_starts
    ON contests(mode, starts_at DESC);

CREATE TABLE IF NOT EXISTS contest_participations (
    id SERIAL PRIMARY KEY,
    contest_id INT NOT NULL REFERENCES contests(id) ON DELETE CASCADE,
    user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    started_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    ends_at TIMESTAMPTZ NOT NULL,
    finished_at TIMESTAMPTZ NULL,
    solved_count INT NOT NULL DEFAULT 0,
    penalty_min INT NOT NULL DEFAULT 0,
    rating_before INT NULL,
    rating_after INT NULL,
    rating_delta INT NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'active',
    UNIQUE (contest_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_contest_participations_user
    ON contest_participations(user_id, started_at DESC);
CREATE INDEX IF NOT EXISTS idx_contest_participations_contest
    ON contest_participations(contest_id);
CREATE INDEX IF NOT EXISTS idx_contest_participations_status
    ON contest_participations(status);
"""

CREATE_SUBMISSIONS_SQL = """
CREATE TABLE IF NOT EXISTS submissions (
    id SERIAL PRIMARY KEY,
    user_id INT NOT NULL,
    problem_id VARCHAR(20) NOT NULL,
    language VARCHAR(20) NOT NULL,
    source_code TEXT NOT NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'queued',
    verdict VARCHAR(10) DEFAULT 'PD',
    failed_test INT,
    max_time FLOAT,
    max_memory_kb INT,
    compile_error TEXT,
    participation_id INT NULL REFERENCES contest_participations(id) ON DELETE SET NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

ALTER TABLE submissions
    ADD COLUMN IF NOT EXISTS participation_id INT NULL
    REFERENCES contest_participations(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_submissions_status
    ON submissions(status);
CREATE INDEX IF NOT EXISTS idx_submissions_user
    ON submissions(user_id);
CREATE INDEX IF NOT EXISTS idx_submissions_problem
    ON submissions(problem_id);
CREATE INDEX IF NOT EXISTS idx_submissions_participation
    ON submissions(participation_id);
"""

CREATE_PROBLEMS_SQL = """
CREATE TABLE IF NOT EXISTS problems (
    id SERIAL PRIMARY KEY,
    cf_id VARCHAR(20) UNIQUE,
    slug VARCHAR(100) UNIQUE NOT NULL,
    name_en VARCHAR(255) NOT NULL,
    name_ru VARCHAR(255),
    rating INT,
    tags_en TEXT[] DEFAULT '{}',
    tags_ru TEXT[] DEFAULT '{}',
    time_limit_ms INT NOT NULL DEFAULT 1000,
    memory_limit_mb INT NOT NULL DEFAULT 256,
    source VARCHAR(50) NOT NULL DEFAULT 'codeforces',
    statement_en_path TEXT,
    statement_ru_path TEXT,
    tests_count INT DEFAULT 0,
    is_public BOOLEAN DEFAULT TRUE,
    pool VARCHAR(20) NOT NULL DEFAULT 'practice',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

ALTER TABLE problems ADD COLUMN IF NOT EXISTS pool VARCHAR(20) NOT NULL DEFAULT 'practice';

CREATE INDEX IF NOT EXISTS idx_problems_rating
    ON problems(rating);
CREATE INDEX IF NOT EXISTS idx_problems_source
    ON problems(source);
CREATE INDEX IF NOT EXISTS idx_problems_pool
    ON problems(pool);
CREATE INDEX IF NOT EXISTS idx_problems_tags_en
    ON problems USING GIN(tags_en);
CREATE INDEX IF NOT EXISTS idx_problems_tags_ru
    ON problems USING GIN(tags_ru);
"""

CREATE_HINT_LOGS_SQL = """
CREATE TABLE IF NOT EXISTS hint_logs (
    id SERIAL PRIMARY KEY,
    user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    submission_id INT NOT NULL REFERENCES submissions(id) ON DELETE CASCADE,
    problem_id VARCHAR(20) NOT NULL,
    verdict VARCHAR(10) NOT NULL,
    hint_text TEXT NOT NULL DEFAULT '',
    delivered BOOLEAN NOT NULL DEFAULT TRUE,
    reject_reason VARCHAR(64) NULL,
    prompt_injection_detected BOOLEAN NOT NULL DEFAULT FALSE,
    retry_used BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_hint_logs_user_problem
    ON hint_logs(user_id, problem_id, created_at);
CREATE INDEX IF NOT EXISTS idx_hint_logs_submission
    ON hint_logs(submission_id);
CREATE INDEX IF NOT EXISTS idx_hint_logs_created
    ON hint_logs(created_at DESC);
"""

def init_db():
    if not DB_CONFIG:
        print("[INIT DB] Ошибка: DB_CONFIG не найден в .env")
        return

    print("[INIT DB] Подключение к PostgreSQL и создание таблиц...")
    try:
        conn = psycopg2.connect(DB_CONFIG)
        with conn, conn.cursor() as cursor:
            cursor.execute(CREATE_USERS_SQL)
            cursor.execute(CREATE_PROBLEMS_SQL)
            cursor.execute(CREATE_CONTESTS_SQL)
            cursor.execute(CREATE_SUBMISSIONS_SQL)
            cursor.execute(CREATE_HINT_LOGS_SQL)
        conn.close()
        print("[INIT DB] Таблицы успешно созданы/проверены!")
        print("[INIT DB] Создано: users, problems, contests, contest_participations, submissions, hint_logs (+индексы)")
    except Exception as e:
        print(f"[INIT DB ERROR] Не удалось инициализировать БД: {e}")

if __name__ == "__main__":
    init_db()