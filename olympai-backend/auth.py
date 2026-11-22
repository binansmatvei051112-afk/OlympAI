import hashlib
import hmac
import os
import secrets
from datetime import UTC, datetime, timedelta
from typing import Annotated

import jwt
import psycopg2
from dotenv import load_dotenv
from fastapi import Depends, Header, HTTPException, status
from fastapi.concurrency import run_in_threadpool
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

load_dotenv()

JWT_SECRET = os.getenv("JWT_SECRET_KEY")
BOT_SECRET = os.getenv("BOT_API_SECRET")
ALGORITHM = "HS256"
DB_CONFIG = os.getenv("DB_CONFIG")


if not JWT_SECRET or not BOT_SECRET:
    raise RuntimeError("Не заданы JWT_SECRET_KEY или BOT_API_SECRET в .env")

bearer_scheme = HTTPBearer(auto_error=False)

def get_db_connection():
    return psycopg2.connect(DB_CONFIG)

def create_access_token(user_id: int) -> str:
    payload = {
        "sub": str(user_id),
        "exp": datetime.now(tz=UTC) + timedelta(days=7),
    }
    return jwt.encode(payload, JWT_SECRET, algorithm=ALGORITHM)


def generate_one_time_code() -> str:
    return f"{secrets.randbelow(1_000_000):06d}"


def hash_password(password: str) -> str:
    salt = secrets.token_bytes(16)
    dk = hashlib.scrypt(password.encode("utf-8"), salt=salt, n=16384, r=8, p=1)
    return f"scrypt${salt.hex()}${dk.hex()}"


def verify_password(password: str, stored_hash: str | None) -> bool:
    if not stored_hash:
        return False
    parts = stored_hash.split("$")
    if len(parts) != 3 or parts[0] != "scrypt":
        return False
    try:
        salt = bytes.fromhex(parts[1])
        expected = bytes.fromhex(parts[2])
    except ValueError:
        return False
    dk = hashlib.scrypt(password.encode("utf-8"), salt=salt, n=16384, r=8, p=1)
    return hmac.compare_digest(dk, expected)

def _get_user_id_by_tg(telegram_id: int, db_conn_factory) -> int | None:
    with db_conn_factory() as conn, conn.cursor() as cursor:
        cursor.execute("SELECT id FROM users WHERE telegram_id = %s", (telegram_id,))
        row = cursor.fetchone()
        return row[0] if row else None

async def get_current_user_id(
    creds: Annotated[HTTPAuthorizationCredentials | None, Depends(bearer_scheme)] = None,
    x_bot_secret: Annotated[str | None, Header()] = None,
    x_telegram_id: Annotated[int | None, Header()] = None,
) -> int:

    if x_bot_secret is not None:
        if not hmac.compare_digest(x_bot_secret, BOT_SECRET) or x_telegram_id is None:
            raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Неверный ключ бота")
        
        user_id = await run_in_threadpool(_get_user_id_by_tg, x_telegram_id, get_db_connection)
        if not user_id:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Пользователь не зарегистрирован")
        return user_id

    if creds is not None:
        try:
            payload = jwt.decode(creds.credentials, JWT_SECRET, algorithms=[ALGORITHM])
            return int(payload["sub"])
        except jwt.ExpiredSignatureError:
            raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Срок действия токена истёк")
        except (jwt.PyJWTError, KeyError, ValueError):
            raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Невалидный токен")

    raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Требуется авторизация")


async def get_optional_user_id(
    creds: Annotated[HTTPAuthorizationCredentials | None, Depends(bearer_scheme)] = None,
    x_bot_secret: Annotated[str | None, Header()] = None,
    x_telegram_id: Annotated[int | None, Header()] = None,
) -> int | None:
    if creds is None and x_bot_secret is None:
        return None
    try:
        return await get_current_user_id(creds, x_bot_secret, x_telegram_id)
    except HTTPException:
        return None
