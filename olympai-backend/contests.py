"""Логика раундов (виртуальных и общих), ICPC Standings, Elo-рейтинга и блокировки ИИ."""

import random
from collections import defaultdict
from datetime import UTC, datetime, timedelta

from fastapi import HTTPException, status

SLOT_LETTERS = ("A", "B", "C", "D", "E", "F", "G")
PENALTY_WRONG_MIN = 20
PENALTY_VERDICTS = frozenset({"WA", "TLE", "MLE", "RE"})
INITIAL_RATING = 1200
MIN_RATING = 400

DIVISIONS: dict[str, dict] = {
    "Div. 4": {
        "division": "Div. 4",
        "duration_min": 120,
        "rating_range": "800–1400",
        "description": "Стартовый дивизион: базовые алгоритмы и аккуратная реализация.",
        "slots": [(800, 800), (800, 900), (1000, 1100), (1200, 1200), (1300, 1400)],
    },
    "Div. 3": {
        "division": "Div. 3",
        "duration_min": 120,
        "rating_range": "800–1700",
        "description": "Основной дивизион: от разминочной задачи до олимпиадного среднего уровня.",
        "slots": [(800, 900), (1000, 1100), (1200, 1300), (1400, 1500), (1600, 1700)],
    },
    "Div. 2": {
        "division": "Div. 2",
        "duration_min": 120,
        "rating_range": "1100–2200",
        "description": "Продвинутый дивизион: сложные графы, ДП, структуры данных и математика.",
        "slots": [(1100, 1200), (1300, 1400), (1500, 1600), (1700, 1800), (1800, 2200)],
    },
    "Blitz": {
        "division": "Blitz",
        "duration_min": 60,
        "rating_range": "800–1500",
        "description": "Быстрый раунд на 60 минут: 3 задачи по возрастанию сложности.",
        "slots": [(800, 900), (1000, 1200), (1300, 1500)],
    },
}


def get_rating_info(rating: int | None) -> dict:
    if rating is None:
        return {"rating": None, "rank": "Без рейтинга", "tier": "unrated"}
    r = int(rating)
    if r < 1200:
        return {"rating": r, "rank": "Новичок", "tier": "newbie"}
    if r < 1400:
        return {"rating": r, "rank": "Ученик", "tier": "pupil"}
    if r < 1600:
        return {"rating": r, "rank": "Специалист", "tier": "specialist"}
    if r < 1900:
        return {"rating": r, "rank": "Эксперт", "tier": "expert"}
    if r < 2100:
        return {"rating": r, "rank": "Кандидат в мастера", "tier": "cm"}
    return {"rating": r, "rank": "Мастер", "tier": "master"}


def _ensure_utc(dt: datetime) -> datetime:
    if dt.tzinfo is None:
        return dt.replace(tzinfo=UTC)
    return dt.astimezone(UTC)


