import time

import requests

BASE_URL = "http://127.0.0.1:8000"

def run_tests():
    print("=== ТЕСТИРОВАНИЕ ВАЛИДАЦИИ И БЕЗОПАСНОСТИ API ===\n")

    # 1. Успешная отправка корректной посылки
    print("[1] Проверка валидной посылки (C++)...")
    res = requests.post(f"{BASE_URL}/submit", json={
        "user_id": 1,
        "problem_id": 1,
        "language": "cpp",
        "code": "#include <iostream>\nint main() {int a, b;if (std::cin >> a >> b) {\nstd::cout << a + b << std::endl;}\nreturn 0;}"
    })
    print(f"Статус: {res.status_code} | Ответ: {res.json()}")
    
    print("🚨 ТЕКСТ ОШИБКИ ИЗ БЭКЕНДА:", res.json())
    
    assert res.status_code == 200, "Ошибка при отправке валидной посылки"
    sub_id = res.json().get("submission_id")
    
    time.sleep(2)

    # 2. Проверка получения статуса посылки
    print(f"\n[2] Проверка GET /submission/{sub_id}...")
    res = requests.get(f"{BASE_URL}/submission/{int(sub_id)}")
    print(f"Статус: {res.status_code} | Данные: {res.json()}")
    assert res.status_code == 200, "Ошибка при получении статуса посылки"

    # 3. Отправка с недопустимым языком (должна быть ошибка 422)
    print("\n[3] Проверка невалидного языка ('brainfuck')...")
    res = requests.post(f"{BASE_URL}/submit", json={
        "user_id": 1,
        "problem_id": 1,
        "language": "brainfuck",
        "code": "+++++ [ > +++++++ < - ] ."
    })
    print(f"Статус: {res.status_code} (Ожидается 422) | Ответ: {res.json().get('detail')}")
    assert res.status_code == 422, "API не отклонил невалидный язык!"

    # 4. Отправка пустого кода (должна быть ошибка 422)
    print("\n[4] Проверка пустого исходного кода...")
    res = requests.post(f"{BASE_URL}/submit", json={
        "user_id": 1,
        "problem_id": 1,
        "language": "python",
        "code": "   "
    })
    print(f"Статус: {res.status_code} (Ожидается 422) | Ответ: {res.json().get('detail')}")
    assert res.status_code == 422, "API не отклонил пустой код!"

    # 5. Отправка кода больше 256 КБ (должна быть ошибка 422)
    print("\n[5] Проверка кода превышающего лимит 256 КБ...")
    large_code = "// " + "A" * (256 * 1024 + 100)
    res = requests.post(f"{BASE_URL}/submit", json={
        "user_id": 1,
        "problem_id": 1,
        "language": "cpp",
        "code": large_code
    })
    print(f"Статус: {res.status_code} (Ожидается 422) | Ответ: {res.json()['detail'][0]['msg']})")
    assert res.status_code == 422, "API не отклонил слишком большой файл!"

    # 6. Отправка задачи с несуществующим ID (должна быть ошибка 404)
    print("\n[6] Проверка несуществующей задачи (#999)...")
    res = requests.post(f"{BASE_URL}/submit", json={
        "user_id": 1,
        "problem_id": 999,
        "language": "cpp",
        "code": "#include <iostream>\nint main() { return 0; }"
    })
    print(f"Статус: {res.status_code} (Ожидается 404) | Ответ: {res.json().get('detail')}")
    assert res.status_code == 404, "API не вернул 404 для несуществующей задачи!"

    print("\n=== ВСЕ ТЕСТЫ УСПЕШНО ПРОЙДЕНЫ ===")

if __name__ == "__main__":
    run_tests()