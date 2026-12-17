#!/usr/bin/env python3
"""CLI-утилита для создания и мониторинга общих ICPC-раундов OlympAI."""

from __future__ import annotations

import argparse
import os
import sys
from datetime import UTC, datetime, timedelta, timezone
from pathlib import Path
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

import httpx
from dotenv import load_dotenv

PROJECT_ROOT = Path(__file__).resolve().parent.parent
DIVISIONS = ("Div. 4", "Div. 3", "Div. 2", "Blitz")


def _get_app_tz():
    tz_name = os.getenv("APP_TIMEZONE", "Asia/Irkutsk")
    try:
        return ZoneInfo(tz_name)
    except ZoneInfoNotFoundError:
        return timezone(timedelta(hours=8)) if tz_name == "Asia/Irkutsk" else UTC


def parse_start_time(starts_at: str | None, in_minutes: int, tz) -> datetime:
    """Возвращает время старта (aware datetime) из ISO-строки или смещения в минутах."""
    if starts_at:
        dt = datetime.fromisoformat(starts_at)
        if dt.tzinfo is None:
            dt = dt.replace(tzinfo=tz)
        return dt.astimezone(UTC)
    return datetime.now(tz=UTC) + timedelta(minutes=in_minutes)


def format_local_dt(iso_str: str | None, tz) -> str:
    """Форматирует ISO-дату в локальный часовой пояс."""
    if not iso_str:
        return "—"
    dt = datetime.fromisoformat(iso_str)
    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=UTC)
    return dt.astimezone(tz).strftime("%Y-%m-%d %H:%M (%Z)")


def format_standings_markdown(data: dict) -> str:
    """Форматирует таблицу Standings раунда в Markdown."""
    letters = data.get("letters") or []
    standings = data.get("standings") or []
    header_cells = ["#", "Участник", "Решено", "Штраф"]
    header_cells.extend(f"{item['letter']} ({item['cf_id']})" for item in letters)
    header_cells.append("Elo Δ")

    align_cells = ["---:", ":---", "---:", "---:"]
    align_cells.extend(":---:" for _ in letters)
    align_cells.append("---:")

    lines = [
        f"## Standings · {data.get('title', 'Раунд')} ({data.get('division', '')})",
        "",
        "| " + " | ".join(header_cells) + " |",
        "| " + " | ".join(align_cells) + " |",
    ]

    for row in standings:
        delta = row.get("rating_delta")
        delta_str = f"{delta:+d}" if delta is not None else "—"
        cells = [
            str(row.get("place", "")),
            str(row.get("username", "")),
            str(row.get("solved_count", 0)),
            str(row.get("penalty_min", 0)),
        ]
        for prob in row.get("problems") or []:
            cells.append(str(prob.get("badge", ".")))
        cells.append(delta_str)
        lines.append("| " + " | ".join(cells) + " |")

    if not standings:
        lines.append("")
        lines.append("_Пока нет участников в этом раунде._")

    return "\n".join(lines)


def _cmd_create(args: argparse.Namespace, api_base: str, bot_secret: str, site_url: str, tz) -> int:
    if not bot_secret:
        print("Ошибка: BOT_API_SECRET не задан в .env", file=sys.stderr)
        return 1

    starts_utc = parse_start_time(args.starts_at, args.in_minutes, tz)
    payload: dict = {
        "title": args.title,
        "division": args.division,
        "starts_at": starts_utc.isoformat(),
    }
    if args.duration is not None:
        payload["duration_min"] = args.duration
    if args.problems:
        payload["problem_ids"] = [p.strip().upper() for p in args.problems.split(",") if p.strip()]

    resp = httpx.post(
        f"{api_base}/contests/scheduled",
        json=payload,
        headers={"X-Bot-Secret": bot_secret},
        timeout=15.0,
    )
    if resp.status_code not in (200, 201):
        print(f"Ошибка API ({resp.status_code}): {resp.text}", file=sys.stderr)
        return 1

    data = resp.json()
    cid = data["contest_id"]
    print(f"Раунд создан: #{cid} · {data['title']} ({data['division']})")
    print(f"Старт:        {format_local_dt(data['starts_at'], tz)}")
    print(f"Финиш:        {format_local_dt(data['ends_at'], tz)}")
    print(f"Задачи:       {', '.join(data.get('problem_ids') or [])}")
    print(f"Ссылка:       {site_url}/#/contest/{cid}")
    return 0


def _cmd_list(api_base: str, tz) -> int:
    resp = httpx.get(f"{api_base}/contests", timeout=15.0)
    if resp.status_code != 200:
        print(f"Ошибка API ({resp.status_code}): {resp.text}", file=sys.stderr)
        return 1

    scheduled = resp.json().get("scheduled") or []
    if not scheduled:
        print("Общих раундов пока нет.")
        return 0

    print("| ID | Фаза | Дивизион | Название | Старт | Участников |")
    print("| ---: | :--- | :--- | :--- | :--- | ---: |")
    for item in scheduled:
        print(
            f"| {item['contest_id']} | {item['phase']} | {item['division']} | "
            f"{item['title']} | {format_local_dt(item['starts_at'], tz)} | "
            f"{item['participants_count']} |"
        )
    return 0


def _cmd_standings(contest_id: int, api_base: str) -> int:
    resp = httpx.get(f"{api_base}/contests/{contest_id}/standings", timeout=15.0)
    if resp.status_code != 200:
        print(f"Ошибка API ({resp.status_code}): {resp.text}", file=sys.stderr)
        return 1
    print(format_standings_markdown(resp.json()))
    return 0


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(description="Управление общими ICPC-раундами OlympAI.")
    subparsers = parser.add_subparsers(dest="command", required=True)

    create_p = subparsers.add_parser("create", help="Создать общий раунд по расписанию")
    create_p.add_argument("--title", required=True, help="Название раунда (3–140 символов)")
    create_p.add_argument(
        "--division",
        choices=DIVISIONS,
        default="Div. 4",
        help="Дивизион раунда (по умолчанию Div. 4)",
    )
    create_p.add_argument(
        "--starts-at",
        default=None,
        help="Время старта в ISO-формате (например, 2026-12-16T18:00:00)",
    )
    create_p.add_argument(
        "--in-minutes",
        type=int,
        default=10,
        help="Старт через N минут (если не задан --starts-at, по умолчанию 10)",
    )
    create_p.add_argument(
        "--duration",
        type=int,
        default=None,
        help="Длительность в минутах (15..300)",
    )
    create_p.add_argument(
        "--problems",
        default=None,
        help="Список cf_id через запятую (опционально, иначе подберутся автоматически)",
    )

    subparsers.add_parser("list", help="Показать список общих раундов")

    stand_p = subparsers.add_parser("standings", help="Вывести таблицу Standings раунда")
    stand_p.add_argument("contest_id", type=int, help="ID раунда")

    return parser


def main() -> int:
    load_dotenv(PROJECT_ROOT / ".env")
    parser = build_parser()
    args = parser.parse_args()

    api_base = os.getenv("API_BASE_URL", "http://127.0.0.1:8000").rstrip("/")
    bot_secret = os.getenv("BOT_API_SECRET", "")
    site_url = os.getenv("SITE_URL", "https://olympai-edu.duckdns.org").rstrip("/")
    tz = _get_app_tz()

    if args.command == "create":
        return _cmd_create(args, api_base, bot_secret, site_url, tz)
    if args.command == "list":
        return _cmd_list(api_base, tz)
    if args.command == "standings":
        return _cmd_standings(args.contest_id, api_base)
    return 1


if __name__ == "__main__":
    raise SystemExit(main())
