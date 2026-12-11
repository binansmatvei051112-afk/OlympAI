import os
import sys
import time
import traceback

CURRENT_DIR = os.path.dirname(os.path.abspath(__file__))
if CURRENT_DIR not in sys.path:
    sys.path.insert(0, CURRENT_DIR)

from dotenv import load_dotenv
from redis import Redis
from redis.exceptions import ConnectionError as RedisConnectionError
from redis.exceptions import TimeoutError as RedisTimeoutError
from rq import Worker

load_dotenv()

REDIS_HOST = os.getenv("REDIS_HOST", "127.0.0.1")
REDIS_PORT = int(os.getenv("REDIS_PORT", "6379"))


WORKER_QUEUES = ["submissions", "custom_run", "default"]


def run_worker():
    if "BOX_ID" not in os.environ:
        raise RuntimeError("Не задана переменная BOX_ID (например: BOX_ID=1 python olympai_judge/worker.py)")

    box_id = os.environ["BOX_ID"]
    queues_label = ", ".join(WORKER_QUEUES)
    print(
        f"[Worker BOX_ID={box_id}] Старт (очереди: {queues_label}; Redis/Valkey {REDIS_HOST}:{REDIS_PORT})",
        flush=True,
    )

    while True:
        try:
            conn = Redis(
                host=REDIS_HOST,
                port=REDIS_PORT,
                socket_keepalive=True,
                health_check_interval=30,
                retry_on_timeout=True,
            )
            worker = Worker(WORKER_QUEUES, connection=conn)
            worker.work(with_scheduler=False)
            print(f"[Worker BOX_ID={box_id}] Воркер завершился, перезапуск через 2 с...", flush=True)
        except KeyboardInterrupt:
            print(f"\n[Worker BOX_ID={box_id}] Остановлен пользователем.", flush=True)
            break
        except (RedisConnectionError, RedisTimeoutError) as e:
            print(f"[Worker BOX_ID={box_id}] Потеряна связь с Redis/Valkey ({e}), переподключение через 2 с...", flush=True)
        except Exception:
            traceback.print_exc()
            print(f"[Worker BOX_ID={box_id}] Неожиданная ошибка, перезапуск через 3 с...", flush=True)
            time.sleep(1)

        time.sleep(2)


if __name__ == "__main__":
    run_worker()
