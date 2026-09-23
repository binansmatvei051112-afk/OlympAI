import tempfile
import os
import subprocess
import shutil
import json
from pathlib import Path
import traceback

def make_tmp_dir(prefix="run_n_", dir="/tmp/Isolate_run/"):
    
    os.makedirs(dir, exist_ok=True)
    
    return tempfile.mkdtemp(prefix=prefix, dir=dir)
        
def run_single_test(
    box_id: int,
    binary_path: str,
    input_file: str,
    time_limit: float,
    astronomic_time_limit: float,
    memory_limit_kb: int,
    run_dir: str,
    count_prosess=3,
) -> dict:

    subprocess.run(
        ["isolate", "-b", f"{box_id}", "--cg", "--init"],
        stdout=subprocess.DEVNULL,
        check=True,
    )

    box_dir = f"/var/local/lib/isolate/{box_id}/box"

    binary_name = os.path.basename(binary_path)
    input_name = os.path.basename(input_file)

    shutil.copy2(binary_path, os.path.join(box_dir, binary_name))
    shutil.copy2(input_file, os.path.join(box_dir, input_name))

    if binary_name.endswith(".py"):
        cmd_args = ["/usr/bin/python3", binary_name]
    else:
        cmd_args = [f"./{binary_name}"]

    subprocess.run([
        "isolate", "-b", f"{box_id}", 
        "-w", f"{astronomic_time_limit}", 
        "-t", f"{time_limit}", 
        "-i", f"{input_name}",
        "--cg", "--cg-mem", f"{memory_limit_kb}", 
        f"-p{count_prosess}", 
        "-o", "output.txt", 
        "-M", f"{run_dir}/meta.txt", 
        "--run", "--"
    ] + cmd_args)

    box_output = os.path.join(box_dir, "output.txt")
    if os.path.exists(box_output):
        shutil.copy(box_output, os.path.join(run_dir, "output.txt"))
    else:
        print(f"[WARNING] output.txt не найден по пути {box_output}!")
        with open(os.path.join(run_dir, "output.txt"), "w") as f:
            pass

    subprocess.run(["isolate", "-b", f"{box_id}", "--cg", "--cleanup"],
                    stdout=subprocess.DEVNULL,
                    check=True)

    return parse_meta_file(f"{run_dir}/meta.txt"), f"{run_dir}/output.txt"

def is_box_active(box_id: int, cgroup_base: str = "/sys/fs/cgroup/isolate") -> bool:
    """
    Проверяет, запущены ли процессы внутри cgroup конкретного бокса.
    """
    cgroup_procs_path = os.path.join(cgroup_base, f"b{box_id}", "cgroup.procs")
    
    if os.path.exists(cgroup_procs_path):
        try:
            with open(cgroup_procs_path, "r") as f:
                pids = f.read().strip().split()
                return len(pids) > 0
        except OSError:
            pass
            
    return False

