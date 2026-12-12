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
    password_hash TEXT
);

ALTER TABLE users ADD COLUMN IF NOT EXISTS password_hash TEXT;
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
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_submissions_status
    ON submissions(status);
CREATE INDEX IF NOT EXISTS idx_submissions_user
    ON submissions(user_id);
CREATE INDEX IF NOT EXISTS idx_submissions_problem
    ON submissions(problem_id);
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

def init_db():
    if not DB_CONFIG:
        print("[INIT DB] Ошибка: DB_CONFIG не найден в .env")
        return

    print("[INIT DB] Подключение к PostgreSQL и создание таблиц...")
    try:
        conn = psycopg2.connect(DB_CONFIG)
        with conn, conn.cursor() as cursor:
            cursor.execute(CREATE_USERS_SQL)
            cursor.execute(CREATE_SUBMISSIONS_SQL)
            cursor.execute(CREATE_PROBLEMS_SQL)
        conn.close()
        print("[INIT DB] Таблицы успешно созданы/проверены!")
        print("[INIT DB] Создано: users, submissions, problems (+индексы)")
    except Exception as e:
        print(f"[INIT DB ERROR] Не удалось инициализировать БД: {e}")

if __name__ == "__main__":
    init_db()