def compute_participation_results(
    problem_ids: list[str],
    started_at: datetime,
    submissions: list[tuple],
) -> dict:
    """Рассчитать ICPC-итог (solved_count, penalty_min и статусы задач A–E).

    submissions: кортежи (problem_id, verdict, status, created_at), отсортированные по времени.
    CE, SE и нерешённые задачи не штрафуются.
    """
    started_utc = _ensure_utc(started_at)
    by_problem: dict[str, list[tuple]] = defaultdict(list)
    for row in submissions:
        by_problem[row[0]].append(row)

    solved_count = 0
    penalty_min = 0
    problem_cells: dict[str, dict] = {}

    for idx, cf_id in enumerate(problem_ids):
        letter = SLOT_LETTERS[idx] if idx < len(SLOT_LETTERS) else str(idx + 1)
        solved = False
        solve_min: int | None = None
        wrong_attempts = 0
        pending = False

        for _pid, verdict, sub_status, created_at in by_problem.get(cf_id, []):
            if solved:
                break
            if sub_status != "done" or not verdict or verdict == "PD":
                pending = True
                continue
            if verdict == "OK":
                solved = True
                sub_utc = _ensure_utc(created_at) if created_at else started_utc
                solve_min = max(0, int((sub_utc - started_utc).total_seconds() // 60))
                break
            if verdict in PENALTY_VERDICTS:
                wrong_attempts += 1

        if solved:
            solved_count += 1
            penalty_min += (solve_min or 0) + PENALTY_WRONG_MIN * wrong_attempts
            badge = "+" if wrong_attempts == 0 else f"+{wrong_attempts}"
        elif pending:
            badge = "?"
        elif wrong_attempts > 0:
            badge = f"-{wrong_attempts}"
        else:
            badge = "."

        problem_cells[cf_id] = {
            "letter": letter,
            "cf_id": cf_id,
            "solved": solved,
            "solve_min": solve_min,
            "wrong_attempts": wrong_attempts,
            "pending": pending,
            "badge": badge,
        }

    return {
        "solved_count": solved_count,
        "penalty_min": penalty_min,
        "problems": problem_cells,
    }


def compute_elo_delta(
    *,
    rating_before: int | None,
    contests_played: int,
    solved_count: int,
    problem_ratings: list[int],
    peer_scores: list[tuple[int, int, int]] | None = None,
    self_penalty: int = 0,
) -> tuple[int, int, int]:
    """Расчёт Elo-рейтинга после завершения раунда.

    peer_scores: список (other_rating, other_solved, other_penalty) для общих раундов.
    Возвращает (rating_before_effective, rating_after, rating_delta).
    """
    current_rating = rating_before if rating_before is not None else INITIAL_RATING
    k_factor = 64.0 if contests_played < 3 else 36.0

    safe_ratings = [r if r is not None else 1200 for r in problem_ratings]
    expected_solved = sum(
        1.0 / (1.0 + 10.0 ** ((pr - current_rating) / 400.0))
        for pr in safe_ratings
    )
    task_perf = solved_count - expected_solved

    if peer_scores:
        peer_expected = 0.0
        peer_actual = 0.0
        for other_r, other_solved, other_pen in peer_scores:
            peer_expected += 1.0 / (1.0 + 10.0 ** ((other_r - current_rating) / 400.0))
            if (solved_count, -self_penalty) > (other_solved, -other_pen):
                peer_actual += 1.0
            elif (solved_count, -self_penalty) == (other_solved, -other_pen):
                peer_actual += 0.5
        scale = len(safe_ratings) / max(1, len(peer_scores))
        peer_perf = (peer_actual - peer_expected) * scale
        combined_perf = 0.5 * task_perf + 0.5 * peer_perf
    else:
        combined_perf = task_perf

    raw_delta = round(k_factor * combined_perf)
    clamped_delta = max(-120, min(150, raw_delta))
    rating_after = max(MIN_RATING, current_rating + clamped_delta)
    actual_delta = rating_after - current_rating
    return current_rating, rating_after, actual_delta


def _pick_contest_problems(
    cur,
    division: str,
    exclude_cf_ids: set[str],
    seed: int | None = None,
) -> list[str]:
    if division not in DIVISIONS:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Неизвестный дивизион '{division}'. Доступны: {', '.join(DIVISIONS)}",
        )

    rng = random.Random(seed)
    slots = DIVISIONS[division]["slots"]

    cur.execute(
        """
        SELECT cf_id, rating, tags_ru, tests_count, pool
        FROM problems
        WHERE is_public = TRUE
          AND rating IS NOT NULL
          AND (pool = 'contest' OR tests_count >= 10)
        """
    )
    all_rows = cur.fetchall()
    contest_pool = [r for r in all_rows if r[4] == "contest"]
    practice_fallback = [r for r in all_rows if r[4] != "contest"]

    chosen: list[str] = []
    chosen_set: set[str] = set(exclude_cf_ids)
    used_primary_tags: set[str] = set()

    def _choose_from(candidates: list[tuple]) -> tuple | None:
        if not candidates:
            return None
        rng.shuffle(candidates)
        # Предпочитаем задачи с новым главным тегом и большим числом тестов
        candidates.sort(
            key=lambda r: (
                1 if (r[2] and r[2][0] in used_primary_tags) else 0,
                0 if (r[3] or 0) >= 20 else 1,
            )
        )
        return candidates[0]

    for lo, hi in slots:
        picked = None
        search_stages = (
            (contest_pool, lo, hi, True),
            (contest_pool, lo - 100, hi + 100, True),
            (practice_fallback, lo, hi, True),
            (contest_pool, lo, hi, False),
            (practice_fallback, lo - 200, hi + 200, False),
        )
        for source_rows, r_lo, r_hi, respect_exclude in search_stages:
            cands = [
                r
                for r in source_rows
                if r_lo <= r[1] <= r_hi
                and r[0] not in chosen
                and (not respect_exclude or r[0] not in chosen_set)
            ]
            picked = _choose_from(cands)
            if picked is not None:
                break

        if picked is None:
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail="Недостаточно задач в базе для формирования раунда.",
            )

        chosen.append(picked[0])
        chosen_set.add(picked[0])
        if picked[2]:
            used_primary_tags.add(picked[2][0])

    return chosen


