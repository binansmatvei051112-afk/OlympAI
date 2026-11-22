import os

from dotenv import load_dotenv

load_dotenv()
BOT_TOKEN = os.getenv("BOT_TOKEN")
API_BASE_URL = os.getenv("API_BASE_URL", "http://localhost:8000")
BOT_API_SECRET = os.getenv("BOT_API_SECRET")
SITE_URL = os.getenv("SITE_URL", "https://gitlab.com/olympai-group/olympai").rstrip("/")

if not BOT_API_SECRET:
    raise RuntimeError("BOT_API_SECRET не задан в переменных окружения!")