const LATEX_SYMBOLS = [
  [/\\leq|\\le(?![a-zA-Z])/g, '≤'],
  [/\\geq|\\ge(?![a-zA-Z])/g, '≥'],
  [/\\neq|\\ne(?![a-zA-Z])/g, '≠'],
  [/\\lt(?![a-zA-Z])/g, '<'],
  [/\\gt(?![a-zA-Z])/g, '>'],
  [/\\cdot(?![a-zA-Z])/g, '·'],
  [/\\times(?![a-zA-Z])/g, '×'],
  [/\\ldots|\\dots|\\cdots/g, '…'],
  [/\\in(?![a-zA-Z])/g, '∈'],
  [/\\notin(?![a-zA-Z])/g, '∉'],
  [/\\infty(?![a-zA-Z])/g, '∞'],
  [/\\pm(?![a-zA-Z])/g, '±'],
  [/\\rightarrow|\\to(?![a-zA-Z])/g, '→'],
  [/\\leftarrow(?![a-zA-Z])/g, '←'],
  [/\\leftrightarrow/g, '↔'],
  [/\\Rightarrow/g, '⇒'],
  [/\\lfloor/g, '⌊'],
  [/\\rfloor/g, '⌋'],
  [/\\lceil/g, '⌈'],
  [/\\rceil/g, '⌉'],
  [/\\oplus/g, '⊕'],
  [/\\sum(?![a-zA-Z])/g, '∑'],
  [/\\prod(?![a-zA-Z])/g, '∏'],
  [/\\bmod(?![a-zA-Z])/g, ' mod '],
  [/\\pmod\{([^}]+)\}/g, ' (mod $1)'],
  [/\\text\{([^}]*)\}/g, '$1'],
  [/\\texttt\{([^}]*)\}/g, '$1'],
  [/\\textbf\{([^}]*)\}/g, '$1'],
  [/\\mathrm\{([^}]*)\}/g, '$1'],
  [/\\operatorname\{([^}]*)\}/g, '$1'],
  [/\\sqrt\{([^}]+)\}/g, '√($1)'],
  [/\\frac\{([^}]+)\}\{([^}]+)\}/g, '($1)/($2)'],
  [/\\left|\\right/g, ''],
  [/\\,/g, ' '],
  [/\\;/g, ' '],
  [/\\:/g, ' '],
  [/\\!/g, ''],
  [/\\([{}%_$#&])/g, '$1'],
];

function cleanLatexText(raw) {
  let text = raw.trim();
  for (const [pattern, replacement] of LATEX_SYMBOLS) {
    text = text.replace(pattern, replacement);
  }
  text = text.replace(/\\[a-zA-Z]+/g, '');
  text = text.replace(/[{}]/g, '');
  return text.replace(/\s+/g, ' ').trim();
}

/**
 * Parses a single LaTeX math string into lightweight tokens:
 * { type: 'text' | 'sub' | 'sup', value: string }
 */
export function tokenizeMath(rawMath) {
  let prepared = rawMath.trim();
  for (const [pattern, replacement] of LATEX_SYMBOLS) {
    prepared = prepared.replace(pattern, replacement);
  }

  const tokens = [];
  const regex = /([_^])(?:\{([^}]+)\}|([a-zA-Z0-9+-]))/g;
  let lastIndex = 0;
  let match;

  while ((match = regex.exec(prepared)) !== null) {
    if (match.index > lastIndex) {
      const plain = cleanLatexText(prepared.slice(lastIndex, match.index));
      if (plain) tokens.push({ type: 'text', value: plain });
    }
    const kind = match[1] === '_' ? 'sub' : 'sup';
    const content = cleanLatexText(match[2] ?? match[3] ?? '');
    if (content) tokens.push({ type: kind, value: content });
    lastIndex = regex.lastIndex;
  }

  if (lastIndex < prepared.length) {
    const tail = cleanLatexText(prepared.slice(lastIndex));
    if (tail) tokens.push({ type: 'text', value: tail });
  }

  if (tokens.length === 0) {
    tokens.push({ type: 'text', value: cleanLatexText(rawMath) });
  }
  return tokens;
}

/**
 * Splits plain text into text, bold (**...**), and italic/variable (*...*) segments.
 */
function splitInlineMarkdown(text) {
  const parts = [];
  const regex = /\*\*([^*\n]+?)\*\*|\*([^\s*\n](?:[^*\n]*?[^\s*\n])?)\*/g;
  let lastIndex = 0;
  let match;

  while ((match = regex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      parts.push({ type: 'text', value: text.slice(lastIndex, match.index) });
    }
    if (match[1] !== undefined) {
      parts.push({ type: 'bold', value: match[1] });
    } else if (match[2] !== undefined) {
      parts.push({ type: 'italic', value: match[2] });
    }
    lastIndex = regex.lastIndex;
  }

  if (lastIndex < text.length) {
    parts.push({ type: 'text', value: text.slice(lastIndex) });
  }

  return parts;
}

/**
 * Splits a paragraph string into plain text, markdown emphasis, and inline math ($$$...$$$).
 */
export function splitMathParagraph(paragraph) {
  const parts = [];
  const regex = /\$\$\$([\s\S]+?)\$\$\$/g;
  let lastIndex = 0;
  let match;

  while ((match = regex.exec(paragraph)) !== null) {
    if (match.index > lastIndex) {
      parts.push(...splitInlineMarkdown(paragraph.slice(lastIndex, match.index)));
    }
    parts.push({ type: 'math', tokens: tokenizeMath(match[1]) });
    lastIndex = regex.lastIndex;
  }

  if (lastIndex < paragraph.length) {
    parts.push(...splitInlineMarkdown(paragraph.slice(lastIndex)));
  }

  return parts;
}

function splitParagraphs(block) {
  if (!block) return [];
  return block
    .replace(/\r\n/g, '\n')
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean);
}

