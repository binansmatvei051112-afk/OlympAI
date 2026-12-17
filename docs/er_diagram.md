# Схема базы данных OlympAI (PostgreSQL 15 + Valkey)

Актуальная схема реляционной БД ([init_db.py](../init_db.py)) и оперативного хранилища Valkey ([olympai-backend/main.py](../olympai-backend/main.py), [olympai-backend/auth.py](../olympai-backend/auth.py)).

## ER-диаграмма PostgreSQL

```mermaid
erDiagram
    users ||--o{ submissions : "отправляет (user_id)"
    problems ||--o{ submissions : "проверяется по (cf_id)"
    users ||--o{ contest_participations : "участвует (user_id)"
    contests ||--o{ contest_participations : "содержит (contest_id)"
    contest_participations ||--o{ submissions : "зачёт раунда (participation_id)"
    users ||--o{ hint_logs : "запрашивает (user_id)"
    submissions ||--o{ hint_logs : "разбирает ошибку (submission_id)"
    users ||--o{ contests : "создаёт (created_by)"

    users {
        serial id PK
        bigint telegram_id UK "nullable"
        varchar username UK "NOT NULL"
        text password_hash "scrypt, nullable"
        int current_streak "DEFAULT 0"
        date last_solved_date
        int rating "Elo, DEFAULT NULL"
        int contests_played "DEFAULT 0"
        timestamp created_at
    }

    problems {
        serial id PK
        varchar cf_id UK
        varchar slug UK "NOT NULL"
        varchar name_en "NOT NULL"
        varchar name_ru
        int rating
        text_arr tags_en "GIN"
        text_arr tags_ru "GIN"
        int time_limit_ms "DEFAULT 1000"
        int memory_limit_mb "DEFAULT 256"
        varchar source "DEFAULT codeforces"
        text statement_en_path
        text statement_ru_path
        int tests_count "DEFAULT 0"
        boolean is_public "DEFAULT TRUE"
        varchar pool "practice | contest"
        timestamp created_at
        timestamp updated_at
    }

    submissions {
        serial id PK
        int user_id FK "NOT NULL"
        varchar problem_id FK "cf_id, NOT NULL"
        varchar language "cpp | python"
        text source_code "NOT NULL"
        varchar status "queued | running | done"
        varchar verdict "PD|OK|WA|TLE|MLE|RE|CE|SE"
        int failed_test
        float max_time
        int max_memory_kb
        text compile_error
        int participation_id FK "nullable"
        timestamp created_at
    }

    contests {
        serial id PK
        varchar title "NOT NULL"
        varchar division "Div. 4|3|2|Blitz"
        varchar mode "virtual | scheduled"
        int duration_min "NOT NULL"
        timestamptz starts_at "NOT NULL"
        timestamptz ends_at "NOT NULL"
        text_arr problem_ids "cf_id[], NOT NULL"
        int created_by FK "nullable"
        timestamptz created_at
    }

    contest_participations {
        serial id PK
        int contest_id FK "NOT NULL"
        int user_id FK "NOT NULL"
        timestamptz started_at "NOT NULL"
        timestamptz ends_at "NOT NULL"
        timestamptz finished_at "nullable"
        int solved_count "DEFAULT 0"
        int penalty_min "DEFAULT 0"
        int rating_before "nullable"
        int rating_after "nullable"
        int rating_delta "nullable"
        varchar status "active | finished"
    }

    hint_logs {
        serial id PK
        int user_id FK "NOT NULL"
        int submission_id FK "NOT NULL"
        varchar problem_id "cf_id, NOT NULL"
        varchar verdict "NOT NULL"
        text hint_text "NOT NULL"
        boolean delivered "DEFAULT TRUE"
        varchar reject_reason "nullable"
        boolean prompt_injection_detected "DEFAULT FALSE"
        boolean retry_used "DEFAULT FALSE"
        timestamptz created_at "NOT NULL"
    }
```

## Описание таблиц и связей

| Таблица | Назначение | Ключевые ограничения и связи |
| :--- | :--- | :--- |
| `users` | Единый аккаунт (Сайт + Telegram), серия дней и Elo-рейтинг | `telegram_id` и `password_hash` могут быть `NULL` (поддержка всех 4 сценариев входа) |
| `problems` | Каталог 3 500 задач, сложность, теги и разделение пулов | `pool`: `'practice'` (`2 587`), `'contest'` (`500`), скрытые Special Judge (`is_public = FALSE`, `413`) |
| `submissions` | Посылки решений с вердиктом `isolate` и метриками ресурсов | `participation_id -> contest_participations(id) ON DELETE SET NULL` |
| `contests` | Виртуальные и общие ICPC-раунды | `problem_ids TEXT[]` хранит упорядоченный список `cf_id` (`A–E`), `created_by -> users(id)` |
| `contest_participations` | Участие пользователя в раунде, ICPC-штраф и дельта Elo | `UNIQUE (contest_id, user_id)` — не более одной попытки на раунд |
| `hint_logs` | Аудит и телеметрия запросов к ИИ-наставнику (для оценки эффективности и безопасности) | `user_id -> users(id) ON DELETE CASCADE`, `submission_id -> submissions(id) ON DELETE CASCADE` |

## Индексы PostgreSQL

- **`problems`:** `idx_problems_rating (rating)`, `idx_problems_source (source)`, `idx_problems_pool (pool)`, GIN-индексы `idx_problems_tags_en` и `idx_problems_tags_ru` для быстрого поиска по тегам (`= ANY(tags_ru)`).
- **`submissions`:** `idx_submissions_status`, `idx_submissions_user`, `idx_submissions_problem`, `idx_submissions_participation`.
- **`contests` и `contest_participations`:** `idx_contests_mode_starts (mode, starts_at DESC)`, `idx_contest_participations_user (user_id, started_at DESC)`, `idx_contest_participations_contest`, `idx_contest_participations_status`.
- **`hint_logs`:** `idx_hint_logs_user_problem (user_id, problem_id, created_at)`, `idx_hint_logs_submission (submission_id)`, `idx_hint_logs_created (created_at DESC)`.

## Ключи и очереди Valkey / Redis

| Ключ / очередь | TTL | Назначение |
| :--- | :--- | :--- |
| `auth_code:<code>` | 300 с (5 мин) | Одноразовый 6-значный код входа на сайт из бота (`/login`, `GETDEL`) |
| `tg_link:<code>` | 300 с (5 мин) | Одноразовый 6-значный код привязки Telegram к аккаунту сайта (`/link`, `GETDEL`) |
| `hint_limit:<user_id>:<problem_id>` | 86 400 с (24 ч) | Суточная квота подсказок ИИ (`20` валидных подсказок по задаче) |
| `submit_limit:<user_id>` | 60 с | Rate limit на отправку решений (`15/мин`) |
| `custom_run_limit:<user_id>` | 60 с | Rate limit на `Custom Run` (`20/мин`) |
| `auth_fail:<client_ip>` | 300 с | Защита от перебора пароля и кода (`10` ошибок за 5 мин) |
| `register_limit:<client_ip>` | 3 600 с | Ограничение регистраций (`5/час` с IP) |
| `jwt_blacklist:<jti>` | До `exp` JWT (≤ 7 дн.) | Отзыв JWT при выходе (`POST /auth/logout`) |
| Очереди RQ `submissions`, `custom_run` | `result_ttl` 250 / 120 с | Приоритетная обработка основных посылок и раундов поверх «Своего теста» |
