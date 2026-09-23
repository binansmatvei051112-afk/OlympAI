#!/bin/bash

SESSION_NAME="olympai_workers"

tmux kill-session -t "$SESSION_NAME" 2>/dev/null

tmux new-session -d -s "$SESSION_NAME" -n 'Workers' 'fish -c "cd /home/matvei051112/Project/OlympAI && source .venv/bin/activate.fish && BOX_ID=1 rq worker; exec fish"'
tmux split-window -h 'fish -c "cd /home/matvei051112/Project/OlympAI && source .venv/bin/activate.fish && BOX_ID=2 rq worker; exec fish"'

tmux select-pane -t 0
tmux split-window -v 'fish -c "cd /home/matvei051112/Project/OlympAI && source .venv/bin/activate.fish && BOX_ID=3 rq worker; exec fish"'

tmux select-pane -t 2
tmux split-window -v 'fish -c "cd /home/matvei051112/Project/OlympAI && source .venv/bin/activate.fish && BOX_ID=4 rq worker; exec fish"'

tmux select-pane -t 0

tmux attach-session -t "$SESSION_NAME"