def _finalize_participation_locked(cur, part_row: tuple, finish_time: datetime) -> dict:
    """Финализировать уже заблокированную (FOR UPDATE) запись contest_participations."""
    (
        part_id,
        contest_id,
        user_id,
        started_at,
        ends_at,
        part_status,
        rating_before_saved,
        rating_after_saved,
        rating_delta_saved,
        solved_saved,
        penalty_saved,
        finished_saved,
    ) = part_row

    cur.execute(
        "SELECT problem_ids, mode FROM contests WHERE id = %s",
        (contest_id,),
    )
    c_row = cur.fetchone()
    problem_ids = list(c_row[0]) if c_row else []
    mode = c_row[1] if c_row else "virtual"

    if part_status == "finished":
        return {
            "participation_id": part_id,
            "contest_id": contest_id,
            "status": "finished",
            "solved_count": solved_saved,
            "penalty_min": penalty_saved,
            "rating_before": rating_before_saved,
            "rating_after": rating_after_saved,
            "rating_delta": rating_delta_saved,
            "rating_info": get_rating_info(rating_after_saved),
            "finished_at": finished_saved.isoformat() if finished_saved else None,
        }

    cur.execute(
        """
        SELECT problem_id, verdict, status, created_at
        FROM submissions
        WHERE participation_id = %s
        ORDER BY created_at ASC, id ASC
        """,
        (part_id,),
    )
    subs = cur.fetchall()
    scored = compute_participation_results(problem_ids, started_at, subs)
    solved_count = scored["solved_count"]
    penalty_min = scored["penalty_min"]

    cur.execute(
        "SELECT rating FROM problems WHERE cf_id = ANY(%s)",
        (problem_ids,),
    )
    problem_ratings = [r[0] for r in cur.fetchall()]
    while len(problem_ratings) < len(problem_ids):
        problem_ratings.append(1200)

    cur.execute(
        "SELECT rating, contests_played FROM users WHERE id = %s FOR UPDATE",
        (user_id,),
    )
    u_row = cur.fetchone()
    user_rating = u_row[0] if u_row else None
    contests_played = u_row[1] if u_row else 0

    peer_scores: list[tuple[int, int, int]] | None = None
    if mode == "scheduled":
        cur.execute(
            """
            SELECT COALESCE(cp.rating_before, u.rating, %s), cp.solved_count, cp.penalty_min
            FROM contest_participations cp
            JOIN users u ON u.id = cp.user_id
            WHERE cp.contest_id = %s AND cp.id != %s
            """,
            (INITIAL_RATING, contest_id, part_id),
        )
        peers = cur.fetchall()
        if peers:
            peer_scores = [(int(r[0]), int(r[1]), int(r[2])) for r in peers]

    r_before, r_after, r_delta = compute_elo_delta(
        rating_before=user_rating,
        contests_played=contests_played,
        solved_count=solved_count,
        problem_ratings=problem_ratings,
        peer_scores=peer_scores,
        self_penalty=penalty_min,
    )

    eff_finish = min(_ensure_utc(finish_time), _ensure_utc(ends_at))
    cur.execute(
        """
        UPDATE contest_participations
        SET status = 'finished',
            finished_at = %s,
            solved_count = %s,
            penalty_min = %s,
            rating_before = %s,
            rating_after = %s,
            rating_delta = %s
        WHERE id = %s
        """,
        (eff_finish, solved_count, penalty_min, r_before, r_after, r_delta, part_id),
    )
    cur.execute(
        """
        UPDATE users
        SET rating = %s,
            contests_played = contests_played + 1
        WHERE id = %s
        """,
        (r_after, user_id),
    )

    return {
        "participation_id": part_id,
        "contest_id": contest_id,
        "status": "finished",
        "solved_count": solved_count,
        "penalty_min": penalty_min,
        "rating_before": r_before,
        "rating_after": r_after,
        "rating_delta": r_delta,
        "rating_info": get_rating_info(r_after),
        "finished_at": eff_finish.isoformat(),
    }


def _auto_finalize_expired(cur, *, user_id: int | None = None, contest_id: int | None = None) -> int:
    where = ["status = 'active'", "ends_at <= NOW()"]
    params: list = []
    if user_id is not None:
        where.append("user_id = %s")
        params.append(user_id)
    if contest_id is not None:
        where.append("contest_id = %s")
        params.append(contest_id)

    cur.execute(
        f"""
        SELECT id, contest_id, user_id, started_at, ends_at, status,
               rating_before, rating_after, rating_delta,
               solved_count, penalty_min, finished_at
        FROM contest_participations
        WHERE {' AND '.join(where)}
        ORDER BY id ASC
        FOR UPDATE
        """,
        params,
    )
    rows = cur.fetchall()
    now = datetime.now(tz=UTC)
    for row in rows:
        _finalize_participation_locked(cur, row, now)
    return len(rows)


