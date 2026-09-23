import os
import psycopg2
from dotenv import load_dotenv

PROJECT_ROOT = os.path.abspath(os.path.dirname(__file__))
load_dotenv(os.path.join(PROJECT_ROOT, ".env"))

DB_CONFIG = os.getenv("DB_CONFIG")

CREATE_TABLES_SQL = """
CREATE TABLE IF NOT EXISTS submissions (
    id SERIAL PRIMARY KEY,
    user_id INT NOT NULL,
    problem_id INT NOT NULL,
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
"""

def init_db():
    if not DB_CONFIG:
        print("[INIT DB] Ошибка: DB_CONFIG не найден в .env")
        return

    print("[INIT DB] Подключение к PostgreSQL и создание таблиц...")
    try:
        conn = psycopg2.connect(DB_CONFIG)
        with conn:
            with conn.cursor() as cursor:
                cursor.execute(CREATE_TABLES_SQL)
        conn.close()
        print("[INIT DB] Таблицы успешно созданы/проверены!")
    except Exception as e:
        print(f"[INIT DB ERROR] Не удалось инициализировать БД: {e}")

if __name__ == "__main__":
    init_db()