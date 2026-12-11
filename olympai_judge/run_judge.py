import errno
import json
import os
import shutil
import stat
import subprocess
import tempfile
import traceback
from pathlib import Path

COMPILE_FSIZE_KB = 65536
RUN_FSIZE_KB = 65536
COMPILE_TIME_LIMIT = 15
COMPILE_WALL_LIMIT = 30
MAX_JUDGE_OUTPUT_BYTES = 16 * 1024 * 1024
MAX_COMPILE_ERROR_CHARS = 2000


def make_tmp_dir(prefix="run_n_", dir="/tmp/Isolate_run/"):
    os.makedirs(dir, exist_ok=True)
    return tempfile.mkdtemp(prefix=prefix, dir=dir)


def _cleanup_box(box_id: int) -> None:
    try:
        subprocess.run(
            ["isolate", "-b", f"{box_id}", "--cg", "--cleanup"],
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
        )
    except OSError:
        pass


def _open_box_regular_file(box_dir: str, filename: str) -> tuple[int | None, bool]:
    
    path = os.path.join(box_dir, filename)
    if os.path.islink(path):
        return None, True

    flags = os.O_RDONLY | getattr(os, "O_NONBLOCK", 0) | getattr(os, "O_NOFOLLOW", 0)
    try:
        fd = os.open(path, flags)
    except FileNotFoundError:
        return None, False
    except OSError as exc:
        if exc.errno == errno.ELOOP:
            return None, True
        return None, True

    try:
        st = os.fstat(fd)
        if not stat.S_ISREG(st.st_mode):
            os.close(fd)
            return None, True

        real_base = os.path.realpath(box_dir)
        real_path = os.path.realpath(path)
        if os.path.commonpath([real_base, real_path]) != real_base:
            os.close(fd)
            return None, True
    except (OSError, ValueError):
        os.close(fd)
        return None, True

    return fd, False


def _safe_copy_box_file(
    box_dir: str,
    filename: str,
    dst_path: str,
    max_bytes: int,
    executable: bool = False,
) -> tuple[bool, bool, bool]:

    fd, unsafe = _open_box_regular_file(box_dir, filename)
    if fd is None:
        return False, False, unsafe

    total = 0
    truncated = False
    with os.fdopen(fd, "rb") as src, open(dst_path, "wb") as dst:
        while True:
            remaining = max_bytes - total
            if remaining <= 0:
                if src.read(1):
                    truncated = True
                break
            chunk = src.read(min(65536, remaining))
            if not chunk:
                break
            dst.write(chunk)
            total += len(chunk)

    if executable:
        os.chmod(dst_path, 0o755)
    return True, truncated, False


def _safe_read_box_text(
    box_dir: str,
    filename: str,
    max_bytes: int,
    truncate_notice: str = "\n...[вывод обрезан]",
) -> str:
    fd, unsafe = _open_box_regular_file(box_dir, filename)
    if fd is None:
        return "[вывод заблокирован: недопустимый файл]" if unsafe else ""

    with os.fdopen(fd, "rb") as src:
        raw = src.read(max_bytes + 1)

    if len(raw) > max_bytes:
        text = raw[:max_bytes].decode("utf-8", errors="replace")
        return text + truncate_notice
    return raw.decode("utf-8", errors="replace")


def run_single_test(
    box_id: int,
    binary_path: str,
    input_file: str,
    time_limit: float,
    memory_limit_kb: int,
    run_dir: str,
    count_prosess=3,
    max_output_bytes: int = MAX_JUDGE_OUTPUT_BYTES,
) -> tuple[dict, str]:
    _cleanup_box(box_id)
    subprocess.run(
        ["isolate", "-b", f"{box_id}", "--cg", "--init"],
        stdout=subprocess.DEVNULL,
        check=True,
    )

    box_dir = f"/var/local/lib/isolate/{box_id}/box"
    binary_name = os.path.basename(binary_path)
    input_name = os.path.basename(input_file)
    dst_output = os.path.join(run_dir, "output.txt")

    try:
        shutil.copy2(binary_path, os.path.join(box_dir, binary_name))
        shutil.copy2(input_file, os.path.join(box_dir, input_name))

        if binary_name.endswith(".py"):
            cmd_args = ["/usr/bin/python3", binary_name]
        else:
            cmd_args = [f"./{binary_name}"]

        box_output = os.path.join(box_dir, "output.txt")
        if os.path.lexists(box_output):
            os.unlink(box_output)

        run_kwargs = {}
        if os.getenv("JUDGE_DEBUG") != "1":
            run_kwargs = {"stdout": subprocess.DEVNULL, "stderr": subprocess.DEVNULL}

        subprocess.run(
            [
                "isolate", "-b", f"{box_id}",
                "-t", f"{time_limit}",
                "-w", f"{max(time_limit * 2, 2.0)}",
                "-f", f"{RUN_FSIZE_KB}",
                "-i", f"{input_name}",
                "--cg", "--cg-mem", f"{memory_limit_kb}",
                f"-p{count_prosess}",
                "-o", "output.txt",
                "-M", f"{run_dir}/meta.txt",
                "--run", "--",
            ] + cmd_args,
            **run_kwargs,
        )

        copied, truncated, unsafe = _safe_copy_box_file(
            box_dir, "output.txt", dst_output, max_bytes=max_output_bytes
        )
        if not copied:
            if unsafe:
                print(f"[SECURITY] Заблокирован недопустимый output.txt в боксе {box_id}!")
            else:
                print(f"[WARNING] output.txt не найден по пути {box_output}!")
            Path(dst_output).touch()

        meta = parse_meta_file(f"{run_dir}/meta.txt")
        if unsafe:
            meta["_output_unsafe"] = "1"
        if truncated:
            meta["_output_truncated"] = "1"
        return meta, dst_output
    finally:
        _cleanup_box(box_id)


