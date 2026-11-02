"""Нормализатор кода — чистит мусор от Telegram и редакторов.

НЕ исправляет логические ошибки (лишние скобки, забытые `;`).
Это задача AI-наставника — указать на них ученику.
"""

import re
import unicodedata

CYRILLIC_LOOKALIKE = {
    "а": "a", "А": "A",
    "е": "e", "Е": "E",
    "о": "o", "О": "O",
    "р": "p", "Р": "P",
    "с": "c", "С": "C",
    "у": "y", "У": "Y",
    "х": "x", "Х": "X",
    "к": "k", "К": "K",
    "м": "m", "М": "M",
    "т": "t", "Т": "T",
    "в": "b", "В": "B",
    "н": "h", "Н": "H"
}

def normalize_code(code: str) -> str:
    """Чистит код от мусора, не меняя логику."""

    code = code.lstrip("\ufeff")

    for ch in ("\u00a0", "\u2007", "\u202f"):
        code = code.replace(ch, " ")

    code = code.replace("\u201c", '"').replace("\u201d", '"')
    code = code.replace("\u2018", "'").replace("\u2019", "'")
    code = code.replace("\u00ab", '"').replace("\u00bb", '"')
    code = code.replace("\u2014", "-").replace("\u2013", "-")
    code = code.replace("\u00b4", "`")

    for ch in ("\u200b", "\u200c", "\u200d", "\u2060"):
        code = code.replace(ch, "")

    code = unicodedata.normalize("NFKC", code)

    code = re.sub(r"\\([_*\[\]()#`~.>+\-])", r"\1", code)

    code = "".join(CYRILLIC_LOOKALIKE.get(ch, ch) for ch in code)

    code = code.replace("\r\n", "\n").replace("\r", "\n")

    code = "\n".join(line.rstrip() for line in code.split("\n"))

    code = re.sub(r"\n{3,}", "\n\n", code)

    return code.strip() + "\n"

if __name__ == "__main__":
    samples = [
        '#include <iostream>\\nint main() {\\n  std::cout << "hi";\\n}',
        "#include <iostream>\u00a0\nint main(){ return 0; }   ",
        "int mаin() { return 0; }",
        '#include <iostream>\nint main() { std::cout << "hi"; }',
    ]

    for i, s in enumerate(samples, 1):
        print(f"=== Sample {i} ===")
        print(f"BEFORE: {s!r}")
        print(f"AFTER:  {normalize_code(s)!r}")
        print()