def start_virtual_contest(conn_factory, user_id: int, division: str) -> dict:
    if division not in DIVISIONS:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Неизвестный дивизион '{division}'. Доступны: {', '.join(DIVISIONS)}",
        )

    div_cfg = DIVISIONS[division]
    duration_min = div_cfg["duration_min"]

    with conn_factory() as conn, conn.cursor() as cur:
        _auto_finalize_expired(cur, user_id=user_id)

        cur.execute(
            """
            SELECT contest_id, id, ends_at
            FROM contest_participations
            WHERE user_id = %s AND status = 'active' AND ends_at > NOW()
            LIMIT 1
            """,
            (user_id,),
        )
        active = cur.fetchone()
        if active:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail=f"У тебя уже идёт активный раунд (#{active[0]}). Заверши его перед стартом нового.",
            )

        cur.execute(
            """
            SELECT DISTINCT problem_id FROM submissions WHERE user_id = %s
            UNION
            SELECT DISTINCT unnest(c.problem_ids)
            FROM contest_participations cp
            JOIN contests c ON c.id = cp.contest_id
            WHERE cp.user_id = %s
            """,
            (user_id, user_id),
        )
        exclude_ids = {r[0] for r in cur.fetchall() if r[0]}
        problem_ids = _pick_contest_problems(cur, division, exclude_ids)

        now = datetime.now(tz=UTC)
        ends_at = now + timedelta(minutes=duration_min)
        title = f"Виртуальный раунд · {division}"

        cur.execute(
            """
            INSERT INTO contests (title, division, mode, duration_min, starts_at, ends_at, problem_ids, created_by)
            VALUES (%s, %s, 'virtual', %s, %s, %s, %s, %s)
            RETURNING id
            """,
            (title, division, duration_min, now, ends_at, problem_ids, user_id),
        )
        contest_id = cur.fetchone()[0]

        cur.execute(
            """
            INSERT INTO contest_participations (contest_id, user_id, started_at, ends_at, status)
            VALUES (%s, %s, %s, %s, 'active')
            RETURNING id
            """,
            (contest_id, user_id, now, ends_at),
        )
        participation_id = cur.fetchone()[0]

        return {
            "contest_id": contest_id,
            "participation_id": participation_id,
            "title": title,
            "division": division,
            "mode": "virtual",
            "duration_min": duration_min,
            "starts_at": now.isoformat(),
            "ends_at": ends_at.isoformat(),
            "problem_ids": problem_ids,
        }


def create_scheduled_contest(
    conn_factory,
    *,
    title: str,
    division: str,
    starts_at: datetime,
    duration_min: int | None = None,
    problem_ids: list[str] | None = None,
    created_by: int | None = None,
) -> dict:
    if division not in DIVISIONS:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Неизвестный дивизион '{division}'. Доступны: {', '.join(DIVISIONS)}",
        )

    eff_duration = duration_min or DIVISIONS[division]["duration_min"]
    if not (15 <= eff_duration <= 300):
        raise HTTPException(status_code=400, detail="Длительность раунда должна быть от 15 до 300 минут.")

    starts_utc = _ensure_utc(starts_at)
    ends_utc = starts_utc + timedelta(minutes=eff_duration)

    with conn_factory() as conn, conn.cursor() as cur:
        if problem_ids:
            cur.execute(
                "SELECT cf_id FROM problems WHERE cf_id = ANY(%s) AND is_public = TRUE",
                (problem_ids,),
            )
            found = {r[0] for r in cur.fetchall()}
            missing = [pid for pid in problem_ids if pid not in found]
            if missing:
                raise HTTPException(
                    status_code=400,
                    detail=f"Задачи не найдены или скрыты: {', '.join(missing)}",
                )
            final_problems = list(problem_ids)
        else:
            cur.execute(
                "SELECT DISTINCT unnest(problem_ids) FROM contests WHERE mode = 'scheduled'"
            )
            used_scheduled = {r[0] for r in cur.fetchall() if r[0]}
            final_problems = _pick_contest_problems(cur, division, used_scheduled)

        cur.execute(
            """
            INSERT INTO contests (title, division, mode, duration_min, starts_at, ends_at, problem_ids, created_by)
            VALUES (%s, %s, 'scheduled', %s, %s, %s, %s, %s)
            RETURNING id
            """,
            (title.strip(), division, eff_duration, starts_utc, ends_utc, final_problems, created_by),
        )
        contest_id = cur.fetchone()[0]

        return {
            "contest_id": contest_id,
            "title": title.strip(),
            "division": division,
            "mode": "scheduled",
            "duration_min": eff_duration,
            "starts_at": starts_utc.isoformat(),
            "ends_at": ends_utc.isoformat(),
            "problem_ids": final_problems,
        }


