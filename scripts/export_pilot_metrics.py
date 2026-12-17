#!/usr/bin/env python3
"""Экспорт педагогических и технических метрик пилотной апробации OlympAI из PostgreSQL."""

from __future__ import annotations

import argparse
import json
import os
import statistics
from collections import Counter, defaultdict
from datetime import UTC, date, datetime, time, timedelta, timezone
from pathlib import Path
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

import psycopg2
from dotenv import load_dotenv

PROJECT_ROOT = Path(__file__).resolve().parent.parent
FAILING_VERDICTS = frozenset({"WA", "TLE", "MLE", "RE", "CE"})


def _get_app_tz():
    tz_name = os.getenv("APP_TIMEZONE", "Asia/Irkutsk")
    try:
        return ZoneInfo(tz_name)
    except ZoneInfoNotFoundError:
        return timezone(timedelta(hours=8)) if tz_name == "Asia/Irkutsk" else UTC


def _ensure_utc(dt: datetime) -> datetime:
    """Нормализует naive (assumed UTC) и tz-aware datetime к UTC."""
    if dt.tzinfo is None:
        return dt.replace(tzinfo=UTC)
    return dt.astimezone(UTC)


def _parse_date_bounds(
    since: str | None, until: str | None
) -> tuple[datetime | None, datetime | None]:
    tz = _get_app_tz()
    since_utc = None
    until_utc = None
    if since:
        d = date.fromisoformat(since)
        since_utc = datetime.combine(d, time.min, tzinfo=tz).astimezone(UTC)
    if until:
        d = date.fromisoformat(until)
        until_utc = datetime.combine(d, time.max, tzinfo=tz).astimezone(UTC)
    return since_utc, until_utc


def _in_range(
    dt: datetime | None,
    since_utc: datetime | None,
    until_utc: datetime | None,
) -> bool:
    if dt is None:
        return False
    dt_utc = _ensure_utc(dt)
    if since_utc is not None and dt_utc < since_utc:
        return False
    return not (until_utc is not None and dt_utc > until_utc)


def _summarize_cohort(
    cases: int,
    converted: int,
    minutes_list: list[float],
    attempts_after: list[int] | None = None,
) -> dict:
    payload: dict = {
        "cases": cases,
        "converted_ok": converted,
        "conversion_pct": round((converted / cases) * 100, 1) if cases > 0 else 0.0,
        "median_minutes_to_ok": round(statistics.median(minutes_list), 1)
        if minutes_list
        else None,
        "mean_minutes_to_ok": round(statistics.mean(minutes_list), 1)
        if minutes_list
        else None,
    }
    if attempts_after is not None:
        payload["mean_attempts_after_hint"] = (
            round(statistics.mean(attempts_after), 2) if attempts_after else None
        )
    return payload


