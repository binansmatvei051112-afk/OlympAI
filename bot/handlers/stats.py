
from aiogram import F, Router, types
from aiogram.filters import Command
from api_client import get_user_stats

router = Router()

@router.message(Command("stats"))
@router.message(F.text == "📊 Моя статистика")
async def show_stats(message: types.Message):
    stats = await get_user_stats(message.from_user.id)

    if "error" in stats:
        await message.answer("❌ Не удалось загрузить статистику. Попробуй позже.")
        return

    streak = stats.get('streak', 0)
    
    # Красивые эмодзи в зависимости от длины стрика
    if streak == 0:
        fire = "🪵"
        motivation = "пора начинать! Реши задачку, чтобы зажечь огонь."
    elif streak < 3:
        fire = "🔥"
        motivation = "отличное начало! Не останавливайся."
    elif streak < 7:
        fire = "🔥🔥"
        motivation = "ты в ударе! Продолжай в том же духе."
    else:
        fire = "🔥🔥🔥"
        motivation = "невероятно! Ты настоящий олимпиадник."

    text = (
        f"📊 <b>Твой прогресс:</b>\n\n"
        f"{fire} Винстрик: <b>{stats['streak']} дней, {motivation}</b>\n"
        f"✅ Решено задач: <b>{stats['solved']}</b>\n"
        f"🎖 Ранг: <b>{stats['rank']}</b>\n\n"
        f"<i>Продолжай в том же духе!</i>"
    )
    await message.answer(text)