def join_scheduled_contest(conn_factory, contest_id: int, user_id: int) -> dict:
    with conn_factory() as conn, conn.cursor() as cur:
        _auto_finalize_expired(cur, user_id=user_id)
        _auto_finalize_expired(cur, contest_id=contest_id)

        cur.execute(
            """
            SELECT id, title, division, mode, duration_min, starts_at, ends_at
            FROM contests
            WHERE id = %s
            """,
            (contest_id,),
        )
        c_row = cur.fetchone()
        if not c_row or c_row[3] != "scheduled":
            raise HTTPException(status_code=404, detail="Общий раунд не найден.")

        _cid, title, division, _mode, duration_min, starts_at, ends_at = c_row
        now = datetime.now(tz=UTC)

        cur.execute(
            """
            SELECT id, status, started_at, ends_at
            FROM contest_participations
            WHERE contest_id = %s AND user_id = %s
            """,
            (contest_id, user_id),
        )
        existing = cur.fetchone()
        if existing:
            return {
                "contest_id": contest_id,
                "participation_id": existing[0],
                "status": existing[1],
                "started_at": existing[2].isoformat(),
                "ends_at": existing[3].isoformat(),
            }

        if now < _ensure_utc(starts_at):
            raise HTTPException(status_code=400, detail="Раунд ещё не начался.")
        if now >= _ensure_utc(ends_at):
            raise HTTPException(status_code=400, detail="Раунд уже завершён.")

        cur.execute(
            """
            SELECT contest_id
            FROM contest_participations
            WHERE user_id = %s AND status = 'active' AND ends_at > NOW()
            LIMIT 1
            """,
            (user_id,),
        )
        other_active = cur.fetchone()
        if other_active:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail=f"У тебя уже идёт другой активный раунд (#{other_active[0]}). Заверши его сначала.",
            )

        part_ends = min(now + timedelta(minutes=duration_min), _ensure_utc(ends_at))
        cur.execute(
            """
            INSERT INTO contest_participations (contest_id, user_id, started_at, ends_at, status)
            VALUES (%s, %s, %s, %s, 'active')
            RETURNING id
            """,
            (contest_id, user_id, now, part_ends),
        )
        part_id = cur.fetchone()[0]
        return {
            "contest_id": contest_id,
            "participation_id": part_id,
            "title": title,
            "division": division,
            "status": "active",
            "started_at": now.isoformat(),
            "ends_at": part_ends.isoformat(),
        }


def finish_contest_participation(conn_factory, contest_id: int, user_id: int) -> dict:
    with conn_factory() as conn, conn.cursor() as cur:
        _auto_finalize_expired(cur, contest_id=contest_id)

        cur.execute(
            """
            SELECT id, contest_id, user_id, started_at, ends_at, status,
                   rating_before, rating_after, rating_delta,
                   solved_count, penalty_min, finished_at
            FROM contest_participations
            WHERE contest_id = %s AND user_id = %s
            FOR UPDATE
            """,
            (contest_id, user_id),
        )
        row = cur.fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="Участие в этом раунде не найдено.")

        return _finalize_participation_locked(cur, row, datetime.now(tz=UTC))


def list_contests(conn_factory, user_id: int | None) -> dict:
    now = datetime.now(tz=UTC)
    with conn_factory() as conn, conn.cursor() as cur:
        if user_id is not None:
            _auto_finalize_expired(cur, user_id=user_id)

        cur.execute(
            """
            SELECT c.id, c.title, c.division, c.mode, c.duration_min,
                   c.starts_at, c.ends_at, array_length(c.problem_ids, 1) AS problems_count,
                   (SELECT COUNT(*) FROM contest_participations cp WHERE cp.contest_id = c.id) AS participants_count
            FROM contests c
            WHERE c.mode = 'scheduled'
            ORDER BY c.starts_at DESC
            LIMIT 30
            """
        )
        scheduled_rows = cur.fetchall()

        my_part_by_contest: dict[int, dict] = {}
        my_participations: list[dict] = []
        active_contest_id: int | None = None

        if user_id is not None:
            cur.execute(
                """
                SELECT cp.id, cp.contest_id, c.title, c.division, c.mode,
                       cp.status, cp.started_at, cp.ends_at, cp.finished_at,
                       cp.solved_count, cp.penalty_min,
                       cp.rating_before, cp.rating_after, cp.rating_delta,
                       array_length(c.problem_ids, 1) AS total_problems
                FROM contest_participations cp
                JOIN contests c ON c.id = cp.contest_id
                WHERE cp.user_id = %s
                ORDER BY cp.started_at DESC
                LIMIT 30
                """,
                (user_id,),
            )
            for r in cur.fetchall():
                item = {
                    "participation_id": r[0],
                    "contest_id": r[1],
                    "title": r[2],
                    "division": r[3],
                    "mode": r[4],
                    "status": r[5],
                    "started_at": r[6].isoformat() if r[6] else None,
                    "ends_at": r[7].isoformat() if r[7] else None,
                    "finished_at": r[8].isoformat() if r[8] else None,
                    "solved_count": r[9],
                    "penalty_min": r[10],
                    "rating_before": r[11],
                    "rating_after": r[12],
                    "rating_delta": r[13],
                    "total_problems": r[14] or 0,
                }
                my_participations.append(item)
                my_part_by_contest[r[1]] = item
                if r[5] == "active" and active_contest_id is None:
                    active_contest_id = r[1]

        scheduled: list[dict] = []
        for r in scheduled_rows:
            cid, title, division, mode, duration_min, starts_at, ends_at, p_cnt, part_cnt = r
            starts_utc = _ensure_utc(starts_at)
            ends_utc = _ensure_utc(ends_at)
            if now < starts_utc:
                phase = "upcoming"
            elif now < ends_utc:
                phase = "live"
            else:
                phase = "finished"

            my_p = my_part_by_contest.get(cid)
            scheduled.append(
                {
                    "contest_id": cid,
                    "title": title,
                    "division": division,
                    "mode": mode,
                    "duration_min": duration_min,
                    "starts_at": starts_utc.isoformat(),
                    "ends_at": ends_utc.isoformat(),
                    "problems_count": p_cnt or 0,
                    "participants_count": int(part_cnt or 0),
                    "phase": phase,
                    "joined": my_p is not None,
                    "my_status": my_p["status"] if my_p else None,
                }
            )

        divisions = [
            {
                "division": d["division"],
                "duration_min": d["duration_min"],
                "problems_count": len(d["slots"]),
                "rating_range": d["rating_range"],
                "description": d["description"],
            }
            for d in DIVISIONS.values()
        ]

        return {
            "server_now": now.isoformat(),
            "active_contest_id": active_contest_id,
            "divisions": divisions,
            "scheduled": scheduled,
            "my_participations": my_participations,
        }


