# OlympAI — Контекст проекта для ИИ-агентов

## 1. Суть проекта
**OlympAI** — платформа для школьников 12–17 лет, изучающих олимпиадное программирование (React-сайт + Telegram-бот с единым аккаунтом).
- Пользователь выбирает задачу (3 500 задач с Codeforces), отправляет код (C++20 / Python 3), система проверяет его в песочнице `isolate` и выдаёт вердикт (`OK / WA / TLE / MLE / RE / CE / SE`).
- ИИ-наставник анализирует ошибку и даёт наводящие подсказки, **не выдавая готовый код**.

## 2. Жёсткие ограничения и правила работы
- **ИИ-провайдер:** строго **OpenRouter API** (`deepseek/deepseek-chat` через `OPENROUTER_PROXY`). Переезд на Ollama / локальные модели отложен (новый ПК пока не куплен) — не предлагать и не внедрять.
- **Без оверинжиниринга:** не добавлять ORM (SQLAlchemy), Redux, react-router, тяжёлые auth-фреймворки и лишние абстракции. Используем `psycopg2`, стандартный `fetch`, `useState`, `hashlib.scrypt`, `PyJWT`.
- **Окружение Python:** `.venv` (Python 3.13.15), зависимости ставятся через `uv` и фиксируются в `requirements.txt`.
- **Линтер и CI:** перед завершением правок в Python обязательно проверять `.venv/bin/ruff check .` (должно быть 0 ошибок, иначе упадёт GitLab CI).

## 3. Структура репозитория
- `olympai-backend/main.py` — FastAPI API (задачи с поиском `search`, посылки, Custom Run `/run`, история `/users/me/submissions`, решённые `/users/me/solved`, ИИ-подсказки с `hints_used`/`hints_limit`, авторизация, CORS, rate limit).
- `olympai-backend/auth.py` — гибридная авторизация (`JWT Bearer` + `X-Bot-Secret`/`X-Telegram-Id`), хеширование паролей (`scrypt`), генерация одноразовых кодов.
- `olympai_judge/run_judge.py` — компиляция C++ и запуск решений/Custom Run в `isolate` (`cgroups v2`), парсинг `meta.txt`, вердикты.
- `olympai_judge/tasks.py` — RQ-задачи (`judge_task`, `custom_run_task`), обновление вердиктов и `current_streak` в PostgreSQL.
- `olympai_judge/worker.py` — устойчивый раннер RQ-воркеров (`socket_keepalive`, `health_check_interval=30`, автопереподключение при разрыве Valkey).
- `olympai_judge/security.py` — `PromptInjectionGuard` (фильтрация промпт-инъекций в комментариях, строковых литералах кода и логах компилятора).
- `bot/` — Telegram-бот (`aiogram 3` + `APScheduler` для напоминаний о стрике в 20:00 `Asia/Irkutsk`; команды `/start`, `/login`, `/link`, `/stats`, `/task`).
- `olympai-frontend/` — веб-интерфейс (React 19 + Vite 8, hash-роутинг `#/`, `#/problems`, `#/problem/<cf_id>`, без эмодзи, собственный SVG-логотип).
- `scripts/` — парсер Codeforces и импортёр в БД (`writer_db.py`).
- `problems/` — 3 500 задач (`problem_<cf_id>/meta.json`, `statement_ru.md`, `statement_en.md`, `tests/*.in|out`).
- `init_db.py` — инициализация таблиц PostgreSQL (`users`, `submissions`, `problems`).
- `PLAN.md` — текущий пошаговый план разработки.
- `olympai_audit (2).md` — проектный аудит и история архитектурных решений.

## 4. Гибридная инфраструктура
- **Docker Compose (`network_mode: host`):** PostgreSQL (`5432`), FastAPI (`8000`, также раздаёт прод-сборку `olympai-frontend/dist`), Telegram-бот.
- **Хост CachyOS:** Valkey/Redis (`127.0.0.1:6379`), 4 RQ-воркера (`BOX_ID=1..4` через `worker.py`), `isolate` + `isolate-cg-keeper` (`cgroups v2`).
- **Доступ извне:** минимальный РФ-VPS (`Caddy` для автоматического HTTPS + свой домен `.ru`) + обратный SSH-туннель (`autossh`) на `127.0.0.1:8000` домашнего ПК. *(От Cloudflare Tunnels отказались из-за блокировки порта `7844` и edge-серверов Cloudflare в РФ; `cloudflared` оставлен в `docker-compose.yml` под `profiles: ["tunnel"]`.)*

## 5. Схема PostgreSQL
- `users`: `id`, `telegram_id BIGINT UNIQUE` (nullable), `username VARCHAR(50) UNIQUE NOT NULL`, `current_streak INT DEFAULT 0`, `last_solved_date DATE`, `created_at TIMESTAMP`, `password_hash TEXT` (nullable).
- `submissions`: `id`, `user_id`, `problem_id`, `language`, `source_code`, `status`, `verdict`, `failed_test`, `max_time`, `max_memory_kb`, `compile_error`, `created_at`.
- `problems`: `id`, `cf_id UNIQUE`, `slug UNIQUE`, `name_en`, `name_ru`, `rating`, `tags_en[]`, `tags_ru[]`, `time_limit_ms`, `memory_limit_mb`, `source`, `statement_en_path`, `statement_ru_path`, `tests_count`, `is_public`, `created_at`, `updated_at`.

## 6. Схема авторизации (4 сценария)
1. **Бот → Бэкенд:** заголовки `X-Bot-Secret` + `X-Telegram-Id`.
2. **Бот → Сайт:** `/login` в боте → `POST /auth/bot-code` (6-значный код в Valkey на 5 мин) → `POST /auth/login-code` → JWT на 7 дней.
3. **Сайт без Telegram:** `POST /auth/register` и `POST /auth/login` (`username + password`, `scrypt`) → JWT.
4. **Сайт → Бот (привязка Telegram):** `POST /auth/link-telegram-code` (по JWT, код в Valkey на 5 мин) → в боте `/link <код>` → `POST /auth/link-telegram` → запись `telegram_id` в `users`.
