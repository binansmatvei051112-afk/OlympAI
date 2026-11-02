# 🏆 OlympAI

### AI-наставник по олимпиадному программированию

[![Python](https://img.shields.io/badge/Python-3.13+-3776AB?style=for-the-badge&logo=python&logoColor=white)](https://python.org)
[![FastAPI](https://img.shields.io/badge/FastAPI-009688?style=for-the-badge&logo=fastapi&logoColor=white)](https://fastapi.tiangolo.com)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-16-4169E1?style=for-the-badge&logo=postgresql&logoColor=white)](https://postgresql.org)
[![Valkey](https://img.shields.io/badge/Valkey-6379-1E90FF?style=for-the-badge)](https://valkey.io)
[![Docker](https://img.shields.io/badge/Docker-Compose-2496ED?style=for-the-badge&logo=docker&logoColor=white)](https://docker.com)
[![Linux](https://img.shields.io/badge/Linux-CachyOS-FCC624?style=for-the-badge&logo=linux&logoColor=black)](https://cachyos.org)
[![GitLab](https://img.shields.io/badge/GitLab-olympai--group-FC6D26?style=for-the-badge&logo=gitlab&logoColor=white)](https://gitlab.com/olympai-group/olympai)
[![License](https://img.shields.io/badge/License-MIT-yellow?style=for-the-badge)](LICENSE)
[![Pipeline Status](https://gitlab.com/olympai-group/olympai/badges/main/pipeline.svg)](https://gitlab.com/olympai-group/olympai/-/pipelines)

> **OlympAI** — экосистема (сайт + Telegram-бот) с единым аккаунтом, где начинающие олимпиадные программисты решают задачи и получают **персонализированную помощь от ИИ-наставника**, который **не решает задачи за пользователя**, а направляет его к решению.

---

## 📖 Содержание

- [О проекте](#-о-проекте)
- [Проблема и решение](#-проблема-и-решение)
- [Ключевые возможности](#-ключевые-возможности)
- [Архитектура](#-архитектура)
- [Технологический стек](#-технологический-стек)
- [Судейское ядро (Judge Core)](#-судейское-ядро-judge-core)
- [Безопасность](#-безопасность)
- [Структура проекта](#-структура-проекта)
- [Быстрый старт](#-быстрый-старт)
- [Roadmap](#-roadmap)
- [Социальная значимость](#-социальная-значимость)
- [Автор](#-автор)
- [Лицензия](#-лицензия)

---

## 🎯 О проекте

**OlympAI** — это попытка закрыть разрыв между школьниками из регионов и качественной подготовкой к олимпиадам по спортивному программированию. Вместо дорогих репетиторов и недоступных кружков — **AI-наставник, доступный 24/7**, который:

- 🧠 объясняет, **почему** код не проходит (WA, TLE, RE, CE, MLE);
- 🎯 указывает на **конкретную строку** с ошибкой;
- 💡 предлагает **направление мысли**, но **никогда не выдаёт готовое решение**.

> *«Codeforces говорит тебе "WA на тесте 5" и уходит пить чай. OlympAI остаётся и объясняет, что ты забыл обработать крайний случай.»*

---

## 🔥 Проблема и решение

### Проблема

| Боль | Последствие |
|------|-------------|
| Нет репетиторов в регионах | Школьник учится вслепую |
| Codeforces/ACMP не объясняют ошибки | «WA на тесте 5» → тупик → бросает |
| Платные курсы от 5000 ₽/мес | Недоступны большинству семей |
| Нет персонального плана | Учит всё подряд, не знает слабых тем |

### Решение

**OlympAI** — 24/7 персональный AI-наставник, который видит твой код, анализирует вердикт и объясняет ошибку человеческим языком.

---

## ✨ Ключевые возможности

| Фича | Описание |
|------|----------|
| 📚 **База задач** | 3500 задач с Codeforces (рейтинг 800–2400), разбитых по темам — сортировки, графы, ДП, бинарный поиск, жадные алгоритмы и другие |
| 🎓 **Два режима** | «Обучение по темам» и «Случайная задача подходящей сложности» |
| ⚙️ **Изолированная компиляция** | Код пользователя запускается в песочнице `isolate` с лимитами CPU/памяти/PIDs |
| 🤖 **AI-анализ ошибок** | LLM анализирует вердикт и даёт подсказку, не раскрывая решение |
| 📊 **Личный кабинет** | Прогресс, статистика, слабые темы, рекомендации |
| 💬 **Telegram-бот** | Быстрый доступ: выбрать задачу → отправить код → получить подсказку |
| 🔗 **Единый аккаунт** | Прогресс на сайте = прогресс в боте |

---

## 🏗️ Архитектура

```mermaid
graph TD
    User[Пользователь<br/>Telegram / React-сайт] -->|HTTP / WS| FastAPI

    subgraph Docker [🐳 Docker Compose · network_mode: host]
        FastAPI[FastAPI Backend]
        Postgres[(PostgreSQL 16)]
        Redis[(Redis<br/>порт 6380)]
        FastAPI -->|INSERT submissions| Postgres
        FastAPI -->|queue.enqueue| Redis
        FastAPI -->|POST /hint| OpenRouter[OpenRouter API<br/>DeepSeek / Mistral]
    end

    subgraph Host [🖥️ Хост-система CachyOS · Linux]
        Worker1[RQ Worker 1 · BOX_ID=1]
        Worker2[RQ Worker 2 · BOX_ID=2]
        Worker3[RQ Worker 3 · BOX_ID=3]
        Worker4[RQ Worker 4 · BOX_ID=4]
        Isolate[Песочница isolate<br/>cgroups v2 · namespaces · pivot_root]
        Judge[run_judge.py<br/>Judge Core]
        Worker1 & Worker2 & Worker3 & Worker4 -->|polling| Redis
        Worker1 & Worker2 & Worker3 & Worker4 --> Isolate
        Isolate --> Judge
        Worker1 & Worker2 & Worker3 & Worker4 -->|UPDATE verdict| Postgres
    end

    Cloudflare[☁️ Cloudflare Tunnel] -.->|HTTPS| FastAPI
    User -.->|через cloudflared| Cloudflare
```

### Гибридная схема размещения

**Почему судья работает на хосте, а не в Docker?**

| Контур | Что внутри | Почему |
|--------|-----------|--------|
| 🐳 **Docker** | PostgreSQL, Redis, FastAPI | Изоляция сервисов, удобство деплоя, готовые образы |
| 🖥️ **Хост CachyOS** | RQ Workers, Isolate, Judge | Прямой доступ к `cgroups v2` — **честный замер CPU time** без накладных расходов Docker-in-Docker |

---

### 🔌 REST API

| Метод | Endpoint | Описание |
|-------|----------|----------|
| `POST` | `/submit` | Отправка кода на проверку |
| `GET` | `/submission/{id}` | Статус и вердикт посылки |
| `POST` | `/submission/{id}/hint` | AI-подсказка по ошибке (не выдаёт решение) |
| `GET` | `/problems` | Список задач с фильтрами (rating, теги, пагинация) |
| `GET` | `/problems/random` | Случайная задача |
| `GET` | `/problems/{cf_id}` | Задача с условием (EN + RU) |

Интерактивная документация: `http://localhost:8000/docs` (Swagger UI)

## 🛠️ Технологический стек

### Backend
- **Python 3.13+** + **FastAPI** — асинхронный веб-фреймворк
- **PostgreSQL 16** — реляционная БД (пользователи, задачи, посылки)
- **Valkey 7** + **RQ (Redis Queue)** — брокер задач и кэш
- **psycopg2-binary** — работа с PostgreSQL

### Судейское ядро
- **isolate** — низкоуровневая песочница (используется на Codeforces)
- **cgroups v2** — лимиты CPU / памяти / PIDs
- **Linux namespaces** — `CLONE_NEWNET`, `CLONE_NEWPID`, `CLONE_NEWNS`, `CLONE_NEWUTS`
- **pivot_root** — безопасная изоляция файловой системы

### AI
- **Сейчас:** OpenRouter API (DeepSeek-Coder / Mistral)
- **Ноябрь 2026:** Локальный LLM на **RTX 5060 Ti 16GB** через **Ollama**
- **Fine-tune:** LoRA-адаптер (Unsloth / PEFT) в Google Colab

### Инфраструктура
- **Docker + Docker Compose** — контейнеризация
- **Cloudflare Tunnels** — безопасный доступ без белого IP
- **CachyOS** (Arch-based) — хост-система

---

## ⚖️ Судейское ядро (Judge Core)

### Поддерживаемые вердикты

| Вердикт | Значение | Триггер в `meta.txt` |
|---------|----------|----------------------|
| ✅ **OK** | Accepted | `exitcode: 0` + совпадение вывода |
| ❌ **WA** | Wrong Answer | `exitcode: 0` + несовпадение вывода |
| ⏱️ **TLE** | Time Limit Exceeded | `status: TO` |
| 💾 **MLE** | Memory Limit Exceeded | `cg-oom-killed: 1` или `oom-killed: 1` |
| 💥 **RE** | Runtime Error | `status: SG` / `status: NZ` |
| 🔧 **CE** | Compilation Error | Ошибка `g++` на этапе компиляции |

### Конвейер проверки посылки

```text
[Исходник C++]
    ↓
g++ -O2 (изолированно, лимит 10 сек, 512 МБ)
    ↓
[Бинарник в песочнице]
    ↓
isolate --cg --init         → создаёт box
shutil.copy2                → копирует бинарник и тест внутрь
isolate --cg --cg-mem 256M --run -- ./binary < input.txt
    ↓
[meta.txt с метриками]
    ↓
parse_meta_file()           → словарь метрик
compare_output()            → нестрогое/строгое сравнение
determine_verdict()         → финальный вердикт
    ↓
isolate --cg --cleanup      → очистка бокса
    ↓
UPDATE submissions SET status='done', verdict='OK' WHERE id=$1
```

### Управление пулом воркеров

На текущем железе (**Intel Core i3-6100: 2 ядра / 4 потока**) запущено **4 воркера**, каждый привязан к своему `box_id` через `os.environ`:

```python
box_id = int(os.environ["BOX_ID"])  # 1, 2, 3 или 4
```

**Почему не «box_id = user_id»?** См. раздел «Архитектурные решения» — 10 000 пользователей = 10 000 простаивающих директорий + race condition на параллельных посылках.

---

## 🔒 Безопасность

### Изоляция кода пользователя

- 🚫 **Нет сети** — `CLONE_NEWNET` отрезает сетевой стек полностью
- 🚫 **Нет доступа к хосту** — `pivot_root` заменяет корень ФС
- ⏱️ **Лимит CPU time** — честный `time` из `meta.txt`, отдельный `wall-time`
- 💾 **Лимит памяти** — `memory.max` в cgroups v2, OOM-killer → MLE
- 🔢 **Лимит PIDs** — защита от fork-бомбы
- 📁 **Временные директории** — `tempfile.mkdtemp()` + гарантированная `shutil.rmtree` через `try/finally`

### AI-этика

- ❌ LLM **никогда** не выдаёт готовый код решения
- ✅ Объясняет ошибку, указывает на проблемную строку, направляет
- 🔒 **Rate limiting:** не более 20 сообщений на одну задачу
- 🧹 **Сброс истории** при смене задачи (нельзя накопить подсказки)

---

## 📁 Структура проекта

```text
olympai/
├── backend/                     # FastAPI-приложение
│   ├── main.py                  # эндпоинты /submit, /result, /hint
│   ├── db.py                    # psycopg2 + пул соединений
│   ├── models.py                # схемы Pydantic
│   └── Dockerfile
├── judge/                       # Судейское ядро (хост CachyOS)
│   ├── run_judge.py             # точка входа
│   ├── tasks.py                 # judge_submission(), compile_source()
│   ├── isolate_wrapper.py       # обёртка над isolate
│   ├── compare.py               # compare_output(), determine_verdict()
│   └── meta_parser.py           # parse_meta_file()
├── worker/                      # RQ-воркер
│   └── worker.py                # читает BOX_ID, крутит очередь
├── problems/                    # База задач
│   └── problem_001/
│       ├── statement.md
│       ├── limits.json          # {"time": 1.0, "memory": 262144}
│       └── tests/
│           ├── 01.in
│           ├── 01.out
│           └── ...
├── bot/                         # Telegram-бот (aiogram)
│   └── bot.py
├── frontend/                    # React-сайт
│   └── ...
├── docker-compose.yml
├── .env.example
└── README.md
```

---

## 🚀 Быстрый старт

### Требования

- Linux (рекомендуется Arch-based: **CachyOS**, **EndeavourOS**, **Manjaro**)
- **Python 3.13+**
- **Docker** + **Docker Compose**
- **isolate** (из AUR: `yay -S isolate`)
- **cgroups v2** (проверить: `mount | grep cgroup2`)

### 1. Установка isolate и настройка прав

```bash
# Установка
yay -S isolate

# Добавить себя в группу isolate
sudo usermod -aG isolate $USER
newgrp isolate

# Включить сервис-хранитель (для cgroups v2)
sudo systemctl enable --now isolate.service
```

### 2. Клонирование и настройка

```bash
git clone https://gitlab.com/olympai-group/olympai.git
cd olympai
cp .env.example .env
# Отредактируй .env: DB_PASSWORD, OPENROUTER_API_KEY, TELEGRAM_BOT_TOKEN
```

### 3. Запуск инфраструктуры

```bash
docker compose up -d postgres redis
```

### 4. Установка Python-зависимостей

```bash
python -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
```

### 5. Запуск воркеров (на хосте, не в Docker!)

Открой **4 терминала** и в каждом:

```bash
# Терминал 1
env PYTHONPATH=olympai_judge BOX_ID=1 rq worker --url redis://localhost:6379

# Терминал 2
env PYTHONPATH=olympai_judge BOX_ID=2 rq worker --url redis://localhost:6379

# Терминал 3
env PYTHONPATH=olympai_judge BOX_ID=3 rq worker --url redis://localhost:6379

# Терминал 4
env PYTHONPATH=olympai_judge BOX_ID=4 rq worker --url redis://localhost:6379
```

> **Про Redis/Valkey:** проект использует Valkey (современный форк Redis) на порту `6379`. Если у тебя на хосте уже работает Redis/Valkey — просто убедись, что порт совпадает с `.env`.

### 6. Запуск FastAPI

```bash
docker compose up -d backend
# или локально:
uvicorn backend.main:app --reload --port 8000
```

### 7. Проверка работоспособности

```bash
# Отправка решения
curl -X POST http://localhost:8000/submit \
  -F "problem_id=1" \
  -F "code=@solution.cpp" \
  -F "language=cpp"

# Проверка статуса
curl http://localhost:8000/result/1
```

Ожидаемый ответ:

```json
{
  "submission_id": 1,
  "status": "done",
  "verdict": "OK",
  "max_time": 0.021,
  "max_memory_kb": 3540
}
```

---

## 🗺️ Roadmap

### ✅ Сентябрь 2026 — Судейское ядро готово

- [x] Изучение `isolate`, Linux namespaces, cgroups v2
- [x] Парсер `meta.txt`, нестрогое сравнение вывода
- [x] Все 6 вердиктов работают (OK / WA / TLE / MLE / RE / CE)
- [x] Интеграция с Redis + RQ + PostgreSQL
- [x] Пул из 4 воркеров, устойчивый к гонкам
- [x] Компиляция C++ с лимитами в песочнице

### 🚧 Октябрь 2026 — MVP для пользователей

- [ ] Telegram-бот на `aiogram`
- [ ] React-фронтенд с личным кабинетом
- [ ] 50 базовых задач с Codeforces
- [ ] AI-подсказки через OpenRouter (системный промпт: «не выдавай решение»)
- [ ] Развёртывание через Cloudflare Tunnel

### 🔮 Ноябрь 2026 — Локальный LLM

- [ ] Покупка RTX 5060 Ti 16GB
- [ ] Разворачивание Ollama + Mistral 7B
- [ ] Fine-tune LoRA-адаптера на 500–1000 диалогах
- [ ] Полный переход на локальный инференс (бесплатно, приватно, offline)

### 📈 Декабрь 2026 — Январь 2027

- [ ] Расширение базы до 1000+ задач
- [ ] Система рекомендаций по слабым темам
- [ ] Адаптивный тренировочный план

### 🎓 Февраль — Май 2027

- [ ] Нагрузочное тестирование (100+ одновременных посылок)
- [ ] Патентный поиск по методике AI-подсказок
- [ ] Подготовка к **Большим вызовам**

---

## 🌍 Социальная значимость

- 🎓 **Доступ к качественному образованию** для школьников из регионов без сильных кружков
- 📉 **Снижение порога входа** в олимпиадное программирование
- 💰 **Полностью бесплатно** для пользователей
- 🧠 **Персонализация** вместо массовых курсов
- 🇷🇺 **Помощь в подготовке** к ВсОШ, Большим вызовам, ICPC

### Патентный потенциал

1. Методика анализа ошибок в олимпиадном коде с генерацией **персонализированных подсказок**
2. Алгоритм построения **адаптивного тренировочного плана** на основе истории ошибок пользователя

---

## 👤 Автор

**Mao_Miro** — 13-летний школьник, отличник, олимпиадный программист.

**Стек:** C++ · Python · JavaScript · Кибербезопасность · ML

**Опыт:** ACMP, Codeforces, самостоятельное изучение Linux internals (namespaces, cgroups, pivot_root).

**GitLab:** [@Mao_Miro](https://gitlab.com/Mao_Miro) · **Проект:** [olympai-group/olympai](https://gitlab.com/olympai-group/olympai)

> *«Я делаю OlympAI потому что сам через это прошёл — когда сидишь над задачей, получаешь "WA на тесте 5" и не понимаешь, что не так, потому что рядом никого нет. Хочу, чтобы у других такой ситуации не было.»*

### Благодарности

- 🎓 Учителю — за финансирование OpenRouter API на старте
- 👨‍💻 [Liz Rice](https://github.com/lizrice) — за доклад **«Containers from Scratch»**, который лёг в основу понимания песочниц
- 🌍 Сообществу **Arch Linux / CachyOS** — за документацию по cgroups v2

---

## 📄 Лицензия

Этот проект распространяется под лицензией **MIT**. См. [LICENSE](LICENSE).

---

## 🔒 Безопасность тестов

Тесты задач (`problems/*/tests/`) **не публикуются** в этом репозитории. 
Это защита от нечестных решений: если школьник видит входные и выходные 
данные, он может написать `if (n == 8) print("YES")` вместо реального 
алгоритма — и получить вердикт OK.

Условия задач (`statement_en.md`, `statement_ru.md`) и метаданные 
(`meta.json`) **открыты** — их можно читать и использовать. 
Закрыты только тестовые данные.

Если вы хотите развернуть OlympAI локально, тесты нужно сгенерировать 
или запросить у автора проекта.

---

## ⚙️ CI/CD

Проект использует GitLab CI/CD для автоматической проверки:

- **lint** — `ruff check .` (проверка стиля Python-кода)
- **build** — `docker compose build` (проверка сборки образов)

Секреты хранятся в **CI/CD Variables** (`Settings → CI/CD → Variables`):
`DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, `DB_PASSWORD`, `OPENROUTER_API_KEY`.

Для локального запуска см. `.env.example`.

## 🙏 Contribution

Проект открыт для идей и предложений!

- 🐛 Нашёл баг? → [Issues](https://gitlab.com/olympai-group/olympai/-/issues)
- 💡 Есть идея? → [Issues](https://gitlab.com/olympai-group/olympai/-/issues) с меткой `idea`
- 🔧 Хочешь помочь? → Fork → Merge Request

---

<div align="center">

### ⭐ Если проект тебе интересен — поставь звезду!

**Сделано с ❤️ на CachyOS**

`isolate` · `cgroups v2` · `FastAPI` · `PostgreSQL` · `Redis` · `RQ` · `Docker`

</div>