def get_contest_detail(conn_factory, contest_id: int, user_id: int | None) -> dict:
    now = datetime.now(tz=UTC)
    with conn_factory() as conn, conn.cursor() as cur:
        _auto_finalize_expired(cur, contest_id=contest_id)

        cur.execute(
            """
            SELECT id, title, division, mode, duration_min, starts_at, ends_at, problem_ids, created_by
            FROM contests
            WHERE id = %s
            """,
            (contest_id,),
        )
        c_row = cur.fetchone()
        if not c_row:
            raise HTTPException(status_code=404, detail="Раунд не найден.")

        cid, title, division, mode, duration_min, starts_at, ends_at, problem_ids, created_by = c_row
        problem_ids = list(problem_ids or [])

        part_row = None
        if user_id is not None:
            cur.execute(
                """
                SELECT id, started_at, ends_at, finished_at, status,
                       solved_count, penalty_min, rating_before, rating_after, rating_delta
                FROM contest_participations
                WHERE contest_id = %s AND user_id = %s
                """,
                (contest_id, user_id),
            )
            part_row = cur.fetchone()

        if mode == "virtual" and (user_id is None or (created_by != user_id and part_row is None)):
            raise HTTPException(status_code=404, detail="Раунд не найден.")

        starts_utc = _ensure_utc(starts_at)
        ends_utc = _ensure_utc(ends_at)
        if now < starts_utc:
            phase = "upcoming"
        elif now < ends_utc:
            phase = "live"
        else:
            phase = "finished"

        # Не раскрываем задачи общего раунда до его старта
        can_see_problems = mode == "virtual" or phase != "upcoming"
        problems_payload: list[dict] = []
        participation_payload = None
        ai_locked = False

        if part_row is not None:
            (
                p_id,
                p_started,
                p_ends,
                p_finished,
                p_status,
                p_solved,
                p_penalty,
                r_before,
                r_after,
                r_delta,
            ) = part_row

            p_ends_utc = _ensure_utc(p_ends)
            remaining_sec = max(0, int((p_ends_utc - now).total_seconds())) if p_status == "active" else 0
            ai_locked = p_status == "active" and remaining_sec > 0

            cur.execute(
                """
                SELECT problem_id, verdict, status, created_at
                FROM submissions
                WHERE participation_id = %s
                ORDER BY created_at ASC, id ASC
                """,
                (p_id,),
            )
            subs = cur.fetchall()
            scored = compute_participation_results(problem_ids, p_started, subs)

            # Для режима дорешивания также отмечаем задачи, решённые после финиша раунда
            upsolved_set: set[str] = set()
            if p_status == "finished" and problem_ids:
                cur.execute(
                    """
                    SELECT DISTINCT problem_id
                    FROM submissions
                    WHERE user_id = %s AND problem_id = ANY(%s) AND verdict = 'OK'
                    """,
                    (user_id, problem_ids),
                )
                upsolved_set = {r[0] for r in cur.fetchall()}

            participation_payload = {
                "participation_id": p_id,
                "status": p_status,
                "started_at": _ensure_utc(p_started).isoformat(),
                "ends_at": p_ends_utc.isoformat(),
                "finished_at": _ensure_utc(p_finished).isoformat() if p_finished else None,
                "remaining_sec": remaining_sec,
                "solved_count": scored["solved_count"] if p_status == "active" else p_solved,
                "penalty_min": scored["penalty_min"] if p_status == "active" else p_penalty,
                "rating_before": r_before,
                "rating_after": r_after,
                "rating_delta": r_delta,
                "rating_info": get_rating_info(r_after) if r_after is not None else None,
            }
        else:
            scored = {"problems": {}}
            upsolved_set = set()

        if can_see_problems and problem_ids:
            cur.execute(
                """
                SELECT cf_id, name_ru, name_en, rating, tests_count, time_limit_ms, memory_limit_mb
                FROM problems
                WHERE cf_id = ANY(%s)
                """,
                (problem_ids,),
            )
            meta_map = {r[0]: r for r in cur.fetchall()}
            for idx, cf_id in enumerate(problem_ids):
                letter = SLOT_LETTERS[idx] if idx < len(SLOT_LETTERS) else str(idx + 1)
                m = meta_map.get(cf_id)
                cell = scored["problems"].get(cf_id, {})
                solved_in_contest = bool(cell.get("solved"))
                problems_payload.append(
                    {
                        "letter": letter,
                        "cf_id": cf_id,
                        "name_ru": m[1] if m else None,
                        "name_en": m[2] if m else cf_id,
                        "rating": m[3] if m else None,
                        "tests_count": m[4] if m else 0,
                        "time_limit_ms": m[5] if m else 1000,
                        "memory_limit_mb": m[6] if m else 256,
                        "solved": solved_in_contest,
                        "upsolved": (not solved_in_contest) and (cf_id in upsolved_set),
                        "wrong_attempts": cell.get("wrong_attempts", 0),
                        "solve_min": cell.get("solve_min"),
                        "pending": bool(cell.get("pending")),
                        "badge": cell.get("badge", "."),
                    }
                )

        return {
            "contest_id": cid,
            "title": title,
            "division": division,
            "mode": mode,
            "phase": phase,
            "duration_min": duration_min,
            "starts_at": starts_utc.isoformat(),
            "ends_at": ends_utc.isoformat(),
            "server_now": now.isoformat(),
            "ai_locked": ai_locked,
            "can_upsolve": part_row is not None and not ai_locked,
            "participation": participation_payload,
            "problems": problems_payload,
        }


