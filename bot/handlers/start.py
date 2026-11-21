import re

from aiogram import F, Router, types
from aiogram.filters import Command, CommandObject, CommandStart
from aiogram.fsm.context import FSMContext
from aiogram.types import InlineKeyboardButton, InlineKeyboardMarkup
from api_client import check_user, link_telegram_by_code, register_user, request_login_code
from keyboards import get_cancel_kb, get_main_menu
from states import Registration

router = Router()

USERNAME_PATTERN = re.compile(r"^[A-Za-z0-9_]{3,20}$")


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
            "Он должен состоять только из английских букв, цифр или нижнего подчеркивания (3–20 символов).\n\n"
            "Если у тебя уже есть аккаунт на сайте — просто отправь <code>/link код</code> из профиля.\n\n"
            "✍️ <b>Напиши свой никнейм в чат:</b>",
            parse_mode="HTML",
            reply_markup=get_cancel_kb()
        )


@router.message(F.text == "❌ Отмена")
async def cancel_registration(message: types.Message, state: FSMContext):
    await state.clear()

    await message.answer(
        "Хорошо, отменили. Возвращайся, когда будешь готов придумать ник или привязать аккаунт через /link!",
        reply_markup=get_main_menu()
    )


@router.message(Command("login"))
async def cmd_login(message: types.Message, state: FSMContext):
    await state.clear()
    res = await request_login_code(message.from_user.id)
    if res.get("status") == "success":
        code = res["code"]
        await message.answer(
            f"🔑 <b>Твой код для входа на сайт:</b> <code>{code}</code>\n\n"
            f"Введи его на сайте OlympAI. Код одноразовый и действует <b>5 минут</b>.",
            parse_mode="HTML",
        )
    else:
        detail = res.get("detail", "Ошибка создания кода")
        await message.answer(f"❌ {detail}\nЕсли ты ещё не зарегистрирован, нажми /start.")


@router.message(Command("link"))
async def cmd_link(message: types.Message, command: CommandObject, state: FSMContext):
    code = (command.args or "").strip()
    if not (len(code) == 6 and code.isdigit()):
        await message.answer(
            "🔗 Чтобы привязать аккаунт с сайта, получи 6-значный код в профиле на сайте "
            "и отправь команду в формате:\n<code>/link 123456</code>",
            parse_mode="HTML",
        )
        return

    res = await link_telegram_by_code(message.from_user.id, code)
    if res.get("status") == "success":
        await state.clear()
        username = res.get("username", "")
        await message.answer(
            f"✅ Telegram успешно привязан к аккаунту <b>{username}</b>!\n"
            f"Теперь твой прогресс на сайте и в боте синхронизирован.",
            reply_markup=get_main_menu(),
            parse_mode="HTML",
        )
    else:
        detail = res.get("detail", "Не удалось привязать аккаунт")
        await message.answer(f"❌ {detail}")


@router.message(Registration.waiting_for_username)
async def process_username(message: types.Message, state: FSMContext):
    if not message.text:
        await message.answer("❌ Отправь никнейм текстом (3–20 английских букв, цифр или _):")
        return

    username = message.text.strip()

    if not USERNAME_PATTERN.match(username):
        await message.answer(
            "❌ Никнейм должен быть от 3 до 20 символов и содержать только английские буквы, цифры или _.\n"
            "Попробуй еще раз:"
        )
        return

    res = await register_user(message.from_user.id, username)

    if res.get("status") == "success":
        await state.clear()
        await message.answer(
            f"✅ Отлично! Твой никнейм <b>{username}</b> успешно зарегистрирован.\n\n"
            f"Теперь ты можешь решать задачи на сайте, а я буду считать твой винстрик! 🔥",
            reply_markup=get_main_menu(),
            parse_mode="HTML"
        )
    else:
        error_msg = res.get("detail") or res.get("message") or "Ошибка регистрации."
        await message.answer(f"❌ {error_msg}\n\nПридумай другой никнейм:")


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
