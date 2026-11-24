import httpx
from config import API_BASE_URL, BOT_API_SECRET


def _auth_headers(telegram_id: int | None = None) -> dict[str, str]:
    headers = {"X-Bot-Secret": BOT_API_SECRET}
    if telegram_id is not None:
        headers["X-Telegram-Id"] = str(telegram_id)
    return headers

async def register_user(telegram_id: int, username: str | None = None) -> dict:
    try:
        async with httpx.AsyncClient(timeout=5.0) as client:
            response = await client.post(
                f"{API_BASE_URL}/users/register",
                json={"telegram_id": telegram_id, "username": username},
                headers=_auth_headers(),
            )
            return response.json()
    except Exception as e:
        print(f"Ошибка регистрации: {e}")
        return {"status": "error"}

async def get_user_stats(telegram_id: int) -> dict:
    try:
        async with httpx.AsyncClient(timeout=5.0) as client:
            response = await client.get(
                f"{API_BASE_URL}/users/me/stats",
                headers=_auth_headers(telegram_id),
            )
            if response.status_code == 200:
                return response.json()
            return {"error": "Сервер вернул ошибку"}
    except Exception as e:
        print(f"Ошибка API: {e}")
        return {"error": "Не удалось связаться с сервером"}

async def check_user(telegram_id: int) -> dict:
    try:
        async with httpx.AsyncClient(timeout=5.0, follow_redirects=True) as client:
            response = await client.get(
                f"{API_BASE_URL}/users/{telegram_id}/check",
                headers=_auth_headers(telegram_id),
            )
            if response.status_code == 200:
                return response.json()
            return {"exists": False, "error": f"HTTP {response.status_code}"}
    except Exception as e:
        print(f"Ошибка проверки пользователя: {e}")
        return {"exists": False, "error": "Не удалось связаться с сервером"}

async def get_random_problem() -> dict:
    try:
        async with httpx.AsyncClient(timeout=5.0) as client:
            response = await client.get(f"{API_BASE_URL}/problems/random")
            if response.status_code == 200:
                return response.json()
            return {"error": "Задач не найдено"}
    except Exception as e:
        print(f"Ошибка API: {e}")
        return {"error": "Не удалось связаться с сервером"}

async def get_users_to_remind() -> list:
    try:
        async with httpx.AsyncClient(timeout=5.0) as client:
            response = await client.get(
                f"{API_BASE_URL}/users/remind",
                headers=_auth_headers(),
            )
            if response.status_code == 200:
                return response.json()
            return []
    except Exception as e:
        print(f"Ошибка получения списка для напоминаний: {e}")
        return []


async def request_login_code(telegram_id: int) -> dict:
    try:
        async with httpx.AsyncClient(timeout=5.0) as client:
            response = await client.post(
                f"{API_BASE_URL}/auth/bot-code",
                headers=_auth_headers(telegram_id),
            )
            data = response.json()
            if response.status_code == 200:
                return {"status": "success", **data}
            return {"status": "error", "detail": data.get("detail", "Не удалось создать код")}
    except Exception as e:
        print(f"Ошибка генерации кода входа: {e}")
        return {"status": "error", "detail": "Не удалось связаться с сервером"}


async def link_telegram_by_code(telegram_id: int, code: str) -> dict:
    try:
        async with httpx.AsyncClient(timeout=5.0) as client:
            response = await client.post(
                f"{API_BASE_URL}/auth/link-telegram",
                json={"code": code},
                headers=_auth_headers(telegram_id),
            )
            data = response.json()
            if response.status_code == 200:
                return data
            return {"status": "error", "detail": data.get("detail", "Не удалось привязать аккаунт")}
    except Exception as e:
        print(f"Ошибка привязки Telegram: {e}")
        return {"status": "error", "detail": "Не удалось связаться с сервером"}