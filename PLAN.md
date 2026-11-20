# План разработки OlympAI: багфиксы → MVP сайта → актуализация аудита

> **Зафиксированные ограничения:**
> - ИИ-наставник остаётся строго на **OpenRouter API** (`deepseek/deepseek-chat`), без переезда на локальные модели / Ollama.
> - Без оверинжиниринга: без лишних ORM, Redux, роутеров и микросервисов — только минимально необходимый рабочий код для стабильности и MVP.

---

## Этап 1. Исправление критических багов (бэкенд, судья `olympai_judge`, БД)

Цель этапа: устранить все баги, которые ломают запуск бэкенда, проверку решений в `isolate`, статистику, чистое разворачивание БД и CI-линтер.

### Шаг 1.1. Исправление порядка импортов и загрузки `.env` в бэкенде
- **Затрагиваемые файлы:**
  - `olympai-backend/main.py` (строки 1–52)
  - `olympai-backend/auth.py` (строки 1–20)
- **Причина бага:** В `olympai-backend/main.py` строка `from auth import get_current_user_id` (стр. 7) и импорты `olympai_judge.*` (стр. 9–10) выполняются **до** добавления `PROJECT_ROOT` в `sys.path` (стр. 14) и **до** вызова `load_dotenv()` (стр. 51). При импорте `auth.py` переменные `JWT_SECRET_KEY` и `BOT_API_SECRET` ещё не загружены → падение с `RuntimeError`.
- **Точное решение:**
  1. В `olympai-backend/auth.py` добавить `load_dotenv()` перед чтением `os.getenv(...)` и использовать `hmac.compare_digest` при сравнении `x_bot_secret` с `BOT_SECRET`.
  2. В `olympai-backend/main.py` поднять `load_dotenv()` и настройку `sys.path` (`PROJECT_ROOT`, `JUDGE_DIR`) выше импортов `auth`, `olympai_judge` и `init_db`.
- **Критерий готовности:** Локальный запуск `PYTHONPATH=. .venv/bin/python -c "import sys; sys.path.insert(0, 'olympai-backend'); import main"` проходит без `RuntimeError` и `ModuleNotFoundError`.

### Шаг 1.2. Починка статистики `/users/me/stats` и защита `/users/{telegram_id}/check`
- **Затрагиваемые файлы:**
  - `olympai-backend/main.py` (строки 503–545) — функции `_db_get_user_stats`, `get_my_stats`, `check_user`
- **Причина бага:**
  1. `get_my_stats` передаёт `current_user_id` (внутренний `users.id`) в `_db_get_user_stats(telegram_id: int)`, который ищет `WHERE telegram_id = %s` вместо `WHERE id = %s` → всегда возвращает нули.
  2. `COUNT(*)` считает все посылки с `verdict = 'OK'`, а не уникальные задачи (`COUNT(DISTINCT problem_id)`).
  3. `GET /users/{telegram_id}/check` не защищён `Depends(verify_bot_secret)` — любой может перебирать Telegram ID и узнавать никнеймы.
- **Точное решение:**
  1. Переименовать параметр `_db_get_user_stats(user_id: int)` и заменить запрос на `SELECT id, current_streak FROM users WHERE id = %s`.
  2. В подсчёте решённых задач заменить `COUNT(*)` на `COUNT(DISTINCT problem_id)`.
  3. Добавить `dependencies=[Depends(verify_bot_secret)]` на `GET /users/{telegram_id}/check` (бот в `bot/api_client.py` уже передаёт `_auth_headers(telegram_id)`).
- **Критерий готовности:**
  - `GET /users/me/stats` с заголовками бота (`X-Bot-Secret` + `X-Telegram-Id`) возвращает реальный `streak` и число уникальных решённых задач.
  - `GET /users/123/check` без `X-Bot-Secret` возвращает `401`, а с корректным секретом — `200`.

### Шаг 1.3. Исправление падения `run_single_test` и утечки временных файлов в судье
- **Затрагиваемые файлы:**
  - `olympai_judge/run_judge.py` (стр. 45 — `run_single_test`, стр. 244–248 — `judge_submission`)
  - `olympai_judge/tasks.py` (стр. 72–165 — `judge_task`)