def compile_source(
    box_id: int,
    source_path: str,
    language: str,
    run_dir: str,
) -> tuple[bool, str]:
    if language.lower() in ("cpp", "c++"):
        
        subprocess.run(
            ["isolate", "-b", f"{box_id}", "--cg", "--cleanup"],
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
        )
        subprocess.run(
            ["isolate", "-b", f"{box_id}", "--cg", "--init"],
            stdout=subprocess.DEVNULL,
            check=True,
        )
        shutil.copy(source_path, f"/var/local/lib/isolate/{box_id}/box")
        source_name = Path(source_path).name
        
        subprocess.run([
                    "isolate", "-b", f"{box_id}",
                    "--cg",
                    "-p100",
                    "--env=PATH=/usr/bin",
                    "-d", "/usr",
                    "-d", "/etc",
                    "-d", "/lib=/usr/lib",
                    "-d", "/lib64=/usr/lib",
                    "-t", "15",
                    "--cg-mem=524288",
                    "-M", os.path.join(run_dir, "compile_meta.txt"),
                    "-r", "compile_error.txt",
                    "--run", "--",
                    "/usr/bin/g++", "-std=c++20", "-O2", "-Wall", "-Wextra", source_name, "-o", "test"
                ], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        
        meta = parse_meta_file(os.path.join(run_dir, "compile_meta.txt"))
        compiled_binary_in_box = os.path.join(f"/var/local/lib/isolate/{box_id}/box", "test")
        err_log_in_box = os.path.join(f"/var/local/lib/isolate/{box_id}/box", "compile_error.txt")
        
        if meta.get("exitcode") == "0" and os.path.exists(compiled_binary_in_box):
            target_binary_path = os.path.join(run_dir, "test")
            shutil.copy2(compiled_binary_in_box, target_binary_path)

            subprocess.run(
                ["isolate", "-b", f"{box_id}", "--cg", "--cleanup"],
                stdout=subprocess.DEVNULL,
                check=True,
            )
            return True, target_binary_path
    
        error_text = "Compilation failed."
        if os.path.exists(err_log_in_box):
            with open(err_log_in_box, "r", encoding="utf-8") as f:
                error_text = f.read()

        subprocess.run(
            ["isolate", "-b", f"{box_id}", "--cg", "--cleanup"],
            stdout=subprocess.DEVNULL,
            check=True,
        )
        return False, error_text
        
    return False, f"Unsupported language: {language}"
    
def compare_output(actual_path: str, expected_path: str, strict: bool =   
  False) -> bool:                                                             
    with open(actual_path, 'r', encoding='utf-8') as f_act, \
         open(expected_path, 'r', encoding='utf-8') as f_exp:
        
        if strict:
            return f_act.read() == f_exp.read()
        else:
            f_act_list = [line.strip() for line in f_act if line.strip()]
            f_exp_list = [line.strip() for line in f_exp if line.strip()]

            return f_act_list == f_exp_list

def determine_verdict(meta: dict, output_matches: bool) -> str:
    if meta.get("cg-oom-killed") == "1" or meta.get("oom-killed") == "1":
        return "MLE"

    status = meta.get("status")
    exitcode = meta.get("exitcode", "0")

    if status:
        if status == "TO":
            return "TLE"
        if status in ("SG", "RE"):
            return "RE"
        if status == "XX":
            return "SE"
        return "SYSTEM ERROR"

    # Если процессов падения не было, но программа завершилась с return 1 / assert
    if exitcode != "0":
        return "RE"

    return "OK" if output_matches else "WA"
    
def parse_meta_file(path: str) -> dict:
    if not os.path.exists(path):
        return {}
    with open(path) as f:
        meta_dict = {}
        for line in f:
            
            line = line.strip()

            if ":" in line:
                key, value = line.split(":", 1)
                meta_dict[key] = value
    
    return meta_dict

def judge_submission(
    binary_path: str, 
    problem_dir: str, 
    box_id: int, 
    count_tests: int = 3, 
    stop_on_first_fail: bool = True, 
    success=None, 
    compile_error=None
) -> dict:
    if success == False:
        return {"verdict": "CE", "compile_error": compile_error}
    try:
        # 1. Читаем лимиты задачи
        limits_path = f"{problem_dir}/limits.json"
        with open(limits_path, mode="r", encoding="utf-8") as f:
            limits = json.load(f)
            
        max_time = 0.0
        max_memory = 0
        first_failed_test = None
        final_verdict = "OK"

        # 2. Итерируемся по тестам
        for i in range(count_tests):
            test_num_str = f"{i+1:02d}"
            input_path = f"{problem_dir}/tests/{test_num_str}.in"
            expected_output_path = f"{problem_dir}/tests/{test_num_str}.out"
            
            # Создаем временную папку для конкретного теста
            tmp_dir = make_tmp_dir()
            try:
                # Запускаем тест
                meta, stdout_path = run_single_test(
                    box_id, binary_path, input_path, 
                    limits["time_limit"], limits["astronomic_time_limit"], 
                    limits["memory_limit"], tmp_dir
                )
                
                output_matches = compare_output(stdout_path, expected_output_path)
                verdict = determine_verdict(meta, output_matches)
                
                max_time = max(float(meta.get("time-wall", 0)), max_time)
                max_memory = max(int(meta.get("cg-mem", 0)), max_memory)
                
                if verdict != "OK":
                    if first_failed_test is None:
                        first_failed_test = i + 1
                    final_verdict = verdict
                    
                    if stop_on_first_fail:
                        # Перед выходом удаляем бинарник, так как функция завершает работу
                        safe_remove(binary_path)
                        return {
                            "verdict": final_verdict,
                            "failed_test": first_failed_test,
                            "max_time": max_time,
                            "max_memory_kb": max_memory,
                        }
            finally:
                # Удаляем ТОЛЬКО временную папку теста после каждой итерации
                shutil.rmtree(tmp_dir, ignore_errors=True)

        # Удаляем бинарник после успешного прохождения всех тестов
        safe_remove(binary_path)
        return {
            "verdict": final_verdict,
            "failed_test": first_failed_test,
            "max_time": max_time,
            "max_memory_kb": max_memory,
        }
        
    except Exception as e:
        traceback.print_exc()
        safe_remove(binary_path)
        return {
            "verdict": "SE", 
            "failed_test": None, 
            "error_details": str(e)
        }

def safe_remove(path: str):
    """Вспомогательная функция для безопасного удаления файла или папки"""
    if not os.path.exists(path):
        return
    if os.path.isdir(path):
        shutil.rmtree(path, ignore_errors=True)
    else:
        try:
            os.remove(path)
        except OSError:
            pass

if __name__ == "__main__":
    BASE_DIR = "/home/matvei051112/Project/OlympAI/olympai-judge"
    solution_path = os.path.join(BASE_DIR, "test.cpp")
    problem_path = os.path.join(BASE_DIR, "Problem", "problem_001")

    compile_dir = make_tmp_dir(prefix="compile_")
    success, compile_result = compile_source(1, solution_path, "cpp", compile_dir)

    if success:
            result = judge_submission(
                binary_path=compile_result,
                problem_dir=problem_path,
                box_id=1,
                count_tests=3,
                stop_on_first_fail=True,
                success=success,
                compile_error=compile_result
            )

            print("\nРезультат проверки:")
            print(f"Вердикт:         {result.get('verdict')}")
            print(f"Упавший тест:    {result.get('failed_test')}")
            print(f"Макс. время:     {result.get('max_time')} сек.")
            print(f"Макс. память:    {result.get('max_memory_kb')} КБ")
    else:
            print("\nОшибка компиляции (CE):")
            print(compile_result)