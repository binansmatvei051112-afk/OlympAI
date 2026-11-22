from aiogram.types import (
    InlineKeyboardButton,
    InlineKeyboardMarkup,
    KeyboardButton,
    ReplyKeyboardMarkup,
)
from config import SITE_URL


def get_main_menu():
    return ReplyKeyboardMarkup(
        keyboard=[
            [KeyboardButton(text="📊 Моя статистика"), KeyboardButton(text="🎯 Задача дня")],
            [KeyboardButton(text="🌐 Открыть сайт"), KeyboardButton(text="📜 Помощь")]
        ],
        resize_keyboard=True
    )

def get_site_button(cf_id: str):
    url = f"{SITE_URL}/#/problem/{cf_id}"
    return InlineKeyboardMarkup(inline_keyboard=[
        [InlineKeyboardButton(text="🚀 Решить на сайте", url=url)]
    ])

def get_cancel_kb():

    keyboard_layout = [
        [KeyboardButton(text="❌ Отмена")]
    ]

    return ReplyKeyboardMarkup(
        keyboard=keyboard_layout,
        resize_keyboard=True,
        is_persistent=True
    )