function parseSamplesBlock(rawSamples) {
  if (!rawSamples) return [];
  const normalized = rawSamples
    .replace(/\r\n/g, '\n')
    .replace(/^(?:Примеры|Пример|Examples|Example)\s*/i, '')
    .trim();

  const sampleRegex =
    /(?:Входные данные|Input)\s*([\s\S]*?)(?:Выходные данные|Output)\s*([\s\S]*?)(?=(?:Входные данные|Input)|$)/gi;

  const samples = [];
  let match;
  while ((match = sampleRegex.exec(normalized)) !== null) {
    const input = match[1].replace(/^\n+|\n+$/g, '');
    const output = match[2].replace(/^\n+|\n+$/g, '');
    if (input || output) {
      samples.push({ input, output });
    }
  }
  return samples;
}

/**
 * Parses a raw Codeforces markdown statement into structured sections:
 * { body, inputSpec, outputSpec, samples, note }
 */
export function parseStatement(rawText) {
  if (!rawText || !rawText.trim()) {
    return { body: [], inputSpec: [], outputSpec: [], samples: [], note: [] };
  }

  const text = rawText.replace(/\r\n/g, '\n').trim();

  let beforeNote = text;
  let noteBlock = '';
  const noteMatch = text.match(/\n(?:Примечание|Примечания|Note|Notes)\s*\n([\s\S]*)$/i);
  if (noteMatch) {
    beforeNote = text.slice(0, noteMatch.index).trim();
    noteBlock = noteMatch[1].trim();
  }

  let beforeSamples = beforeNote;
  let samplesBlock = '';
  const samplesMatch = beforeNote.match(/\n(?:Примеры|Пример|Examples|Example)(?=Входные данные|Input|\s|\n)([\s\S]*)$/i);
  if (samplesMatch) {
    beforeSamples = beforeNote.slice(0, samplesMatch.index).trim();
    samplesBlock = samplesMatch[0].trim();
  }

  let beforeOutput = beforeSamples;
  let outputBlock = '';
  const outputMatch = beforeSamples.match(/\n(?:Выходные данные|Output)\s*\n([\s\S]*)$/i);
  if (outputMatch) {
    beforeOutput = beforeSamples.slice(0, outputMatch.index).trim();
    outputBlock = outputMatch[1].trim();
  }

  let bodyBlock = beforeOutput;
  let inputBlock = '';
  const inputMatch = beforeOutput.match(/\n(?:Входные данные|Input)\s*\n([\s\S]*)$/i);
  if (inputMatch) {
    bodyBlock = beforeOutput.slice(0, inputMatch.index).trim();
    inputBlock = inputMatch[1].trim();
  }

  return {
    body: splitParagraphs(bodyBlock),
    inputSpec: splitParagraphs(inputBlock),
    outputSpec: splitParagraphs(outputBlock),
    samples: parseSamplesBlock(samplesBlock),
    note: splitParagraphs(noteBlock),
  };
}
