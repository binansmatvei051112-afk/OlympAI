#!/usr/bin/env bash
set -euo pipefail

SESSION_NAME="olympai_workers"
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"
PYTHON_BIN="$PROJECT_DIR/.venv/bin/python"
DETACH=false

for arg in "$@"; do
    case "$arg" in
        -d|--detach) DETACH=true ;;
        -h|--help)
            echo "Использование: $0 [-d|--detach]"
            exit 0
            ;;
        *)
            echo "Неизвестный аргумент: $arg" >&2
            exit 1
            ;;
    esac
done

if [[ ! -x "$PYTHON_BIN" ]]; then
    echo "[ERROR] Не найден интерпретатор: $PYTHON_BIN" >&2
    exit 1
fi

if ! command -v tmux >/dev/null 2>&1; then
    echo "[ERROR] tmux не установлен." >&2
    exit 1
fi

worker_cmd() {
    local box_id="$1"
    printf 'cd %q && PYTHONPATH=%q BOX_ID=%s %q olympai_judge/worker.py' \
        "$PROJECT_DIR" "$PROJECT_DIR" "$box_id" "$PYTHON_BIN"
}

tmux kill-session -t "$SESSION_NAME" 2>/dev/null || true

tmux new-session -d -s "$SESSION_NAME" -n "Workers" "$(worker_cmd 1)"
tmux set-option -t "$SESSION_NAME" remain-on-exit on

tmux split-window -h -t "$SESSION_NAME:Workers" "$(worker_cmd 2)"
tmux split-window -v -t "$SESSION_NAME:Workers" "$(worker_cmd 3)"
tmux split-window -v -t "$SESSION_NAME:Workers" "$(worker_cmd 4)"
tmux select-layout -t "$SESSION_NAME:Workers" tiled

if [[ "$DETACH" == true ]]; then
    echo "[OK] Запущены 4 RQ-воркера в tmux-сессии '$SESSION_NAME' (подключиться: tmux attach -t $SESSION_NAME)"
    exit 0
fi

if [[ -n "${TMUX:-}" ]]; then
    exec tmux switch-client -t "$SESSION_NAME"
else
    exec tmux attach-session -t "$SESSION_NAME"
fi
