const CPP_KEYWORDS = new Set([
  'alignas', 'alignof', 'auto', 'bool', 'break', 'case', 'catch', 'char', 'class',
  'const', 'constexpr', 'consteval', 'continue', 'default', 'delete', 'do', 'double',
  'else', 'enum', 'explicit', 'extern', 'false', 'float', 'for', 'friend', 'goto',
  'if', 'inline', 'int', 'long', 'mutable', 'namespace', 'new', 'noexcept', 'nullptr',
  'operator', 'private', 'protected', 'public', 'register', 'return', 'short', 'signed',
  'sizeof', 'static', 'struct', 'switch', 'template', 'this', 'throw', 'true', 'try',
  'typedef', 'typename', 'union', 'unsigned', 'using', 'virtual', 'void', 'volatile',
  'while',
]);

const CPP_TYPES = new Set([
  'std', 'cin', 'cout', 'cerr', 'endl', 'ios', 'string', 'vector', 'pair', 'tuple',
  'map', 'unordered_map', 'set', 'unordered_set', 'multiset', 'queue', 'priority_queue',
  'stack', 'deque', 'array', 'bitset', 'list', 'sort', 'reverse', 'min', 'max', 'swap',
  'abs', 'gcd', 'lcm', 'lower_bound', 'upper_bound', 'push_back', 'emplace_back',
  'size_t', 'int64_t', 'uint64_t', 'int32_t', 'll', 'ull', 'vi', 'pii',
]);

const PY_KEYWORDS = new Set([
  'and', 'as', 'assert', 'async', 'await', 'break', 'class', 'continue', 'def', 'del',
  'elif', 'else', 'except', 'False', 'finally', 'for', 'from', 'global', 'if', 'import',
  'in', 'is', 'lambda', 'None', 'nonlocal', 'not', 'or', 'pass', 'raise', 'return',
  'True', 'try', 'while', 'with', 'yield',
]);

const PY_BUILTINS = new Set([
  'abs', 'all', 'any', 'bin', 'bool', 'chr', 'dict', 'divmod', 'enumerate', 'filter',
  'float', 'hex', 'input', 'int', 'isinstance', 'len', 'list', 'map', 'max', 'min',
  'oct', 'ord', 'pow', 'print', 'range', 'reversed', 'round', 'set', 'sorted', 'str',
  'sum', 'tuple', 'type', 'zip', 'sys', 'math', 'bisect', 'heapq', 'collections',
  'deque', 'defaultdict', 'Counter', '__name__', '__main__',
]);

const CPP_TOKEN_RE =
  /(\/\/[^\n]*|\/\*[\s\S]*?\*\/|^[ \t]*#[ \t]*[a-zA-Z_]\w*(?:[ \t]*<[^>\n]+>)?|"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'|\b0[xX][0-9a-fA-F]+[uUlL]*\b|\b\d+(?:\.\d+)?(?:[eE][+-]?\d+)?[uUlLfF]*\b|\b[a-zA-Z_]\w*\b)/gm;

const PY_TOKEN_RE =
  /(#[^\n]*|"""[\s\S]*?"""|'''[\s\S]*?'''|[fFrRbBuU]?"(?:\\.|[^"\\\n])*"|[fFrRbBuU]?'(?:\\.|[^'\\\n])*'|\b0[xXbBoO][0-9a-fA-F_]+\b|\b\d+(?:\.\d+)?(?:[eE][+-]?\d+)?\b|\b[a-zA-Z_]\w*\b)/g;

export function tokenizeCode(code, language) {
  if (!code) return [];
  const isPython = language === 'python' || language === 'py';
  const regex = isPython ? PY_TOKEN_RE : CPP_TOKEN_RE;
  regex.lastIndex = 0;

  const tokens = [];
  let lastIndex = 0;
  let match;

  while ((match = regex.exec(code)) !== null) {
    if (match.index > lastIndex) {
      tokens.push({ type: 'plain', value: code.slice(lastIndex, match.index) });
    }
    const text = match[0];
    let type = 'plain';

    if (isPython) {
      if (text.startsWith('#')) {
        type = 'comment';
      } else if (
        text.startsWith('"') ||
        text.startsWith("'") ||
        /^[fFrRbBuU]["']/.test(text)
      ) {
        type = 'string';
      } else if (/^\d/.test(text)) {
        type = 'number';
      } else if (PY_KEYWORDS.has(text)) {
        type = 'kw';
      } else if (PY_BUILTINS.has(text)) {
        type = 'type';
      }
    } else {
      if (text.startsWith('//') || text.startsWith('/*')) {
        type = 'comment';
      } else if (text.trimStart().startsWith('#')) {
        type = 'preproc';
      } else if (text.startsWith('"') || text.startsWith("'")) {
        type = 'string';
      } else if (/^\d/.test(text)) {
        type = 'number';
      } else if (CPP_KEYWORDS.has(text)) {
        type = 'kw';
      } else if (CPP_TYPES.has(text)) {
        type = 'type';
      }
    }

    tokens.push({ type, value: text });
    lastIndex = regex.lastIndex;
  }

  if (lastIndex < code.length) {
    tokens.push({ type: 'plain', value: code.slice(lastIndex) });
  }

  return tokens;
}
