

import requests

CF_API_BASE = "https://codeforces.com/api"

def _api_get(method: str, params: dict | None = None) -> dict:
    url = f"{CF_API_BASE}/{method}"
    response = requests.get(url, params=params or {}, timeout=30)
    response.raise_for_status()

    data = response.json()
    if data.get("status") != "OK":
        raise RuntimeError(f"CF API FAILED: {data.get('comment')}")
    return data["result"]

def fetch_problemset() -> tuple[list[dict], dict[str, int]]:
    print(f"[CF API] Запрашиваю {CF_API_BASE}/problemset.problems...")
    result = _api_get("problemset.problems")

    problems = result["problems"]
    stats = result["problemStatistics"]

    statistics: dict[str, int] = {}
    for s in stats:
        key = f"{s['contestId']}{s['index']}"
        statistics[key] = s.get("solvedCount", 0)

    print(f"[CF API] Получено задач: {len(problems)}")
    print(f"[CF API] Получено статистик: {len(statistics)}")
    return problems, statistics

def filter_problems(
    problems: list[dict],
    statistics: dict[str, int],
    rating_min: int = 800,
    rating_max: int = 1400,
    allowed_tags: list[str] | None = None,
    exclude_tags: list[str] | None = None,
) -> list[dict]:
    if allowed_tags is None:
        allowed_tags = [
            "implementation", "math", "sortings", "binary search",
            "greedy", "dp", "graphs", "strings", "brute force",
        ]
    if exclude_tags is None:
        exclude_tags = [
            "fft", "matrices", "flows", "geometry", "number theory",
            "probabilities", "interactive", "*special", "games",
            "chinese remainder theorem", "meet-in-the-middle",
        ]

    filtered = []
    for p in problems:
        rating = p.get("rating")
        if rating is None or not (rating_min <= rating <= rating_max):
            continue

        if p.get("type") != "PROGRAMMING":
            continue

        tags = p.get("tags", [])
        if not any(tag in allowed_tags for tag in tags):
            continue
        if any(tag in exclude_tags for tag in tags):
            continue

        cf_id = f"{p['contestId']}{p['index']}"
        p["cf_id"] = cf_id
        p["solved_count"] = statistics.get(cf_id, 0)
        filtered.append(p)

    filtered.sort(key=lambda x: x["solved_count"], reverse=True)
    print(f"[CF FILTER] После фильтрации (rating {rating_min}-{rating_max}): {len(filtered)} задач")
    return filtered

if __name__ == "__main__":
    problems, stats = fetch_problemset()
    filtered = filter_problems(problems, stats, rating_min=800, rating_max=1400)

    print("\n=== Топ-15 популярных задач (rating 800-1400) ===\n")
    print(f"{'CF ID':<8} {'Rating':<8} {'Solved':<10} {'Name'}")
    print("-" * 70)
    for p in filtered[:15]:
        print(f"{p['cf_id']:<8} {p['rating']:<8} {p['solved_count']:<10} {p['name']}")

    print(f"\nВсего подходящих задач: {len(filtered)}")
    print("\nПервые 300 пойдут в базу (самые популярные).")