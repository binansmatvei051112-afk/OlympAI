import httpx
from config import API_BASE_URL


async def register_user(telegram_id: int, username: str | None = None) -> dict:
    try:
        async with httpx.AsyncClient() as client:
            response = await client.post(
                f"{API_BASE_URL}/users/register",
                json={"telegram_id": telegram_id, "username": username}
            )
            return response.json()
    except Exception as e:
        print(f"Ошибка регистрации: {e}")
        return {"status": "error"}

async def get_user_stats(telegram_id: int) -> dict:
    try:
        async with httpx.AsyncClient() as client:
            response = await client.get(f"{API_BASE_URL}/users/{telegram_id}/stats", timeout=5.0)
            if response.status_code == 200:
                return response.json()
            return {"error": "Сервер вернул ошибку"}
    except Exception as e:
        print(f"Ошибка API: {e}")
        return {"error": "Не удалось связаться с сервером"}

async def check_user(telegram_id: int) -> dict:
        async with httpx.AsyncClient() as client:
            response = await client.get(
                f"{API_BASE_URL}/users/{telegram_id}/check", timeout=5.0
            )
            return response.json()

async def get_random_problem() -> dict:
    try:
        async with httpx.AsyncClient() as client:

            response = await client.get(f"{API_BASE_URL}/problems/random", timeout=5.0)
            if response.status_code == 200:
                return response.json()
            return {"error": "Задач не найдено"}
    except Exception as e:
        print(f"Ошибка API: {e}")
        return {"error": "Не удалось связаться с сервером"}

async def get_users_to_remind() -> list:
    try:
        async with httpx.AsyncClient() as client:
            response = await client.get(f"{API_BASE_URL}/users/remind", timeout=5.0)
            if response.status_code == 200:
                return response.json()
            return []
    except Exception as e:
        print(f"Ошибка получения списка для напоминаний: {e}")
        return []