def get_contest_standings(conn_factory, contest_id: int, user_id: int | None) -> dict:
    with conn_factory() as conn, conn.cursor() as cur:
        _auto_finalize_expired(cur, contest_id=contest_id)

        cur.execute(
            "SELECT id, title, division, mode, problem_ids, created_by FROM contests WHERE id = %s",
            (contest_id,),
        )
        c_row = cur.fetchone()
        if not c_row:
            raise HTTPException(status_code=404, detail="Раунд не найден.")

        cid, title, division, mode, problem_ids, created_by = c_row
        problem_ids = list(problem_ids or [])

        cur.execute(
            """
            SELECT cp.id, cp.user_id, u.username, u.rating,
                   cp.started_at, cp.status, cp.rating_before, cp.rating_after, cp.rating_delta
            FROM contest_participations cp
            JOIN users u ON u.id = cp.user_id
            WHERE cp.contest_id = %s
            ORDER BY cp.started_at ASC
            """,
            (contest_id,),
        )
        part_rows = cur.fetchall()

        if mode == "virtual":
            participant_uids = {r[1] for r in part_rows}
            if user_id is None or (created_by != user_id and user_id not in participant_uids):
                raise HTTPException(status_code=404, detail="Раунд не найден.")

        part_ids = [r[0] for r in part_rows]
        subs_by_part: dict[int, list[tuple]] = defaultdict(list)
        if part_ids:
            cur.execute(
                """
                SELECT participation_id, problem_id, verdict, status, created_at
                FROM submissions
                WHERE participation_id = ANY(%s)
                ORDER BY created_at ASC, id ASC
                """,
                (part_ids,),
            )
            for pid, cf_id, verdict, sub_status, created_at in cur.fetchall():
                subs_by_part[pid].append((cf_id, verdict, sub_status, created_at))

        entries: list[dict] = []
        for p_id, uid, username, u_rating, started_at, p_status, r_before, r_after, r_delta in part_rows:
            scored = compute_participation_results(problem_ids, started_at, subs_by_part.get(p_id, []))
            display_rating = r_after if r_after is not None else u_rating
            entries.append(
                {
                    "user_id": uid,
                    "username": username,
                    "rating_info": get_rating_info(display_rating),
                    "status": p_status,
                    "solved_count": scored["solved_count"],
                    "penalty_min": scored["penalty_min"],
                    "rating_before": r_before,
                    "rating_after": r_after,
                    "rating_delta": r_delta,
                    "started_at": _ensure_utc(started_at).isoformat(),
                    "problems": [scored["problems"][cf_id] for cf_id in problem_ids],
                }
            )

        entries.sort(key=lambda x: (-x["solved_count"], x["penalty_min"], x["started_at"]))
        for rank_idx, entry in enumerate(entries, start=1):
            entry["place"] = rank_idx

        letters = [
            {"letter": SLOT_LETTERS[i] if i < len(SLOT_LETTERS) else str(i + 1), "cf_id": cf_id}
            for i, cf_id in enumerate(problem_ids)
        ]

        return {
            "contest_id": cid,
            "title": title,
            "division": division,
            "mode": mode,
            "letters": letters,
            "standings": entries,
        }


