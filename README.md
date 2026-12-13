# OlympAI

### Платформа для олимпиадного программирования с песочницей `isolate` и ИИ-наставником без готовых решений

[![Python](https://img.shields.io/badge/Python-3.13+-3776AB?style=for-the-badge&logo=python&logoColor=white)](https://python.org)
[![FastAPI](https://img.shields.io/badge/FastAPI-0.141-009688?style=for-the-badge&logo=fastapi&logoColor=white)](https://fastapi.tiangolo.com)
[![React](https://img.shields.io/badge/React-19-20232A?style=for-the-badge&logo=react&logoColor=61DAFB)](https://react.dev)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-15-4169E1?style=for-the-badge&logo=postgresql&logoColor=white)](https://postgresql.org)
[![Valkey](https://img.shields.io/badge/Valkey-6379-1E90FF?style=for-the-badge)](https://valkey.io)
[![Docker](https://img.shields.io/badge/Docker-Compose-2496ED?style=for-the-badge&logo=docker&logoColor=white)](https://docker.com)
[![Linux](https://img.shields.io/badge/Linux-CachyOS-FCC624?style=for-the-badge&logo=linux&logoColor=black)](https://cachyos.org)
[![GitLab](https://img.shields.io/badge/GitLab-olympai--group-FC6D26?style=for-the-badge&logo=gitlab&logoColor=white)](https://gitlab.com/olympai-group/olympai)
[![GitHub](https://img.shields.io/badge/GitHub-OlympAI-181717?style=for-the-badge&logo=github&logoColor=white)](https://github.com/binansmatvei051112-afk/OlympAI)
[![License](https://img.shields.io/badge/License-MIT-yellow?style=for-the-badge)](LICENSE)
[![Pipeline Status](https://gitlab.com/olympai-group/olympai/badges/main/pipeline.svg)](https://gitlab.com/olympai-group/olympai/-/pipelines)

> **OlympAI** — российская открытая платформа и аналог Codeforces с веб-интерфейсом и Telegram-ботом (единый аккаунт) для школьников 12–17 лет, изучающих олимпиадное программирование. Пользователь решает задачи на **C++20** и **Python 3**, проверяет код в Linux-песочнице `isolate`, участвует в ICPC-раундах с Elo-рейтингом и получает наводящие подсказки от ИИ-наставника, **который никогда не выдаёт готовое решение**.

---

## Содержание

- [О проекте](#о-проекте)
- [Интерфейс](#интерфейс)
- [Ключевые возможности](#ключевые-возможности)
- [Архитектура](#архитектура)
- [Технологический стек](#технологический-стек)
- [Судейское ядро (Judge Core)](#судейское-ядро-judge-core)
- [Безопасность и защита ИИ](#безопасность-и-защита-ии)
- [REST API и авторизация](#rest-api-и-авторизация)
- [Структура репозитория](#структура-репозитория)
- [Быстрый старт](#быстрый-старт)
- [CI/CD и качество кода](#cicd-и-качество-кода)
- [Планы развития](#планы-развития)
- [Автор и лицензия](#автор-и-лицензия)

---

## О проекте

Классические тестирующие системы (Codeforces, ACMP) ограничиваются сухим вердиктом вроде «WA на тесте 5» — начинающий школьник из региона без тренера застревает и бросает. Обычные чат-боты с LLM, наоборот, сразу выдают готовый код, убивая обучение.

**OlympAI** реализует полный учебный цикл **«тренировка с ИИ → боевой ICPC-раунд без ИИ → дорешивание ошибок с ИИ»**:

- запускает решения в низкоуровневой песочнице `isolate` (`cgroups v2`, `namespaces`, `pivot_root`);
- видит полный контекст: условие задачи, язык, вердикт, номер упавшего теста, лог компилятора и код ученика;
- объясняет ошибку человеческим языком и задаёт наводящие вопросы **без готового кода** (запрет подкреплён серверным валидатором ответа LLM);
- позволяет проверить знания в честных ICPC-раундах (виртуальных и общих) с серверной блокировкой ИИ, таблицей Standings и пересчётом Elo-рейтинга.

---

## Интерфейс

### Главная страница и пример подсказки ИИ-наставника

![Главная страница OlympAI и интерактивное превью ИИ-наставника](docs/screenshots/landing.png)

### Каталог задач (2 587 чистых задач, поиск и фильтры)

![Каталог задач OlympAI](docs/screenshots/problems.png)

### Рабочее пространство задачи (C++20 / Python 3, Custom Run и ИИ-разбор)

![Рабочее пространство задачи 4A в OlympAI](docs/screenshots/workspace.png)

### Соревновательные ICPC-раунды (Div. 4 / 3 / 2 / Blitz)

![ICPC-раунды и история выступлений в OlympAI](docs/screenshots/contests.png)

### Профиль и 365-дневная активность в стиле Codeforces

![Профиль ученика, 365-дневный Contribution Heatmap и динамика Elo](docs/screenshots/progress.png)

---

## Ключевые возможности

| Возможность                           | Описание                                                                                                                                                                                                                                                                                  |
| :------------------------------------ | :---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **База из 3 500 задач (31 701 тест)** | 2 587 чистых задач в открытом каталоге (`pool='practice'`), 500 полных задач в скрытом пуле раундов (`pool='contest'`), 413 задач со Special Judge автоматически выявлены и скрыты до внедрения кастомных чекеров. Условия `RU + EN`, формулы, поиск, фильтры по сложности/темам/статусу. |
| **Рабочее пространство IDE**          | Подсветка синтаксиса `C++20` / `Python 3`, нумерация строк, загрузка файла drag-and-drop, автосохранение черновиков кода в `localStorage`, кликабельная история посылок.                                                                                                                  |
| **Custom Run («Свой тест»)**          | Быстрый запуск кода на произвольном `stdin` в песочнице `isolate` с выводом `stdout`, `stderr`, времени и памяти.                                                                                                                                                                         |
| **ИИ-наставник без спойлеров**        | Разбор `WA / TLE / MLE / RE / CE` через OpenRouter (`deepseek/deepseek-chat`, `temperature = 0.2`), входной фильтр `PromptInjectionGuard`, серверный валидатор ответа LLM против утечек кода и честная квота `20/сутки` (не списывается при сбоях API).                                   |
| **ICPC-раунды и Elo-рейтинг**         | Виртуальные (24/7) и общие раунды по расписанию в 4 дивизионах (`Div. 4`, `Div. 3`, `Div. 2`, `Blitz`) из скрытого пула `pool='contest'`. Живой таймер, ICPC-штраф (без штрафа за `CE`), Standings (`+`, `+2`, `-1`), жёсткая серверная блокировка ИИ (`403`) до финиша и дорешивание (Upsolving) с ИИ после завершения. |
| **Профиль в стиле Codeforces**        | Вкладка «Прогресс»: **365-дневный Contribution Heatmap**, цветной ранг и кривая рейтинга Elo, серия дней (`streak`), распределение вердиктов и сложности, раздельные «Уверенные темы» (`>= 60%`) и «На тренировку» (`< 60%`) с быстрым переходом в каталог.                               |
| **Единый аккаунт: Сайт + Telegram**   | 4 сценария авторизации: вход на сайт по 6-значному коду `/login` из бота, самостоятельная регистрация на сайте (`scrypt`), привязка Telegram по `/link <код>`, отзыв JWT при выходе.                                                                                                      |
| **Telegram-бот (`aiogram 3`)**        | Команды `/start`, `/login`, `/link`, `/stats`, `/task` (Задача дня) и вечерние напоминания о серии в 20:00 (`Asia/Irkutsk`) через `APScheduler`.                                                                                                                                          |

---

## Архитектура

```mermaid
graph TD
    User["Пользователь (Веб-сайт / Telegram)"] -->|HTTPS| Caddy["РФ-VPS: Caddy (TLS + Security Headers)"]
    Caddy -->|Обратный SSH-туннель| FastAPI["FastAPI Backend + статика React (Docker, :8000)"]
    User -->|Telegram API| Bot["Telegram-бот aiogram 3 (Docker)"]
    Bot -->|X-Bot-Secret + X-Telegram-Id| FastAPI

    subgraph Docker["Docker Compose (network_mode: host)"]
        FastAPI
        Bot
        Postgres[("PostgreSQL 15 (:5432)")]
        FastAPI -->|psycopg2 SQL| Postgres
    end

    FastAPI -->|POST /hint + валидатор| OpenRouter["OpenRouter API (deepseek/deepseek-chat)"]
    FastAPI -->|Очереди submissions / custom_run + лимиты + JWT blacklist| Valkey[("Valkey / Redis (Хост, :6379)")]

    subgraph Host["Хост CachyOS Linux (cgroups v2)"]
        Valkey
        Workers["4 x RQ Worker (worker.py, BOX_ID=1..4)"]
        Isolate["Песочница isolate (cgroups v2, namespaces, pivot_root)"]
        Judge["Судейское ядро (run_judge.py + tasks.py)"]
        Valkey -->|Приоритет: submissions -> custom_run| Workers
        Workers --> Judge
        Judge --> Isolate
        Workers -->|UPDATE verdict + streak| Postgres
    end
```

### Почему выбрана гибридная схема (Docker + хост CachyOS)

- **В Docker:** `PostgreSQL 15`, `FastAPI` (также раздаёт прод-сборку `olympai-frontend/dist`) и `Telegram-бот` — быстрое развёртывание и единая конфигурация.
- **На хосте Linux:** `Valkey`, `isolate` (`isolate.service`) и 4 RQ-воркера (`BOX_ID=1..4`) — прямой доступ к `cgroups v2` даёт честный замер CPU-времени (`time`) без накладных расходов Docker-in-Docker.
- **Публикация в сеть:** РФ-VPS с `Caddy` (автоматический Let's Encrypt HTTPS, лимит тела запроса и заголовки безопасности, см. [Caddyfile.example](Caddyfile.example)) + обратный SSH-туннель до `127.0.0.1:8000`.

---

## Технологический стек

- **Backend:** Python 3.13, FastAPI, `psycopg2-binary` (чистые параметризованные SQL-запросы без ORM), `PyJWT`, `hashlib.scrypt`, `httpx`, `openai` SDK.
- **База данных:** PostgreSQL 15 (таблицы `users` с Elo-рейтингом, `problems` с GIN-индексами по тегам и разделением пулов `pool = 'practice' | 'contest'`, `submissions`, `contests`, `contest_participations`).
- **Тестовая база:** 31 701 проверенный тест (1 207 задач с `>= 10` тестами, из них 864 с `>= 20`), потоково импортированных из открытого датасета [`open-r1/codeforces`](https://huggingface.co/datasets/open-r1/codeforces) (лицензия **CC-BY-4.0**) с автоматической фильтрацией задач со Special Judge.
- **Очереди и кэш:** Valkey (порт `6379`) + RQ `2.12` с разделением приоритетных очередей `submissions` и `custom_run`.
- **Судейское ядро:** `isolate` 2.7 (`cgroups v2`, `CLONE_NEWNET`, `CLONE_NEWPID`, `CLONE_NEWNS`, `pivot_root`), `g++ -std=c++20 -O2`, Python 3.
- **Frontend:** React 19, Vite 8, Precision Carbon UI на чистом CSS (`Golos Text` + `JetBrains Mono tabular-nums`), стандартный `fetch`, hash-роутинг (`#/`, `#/problems`, `#/problem/<cf_id>`, `#/contests`, `#/contest/<id>`, `#/progress`).
- **Telegram-бот:** `aiogram 3.30` + `APScheduler`.
- **ИИ-наставник:** OpenRouter API (`deepseek/deepseek-chat` через `OPENROUTER_PROXY`).

---

## Судейское ядро (Judge Core)

Поддерживаются 7 стандартных вердиктов: `OK`, `WA`, `TLE`, `MLE`, `RE`, `CE`, `SE`.

### Конвейер проверки посылки (`olympai_judge/run_judge.py`, `tasks.py`)

1. Воркер с фиксированным `BOX_ID` (`1..4`, по числу потоков CPU) берёт задачу из приоритетной очереди `submissions` (или `custom_run`).
2. Для C++20 выполняется изолированная компиляция `g++ -std=c++20 -O2 -Wall -Wextra` в `isolate` с лимитами `-t 15` (CPU), `-w 30` (wall-time), `-f 65536` (64 МБ на диск), `--cg-mem=524288` (512 МБ RAM), без проброса `/etc`.
3. На каждом тесте создаётся чистый бокс (`--init`), решение запускается с лимитами задачи из `meta.json` (`time_limit_ms`, `memory_limit_mb`, `-f 65536`, `-p3`), а очистка (`--cleanup`) гарантированно выполняется в `finally` даже при исключении.
4. Ответ копируется из бокса с ограничением `16 МБ` и проверяется через `compare_output` (по умолчанию токенное сравнение, устойчивое к лишним пробелам/переносам, плюс безопасное декодирование `errors="replace"`).
5. Итоговый вердикт, `failed_test`, `max_time` и `max_memory_kb` записываются в PostgreSQL; при `OK` обновляется ежедневный `current_streak`.

---

## Безопасность и защита ИИ

### Безопасность песочницы `isolate`

- **Сетевая и ФС-изоляция:** отключённая сеть (`CLONE_NEWNET`), `pivot_root`, отсутствие доступа к `/etc` и хостовым директориям.
- **Защита от симлинков и FIFO-блокировки:** чтение файлов из бокса (`output.txt`, `stderr.txt`, `test`, `compile_error.txt`) идёт через `_open_box_regular_file` с `os.path.islink`, флагами ядра `O_NOFOLLOW | O_NONBLOCK`, проверкой `stat.S_ISREG` и верификацией `realpath` внутри директории бокса. Атаки `symlink -> /etc/passwd` и `mkfifo output.txt` блокируются мгновенно.
- **Защита от DoS:** лимит записи на диск `-f 65536`, wall-time на компиляцию `-w 30`, лимит памяти через `cgroups v2` (детект OOM → `MLE`), лимит процессов `-p`, лимит чтения вывода `16 МБ` (и `16 КБ` для `Custom Run`).

### Двухэшелонная защита ИИ-наставника

1. **Вход (до LLM):** `PromptInjectionGuard` (`olympai_judge/security.py`) фильтрует промпт-инъекции в комментариях, строковых литералах кода и логах компилятора; системный промпт `HINT_SYSTEM_PROMPT` запрещает выдавать готовый код и блоки ` ``` ` на любых языках (C++20, Python 3 и др.).
2. **Выход (после LLM):** серверный валидатор `_validate_ai_hint` проверяет ответ модели на пустоту, длину (до `2000` символов) и утечки кода (` ``` `, `#include`, `int main`, `def ...`, `import`, `for/while`, многострочные операторы). При срабатывании выполняется 1 автоматический retry с требованием переписать ответ словами; при повторном нарушении ответ отклоняется (`503`).
3. **Честная квота:** лимит `20` подсказок в сутки на задачу проверяется до вызова OpenRouter, а списывается только после получения валидной подсказки (таймаут API или сбой не сжигают попытку).

### Защита API и периметра

- Swagger/ReDoc закрыты в продакшене, все SQL-запросы параметризованы, `cf_id` валидируется строгим regex.
- IDOR закрыт единым `404`; при недоступности Valkey возвращается `503 Service Unavailable` вместо `500`.
- Rate limiting в Valkey на посылки (`15/мин`), Custom Run (`20/мин`), подсказки (`20/сутки`), ошибки входа (`10/5 мин` по IP) и регистрации (`5/час` по IP).
- JWT с уникальным `jti` и отзывом при выходе (`POST /auth/logout` → `jwt_blacklist:<jti>` в Valkey до окончания `exp`).
- Конфигурация периметра на VPS: [Caddyfile.example](Caddyfile.example) (`request_body` до `512KB`, `HSTS`, `CSP`, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`).

---

## REST API и авторизация

| Группа                       | Эндпоинты                                                                                                                                                                   |
| :--------------------------- | :-------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Задачи**                   | `GET /problems` (поиск, рейтинг, тег, статус, пагинация), `GET /problems/random`, `GET /problems/{cf_id}`                                                                   |
| **Проверка и ИИ**            | `POST /submit`, `GET /submission/{id}`, `POST /submission/{id}/hint`, `POST /run`, `GET /run/{run_id}`                                                                      |
| **ICPC-раунды и Elo**        | `GET /contests`, `POST /contests/virtual`, `POST /contests/scheduled`, `POST /contests/{id}/join`, `GET /contests/{id}`, `GET /contests/{id}/standings`, `POST /contests/{id}/finish` |
| **Авторизация (4 сценария)** | `POST /auth/register`, `POST /auth/login`, `POST /auth/logout`, `POST /auth/bot-code`, `POST /auth/login-code`, `POST /auth/link-telegram-code`, `POST /auth/link-telegram` |
| **Профиль и аналитика**      | `GET /users/me`, `GET /users/me/stats`, `GET /users/me/solved`, `GET /users/me/submissions`, `GET /users/me/analytics`                                                      |
| **Сервисные (бот)**          | `GET /users/{telegram_id}/check`, `POST /users/register`, `GET /users/remind`                                                                                               |

---

## Структура репозитория

```text
OlympAI/
├── olympai-backend/
│   ├── main.py                  # FastAPI API, валидатор ИИ, очереди RQ, раздача фронта
│   ├── contests.py              # Движок ICPC-раундов, Standings, авто-финализация и Elo
│   └── auth.py                  # JWT (с jti и blacklist), scrypt, гибридная авторизация
├── olympai_judge/
│   ├── run_judge.py             # Компиляция C++ и запуск в isolate, защита от symlink/FIFO
│   ├── tasks.py                 # RQ-задачи judge_task и custom_run_task, обновление стриков
│   ├── worker.py                # Устойчивый RQ-воркер (очереди submissions -> custom_run)
│   ├── security.py              # PromptInjectionGuard
│   └── run_tmux_workers.sh      # Запуск 4 воркеров (BOX_ID=1..4) в tmux
├── bot/
│   ├── main.py                  # aiogram 3 + APScheduler (напоминания в 20:00)
│   ├── api_client.py            # HTTP-клиент к FastAPI
│   └── handlers/                # /start, /login, /link, /stats, /task, /help
├── olympai-frontend/
│   └── src/                     # React 19 + Vite 8 (Landing, ProblemList, ProblemWorkspace, ContestsList, ContestRoom, ProgressDashboard)
├── scripts/
│   ├── start_olympai.sh         # Единый лаунчер всего стека (start/build/dev/workers/status/stop)
│   ├── import_openr1_tests.py   # Потоковый импорт тестов из open-r1/codeforces (CC-BY-4.0)
│   ├── assign_pools.py          # Разметка пулов practice/contest и скрытие Special Judge
│   ├── requirements-import.txt  # Отдельные зависимости импорта (не раздувают Docker)
│   ├── run_parser.py            # Парсер задач Codeforces
│   └── writer_db.py             # Импорт задач, тестов и пулов в PostgreSQL
├── problems/                    # 3 500 задач (meta.json, statement_ru/en.md; 31 701 тест — не публикуются)
├── init_db.py                   # Инициализация схемы PostgreSQL
├── docker-compose.yml           # PostgreSQL, FastAPI backend, Telegram-бот
├── Caddyfile.example            # Пример конфига Caddy для VPS с security headers
├── .env.example                 # Шаблон переменных окружения
└── .gitlab-ci.yml               # GitLab CI: ruff lint + docker compose build
```

---

## Быстрый старт

### Требования

- Linux с `cgroups v2` (проверено на Arch / **CachyOS**)
- Python `3.13+` и `uv` (или `venv` + `pip`)
- Docker + Docker Compose
- Node.js `20+` (для сборки фронтенда)
- `isolate` (`yay -S isolate`, пользователь добавлен в группу `isolate`, включён `isolate.service`)
- Valkey / Redis на хосте (`127.0.0.1:6379`) и `tmux`

### 1. Настройка окружения

```bash
git clone https://gitlab.com/olympai-group/olympai.git
cd olympai
cp .env.example .env
# Заполни .env: POSTGRES_PASSWORD, DB_CONFIG, JWT_SECRET_KEY, BOT_API_SECRET,
# BOT_TOKEN, OPENROUTER_API_KEY, OPENROUTER_PROXY, SITE_URL, PROBLEMS_DIR_HOST
```

### 2. Установка зависимостей и сборка фронтенда

```bash
uv venv .venv
uv pip install --python .venv/bin/python -r requirements.txt

cd olympai-frontend && npm install && npm run build && cd ..
```

### 3. Запуск всего проекта одной командой

```bash
./scripts/start_olympai.sh
```

Скрипт сам проверяет системные сервисы (`docker`, `valkey`, `isolate`), поднимает контейнеры (`db`, `backend`, `bot`) и запускает 4 RQ-воркера в `tmux`-сессии `olympai_workers`.

Для `fish` удобно повесить постоянный алиас:

```fish
alias -s olympai '/home/matvei051112/Project/OlympAI/scripts/start_olympai.sh'
```

Доступные команды:

- `olympai` — запустить весь стек (`http://127.0.0.1:8000`)
- `olympai workers` — открыть 4 воркера в `tmux`
- `olympai dev` — поднять стек + Vite dev-сервер (`http://localhost:5173`)
- `olympai build` — пересобрать фронт, Docker-образы и перезапустить воркеров
- `olympai status` / `olympai logs` / `olympai stop` — статус, логи и остановка

---

## CI/CD и качество кода

- **GitLab CI (`.gitlab-ci.yml`):** автоматический линтинг Python (`ruff==0.16.9`) и проверочная сборка Docker-образов (`docker compose build`).
- **Локальная проверка перед коммитом:**
  ```bash
  .venv/bin/ruff check .
  cd olympai-frontend && npm run lint && npm run build
  ```
- **Приватность тестов и лицензия данных:** тестовые данные задач (`problems/*/tests/`) не публикуются в открытом репозитории, чтобы исключить хардкод ответов. Расширенные тесты импортированы из датасета [`open-r1/codeforces`](https://huggingface.co/datasets/open-r1/codeforces) под лицензией **CC-BY-4.0**.

---

## Планы развития

- Пилотная апробация на школьниках (15–20 учеников) с замером педагогических метрик (`WA/TLE → OK` после подсказки, время исправления, динамика по темам) и сравнительный бенчмарк качества подсказок.
- Постоянный домен `.ru` с HTTPS (`Caddyfile.example`) и статической SEO/GEO-прегенерацией публичных страниц.
- **Backlog:** запуск изолированных кастомных чекеров (`checker.py`) в `isolate` для 413 задач со Special Judge.

---

## Автор и лицензия

**Куприянов Матвей (`@Ma01593`)** — ученик 8 класса Лицея №1 г. Усолье-Сибирское, олимпиадный программист.
GitLab: [olympai-group/olympai](https://gitlab.com/olympai-group/olympai) · GitHub: [binansmatvei051112-afk/OlympAI](https://github.com/binansmatvei051112-afk/OlympAI)

Проект распространяется под лицензией **MIT** (см. [LICENSE](LICENSE)).