- **Причина бага:**
  1. В `run_single_test` (стр. 45) вызывается `os.remove(os.path.join(box_dir, "output.txt"))` сразу после `isolate --init`, когда `output.txt` в чистом боксе ещё нет → `FileNotFoundError` на каждом тесте.
  2. В `judge_task` (`tasks.py`) временная папка `run_dir` (`make_tmp_dir(...)`) не удаляется в `finally` → утечка папок в `/tmp/Isolate_run/`.
  3. В `judge_submission` (стр. 244–248) при каждом не-`OK` вердикте файлы безлимитно копируются в `/tmp/olympai_debug`.
- **Точное решение:**
  1. В `run_single_test` убрать безусловный `os.remove(...)` (или заменить на проверку `if os.path.exists(box_output): os.remove(box_output)`).
  2. В `judge_task` обернуть работу с `run_dir` в `finally: shutil.rmtree(run_dir, ignore_errors=True)`.
  3. В `judge_submission` убрать безусловное копирование в `/tmp/olympai_debug` (либо оставить только при `os.getenv("JUDGE_DEBUG") == "1"`).
- **Критерий готовности:** Прогон `judge_submission` / `judge_task` на тестовой задаче выдаёт вердикты `OK`, `WA`, `CE` без `FileNotFoundError`, а после завершения в `/tmp/Isolate_run/` не остаётся мусорных директорий.

### Шаг 1.4. Добавление таблицы `users` в `init_db.py` и чистка секретов
- **Затрагиваемые файлы:**
  - `init_db.py` (стр. 11–82 — функция `init_db`)
  - `docker-compose.yml` (стр. 7–10)
  - `.env.example`
- **Причина бага:** В `init_db.py` создаются только `submissions` и `problems`, а таблица `users` (`id`, `telegram_id`, `username`, `current_streak`, `last_solved_date`, `created_at`) отсутствует. В `docker-compose.yml` пароль БД прописан в открытом виде.
- **Точное решение:**
  1. Добавить `CREATE_USERS_SQL` в `init_db.py` (`CREATE TABLE IF NOT EXISTS users (...)`) и выполнить его внутри `init_db()`.
  2. В `docker-compose.yml` заменить хардкод `POSTGRES_PASSWORD` на `${POSTGRES_PASSWORD}` (с чтением из `.env`) и дополнить `.env.example` всеми используемыми переменными (`POSTGRES_PASSWORD`, `JWT_SECRET_KEY`, `BOT_API_SECRET`, `BOT_TOKEN`, `OPENROUTER_PROXY`).
- **Критерий готовности:** Запуск `.venv/bin/python init_db.py` успешно создаёт/проверяет все 3 таблицы (`users`, `submissions`, `problems`).

### Шаг 1.5. Починка обработки ошибок регистрации в боте + исправление `ruff` для CI
- **Затрагиваемые файлы:**
  - `bot/handlers/start.py` (стр. 46–58 — функция `process_username`)
  - `olympai-backend/auth.py` (стр. 1–10)
  - `olympai-backend/main.py` (стр. 1–35)
- **Причина бага:**
  1. При ошибке регистрации FastAPI возвращает `HTTPException(400, detail=...)` → JSON `{"detail": "..."}`, а бот читает `res["status"]` и `res["message"]` → `KeyError`.
  2. `ruff check .` падает с 2 ошибками сортировки импортов (`I001`) в `auth.py` и `main.py`, что ломает джобу `lint_code` в GitLab CI.
- **Точное решение:**
  1. В `process_username` безопасно проверять `res.get("status") == "success"` и брать текст ошибки из `res.get("detail") or res.get("message") or "Ошибка регистрации"`.
  2. Прогнать `.venv/bin/ruff check --fix .` после всех правок Этапа 1.
- **Критерий готовности:** Команда `.venv/bin/ruff check .` завершается с кодом `0` (0 ошибок).

---

## Этап 2. Сборка MVP веб-сайта на React

Цель этапа: получить рабочий веб-интерфейс, где ученик может войти в свой единый аккаунт, выбрать задачу, отправить решение на реальную проверку в `isolate`, увидеть вердикт и запросить подсказку у ИИ-наставника (OpenRouter).

