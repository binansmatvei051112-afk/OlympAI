from aiogram import F, Router, types
from aiogram.filters import Command

router = Router()

@router.message(Command("help"))
@router.message(F.text=='📜 Помощь')
async def cmd_help(message: types.Message):
    help_text = (
        "🤖 <b>Справка по командам OlympAI</b>\n\n"
        "📊 <b>/stats</b> — Твоя статистика: сколько дней в винстрике, сколько задач решено и какие темы стоит подтянуть.\n\n"
        "🎯 <b>/task</b> — Получить задачу дня. Отличный способ размять мозги по дороге из школы.\n\n"
        "🌐 <b>/site</b> — Получить ссылку на платформу, где ты пишешь и отправляешь код.\n\n"
        "💡 <i>Совет:</i> Чтобы решить задачу, нажми на кнопку под ней, открой сайт, напиши код и отправь его на проверку. Как только получишь вердикт <b>OK</b>, твой винстрик автоматически продлится!"
    )
    await message.answer(help_text)