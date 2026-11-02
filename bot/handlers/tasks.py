import html
import re

import httpx
from aiogram import F, Router, types
from aiogram.filters import Command
from api_client import get_random_problem
from config import API_BASE_URL
from keyboards import get_site_button

router = Router()

SUB_MAP = str.maketrans("0123456789+-=()aehijklmnoprstuvx", "₀₁₂₃₄₅₆₇₈₉₊₋₌₍₎ₐₑₕᵢⱼₖₗₘₙₒₚᵣₛₜᵤᵥₓ")
SUP_MAP = str.maketrans("0123456789+-=()in", "⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻⁼⁽⁾ⁱⁿ")

def to_sub(text: str) -> str:
    return text.translate(SUB_MAP)

def to_sup(text: str) -> str:
    return text.translate(SUP_MAP)

def replace_indices(match):
    base = match.group(1)
    index = match.group(2)
    return base + to_sub(index)

def replace_powers(match):
    base = match.group(1)
    power = match.group(2)
    return base + to_sup(power)

def clean_statement(text: str) -> tuple[str, str]:
    """Разделяет текст на условие и примеры, чистит LaTeX и делает красивые индексы."""
    if not text:
        return "Условие отсутствует.", ""

    parts = re.split(r'\nПример[ы]?|\nExamples', text, maxsplit=1, flags=re.IGNORECASE)
    main_text = parts[0]
    examples = parts[1] if len(parts) > 1 else ""

    def process_part(part: str) -> str:
        if not part: return ""

        part = part.replace('$$$', '').replace('$', '').replace('*', '')

        part = part.replace('\\leq', '≤').replace('\\geq', '≥')
        part = part.replace('\\le', '≤').replace('\\ge', '≥')
        part = part.replace('\\lt', '<').replace('\\gt', '>')
        part = part.replace('\\ldots', '...').replace('\\dots', '...')
        part = part.replace('\\cdot', '·').replace('\\times', '×')

        part = re.sub(r'\\[a-zA-Z]+', '', part)

        part = re.sub(r'(Входные данные)', r'\n\n\1\n', part)
        part = re.sub(r'(Выходные данные)', r'\n\n\1\n', part)

        lines = [line.strip() for line in part.split('\n') if line.strip()]
        part = '\n'.join(lines)

        part = html.escape(part)

        part = re.sub(r'([a-zA-Z0-9])_\{?([a-zA-Z0-9+\-]+)\}?', replace_indices, part)
        part = re.sub(r'([a-zA-Z0-9])\^\{?([a-zA-Z0-9+\-]+)\}?', replace_powers, part)

        return part

    return process_part(main_text), process_part(examples)

@router.message(Command("task"))
@router.message(F.text == "🎯 Задача дня")
async def daily_task(message: types.Message):
    problem = await get_random_problem()

    if "error" in problem:
        await message.answer("❌ Не удалось получить задачу. Попробуй позже.")
        return

    cf_id = problem['cf_id']

    async with httpx.AsyncClient() as client:
        try:
            res = await client.get(f"{API_BASE_URL}/problems/{cf_id}", timeout=5.0)
            full_problem = res.json()
            raw_statement = full_problem.get("statement_ru", "")
        except Exception:
            raw_statement = "Не удалось загрузить условие."

    main_text, examples = clean_statement(raw_statement)

    text = (
        f"🎯 <b>{html.escape(problem['name_ru'] or problem['name_en'])} ({cf_id})</b>\n"
        f"⭐ Сложность: {problem['rating']}\n"
        f"📌 Темы: {html.escape(', '.join(problem['tags_ru']))}\n\n"
        f"<blockquote>{main_text}</blockquote>\n\n"
    )

    if examples:
        if len(examples) > 1500:
            examples = examples[:1400] + "\n[...обрезано...]"
        text += f"<b>📝 Примеры:</b>\n<pre>{examples}</pre>\n\n"

    text += "👇 <i>Читай условие в дороге, а код пиши на сайте!</i>"

    if len(text) > 4000:
        text = (
            f"🎯 <b>{html.escape(problem['name_ru'] or problem['name_en'])} ({cf_id})</b>\n"
            f"⭐ Сложность: {problem['rating']}\n"
            f"📌 Темы: {html.escape(', '.join(problem['tags_ru']))}\n\n"
            f"<blockquote>{main_text[:3000]}...</blockquote>\n\n"
            f"👇 <i>Читай условие в дороге, а код пиши на сайте!</i>"
        )

    await message.answer(text, parse_mode="HTML", reply_markup=get_site_button(cf_id))