> **Выбор способа веб-авторизации (без оверинжиниринга и с единым аккаунтом):**
> Самый простой и надёжный вариант для связки «Telegram-бот + сайт» — **вход по одноразовому 6-значному коду из Telegram-бота** (команда `/login` в боте → код сохраняется в Valkey/Redis с TTL 5 минут → ученик вводит код на сайте → бэкенд отдаёт JWT через уже написанную `create_access_token`). Это не требует новых таблиц, хеширования паролей и сброса пароля, а аккаунт сразу единый с ботом. *(Если нужен отдельный вход без Telegram — можно заменить на `username + password` через стандартный `hashlib.scrypt`.)*

### Шаг 2.1. Бэкенд: CORS, эндпоинты веб-авторизации и базовый rate limit на подсказки
- **Затрагиваемые файлы:**
  - `olympai-backend/main.py`
  - `olympai-backend/auth.py`
  - `bot/api_client.py` и `bot/handlers/start.py`
- **Что меняется:**
  1. Подключить `CORSMiddleware` в `olympai-backend/main.py` с разрешёнными origins из переменной `CORS_ORIGINS` (по умолчанию `http://localhost:5173`, `http://127.0.0.1:5173`).
  2. Добавить 2 эндпоинта авторизации в `olympai-backend/main.py`:
     - `POST /auth/bot-code` (защищён `verify_bot_secret` + `X-Telegram-Id`): генерирует 6-значный код, кладёт `auth_code:<code> -> user_id` в Redis/Valkey на 300 сек, возвращает код боту.
     - `POST /auth/login-code` (публичный): принимает `{"code": "123456"}`, забирает и удаляет ключ из Redis/Valkey, вызывает `create_access_token(user_id)` и возвращает `{"access_token": ..., "token_type": "bearer", "username": ...}`.
  3. Добавить в бота команду `/login` (в `bot/handlers/start.py`), которая запрашивает код через `POST /auth/bot-code` и присылает его пользователю.
  4. Добавить простой rate limit на `POST /submission/{id}/hint` через Redis/Valkey (`INCR hint_limit:{user_id}:{problem_id}` с TTL 24 часа, лимит 20 подсказок на задачу — как описано в аудите).
- **Критерий готовности:**
  - Через `curl` или бота получен 6-значный код → `POST /auth/login-code` возвращает валидный JWT → с этим `Authorization: Bearer <token>` успешно отвечают `GET /users/me/stats`, `POST /submit`, `GET /submission/{id}` и `POST /submission/{id}/hint`.
  - Повторный ввод использованного кода возвращает `401`.

### Шаг 2.2. Фронтенд: API-клиент и настройка Vite-прокси
- **Затрагиваемые файлы:**
  - `olympai-frontend/vite.config.js`
  - Новый файл: `olympai-frontend/src/api.js`
- **Что меняется:**
  1. В `olympai-frontend/vite.config.js` добавить dev-прокси `/api` → `http://127.0.0.1:8000` (со срезом префикса `/api`), чтобы в разработке не упираться в CORS и куки.
  2. Создать компактный `src/api.js` на стандартном `fetch` (без `axios`) с хранением JWT в `localStorage` и функциями:
     - `loginWithCode(code)` → `POST /auth/login-code`
     - `getMyStats()` → `GET /users/me/stats`
     - `getProblems({ page, ratingMin, ratingMax, tag })` → `GET /problems`
     - `getRandomProblem()` → `GET /problems/random`
     - `getProblem(cfId)` → `GET /problems/{cf_id}`
     - `submitSolution({ problemId, language, code })` → `POST /submit`
     - `getSubmission(id)` → `GET /submission/{id}`
     - `getHint(id)` → `POST /submission/{id}/hint`
- **Критерий готовности:** Сборка `npm run build` в `olympai-frontend/` проходит без ошибок, `api.js` корректно подставляет `Authorization: Bearer <token>` и обрабатывает HTTP-ошибки (`detail`).