def run_custom_test(
    box_id: int,
    binary_path: str,
    input_file: str,
    time_limit: float,
    memory_limit_kb: int,
    run_dir: str,
    max_output_bytes: int = 16384,
    count_prosess: int = 3,
) -> dict:
    _cleanup_box(box_id)
    subprocess.run(
        ["isolate", "-b", f"{box_id}", "--cg", "--init"],
        stdout=subprocess.DEVNULL,
        check=True,
    )

    box_dir = f"/var/local/lib/isolate/{box_id}/box"
    binary_name = os.path.basename(binary_path)
    input_name = os.path.basename(input_file)

    try:
        shutil.copy2(binary_path, os.path.join(box_dir, binary_name))
        shutil.copy2(input_file, os.path.join(box_dir, input_name))

        if binary_name.endswith(".py"):
            cmd_args = ["/usr/bin/python3", binary_name]
        else:
            cmd_args = [f"./{binary_name}"]

        subprocess.run(
            [
                "isolate", "-b", f"{box_id}",
                "-t", f"{time_limit}",
                "-w", f"{max(time_limit * 2, 2.0)}",
                "-f", f"{RUN_FSIZE_KB}",
                "-i", f"{input_name}",
                "--cg", "--cg-mem", f"{memory_limit_kb}",
                f"-p{count_prosess}",
                "-o", "output.txt",
                "-r", "stderr.txt",
                "-M", f"{run_dir}/meta.txt",
                "--run", "--",
            ] + cmd_args,
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
        )

        stdout_text = _safe_read_box_text(box_dir, "output.txt", max_output_bytes)
        stderr_text = _safe_read_box_text(box_dir, "stderr.txt", max_output_bytes)
        meta = parse_meta_file(f"{run_dir}/meta.txt")
        return {
            "meta": meta,
            "stdout": stdout_text,
            "stderr": stderr_text,
        }
    finally:
        _cleanup_box(box_id)


def is_box_active(box_id: int, cgroup_base: str = "/sys/fs/cgroup/isolate") -> bool:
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
        _cleanup_box(box_id)
        subprocess.run(
            ["isolate", "-b", f"{box_id}", "--cg", "--init"],
            stdout=subprocess.DEVNULL,
            check=True,
        )
        box_dir = f"/var/local/lib/isolate/{box_id}/box"

        try:
            shutil.copy(source_path, box_dir)
            source_name = Path(source_path).name

            subprocess.run(
                [
                    "isolate", "-b", f"{box_id}",
                    "--cg",
                    "-p100",
                    "--env=PATH=/usr/bin",
                    "-d", "/usr",
                    "-d", "/lib=/usr/lib",
                    "-d", "/lib64=/usr/lib",
                    "-t", str(COMPILE_TIME_LIMIT),
                    "-w", str(COMPILE_WALL_LIMIT),
                    "-f", str(COMPILE_FSIZE_KB),
                    "--cg-mem=524288",
                    "-M", os.path.join(run_dir, "compile_meta.txt"),
                    "-r", "compile_error.txt",
                    "--run", "--",
                    "/usr/bin/g++", "-std=c++20", "-O2", "-Wall", "-Wextra",
                    source_name, "-o", "test",
                ],
                stdout=subprocess.DEVNULL,
                stderr=subprocess.DEVNULL,
            )

            meta = parse_meta_file(os.path.join(run_dir, "compile_meta.txt"))
            if meta.get("exitcode") == "0":
                target_binary_path = os.path.join(run_dir, "test")
                copied, truncated, unsafe = _safe_copy_box_file(
                    box_dir,
                    "test",
                    target_binary_path,
                    max_bytes=COMPILE_FSIZE_KB * 1024,
                    executable=True,
                )
                if copied and not truncated and not unsafe:
                    return True, target_binary_path
                safe_remove(target_binary_path)

            raw_err = _safe_read_box_text(
                box_dir,
                "compile_error.txt",
                max_bytes=MAX_COMPILE_ERROR_CHARS * 4,
                truncate_notice="",
            )
            if len(raw_err) > MAX_COMPILE_ERROR_CHARS:
                error_text = raw_err[:MAX_COMPILE_ERROR_CHARS] + "\n...[вывод компилятора обрезан]"
            elif raw_err.strip():
                error_text = raw_err
            elif meta.get("status") == "TO":
                error_text = "Превышен лимит времени компиляции."
            else:
                error_text = "Compilation failed."

            return False, error_text
        finally:
            _cleanup_box(box_id)

    return False, f"Unsupported language: {language}"


