from aiogram import F, Router, types
from aiogram.filters import Command, CommandStart
from aiogram.fsm.context import FSMContext
from aiogram.types import InlineKeyboardButton, InlineKeyboardMarkup
from api_client import check_user, register_user
from keyboards import get_cancel_kb, get_main_menu
from states import Registration

router = Router()

@router.message(CommandStart())
async def cmd_start(message: types.Message, state: FSMContext):
    await state.clear()

    is_registered = await check_user(message.from_user.id)

    if is_registered.get('exists', False):

        await message.answer(
            f"👋 <b>С возвращением, {is_registered.get('username', message.from_user.full_name)}!</b>\n"
            f"Твой прогресс сохранен. Выбирай действие на клавиатуре 👇",
            reply_markup=get_main_menu(),
            parse_mode="HTML"
        )
    else:
        await state.set_state(Registration.waiting_for_username)

        await message.answer(
                "👋 Привет! Я — <b>OlympAI</b>, твой AI-наставник.\n\n"
                "Для начала давай придумаем тебе <b>никнейм</b> для нашего сайта и системы рейтинга.\n"
                "Он должен состоять только из английских букв, цифр или нижнего подчеркивания. \n\n"
                "✍️ <b>Напиши свой никнейм в чат:</b>",
                parse_mode="HTML",
                reply_markup=get_cancel_kb()
            )

@router.message(Registration.waiting_for_username)
async def process_username(message: types.Message, state: FSMContext):

    username = message.text.strip()

    if not (3 <= len(username) <= 20):
        await message.answer("❌ Никнейм должен быть от 3 до 20 символов и содержать только буквы и цифры. Попробуй еще раз:")
        return

    res = await register_user(message.from_user.id, username)

    if res["status"] == "success":
        await state.clear()
        await message.answer(
            f"✅ Отлично! Твой никнейм <b>{username}</b> успешно зарегистрирован.\n\n"
            f"Теперь ты можешь решать задачи на сайте, а я буду считать твой винстрик! 🔥",
            reply_markup=get_main_menu(),
            parse_mode="HTML"
        )
    else:
        await message.answer(f"❌ {res['message']}\n\nПридумай другой никнейм:")

@router.message(F.text == "❌ Отмена")
async def cancel_registration(message: types.Message, state: FSMContext):

    await state.clear()

    await message.answer(
        "Хорошо, отменили. Возвращайся, когда будешь готов придумать ник!",
        reply_markup=get_main_menu()
    )
    
@router.message(F.text == "🌐 Открыть сайт")
@router.message(Command('site'))
async def open_site(message: types.Message):
    site_url = "https://gitlab.com/olympai-group/olympai" 
    
    kb = InlineKeyboardMarkup(inline_keyboard=[
        [InlineKeyboardButton(text="🚀 Перейти на OlympAI", url=site_url)]
    ])
    
    await message.answer(
        "🌐 <b>Добро пожаловать на платформу!</b>\n\n"
        "Здесь ты можешь писать код и отправлять его на проверку. "
        "А я буду следить за твоим винстриком и присылать задачи дня.\n\n"
        "👇 <i>Нажми на кнопку ниже, чтобы открыть сайт:</i>",
        reply_markup=kb,
        parse_mode="HTML"
    )