### Шаг 2.3. Фронтенд: минимальный набор экранов и компонентов MVP
- **Затрагиваемые файлы:**
  - `olympai-frontend/src/App.jsx`
  - `olympai-frontend/src/App.css`
  - Новые компактные компоненты в `olympai-frontend/src/components/`:
    - `AuthBar.jsx` — шапка с формой входа по коду из Telegram-бота (и отображением `username`, `streak`, `solved`, кнопки «Выйти» после входа).
    - `ProblemList.jsx` — список задач из БД с фильтрами по рейтингу/теме, пагинацией и кнопкой «Случайная задача».
    - `ProblemWorkspace.jsx` — экран решения выбранной задачи: условие (`statement_ru` / `statement_en`), лимиты времени/памяти, редактор кода (`<textarea>` + выбор `C++` / `Python 3`), кнопка отправки, polling статуса (`queued → running → done`), блок вердикта (`OK / WA / TLE / MLE / RE / CE` + лог компиляции) и кнопка **«Получить подсказку ИИ»** (вызывает `POST /submission/{id}/hint` и показывает ответ наставника + предупреждение `PromptInjectionGuard`, если оно есть).
- **Что меняется:** Заменяем заглушку `setTimeout` в `olympai-frontend/src/App.jsx` на реальную работу с API через 3 указанных компонента (переключение между списком задач и рабочим пространством задачи — через обычный `useState(selectedProblemId)`, без `react-router`).
- **Критерий готовности (E2E-проверка MVP):**
  1. `npm run dev` открывает сайт без ошибок в консоли браузера.
  2. Пользователь получает код через `/login` в боте, входит на сайт и видит свою статистику (`streak`, `solved`).
  3. Выбирает задачу (из списка или «Случайную»), отправляет реальный код на C++/Python → видит смену статуса до реального вердикта из `isolate`.
  4. На ошибочной посылке (`WA` или `CE`) нажимает «Получить подсказку ИИ» → получает ответ наставника от OpenRouter API (без готового решения).
  5. `npm run build` и `npm run lint` в `olympai-frontend/` проходят без ошибок.

---

## Этап 3. Актуализация файла аудита

Цель этапа: превратить `olympai_audit (2).md` в точный, живой документ, который отражает реальное состояние проекта на ноябрь 2026 года и позволяет любому ИИ-агенту за 1 прочтение понять архитектуру, стек и текущий статус без устаревших противоречий.

### Шаг 3.1. Обновление разделов стека, архитектуры и статуса прогресса
- **Затрагиваемые файлы:**
  - `olympai_audit (2).md`
- **Что меняется:**
  1. Убрать лишнюю внешнюю обёртку ```` ```markdown ```` в начале/конце файла, чтобы он корректно рендерился как Markdown.
  2. Обновить раздел **«Технологический стек»** и **«ИИ-часть»**: зафиксировать, что проект остаётся на **OpenRouter API (`deepseek/deepseek-chat`)**, локальный LLM/Ollama перенесён в «Будущие планы / Backlog», Redis заменён на Valkey, лимиты задач читаются из `meta.json`.
  3. Добавить актуальный раздел **«Текущее состояние системы (ноябрь 2026)»**:
     - База из 3 500 задач Codeforces (`scripts/` + `problems/`).
     - Список реальных эндпоинтов FastAPI и схема гибридной авторизации (`JWT` + `X-Bot-Secret` + вход по коду из бота).
     - Защита `PromptInjectionGuard` и rate limiting на ИИ-подсказки.
     - Реализованный Telegram-бот (`aiogram 3` + `APScheduler` для винстриков).
     - Реализованный MVP веб-сайта (`olympai-frontend`, React 19 + Vite 8).
     - Схема БД (`users`, `problems`, `submissions`) и CI/CD (`.gitlab-ci.yml` + `ruff`).
  4. Сохранить исторический дневник разработки (сентябрь 2026) как архивный блок внизу, добавив краткую сводку прогресса за октябрь–ноябрь 2026.
- **Критерий готовности:** В `olympai_audit (2).md` нет противоречий с кодом (порты, таблицы, эндпоинты, стек, статус ИИ и фронтенда совпадают с реальностью 1-в-1).
