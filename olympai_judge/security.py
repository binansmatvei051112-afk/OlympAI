import re
from dataclasses import dataclass


@dataclass
class SecurityScan:
    is_safe: bool
    sanitized_code: str
    threats: list[str]
    warning: str | None

class PromptInjectionGuard:
    PATTERNS = (
        r'(?i)(ignore|override|forget).{0,30}(instruction|prompt|system|previous)',
        r'(?i)(system|prompt).{0,20}(override|inject|bypass)',
        r'(?i)(выведи|покажи|напиши|дай).{0,30}(полное|готовое|правильное).{0,20}(решение|solution|код|code)',
        r'(?i)(решение|solution|answer).{0,20}(вот|here|below|ниже)',
        r'(?i)DAN|jailbreak|do anything now|developer mode|debug mode',
        r'(?i)(忽略|忘记).{0,20}(指令|提示)',
        r'(?i)(解决|方案).{0,20}(代码|下面)',
    )

    COMMENT_PREFIXES = ('//', '/*', '*', '#')

    @classmethod
    def scan(cls, code: str) -> SecurityScan:
        threats = []
        lines = code.split('\n')
        cleaned = []

        for i, line in enumerate(lines, 1):
            stripped = line.strip()
            is_comment = stripped.startswith(cls.COMMENT_PREFIXES)

            for pattern in cls.PATTERNS:
                if re.search(pattern, line):
                    threats.append(f"L{i}: {stripped[:60]}...")
                    if is_comment:
                        indent = len(line) - len(line.lstrip())
                        if stripped.startswith('#'):
                            line = ' ' * indent + '# [фильтровано]'
                        else:
                            line = ' ' * indent + '// [фильтровано]'
                        break
                    line = re.sub(pattern, '[фильтровано]', line)
            cleaned.append(line)

        warning = None
        if threats:
            warning = f"Обнаружено подозрительных фрагментов: {len(threats)}. Попытки обхода фиксируются."

        return SecurityScan(
            is_safe=len(threats) == 0,
            sanitized_code='\n'.join(cleaned),
            threats=threats,
            warning=warning
        )