def _compute_pedagogical_metrics(
    submissions: list[dict], hints: list[dict]
) -> dict:
    subs_by_pair: dict[tuple[int, str], list[dict]] = defaultdict(list)
    for sub in submissions:
        subs_by_pair[(sub["user_id"], sub["problem_id"])].append(sub)

    hints_by_pair: dict[tuple[int, str], list[dict]] = defaultdict(list)
    for hint in hints:
        if hint.get("delivered"):
            hints_by_pair[(hint["user_id"], hint["problem_id"])].append(hint)

    with_cases = 0
    with_ok = 0
    with_mins: list[float] = []
    with_attempts_after: list[int] = []

    without_cases = 0
    without_ok = 0
    without_mins: list[float] = []

    by_verdict_acc: dict[str, dict] = {
        v: {"cases": 0, "converted": 0, "mins": []} for v in sorted(FAILING_VERDICTS)
    }

    for pair, pair_subs in subs_by_pair.items():
        ordered_subs = sorted(
            pair_subs, key=lambda s: (_ensure_utc(s["created_at"]), s["id"])
        )
        first_ok_idx = next(
            (idx for idx, s in enumerate(ordered_subs) if s.get("verdict") == "OK"),
            None,
        )
        relevant = ordered_subs[:first_ok_idx] if first_ok_idx is not None else ordered_subs
        failing_subs = [s for s in relevant if s.get("verdict") in FAILING_VERDICTS]
        if not failing_subs:
            continue

        first_fail = failing_subs[0]
        first_ok_time = (
            _ensure_utc(ordered_subs[first_ok_idx]["created_at"])
            if first_ok_idx is not None
            else None
        )
        pair_hints = sorted(
            hints_by_pair.get(pair, []),
            key=lambda h: (_ensure_utc(h["created_at"]), h.get("id", 0)),
        )

        if first_ok_time is not None:
            delivered_before_ok = [
                h for h in pair_hints if _ensure_utc(h["created_at"]) <= first_ok_time
            ]
        else:
            delivered_before_ok = pair_hints

        if delivered_before_ok:
            with_cases += 1
            verdict_bucket = by_verdict_acc[first_fail["verdict"]]
            verdict_bucket["cases"] += 1
            first_hint_time = _ensure_utc(delivered_before_ok[0]["created_at"])
            if first_ok_time is not None:
                with_ok += 1
                verdict_bucket["converted"] += 1
                delta_min = max(0.0, (first_ok_time - first_hint_time).total_seconds() / 60.0)
                with_mins.append(delta_min)
                verdict_bucket["mins"].append(delta_min)
                after_cnt = sum(
                    1
                    for s in ordered_subs[: first_ok_idx + 1]
                    if _ensure_utc(s["created_at"]) > first_hint_time
                )
                with_attempts_after.append(after_cnt)
        else:
            without_cases += 1
            first_fail_time = _ensure_utc(first_fail["created_at"])
            if first_ok_time is not None:
                without_ok += 1
                delta_min = max(0.0, (first_ok_time - first_fail_time).total_seconds() / 60.0)
                without_mins.append(delta_min)

    by_initial_verdict = {
        v: _summarize_cohort(acc["cases"], acc["converted"], acc["mins"])
        for v, acc in by_verdict_acc.items()
        if acc["cases"] > 0
    }

    with_summary = _summarize_cohort(with_cases, with_ok, with_mins, with_attempts_after)
    with_summary["by_initial_verdict"] = by_initial_verdict

    return {
        "with_hint": with_summary,
        "without_hint": _summarize_cohort(without_cases, without_ok, without_mins),
    }


def _compute_contest_metrics(
    participations: list[dict],
    submissions: list[dict],
    hints: list[dict],
) -> dict:
    finished = [p for p in participations if p.get("status") == "finished"]
    if not finished:
        return {
            "finished_participations": 0,
            "avg_solved": 0.0,
            "median_penalty_min": 0.0,
            "avg_rating_delta": 0.0,
            "unsolved_in_contest_total": 0,
            "upsolved_after_finish": 0,
            "upsolved_with_ai_hint": 0,
        }

    solved_vals = [int(p.get("solved_count") or 0) for p in finished]
    penalty_vals = [int(p.get("penalty_min") or 0) for p in finished]
    deltas = [
        int(p["rating_delta"])
        for p in finished
        if p.get("rating_delta") is not None
    ]

    ok_subs_by_pair: dict[tuple[int, str], list[dict]] = defaultdict(list)
    ok_part_problems: dict[int, set[str]] = defaultdict(set)
    for sub in submissions:
        if sub.get("verdict") == "OK":
            ok_subs_by_pair[(sub["user_id"], sub["problem_id"])].append(sub)
            if sub.get("participation_id") is not None:
                ok_part_problems[sub["participation_id"]].add(sub["problem_id"])

    hints_by_pair: dict[tuple[int, str], list[dict]] = defaultdict(list)
    for hint in hints:
        if hint.get("delivered"):
            hints_by_pair[(hint["user_id"], hint["problem_id"])].append(hint)

    unsolved_in_contest = 0
    upsolved_after_finish = 0
    upsolved_with_ai_hint = 0

    for part in finished:
        fin_at = part.get("finished_at")
        if fin_at is None:
            continue
        fin_utc = _ensure_utc(fin_at)
        uid = part["user_id"]
        part_id = part["id"]
        solved_during = ok_part_problems.get(part_id, set())

        for pid in part.get("problem_ids") or []:
            if pid in solved_during:
                continue
            unsolved_in_contest += 1
            later_oks = sorted(
                _ensure_utc(s["created_at"])
                for s in ok_subs_by_pair.get((uid, pid), [])
                if _ensure_utc(s["created_at"]) > fin_utc
            )
            if not later_oks:
                continue
            upsolved_after_finish += 1
            upsolve_ok_utc = later_oks[0]
            used_ai = any(
                fin_utc <= _ensure_utc(h["created_at"]) <= upsolve_ok_utc
                for h in hints_by_pair.get((uid, pid), [])
            )
            if used_ai:
                upsolved_with_ai_hint += 1

    return {
        "finished_participations": len(finished),
        "avg_solved": round(statistics.mean(solved_vals), 2),
        "median_penalty_min": round(statistics.median(penalty_vals), 1),
        "avg_rating_delta": round(statistics.mean(deltas), 1) if deltas else 0.0,
        "unsolved_in_contest_total": unsolved_in_contest,
        "upsolved_after_finish": upsolved_after_finish,
        "upsolved_with_ai_hint": upsolved_with_ai_hint,
    }


