#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"
WORKERS_SCRIPT="$PROJECT_DIR/olympai_judge/run_tmux_workers.sh"
FRONTEND_DIR="$PROJECT_DIR/olympai-frontend"
SESSION_NAME="olympai_workers"

ensure_systemd_service() {
    local svc="$1"
    if ! command -v systemctl >/dev/null 2>&1; then
        return 0
    fi
    if ! systemctl is-active --quiet "$svc"; then
        echo "[INFO] Запускаю системный сервис $svc..."
        sudo systemctl start "$svc"
    fi
}

check_valkey() {
    "$PROJECT_DIR/.venv/bin/python" -c '
import socket, sys
s = socket.socket()
s.settimeout(1.0)
try:
    s.connect(("127.0.0.1", 6379))
    sys.exit(0)
except OSError:
    sys.exit(1)
finally:
    s.close()
'
}

build_frontend() {
    echo "[INFO] Сборка фронтенда (olympai-frontend/dist)..."
    (cd "$FRONTEND_DIR" && npm run build)
}

start_all() {
    local rebuild=false
    for arg in "$@"; do
        case "$arg" in
            --build) rebuild=true ;;
        esac
    done

    echo "=== Запуск OlympAI ==="
    ensure_systemd_service docker.service
    ensure_systemd_service isolate.service
    if ! check_valkey; then
        ensure_systemd_service valkey.service
    fi

    if [[ "$rebuild" == true || ! -f "$FRONTEND_DIR/dist/index.html" ]]; then
        build_frontend
    fi

    echo "[INFO] Запуск Docker Compose (PostgreSQL, FastAPI, Telegram-бот)..."
    if [[ "$rebuild" == true ]]; then
        (cd "$PROJECT_DIR" && docker compose up -d --build)
    else
        (cd "$PROJECT_DIR" && docker compose up -d)
    fi

    echo "[INFO] Запуск 4 RQ-воркеров (BOX_ID=1..4)..."
    "$WORKERS_SCRIPT" --detach

    echo ""
    echo "=== Готово ==="
    echo "Сайт / API:  http://127.0.0.1:8000"
    echo "Воркеры:     olympai workers  (или tmux attach -t $SESSION_NAME)"
    echo "Логи Docker: olympai logs"
    echo "Статус:      olympai status"
    echo "Остановка:   olympai stop"
}

stop_all() {
    echo "=== Остановка OlympAI ==="
    tmux kill-session -t "$SESSION_NAME" 2>/dev/null && echo "[OK] Воркеры остановлены." || echo "[INFO] Сессия $SESSION_NAME не была запущена."
    (cd "$PROJECT_DIR" && docker compose down)
    echo "[OK] Контейнеры остановлены."
}

show_status() {
    echo "=== Системные сервисы ==="
    for svc in docker.service valkey.service isolate.service; do
        if systemctl is-active --quiet "$svc" 2>/dev/null; then
            echo "  [OK] $svc"
        else
            echo "  [OFF] $svc"
        fi
    done

    echo ""
    echo "=== Воркеры (tmux) ==="
    if tmux has-session -t "$SESSION_NAME" 2>/dev/null; then
        local panes
        panes="$(tmux list-panes -t "$SESSION_NAME" | wc -l)"
        echo "  [OK] Сессия '$SESSION_NAME' активна (панелей: $panes)"
    else
        echo "  [OFF] Сессия '$SESSION_NAME' не запущена"
    fi

    echo ""
    echo "=== Docker Compose ==="
    (cd "$PROJECT_DIR" && docker compose ps)
}

cmd="${1:-start}"
shift || true

case "$cmd" in
    start)
        start_all "$@"
        ;;
    build|rebuild)
        start_all --build
        ;;
    dev)
        start_all "$@"
        echo "[INFO] Запуск Vite dev-сервера (Ctrl+C для выхода)..."
        (cd "$FRONTEND_DIR" && npm run dev)
        ;;
    workers|attach)
        if tmux has-session -t "$SESSION_NAME" 2>/dev/null; then
            if [[ -n "${TMUX:-}" ]]; then
                exec tmux switch-client -t "$SESSION_NAME"
            else
                exec tmux attach-session -t "$SESSION_NAME"
            fi
        else
            exec "$WORKERS_SCRIPT"
        fi
        ;;
    logs)
        (cd "$PROJECT_DIR" && docker compose logs -f --tail=50 "$@")
        ;;
    status)
        show_status
        ;;
    stop)
        stop_all
        ;;
    -h|--help|help)
        echo "Использование: olympai [start|build|dev|workers|logs|status|stop]"
        ;;
    *)
        echo "Неизвестная команда: $cmd" >&2
        echo "Использование: olympai [start|build|dev|workers|logs|status|stop]" >&2
        exit 1
        ;;
esac