def user_can_access_contest_problem(conn_factory, user_id: int | None, cf_id: str) -> bool:
    if user_id is None:
        return False
    with conn_factory() as conn, conn.cursor() as cur:
        cur.execute(
            """
            SELECT 1
            FROM contest_participations cp
            JOIN contests c ON c.id = cp.contest_id
            WHERE cp.user_id = %s
              AND %s = ANY(c.problem_ids)
              AND c.starts_at <= NOW()
            LIMIT 1
            """,
            (user_id, cf_id),
        )
        return cur.fetchone() is not None


def resolve_submission_participation(
    conn_factory,
    user_id: int,
    cf_id: str,
    requested_participation_id: int | None,
) -> int | None:
    """Определить активное participation_id для посылки (или None для обычной/дорешивания)."""
    with conn_factory() as conn, conn.cursor() as cur:
        _auto_finalize_expired(cur, user_id=user_id)

        if requested_participation_id is not None:
            cur.execute(
                """
                SELECT cp.id, cp.status, cp.ends_at, c.problem_ids
                FROM contest_participations cp
                JOIN contests c ON c.id = cp.contest_id
                WHERE cp.id = %s AND cp.user_id = %s
                """,
                (requested_participation_id, user_id),
            )
            row = cur.fetchone()
            if not row:
                raise HTTPException(status_code=404, detail="Участие в раунде не найдено.")
            p_id, p_status, p_ends, p_problems = row
            if cf_id not in (p_problems or []):
                raise HTTPException(status_code=400, detail="Эта задача не входит в указанный раунд.")
            if p_status == "active" and _ensure_utc(p_ends) > datetime.now(tz=UTC):
                return int(p_id)
            return None

        cur.execute(
            """
            SELECT cp.id
            FROM contest_participations cp
            JOIN contests c ON c.id = cp.contest_id
            WHERE cp.user_id = %s
              AND cp.status = 'active'
              AND cp.ends_at > NOW()
              AND %s = ANY(c.problem_ids)
            LIMIT 1
            """,
            (user_id, cf_id),
        )
        active = cur.fetchone()
        return int(active[0]) if active else None


def is_ai_locked_for_submission(
    conn_factory,
    user_id: int,
    problem_id: str,
    participation_id: int | None,
) -> bool:
    """Проверить, запрещён ли ИИ-наставник прямо сейчас (активный раунд)."""
    with conn_factory() as conn, conn.cursor() as cur:
        _auto_finalize_expired(cur, user_id=user_id)

        if participation_id is not None:
            cur.execute(
                """
                SELECT 1
                FROM contest_participations
                WHERE id = %s AND status = 'active' AND ends_at > NOW()
                """,
                (participation_id,),
            )
            if cur.fetchone() is not None:
                return True

        cur.execute(
            """
            SELECT 1
            FROM contest_participations cp
            JOIN contests c ON c.id = cp.contest_id
            WHERE cp.user_id = %s
              AND cp.status = 'active'
              AND cp.ends_at > NOW()
              AND %s = ANY(c.problem_ids)
            LIMIT 1
            """,
            (user_id, problem_id),
        )
        return cur.fetchone() is not None


def get_user_rating_history(cur, user_id: int) -> list[dict]:
    cur.execute(
        """
        SELECT cp.contest_id, c.title, c.division, c.mode,
               cp.solved_count, array_length(c.problem_ids, 1) AS total_problems,
               cp.penalty_min, cp.rating_before, cp.rating_after, cp.rating_delta,
               cp.finished_at
        FROM contest_participations cp
        JOIN contests c ON c.id = cp.contest_id
        WHERE cp.user_id = %s AND cp.status = 'finished'
        ORDER BY cp.finished_at ASC, cp.id ASC
        """,
        (user_id,),
    )
    return [
        {
            "contest_id": r[0],
            "title": r[1],
            "division": r[2],
            "mode": r[3],
            "solved_count": r[4],
            "total_problems": r[5] or 0,
            "penalty_min": r[6],
            "rating_before": r[7],
            "rating_after": r[8],
            "rating_delta": r[9],
            "finished_at": _ensure_utc(r[10]).isoformat() if r[10] else None,
        }
        for r in cur.fetchall()
    ]