def compare_output(
    actual_path: str,
    expected_path: str,
    strict: bool = False,
    token_mode: bool = True,
    max_bytes: int = MAX_JUDGE_OUTPUT_BYTES,
) -> bool:
    with open(actual_path, "rb") as f_act:
        actual_raw = f_act.read(max_bytes + 1)
    if len(actual_raw) > max_bytes:
        return False

    with open(expected_path, "rb") as f_exp:
        expected_raw = f_exp.read()

    if strict:
        return actual_raw == expected_raw

    actual_text = actual_raw.decode("utf-8", errors="replace")
    expected_text = expected_raw.decode("utf-8", errors="replace")

    if token_mode:
        return actual_text.split() == expected_text.split()

    f_act_list = [line.strip() for line in actual_text.splitlines() if line.strip()]
    f_exp_list = [line.strip() for line in expected_text.splitlines() if line.strip()]
    return f_act_list == f_exp_list


def determine_verdict(meta: dict, output_matches: bool) -> str:
    if not meta:
        return "SE"

    if meta.get("cg-oom-killed") == "1" or meta.get("oom-killed") == "1":
        return "MLE"

    status = meta.get("status")
    exitcode = meta.get("exitcode", "0")

    if status:
        if status == "TO":
            return "TLE"
        if status in ("SG", "RE", "NZ"):
            return "RE"
        if status == "XX":
            return "SE"
        return "SYSTEM ERROR"

    if exitcode != "0":
        return "RE"

    if meta.get("_output_unsafe") == "1" or meta.get("_output_truncated") == "1":
        return "WA"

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
    compile_error=None,
    token_mode: bool = True,
) -> dict:
    if success is False:
        return {"verdict": "CE", "compile_error": compile_error}
    try:
        limits_path = f"{problem_dir}/meta.json"
        with open(limits_path, mode="r", encoding="utf-8") as f:
            limits = json.load(f)

        max_time = 0.0
        max_memory = 0
        first_failed_test = None
        final_verdict = "OK"

        for i in range(count_tests):
            test_num_str = f"{i+1:02d}"
            input_path = f"{problem_dir}/tests/{test_num_str}.in"
            expected_output_path = f"{problem_dir}/tests/{test_num_str}.out"

            tmp_dir = make_tmp_dir()
            try:
                meta, stdout_path = run_single_test(
                    box_id,
                    binary_path,
                    input_path,
                    limits["time_limit_ms"] / 1000.0,
                    limits["memory_limit_mb"] * 1024,
                    tmp_dir,
                )

                if meta.get("_output_unsafe") == "1" or meta.get("_output_truncated") == "1":
                    output_matches = False
                else:
                    output_matches = compare_output(
                        stdout_path, expected_output_path, token_mode=token_mode
                    )
                verdict = determine_verdict(meta, output_matches)

                if verdict != "OK" and os.getenv("JUDGE_DEBUG") == "1":
                    debug_dir = "/tmp/olympai_debug"
                    os.makedirs(debug_dir, exist_ok=True)
                    meta_src = f"{tmp_dir}/meta.txt"
                    if os.path.exists(meta_src):
                        shutil.copy(meta_src, f"{debug_dir}/meta_test_{i+1}_{verdict}.txt")

                max_time = max(float(meta.get("time", 0)), max_time)
                max_memory = max(int(meta.get("cg-mem", 0)), max_memory)

                if verdict != "OK":
                    if first_failed_test is None:
                        first_failed_test = i + 1
                    final_verdict = verdict

                    if stop_on_first_fail:
                        safe_remove(binary_path)
                        return {
                            "verdict": final_verdict,
                            "failed_test": first_failed_test,
                            "max_time": max_time,
                            "max_memory_kb": max_memory,
                        }
            finally:
                shutil.rmtree(tmp_dir, ignore_errors=True)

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
            "error_details": str(e),
        }

def safe_remove(path: str):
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