import os

from dotenv import load_dotenv

load_dotenv()

BOT_TOKEN = os.getenv("TELEGRAM_BOT_TOKEN")

API_BASE_URL = os.getenv("API_BASE_URL", "http://127.0.0.1:8000")