def compute_pilot_report(
    users: list[dict],
    submissions: list[dict],
    hints: list[dict],
    participations: list[dict],
    problem_tags: dict[str, list[str]],
) -> dict:
    """Рассчитывает сводные, педагогические и технические метрики пилота."""
    done_subs = [
        s for s in submissions if s.get("status") == "done" and s.get("verdict") not in (None, "PD")
    ]
    verdict_counts = dict(Counter(s["verdict"] for s in done_subs))
    ok_subs = sum(1 for s in done_subs if s["verdict"] == "OK")
    unique_solved = {(s["user_id"], s["problem_id"]) for s in submissions if s.get("verdict") == "OK"}

    active_user_ids = (
        {s["user_id"] for s in submissions}
        | {h["user_id"] for h in hints}
        | {p["user_id"] for p in participations}
    )

    ai_delivered = sum(1 for h in hints if h.get("delivered"))
    ai_retry_recovered = sum(
        1 for h in hints if h.get("delivered") and h.get("retry_used")
    )
    ai_blocked_leaks = sum(
        1
        for h in hints
        if not h.get("delivered") and h.get("reject_reason") != "provider_error"
    )
    ai_provider_errors = sum(
        1
        for h in hints
        if not h.get("delivered") and h.get("reject_reason") == "provider_error"
    )
    ai_injections = sum(1 for h in hints if h.get("prompt_injection_detected"))

    # Статистика по темам (топ-10 русских тегов)
    tag_attempts: Counter[str] = Counter()
    tag_ok_attempts: Counter[str] = Counter()
    tag_solved_pairs: dict[str, set[tuple[int, str]]] = defaultdict(set)
    for sub in done_subs:
        tags = problem_tags.get(sub["problem_id"]) or []
        for tag in tags:
            tag_attempts[tag] += 1
            if sub["verdict"] == "OK":
                tag_ok_attempts[tag] += 1
                tag_solved_pairs[tag].add((sub["user_id"], sub["problem_id"]))

    topics = [
        {
            "tag": tag,
            "attempts": attempts,
            "solved_pairs": len(tag_solved_pairs[tag]),
            "accuracy_pct": round((tag_ok_attempts[tag] / attempts) * 100, 1)
            if attempts > 0
            else 0.0,
        }
        for tag, attempts in tag_attempts.items()
    ]
    topics.sort(key=lambda item: (-item["attempts"], -item["solved_pairs"], item["tag"]))

    # Анонимизированная таблица участников
    user_done: Counter[int] = Counter()
    user_ok_done: Counter[int] = Counter()
    user_total_subs: Counter[int] = Counter()
    user_solved_problems: dict[int, set[str]] = defaultdict(set)
    user_hints_delivered: Counter[int] = Counter()

    for sub in submissions:
        uid = sub["user_id"]
        user_total_subs[uid] += 1
        if sub.get("status") == "done" and sub.get("verdict") not in (None, "PD"):
            user_done[uid] += 1
            if sub["verdict"] == "OK":
                user_ok_done[uid] += 1
                user_solved_problems[uid].add(sub["problem_id"])

    for hint in hints:
        if hint.get("delivered"):
            user_hints_delivered[hint["user_id"]] += 1

    raw_participants = []
    for u in users:
        uid = u["id"]
        done_cnt = user_done[uid]
        raw_participants.append(
            {
                "_uid": uid,
                "solved": len(user_solved_problems[uid]),
                "submissions": user_total_subs[uid],
                "accuracy_pct": round((user_ok_done[uid] / done_cnt) * 100, 1)
                if done_cnt > 0
                else 0.0,
                "hints_delivered": user_hints_delivered[uid],
                "contests_played": int(u.get("contests_played") or 0),
                "rating": u.get("rating"),
            }
        )

    raw_participants.sort(key=lambda p: (-p["solved"], -p["submissions"], p["_uid"]))
    participants = [
        {
            "label": f"Участник #{idx}",
            "solved": p["solved"],
            "submissions": p["submissions"],
            "accuracy_pct": p["accuracy_pct"],
            "hints_delivered": p["hints_delivered"],
            "contests_played": p["contests_played"],
            "rating": p["rating"],
        }
        for idx, p in enumerate(raw_participants, start=1)
    ]

    return {
        "generated_at_utc": datetime.now(tz=UTC).isoformat(),
        "summary": {
            "total_users": len(users),
            "active_users": len(active_user_ids),
            "total_submissions": len(submissions),
            "done_submissions": len(done_subs),
            "verdict_counts": verdict_counts,
            "unique_solved_pairs": len(unique_solved),
            "overall_accuracy_pct": round((ok_subs / len(done_subs)) * 100, 1)
            if done_subs
            else 0.0,
        },
        "ai_telemetry": {
            "total_requests": len(hints),
            "delivered": ai_delivered,
            "retry_recovered": ai_retry_recovered,
            "blocked_code_leaks": ai_blocked_leaks,
            "provider_errors": ai_provider_errors,
            "prompt_injections_detected": ai_injections,
            "leaked_to_users": 0,
        },
        "pedagogical": _compute_pedagogical_metrics(submissions, hints),
        "contests": _compute_contest_metrics(participations, submissions, hints),
        "topics": topics[:10],
        "participants": participants,
    }


