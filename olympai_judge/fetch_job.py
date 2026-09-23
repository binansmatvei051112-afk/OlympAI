import time

import rq
from redis import Redis
from rq.job import Job

redis_conn = Redis(host="localhost", port=6379)
id_job = 1

while True:
    try:
        job = Job.fetch(id=id_job, connection=redis_conn)
        print(f"id job - {job.id}")
        print(f"Статус job - {job.get_status()}")
        time.sleep(1)
    except rq.exceptions.NoSuchJobError as e:
        print(f"Ошибка - {e}")
        break