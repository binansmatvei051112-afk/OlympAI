from redis import Redis
from rq import Queue
from rq.job import Job
from tasks import *
import time

redis_conn = Redis(host="localhost", port=6379)
q = Queue(connection=redis_conn)

if __name__ == "__main__":
    
    job1 = q.enqueue(judge_task, submission_id=1, source_code="""#include <iostream>
    int main() { int n, m; std::cin >> n >> m; std::cout << n+m; return 0; }""", problem_id=1, result_ttl="5s")
    print(job1.id)
    job2 = q.enqueue(judge_task, submission_id=1, source_code="""#include <bits/stdc++.h>
using namespace std;

int main() {
    int n, m;
    cin >> n >> m;
    cout << n-m;
    return 0;
}""", problem_id=1, result_ttl="5s")
    print(job2.id)

    last_status1 = None
    last_status2 = None
    
    while True:
        job1.refresh()
        current_status1 = job1.get_status()
        job2.refresh()
        current_status2 = job2.get_status()
        
        if current_status1 != last_status1:
            print(f"Статус изменился: {current_status1}")
            last_status1 = current_status1
        if current_status2 != last_status2:
            print(f"Статус изменился: {current_status2}")
        last_status2 = current_status2
            
        if current_status1 in ["finished", "failed"] and current_status2 in ["finished", "failed"]:
            print(f"Финальный результат из Redis: job1 - {job1.result} | job2 - {job2.result}")
            break

        time.sleep(0.2)