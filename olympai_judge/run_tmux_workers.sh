

SESSION_NAME="olympai_workers"

tmux kill-session -t "$SESSION_NAME" 2>/dev/null

tmux new-session -d -s "$SESSION_NAME" -n 'Workers' 'fish -c "cd /home/matvei051112/Project/OlympAI && source .venv/bin/activate.fish && env PYTHONPATH=. BOX_ID=1 .venv/bin/python olympai_judge/worker.py"'
tmux split-window -h 'fish -c "cd /home/matvei051112/Project/OlympAI && source .venv/bin/activate.fish && env PYTHONPATH=. BOX_ID=2 .venv/bin/python olympai_judge/worker.py"'

tmux select-pane -t 0
tmux split-window -v 'fish -c "cd /home/matvei051112/Project/OlympAI && source .venv/bin/activate.fish && env PYTHONPATH=. BOX_ID=3 .venv/bin/python olympai_judge/worker.py"'

tmux select-pane -t 2
tmux split-window -v 'fish -c "cd /home/matvei051112/Project/OlympAI && source .venv/bin/activate.fish && env PYTHONPATH=. BOX_ID=4 .venv/bin/python olympai_judge/worker.py"'

tmux select-pane -t 0

tmux attach-session -t "$SESSION_NAME"