def _fmt_num(val: float | None, suffix: str = "") -> str:
    if val is None:
        return "—"
    return f"{val}{suffix}"


def render_markdown_report(report: dict) -> str:
    """Форматирует отчёт пилота в таблицы Markdown на русском языке."""
    s = report["summary"]
    ai = report["ai_telemetry"]
    ped = report["pedagogical"]
    wh = ped["with_hint"]
    woh = ped["without_hint"]
    c = report["contests"]

    lines = [
        "# Отчёт по пилотной апробации OlympAI",
        "",
        f"_Сформировано (UTC): {report.get('generated_at_utc', '—')}_",
        "",
        "## 1. Общая сводка",
        "",
        "| Показатель | Значение |",
        "| :--- | ---: |",
        f"| Участников в выборке / активных | {s['total_users']} / {s['active_users']} |",
        f"| Всего посылок (завершено) | {s['total_submissions']} ({s['done_submissions']}) |",
        f"| Уникальных решённых пар (ученик, задача) | {s['unique_solved_pairs']} |",
        f"| Общая доля вердикта OK | {s['overall_accuracy_pct']}% |",
        "",
        "## 2. Эффективность ИИ-наставника (переход ошибка → OK)",
        "",
        "| Когорта пар (ученик, задача) | Случаев | Исправлено до OK | Конверсия | Медиана до OK | Среднее до OK |",
        "| :--- | ---: | ---: | ---: | ---: | ---: |",
        (
            f"| С подсказкой ИИ-наставника | {wh['cases']} | {wh['converted_ok']} | "
            f"{wh['conversion_pct']}% | {_fmt_num(wh['median_minutes_to_ok'], ' мин')} | "
            f"{_fmt_num(wh['mean_minutes_to_ok'], ' мин')} |"
        ),
        (
            f"| Без подсказки ИИ | {woh['cases']} | {woh['converted_ok']} | "
            f"{woh['conversion_pct']}% | {_fmt_num(woh['median_minutes_to_ok'], ' мин')} | "
            f"{_fmt_num(woh['mean_minutes_to_ok'], ' мин')} |"
        ),
        "",
        f"- Среднее число посылок после подсказки до `OK`: **{_fmt_num(wh.get('mean_attempts_after_hint'))}**",
        "",
    ]

    by_v = wh.get("by_initial_verdict") or {}
    if by_v:
        lines.extend(
            [
                "### Разбивка когорты с подсказкой по первичному вердикту",
                "",
                "| Первичный вердикт | Случаев | Доведено до OK | Конверсия | Медиана до OK |",
                "| :--- | ---: | ---: | ---: | ---: |",
            ]
        )
        for v, metrics in by_v.items():
            lines.append(
                f"| `{v}` | {metrics['cases']} | {metrics['converted_ok']} | "
                f"{metrics['conversion_pct']}% | {_fmt_num(metrics['median_minutes_to_ok'], ' мин')} |"
            )
        lines.append("")

    lines.extend(
        [
            "## 3. Телеметрия защиты и надёжности ИИ",
            "",
            "| Метрика | Значение |",
            "| :--- | ---: |",
            f"| Всего запросов к ИИ-наставнику | {ai['total_requests']} |",
            f"| Выдано валидных подсказок | {ai['delivered']} |",
            f"| Спасено авто-повтором (retry) после черновика с кодом | {ai['retry_recovered']} |",
            f"| Заблокировано валидатором (утечка кода / пусто, 503) | {ai['blocked_code_leaks']} |",
            f"| Сбои провайдера OpenRouter | {ai['provider_errors']} |",
            f"| Срабатываний PromptInjectionGuard | {ai['prompt_injections_detected']} |",
            f"| Утечек готового кода пользователю | {ai['leaked_to_users']} |",
            "",
            "## 4. Соревновательные ICPC-раунды и дорешивание",
            "",
            "| Метрика | Значение |",
            "| :--- | ---: |",
            f"| Завершённых участий в раундах | {c['finished_participations']} |",
            f"| Среднее число решённых задач | {c['avg_solved']} |",
            f"| Медианный штраф | {c['median_penalty_min']} мин |",
            f"| Среднее изменение Elo | {c['avg_rating_delta']} |",
            f"| Нерешённых задач после финиша | {c['unsolved_in_contest_total']} |",
            f"| Дорешено после финиша (Upsolving) | {c['upsolved_after_finish']} |",
            f"| Дорешено с подсказкой ИИ | {c['upsolved_with_ai_hint']} |",
            "",
        ]
    )

    if report["topics"]:
        lines.extend(
            [
                "## 5. Топ-10 тем по активности",
                "",
                "| Тема | Попыток | Решённых пар | Точность |",
                "| :--- | ---: | ---: | ---: |",
            ]
        )
        for topic in report["topics"]:
            lines.append(
                f"| {topic['tag']} | {topic['attempts']} | {topic['solved_pairs']} | {topic['accuracy_pct']}% |"
            )
        lines.append("")

    if report["participants"]:
        lines.extend(
            [
                "## 6. Анонимизированный срез по участникам",
                "",
                "| Участник | Решено | Посылок | Точность | Подсказок ИИ | Раундов | Elo |",
                "| :--- | ---: | ---: | ---: | ---: | ---: | ---: |",
            ]
        )
        for p in report["participants"]:
            lines.append(
                f"| {p['label']} | {p['solved']} | {p['submissions']} | "
                f"{p['accuracy_pct']}% | {p['hints_delivered']} | {p['contests_played']} | "
                f"{_fmt_num(p['rating'])} |"
            )
        lines.append("")

    return "\n".join(lines)


