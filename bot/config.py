import os

from dotenv import load_dotenv

load_dotenv()
BOT_TOKEN = os.getenv("BOT_TOKEN")
API_BASE_URL = os.getenv("API_BASE_URL", "http://127.0.0.1:8000").rstrip("/")
BOT_API_SECRET = os.getenv("BOT_API_SECRET")
SITE_URL = os.getenv("SITE_URL", "https://olympai-edu.duckdns.org").rstrip("/")
APP_TIMEZONE = os.getenv("APP_TIMEZONE", "Asia/Irkutsk")

if not BOT_API_SECRET:
    raise RuntimeError("BOT_API_SECRET не задан в переменных окружения!")