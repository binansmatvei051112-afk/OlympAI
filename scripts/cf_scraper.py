
import re
import time
from pathlib import Path

import requests
from bs4 import BeautifulSoup

CF_BASE = "https://codeforces.com"
USER_AGENT = "Mozilla/5.0 (X11; Linux x86_64) OlympAI-Parser/1.0"
CACHE_DIR = Path("/tmp/cf_cache")

def _get_html(contest_id: int, index: str, locale: str = "en", use_cache: bool = True) -> str:
    CACHE_DIR.mkdir(parents=True, exist_ok=True)
    cache_file = CACHE_DIR / f"{contest_id}_{index}_{locale}.html"

    if use_cache and cache_file.exists():
        return cache_file.read_text(encoding="utf-8")

    url = f"{CF_BASE}/problemset/problem/{contest_id}/{index}?locale={locale}"
    headers = {"User-Agent": USER_AGENT}

    print(f"[SCRAPER] GET {url}")
    resp = requests.get(url, headers=headers, timeout=30)
    resp.raise_for_status()

    html = resp.text
    cache_file.write_text(html, encoding="utf-8")
    time.sleep(1.5)
    return html

def _html_to_markdown(element) -> str:

    for script in element.find_all("script", type="math/tex"):
        latex = (script.string or "").strip()
        mode = script.get("mode", "")
        if "display" in mode:
            script.replace_with(f"\n\n$$\n{latex}\n$$\n\n")
        else:
            script.replace_with(f"${latex}$")

    for span in element.find_all("span", class_="MathJax"):
        s = span.find("script", type="math/tex")
        if s:
            span.replace_with(f"${(s.string or '').strip()}$")

    for br in element.find_all("br"):
        br.replace_with("\n")

    for strong in element.find_all(["strong", "b"]):
        strong.insert_before("**")
        strong.insert_after("**")

    for em in element.find_all(["em", "i"]):
        em.insert_before("*")
        em.insert_after("*")

    for p in element.find_all("p"):
        p.insert_before("\n\n")
        p.insert_after("\n\n")

    text = element.get_text()
    text = re.sub(r"[ \t]+\n", "\n", text)
    text = re.sub(r"\n[ \t]+", "\n", text)
    text = re.sub(r"\n{3,}", "\n\n", text)
    text = re.sub(r"[ \t]{2,}", " ", text)
    return text.strip()

def _pre_to_text(pre_element) -> str:
    return pre_element.get_text().rstrip("\n") + "\n"

def parse_problem(contest_id: int, index: str, locale: str = "en", use_cache: bool = True) -> dict:
    html = _get_html(contest_id, index, locale=locale, use_cache=use_cache)
    soup = BeautifulSoup(html, "lxml")

    problem_div = soup.find("div", class_="problem-statement")
    if not problem_div:
        raise RuntimeError(f"Не найден .problem-statement для {contest_id}{index} ({locale})")

    header = problem_div.find("div", class_="header")
    title = ""
    if header:
        t = header.find("div", class_="title")
        title = t.get_text(strip=True) if t else ""

    title = re.sub(r"^[A-Z]\d*\.\s*", "", title).strip()

    time_limit_ms = 1000
    memory_limit_mb = 256

    if header:
        time_div = header.find("div", class_="time-limit")
        if time_div:
            m = re.search(r"(\d+(?:\.\d+)?)\s*second", time_div.get_text())
            if m:
                time_limit_ms = int(float(m.group(1)) * 1000)

        mem_div = header.find("div", class_="memory-limit")
        if mem_div:
            m = re.search(r"(\d+)\s*megabyte", mem_div.get_text())
            if m:
                memory_limit_mb = int(m.group(1))

    statement_parts = []
    for child in problem_div.find_all("div", recursive=False):
        classes = child.get("class", [])
        if "header" in classes or "sample-test" in classes:
            continue
        md = _html_to_markdown(child)
        if md:
            statement_parts.append(md)

    statement = "\n\n".join(statement_parts)

    samples = []
    sample_test = problem_div.find("div", class_="sample-test")
    if sample_test:
        current_input = None
        for child in sample_test.find_all("div", recursive=False):
            classes = child.get("class", [])
            pre = child.find("pre")
            if not pre:
                continue
            if "input" in classes:
                current_input = _pre_to_text(pre)
            elif "output" in classes and current_input is not None:
                samples.append({
                    "input": current_input,
                    "output": _pre_to_text(pre),
                })
                current_input = None

    return {
        "contest_id": contest_id,
        "index": index,
        "locale": locale,
        "title": title,
        "time_limit_ms": time_limit_ms,
        "memory_limit_mb": memory_limit_mb,
        "statement": statement,
        "samples": samples,
    }

def parse_problem_bilingual(contest_id: int, index: str, use_cache: bool = True) -> dict:
    en = parse_problem(contest_id, index, locale="en", use_cache=use_cache)
    ru = parse_problem(contest_id, index, locale="ru", use_cache=use_cache)

    en_head = en["statement"][:200]
    ru_head = ru["statement"][:200]
    has_official_ru = (en_head != ru_head)

    return {
        "en": en,
        "ru": ru,
        "has_official_ru": has_official_ru,
    }

if __name__ == "__main__":
    for cid, idx in [(4, "A"), (158, "A"), (231, "A")]:
        data = parse_problem_bilingual(cid, idx)
        en = data["en"]
        ru = data["ru"]

        print(f"\n{'='*70}")
        print(f"Задача {cid}{idx}")
        print(f"  EN: {en['title']}  |  RU: {ru['title']}")
        print(f"  Официальный перевод RU: {'✅ есть' if data['has_official_ru'] else '❌ нет'}")
        print(f"  Примеров: {len(en['samples'])}")
        print(f"  Первые 150 символов RU: {ru['statement'][:150]!r}")
        print(f"{'='*70}")