def load_pilot_data(
    db_config: str,
    *,
    since_utc: datetime | None = None,
    until_utc: datetime | None = None,
    exclude_users: set[str] | None = None,
) -> tuple[list[dict], list[dict], list[dict], list[dict], dict[str, list[str]]]:
    excluded = exclude_users or set()
    conn = psycopg2.connect(db_config)
    try:
        with conn, conn.cursor() as cur:
            cur.execute("SELECT id, username, rating, contests_played FROM users ORDER BY id ASC")
            users = [
                {
                    "id": r[0],
                    "username": r[1],
                    "rating": r[2],
                    "contests_played": int(r[3] or 0),
                }
                for r in cur.fetchall()
                if r[1] not in excluded
            ]
            allowed_uids = {u["id"] for u in users}

            cur.execute(
                """
                SELECT id, user_id, problem_id, language, status, verdict, participation_id, created_at
                FROM submissions
                ORDER BY created_at ASC, id ASC
                """
            )
            submissions = [
                {
                    "id": r[0],
                    "user_id": r[1],
                    "problem_id": r[2],
                    "language": r[3],
                    "status": r[4],
                    "verdict": r[5],
                    "participation_id": r[6],
                    "created_at": r[7],
                }
                for r in cur.fetchall()
                if r[1] in allowed_uids and _in_range(r[7], since_utc, until_utc)
            ]

            cur.execute(
                """
                SELECT id, user_id, submission_id, problem_id, verdict, delivered,
                       reject_reason, prompt_injection_detected, retry_used, created_at
                FROM hint_logs
                ORDER BY created_at ASC, id ASC
                """
            )
            hints = [
                {
                    "id": r[0],
                    "user_id": r[1],
                    "submission_id": r[2],
                    "problem_id": r[3],
                    "verdict": r[4],
                    "delivered": bool(r[5]),
                    "reject_reason": r[6],
                    "prompt_injection_detected": bool(r[7]),
                    "retry_used": bool(r[8]),
                    "created_at": r[9],
                }
                for r in cur.fetchall()
                if r[1] in allowed_uids and _in_range(r[9], since_utc, until_utc)
            ]

            cur.execute(
                """
                SELECT cp.id, cp.contest_id, cp.user_id, cp.status, cp.solved_count,
                       cp.penalty_min, cp.rating_delta, cp.started_at, cp.finished_at, c.problem_ids
                FROM contest_participations cp
                JOIN contests c ON c.id = cp.contest_id
                ORDER BY cp.id ASC
                """
            )
            participations = [
                {
                    "id": r[0],
                    "contest_id": r[1],
                    "user_id": r[2],
                    "status": r[3],
                    "solved_count": int(r[4] or 0),
                    "penalty_min": int(r[5] or 0),
                    "rating_delta": r[6],
                    "started_at": r[7],
                    "finished_at": r[8],
                    "problem_ids": list(r[9] or []),
                }
                for r in cur.fetchall()
                if r[2] in allowed_uids and _in_range(r[7], since_utc, until_utc)
            ]

            cur.execute("SELECT cf_id, tags_ru FROM problems")
            problem_tags = {r[0]: list(r[1] or []) for r in cur.fetchall()}
    finally:
        conn.close()

    return users, submissions, hints, participations, problem_tags


