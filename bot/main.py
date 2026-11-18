import asyncio
import logging
from aiogram import Bot, Dispatcher
from aiogram.client.default import DefaultBotProperties
from aiogram.enums import ParseMode
from aiogram.types import InlineKeyboardMarkup, InlineKeyboardButton
from apscheduler.schedulers.asyncio import AsyncIOScheduler
from config import BOT_TOKEN
from handlers import start, stats, tasks, help
from keyboards import InlineKeyboardButton, InlineKeyboardMarkup
from api_client import get_users_to_remind

logging.basicConfig(level=logging.INFO)

async def send_reminders(bot: Bot):
    logging.info("|Проверка винстрика|")
    users = await get_users_to_remind()
    
    for user in users:
        tg_id = user["telegram_id"]
        streak = user["streak"]
        
        text = (
            f"🔥 <b>Твой винстрик под угрозой! ({streak} {get_day_word(streak)})</b>\n\n"
            f"Ты еще не решил сегодня ни одной задачи, а день уже подходит к концу. "
            f"Не позволяй серии прерваться из-за секундной лени! 👊\n\n"
            f"Переходи на сайт прямо сейчас и забирай свой сегодняшний балл. 👇"
        )
        
        try:
            await bot.send_message(tg_id, text, parse_mode="HTML", reply_markup=InlineKeyboardMarkup(
                    inline_keyboard=[
                        [InlineKeyboardButton(text="🌐 Открыть сайт", url="https://gitlab.com/olympai-group/olympai")]
                    ]
                ))
        except Exception as e:
            logging.warning(f"Не смог отправить напоминание {tg_id}: {e}")

def get_day_word(days: int) -> str:
    if 11 <= days % 100 <= 14:
        return "дней"
    last_digit = days % 10
    if last_digit == 1:
        return "день"
    if 2 <= last_digit <= 4:
        return "дня"
    return "дней"

async def main():
    bot = Bot(token=BOT_TOKEN, default=DefaultBotProperties(parse_mode=ParseMode.HTML))
    dp = Dispatcher()
    
    dp.include_router(start.router)
    dp.include_router(stats.router)
    dp.include_router(tasks.router)
    dp.include_router(help.router)
    
    scheduler = AsyncIOScheduler(timezone="Asia/Irkutsk")
    
    scheduler.add_job(send_reminders, 'cron', hour=20, minute=0, args=(bot,))
    
    # scheduler.add_job(send_reminders, 'interval', seconds=15, args=(bot,))
    
    scheduler.start()
    logging.info("🚀 Бот запущен! Планировщик работает.")
    
    await dp.start_polling(bot)

if __name__ == "__main__":
    try:
        asyncio.run(main())
    except KeyboardInterrupt:
        print("Бот остановлен")