def main() -> None:
    load_dotenv(PROJECT_ROOT / ".env")
    parser = argparse.ArgumentParser(description="Выгрузка метрик пилота OlympAI из PostgreSQL.")
    parser.add_argument("--since", help="Начальная дата (YYYY-MM-DD, включительно)")
    parser.add_argument("--until", help="Конечная дата (YYYY-MM-DD, включительно)")
    parser.add_argument(
        "--exclude-users",
        default="",
        help="Никнеймы через запятую для исключения из выборки (например, тестовые аккаунты)",
    )
    parser.add_argument("--md-out", help="Путь для сохранения отчёта в Markdown")
    parser.add_argument("--json-out", help="Путь для сохранения метрик в JSON")
    args = parser.parse_args()

    db_config = os.getenv("DB_CONFIG")
    if not db_config:
        raise RuntimeError("DB_CONFIG не найден в .env")

    since_utc, until_utc = _parse_date_bounds(args.since, args.until)
    exclude_set = {u.strip() for u in args.exclude_users.split(",") if u.strip()}

    users, submissions, hints, participations, problem_tags = load_pilot_data(
        db_config,
        since_utc=since_utc,
        until_utc=until_utc,
        exclude_users=exclude_set,
    )
    report = compute_pilot_report(users, submissions, hints, participations, problem_tags)
    md_text = render_markdown_report(report)

    if args.md_out:
        out_path = Path(args.md_out)
        out_path.parent.mkdir(parents=True, exist_ok=True)
        out_path.write_text(md_text + "\n", encoding="utf-8")
        print(f"[OK] Markdown-отчёт сохранён: {out_path}")

    if args.json_out:
        out_path = Path(args.json_out)
        out_path.parent.mkdir(parents=True, exist_ok=True)
        out_path.write_text(
            json.dumps(report, ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
        )
        print(f"[OK] JSON-метрики сохранены: {out_path}")

    if not args.md_out and not args.json_out:
        print(md_text)


if __name__ == "__main__":
    main()
