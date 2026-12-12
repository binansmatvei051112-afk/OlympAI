import { useEffect, useMemo, useRef, useState } from 'react';
import {
  getCustomRun,
  getHint,
  getMySubmissions,
  getProblem,
  getSubmission,
  runCustomCode,
  submitSolution,
} from '../api';
import { parseStatement, splitMathParagraph } from '../utils/formatStatement';
import { tokenizeCode } from '../utils/highlightCode';
import {
  IconAlert,
  IconCheckCircle,
  IconChevronLeft,
  IconClock,
  IconClose,
  IconCopy,
  IconLoader,
  IconMemory,
  IconMentor,
  IconPlay,
  IconRefresh,
  IconShieldCheck,
  IconTerminal,
  IconUpload,
} from './Icons';

function getRatingTier(rating) {
  if (!rating) return 'rating-none';
  if (rating <= 1199) return 'rating-newbie';
  if (rating <= 1399) return 'rating-pupil';
  if (rating <= 1599) return 'rating-specialist';
  if (rating <= 1899) return 'rating-expert';
  if (rating <= 2099) return 'rating-cm';
  return 'rating-master';
}

const STARTER_CODE = {
  cpp: `#include <iostream>
using namespace std;

int main() {
    ios::sync_with_stdio(false);
    cin.tie(nullptr);

    return 0;
}
`,
  python: `import sys

def solve():
    data = sys.stdin.read().split()
    if not data:
        return

if __name__ == "__main__":
    solve()
`,
};

const VERDICT_META = {
  OK: { label: 'Полное решение', tone: 'ok' },
  WA: { label: 'Неверный ответ', tone: 'fail' },
  TLE: { label: 'Превышен лимит времени', tone: 'warn' },
  MLE: { label: 'Превышен лимит памяти', tone: 'warn' },
  RE: { label: 'Ошибка выполнения', tone: 'fail' },
  CE: { label: 'Ошибка компиляции', tone: 'warn' },
  SE: { label: 'Системная ошибка', tone: 'fail' },
};

const POLL_INTERVAL_MS = 1200;
const MAX_POLL_ATTEMPTS = 60;
const MAX_CODE_BYTES = 256 * 1024;
const DRAFT_SAVE_DELAY_MS = 250;

function getDraftKey(userKey, cfId, lang) {
  return `draft:${userKey}:${cfId}:${lang}`;
}

function readDraft(userKey, cfId, lang) {
  try {
    const saved = localStorage.getItem(getDraftKey(userKey, cfId, lang));
    return typeof saved === 'string' && saved.length > 0 ? saved : null;
  } catch {
    return null;
  }
}

function writeDraft(userKey, cfId, lang, value) {
  try {
    const key = getDraftKey(userKey, cfId, lang);
    if (!value || value === STARTER_CODE[lang]) {
      localStorage.removeItem(key);
    } else {
      localStorage.setItem(key, value);
    }
  } catch {
    /* ignore storage quota / private mode errors */
  }
}

function loadDraftsForProblem(userKey, cfId, fallbackDrafts = null) {
  return {
    cpp: readDraft(userKey, cfId, 'cpp') ?? fallbackDrafts?.cpp ?? STARTER_CODE.cpp,
    python: readDraft(userKey, cfId, 'python') ?? fallbackDrafts?.python ?? STARTER_CODE.python,
  };
}

function renderFormattedParagraph(paragraph, keyPrefix) {
  const segments = splitMathParagraph(paragraph);
  return (
    <p key={keyPrefix} className="stmt-paragraph">
      {segments.map((seg, i) => {
        if (seg.type === 'text') {
          return <span key={`${keyPrefix}-t-${i}`}>{seg.value}</span>;
        }
        if (seg.type === 'bold') {
          return <strong key={`${keyPrefix}-b-${i}`}>{seg.value}</strong>;
        }
        if (seg.type === 'italic') {
          return (
            <em key={`${keyPrefix}-i-${i}`} className="stmt-var">
              {seg.value}
            </em>
          );
        }
        return (
          <span key={`${keyPrefix}-m-${i}`} className="math-inline">
            {seg.tokens.map((tok, j) => {
              if (tok.type === 'sub') return <sub key={j}>{tok.value}</sub>;
              if (tok.type === 'sup') return <sup key={j}>{tok.value}</sup>;
              return <span key={j}>{tok.value}</span>;
            })}
          </span>
        );
      })}
    </p>
  );
}

function renderHintContent(text) {
  if (!text) return null;
  const paragraphs = text
    .replace(/\r\n/g, '\n')
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean);

  return paragraphs.map((paragraph, pIdx) => {
    const parts = paragraph.split(/(`[^`]+`)/g);
    return (
      <p key={pIdx} className="mentor-paragraph">
        {parts.map((part, idx) => {
          if (part.startsWith('`') && part.endsWith('`') && part.length > 2) {
            return <code key={idx}>{part.slice(1, -1)}</code>;
          }
          return <span key={idx}>{part}</span>;
        })}
      </p>
    );
  });
}

function formatMemoryKb(kb) {
  if (kb === null || kb === undefined) return '—';
  if (kb >= 1024) return `${(kb / 1024).toFixed(1)} МБ`;
  return `${kb} КБ`;
}

function formatSeconds(sec) {
  if (sec === null || sec === undefined) return '—';
  return `${Number(sec).toFixed(3)} с`;
}

function formatShortTime(iso) {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleString('ru-RU', {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function ProblemWorkspace({
  cfId,
  user,
  isSolved = false,
  embedded = false,
  problemLabel = '',
  participationId = null,
  aiLocked = false,
  hideRatingAndTags = false,
  onBack,
  onRequireAuth,
  onSolved,
  onSubmissionDone = null,
  onUnauthorized,
}) {
  const [reloadNonce, setReloadNonce] = useState(0);
  const requestKey = `${cfId}|${reloadNonce}`;

  const [problemState, setProblemState] = useState({
    key: '',
    data: null,
    error: '',
  });

  const draftUserKey = user?.user_id ? String(user.user_id) : 'guest';
  const [stmtLang, setStmtLang] = useState('ru');
  const [language, setLanguage] = useState('cpp');
  const [codeByScope, setCodeByScope] = useState(() => ({
    [draftUserKey]: loadDraftsForProblem(draftUserKey, cfId),
  }));

  const codeByLang = useMemo(() => {
    if (codeByScope[draftUserKey]) return codeByScope[draftUserKey];
    const guestFallback = draftUserKey !== 'guest' ? codeByScope.guest : null;
    return loadDraftsForProblem(draftUserKey, cfId, guestFallback);
  }, [codeByScope, draftUserKey, cfId]);

  const setCodeByLang = (updater) => {
    setCodeByScope((prev) => {
      const guestFallback = draftUserKey !== 'guest' ? prev.guest : null;
      const current = prev[draftUserKey] ?? loadDraftsForProblem(draftUserKey, cfId, guestFallback);
      const next = typeof updater === 'function' ? updater(current) : updater;
      return { ...prev, [draftUserKey]: next };
    });
  };

  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [submission, setSubmission] = useState(null);
  const [pollStopped, setPollStopped] = useState(false);

  const [hintLoading, setHintLoading] = useState(false);
  const [hintData, setHintData] = useState(null);
  const [hintError, setHintError] = useState('');

  const [copiedSampleIdx, setCopiedSampleIdx] = useState(null);
  const [uploadedFileName, setUploadedFileName] = useState('');
  const [isDragOver, setIsDragOver] = useState(false);

  const [customOpen, setCustomOpen] = useState(false);
  const [customInput, setCustomInput] = useState('');
  const [customRunning, setCustomRunning] = useState(false);
  const [customError, setCustomError] = useState('');
  const [customResult, setCustomResult] = useState(null);
  const [customPollStopped, setCustomPollStopped] = useState(false);

  const [historyNonce, setHistoryNonce] = useState(0);
  const [historyItems, setHistoryItems] = useState([]);
  const [loadingSubId, setLoadingSubId] = useState(null);

  const fileInputRef = useRef(null);
  const gutterRef = useRef(null);
  const highlightRef = useRef(null);
  const pollTimerRef = useRef(null);
  const customPollRef = useRef(null);
  const solvedNotifiedRef = useRef(null);

  const isLoading = problemState.key !== requestKey;
  const problem = problemState.key === requestKey ? problemState.data : null;
  const problemError = problemState.key === requestKey ? problemState.error : '';

  const clearPollTimer = () => {
    if (pollTimerRef.current) {
      clearTimeout(pollTimerRef.current);
      pollTimerRef.current = null;
    }
  };

  const clearCustomPollTimer = () => {
    if (customPollRef.current) {
      clearTimeout(customPollRef.current);
      customPollRef.current = null;
    }
  };

  useEffect(() => {
    let cancelled = false;

    getProblem(cfId)
      .then((data) => {
        if (!cancelled) {
          setProblemState({ key: requestKey, data, error: '' });
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setProblemState({
            key: requestKey,
            data: null,
            error: err.message || 'Не удалось загрузить условие задачи.',
          });
        }
      });

    return () => {
      cancelled = true;
    };
  }, [cfId, requestKey]);

  useEffect(() => {
    return () => {
      clearPollTimer();
      clearCustomPollTimer();
    };
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      writeDraft(draftUserKey, cfId, 'cpp', codeByLang.cpp);
      writeDraft(draftUserKey, cfId, 'python', codeByLang.python);
    }, DRAFT_SAVE_DELAY_MS);
    return () => clearTimeout(timer);
  }, [draftUserKey, cfId, codeByLang.cpp, codeByLang.python]);

  useEffect(() => {
    if (!user) return undefined;
    let cancelled = false;

    getMySubmissions({ problemId: cfId, limit: 8 })
      .then((data) => {
        if (!cancelled) {
          setHistoryItems(data.submissions || []);
        }
      })
      .catch(() => {
        /* non-blocking history fetch */
      });

    return () => {
      cancelled = true;
    };
  }, [cfId, user, historyNonce]);

  const activeStmtLang = useMemo(() => {
    if (!problem) return stmtLang;
    if (stmtLang === 'ru' && problem.statement_ru) return 'ru';
    if (stmtLang === 'en' && problem.statement_en) return 'en';
    return problem.statement_ru ? 'ru' : 'en';
  }, [problem, stmtLang]);

  const parsedStatement = useMemo(() => {
    if (!problem) return null;
    const raw = activeStmtLang === 'ru' ? problem.statement_ru : problem.statement_en;
    return parseStatement(raw);
  }, [problem, activeStmtLang]);

  const currentCode = codeByLang[language] ?? '';
  const codeBytes = useMemo(() => new TextEncoder().encode(currentCode).length, [currentCode]);
  const lineCount = useMemo(() => Math.max(12, currentCode.split('\n').length), [currentCode]);
  const highlightedTokens = useMemo(
    () => tokenizeCode(currentCode, language),
    [currentCode, language],
  );

  const setCurrentCode = (nextValue) => {
    setCodeByLang((prev) => ({ ...prev, [language]: nextValue }));
  };

  const handleEditorScroll = (e) => {
    if (gutterRef.current) {
      gutterRef.current.scrollTop = e.target.scrollTop;
    }
    if (highlightRef.current) {
      highlightRef.current.scrollTop = e.target.scrollTop;
      highlightRef.current.scrollLeft = e.target.scrollLeft;
    }
  };

  const handleSelectHistorySubmission = async (subId) => {
    setLoadingSubId(subId);
    setSubmitError('');
    setHintData(null);
    setHintError('');
    try {
      const fullSub = await getSubmission(subId);
      setSubmission(fullSub);
    } catch (err) {
      if (err.status === 401) {
        onUnauthorized();
      } else {
        setSubmitError(err.message || 'Не удалось загрузить детали посылки.');
      }
    } finally {
      setLoadingSubId(null);
    }
  };

  const handleLoadSubmissionCode = () => {
    if (!submission?.source_code) return;
    const subLang = submission.language === 'python' || submission.language === 'py' ? 'python' : 'cpp';
    setLanguage(subLang);
    setCodeByLang((prev) => ({ ...prev, [subLang]: submission.source_code }));
    setUploadedFileName('');
  };

  const loadSolutionFile = async (file) => {
    if (!file) return;
    setSubmitError('');

    const lowerName = file.name.toLowerCase();
    const isPy = lowerName.endsWith('.py');
    const isCpp =
      lowerName.endsWith('.cpp') ||
      lowerName.endsWith('.cc') ||
      lowerName.endsWith('.cxx') ||
      lowerName.endsWith('.c++');

    if (!isPy && !isCpp) {
      setSubmitError('Поддерживаются файлы исходного кода: .cpp, .cc, .cxx, .py.');
      return;
    }

    if (file.size > MAX_CODE_BYTES) {
      setSubmitError('Размер файла превышает лимит 256 КБ.');
      return;
    }

    try {
      const content = await file.text();
      if (!content.trim()) {
        setSubmitError('Выбранный файл пуст.');
        return;
      }
      const detectedLang = isPy ? 'python' : 'cpp';
      setLanguage(detectedLang);
      setCodeByLang((prev) => ({ ...prev, [detectedLang]: content }));
      setUploadedFileName(file.name);
    } catch {
      setSubmitError('Не удалось прочитать выбранный файл.');
    }
  };

  const handleFileChange = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    await loadSolutionFile(file);
  };

  const handleEditorDrop = async (e) => {
    e.preventDefault();
    setIsDragOver(false);
    if (isChecking) return;
    const file = e.dataTransfer.files?.[0];
    await loadSolutionFile(file);
  };

  const handleCodeKeyDown = (e) => {
    if (e.key === 'Tab') {
      e.preventDefault();
      const target = e.target;
      const start = target.selectionStart;
      const end = target.selectionEnd;
      const next = `${currentCode.slice(0, start)}    ${currentCode.slice(end)}`;
      setCurrentCode(next);
      requestAnimationFrame(() => {
        target.selectionStart = start + 4;
        target.selectionEnd = start + 4;
      });
    } else if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
      e.preventDefault();
      handleSubmit();
    }
  };

  const pollSubmission = (submissionId, attempt = 0, errorStreak = 0) => {
    clearPollTimer();
    setPollStopped(false);

    const delayMs = errorStreak > 0 ? 2000 : POLL_INTERVAL_MS;
    pollTimerRef.current = setTimeout(async () => {
      try {
        const sub = await getSubmission(submissionId);
        setSubmission(sub);
        setSubmitError('');

        if (sub.status === 'done') {
          setHistoryNonce((n) => n + 1);
          if (sub.verdict === 'OK' && solvedNotifiedRef.current !== submissionId) {
            solvedNotifiedRef.current = submissionId;
            onSolved();
          } else if (onSubmissionDone) {
            onSubmissionDone(sub);
          }
          return;
        }

        if (attempt + 1 < MAX_POLL_ATTEMPTS) {
          pollSubmission(submissionId, attempt + 1, 0);
        } else {
          setPollStopped(true);
          setSubmitError(
            'Проверка занимает слишком много времени. Нажми «Обновить статус» или проверь работу воркеров.',
          );
        }
      } catch (err) {
        if (err.status === 401) {
          setPollStopped(true);
          onUnauthorized();
          return;
        }
        if (errorStreak < 5) {
          setSubmitError('Связь с сервером прервалась — повторяем проверку статуса...');
          pollSubmission(submissionId, attempt, errorStreak + 1);
          return;
        }
        setPollStopped(true);
        setSubmitError(err.message || 'Не удалось получить статус проверки.');
      }
    }, delayMs);
  };

  const handleResumeStatusCheck = () => {
    if (!submission?.id) return;
    setSubmitError('');
    pollSubmission(submission.id, 0, 0);
  };

  const handleSubmit = async () => {
    if (!user) {
      onRequireAuth();
      return;
    }

    if (!currentCode.trim()) {
      setSubmitError('Напиши или вставь код решения перед отправкой.');
      return;
    }

    if (codeBytes > MAX_CODE_BYTES) {
      setSubmitError('Размер кода превышает лимит 256 КБ.');
      return;
    }

    clearPollTimer();
    setSubmitError('');
    setHintData(null);
    setHintError('');
    setSubmitting(true);

    try {
      const res = await submitSolution({
        problemId: cfId,
        language,
        code: currentCode,
        participationId,
      });

      const submissionId = res.submission_id;
      setSubmission({
        id: submissionId,
        problem_id: cfId,
        language,
        status: 'queued',
        verdict: 'PD',
      });
      pollSubmission(submissionId, 0);
    } catch (err) {
      if (err.status === 401) {
        onUnauthorized();
      } else {
        setSubmitError(err.message || 'Ошибка при отправке решения.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleAskHint = async () => {
    if (!submission?.id) return;
    setHintError('');
    setHintLoading(true);
    try {
      const res = await getHint(submission.id);
      if (res.status === 'waiting') {
        setHintError(res.message || 'Посылка ещё проверяется.');
      } else {
        setHintData(res);
      }
    } catch (err) {
      if (err.status === 401) {
        onUnauthorized();
      } else {
        setHintError(err.message || 'Не удалось получить подсказку от ИИ-наставника.');
      }
    } finally {
      setHintLoading(false);
    }
  };

  const handleCopySample = async (text, idx) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedSampleIdx(idx);
      setTimeout(() => setCopiedSampleIdx(null), 1600);
    } catch {
      /* ignore clipboard fallback */
    }
  };

  const handleUseSampleInput = (sampleInput) => {
    setCustomInput(sampleInput);
    setCustomOpen(true);
    setCustomError('');
  };

  const pollCustomRun = (runId, attempt = 0, errorStreak = 0) => {
    clearCustomPollTimer();
    setCustomPollStopped(false);

    const delayMs = errorStreak > 0 ? 1800 : 800;
    customPollRef.current = setTimeout(async () => {
      try {
        const res = await getCustomRun(runId);
        setCustomResult(res);
        setCustomError('');

        if (res.status === 'done') return;

        if (attempt + 1 < MAX_POLL_ATTEMPTS) {
          pollCustomRun(runId, attempt + 1, 0);
        } else {
          setCustomPollStopped(true);
          setCustomError(
            'Запуск занимает слишком много времени. Попробуй запустить ещё раз.',
          );
        }
      } catch (err) {
        if (err.status === 401) {
          setCustomPollStopped(true);
          onUnauthorized();
          return;
        }
        if (errorStreak < 4) {
          setCustomError('Связь прервалась — повторяем получение результата...');
          pollCustomRun(runId, attempt, errorStreak + 1);
          return;
        }
        setCustomPollStopped(true);
        setCustomError(err.message || 'Не удалось получить результат запуска.');
      }
    }, delayMs);
  };

  const handleCustomRun = async () => {
    if (!user) {
      onRequireAuth();
      return;
    }

    if (!currentCode.trim()) {
      setCustomError('Напиши или загрузи код решения перед запуском.');
      setCustomOpen(true);
      return;
    }

    if (codeBytes > MAX_CODE_BYTES) {
      setCustomError('Размер кода превышает лимит 256 КБ.');
      setCustomOpen(true);
      return;
    }

    clearCustomPollTimer();
    setCustomOpen(true);
    setCustomError('');
    setCustomRunning(true);

    try {
      const { run_id: runId } = await runCustomCode({
        language,
        code: currentCode,
        stdin: customInput,
        problemId: cfId,
      });
      setCustomResult({ run_id: runId, status: 'queued' });
      pollCustomRun(runId, 0);
    } catch (err) {
      if (err.status === 401) {
        onUnauthorized();
      } else {
        setCustomError(err.message || 'Ошибка при запуске кода.');
      }
    } finally {
      setCustomRunning(false);
    }
  };

  const isChecking =
    submitting || (!pollStopped && submission && submission.status !== 'done');
  const isCustomBusy =
    customRunning || (!customPollStopped && customResult && customResult.status !== 'done');
  const verdictInfo = submission?.verdict ? VERDICT_META[submission.verdict] : null;
  const customVerdictInfo = customResult?.verdict ? VERDICT_META[customResult.verdict] : null;
  const canRequestHint =
    !aiLocked &&
    submission &&
    submission.status === 'done' &&
    submission.verdict &&
    submission.verdict !== 'OK';
  const latestFailedHistory = useMemo(
    () => historyItems.find((item) => item.status === 'done' && item.verdict && item.verdict !== 'OK'),
    [historyItems],
  );

  const workspaceContent = (
    <>
      {!embedded ? (
        <div className="workspace-topbar">
          <button type="button" className="btn btn-ghost btn-sm" onClick={onBack}>
            <IconChevronLeft size={16} />
            <span>К каталогу задач</span>
          </button>

          {problem && (
            <div className="workspace-limits">
              <span className="limit-chip">
                <IconClock size={14} />
                <span>{(problem.time_limit_ms / 1000).toFixed(1)} с</span>
              </span>
              <span className="limit-chip">
                <IconMemory size={14} />
                <span>{problem.memory_limit_mb} МБ</span>
              </span>
              <span className="limit-chip">
                <span>Тестов: {problem.tests_count}</span>
              </span>
            </div>
          )}
        </div>
      ) : (
        problem && (
          <div className="workspace-topbar workspace-topbar-embedded">
            <div className="workspace-limits">
              <span className="limit-chip">
                <IconClock size={14} />
                <span>{(problem.time_limit_ms / 1000).toFixed(1)} с</span>
              </span>
              <span className="limit-chip">
                <IconMemory size={14} />
                <span>{problem.memory_limit_mb} МБ</span>
              </span>
              <span className="limit-chip">
                <span>Тестов: {problem.tests_count}</span>
              </span>
            </div>
          </div>
        )
      )}

        {problemError ? (
          <div className="catalog-card">
            <div className="catalog-empty">
              <div className="catalog-empty-icon">
                <IconAlert size={22} />
              </div>
              <h3>Не удалось загрузить задачу {cfId}</h3>
              <p>{problemError}</p>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setReloadNonce((n) => n + 1)}
              >
                <IconRefresh size={15} />
                <span>Повторить</span>
              </button>
            </div>
          </div>
        ) : isLoading ? (
          <div className="workspace-grid">
            <div className="workspace-panel skeleton-panel" aria-busy="true">
              <span className="skeleton-block skeleton-title" />
              <span className="skeleton-block" style={{ width: '92%' }} />
              <span className="skeleton-block" style={{ width: '85%' }} />
              <span className="skeleton-block" style={{ width: '78%' }} />
            </div>
            <div className="workspace-panel skeleton-panel" aria-busy="true">
              <span className="skeleton-block skeleton-title" />
              <span className="skeleton-block" style={{ height: '240px', width: '100%' }} />
            </div>
          </div>
        ) : (
          <div className="workspace-grid">
            {/* ===== LEFT: STATEMENT ===== */}
            <section className="workspace-panel statement-panel" aria-label="Условие задачи">
              <div className="statement-head">
                <div>
                  <div className="statement-id-row">
                    {problemLabel && (
                      <span className="contest-slot-badge tabular">Задача {problemLabel}</span>
                    )}
                    <span className="problem-cf-id">{problem.cf_id}</span>
                    {!hideRatingAndTags && problem.rating && (
                      <span className={`rating-badge ${getRatingTier(problem.rating)}`}>
                        {problem.rating}
                      </span>
                    )}
                    {isSolved && (
                      <span className="solved-pill">
                        <IconCheckCircle size={13} />
                        <span>Решено</span>
                      </span>
                    )}
                  </div>
                  <h1 className="statement-title">
                    {activeStmtLang === 'ru'
                      ? problem.name_ru || problem.name_en
                      : problem.name_en || problem.name_ru}
                  </h1>
                </div>

                {problem.statement_ru && problem.statement_en && (
                  <div className="lang-switcher" role="group" aria-label="Язык условия">
                    <button
                      type="button"
                      className={`lang-switch-btn ${activeStmtLang === 'ru' ? 'lang-switch-active' : ''}`}
                      onClick={() => setStmtLang('ru')}
                    >
                      RU
                    </button>
                    <button
                      type="button"
                      className={`lang-switch-btn ${activeStmtLang === 'en' ? 'lang-switch-active' : ''}`}
                      onClick={() => setStmtLang('en')}
                    >
                      EN
                    </button>
                  </div>
                )}
              </div>

              {!hideRatingAndTags && problem.tags_ru?.length > 0 && (
                <div className="statement-tags">
                  {problem.tags_ru.map((tag) => (
                    <span key={tag} className="tag-pill tag-pill-more">
                      {tag}
                    </span>
                  ))}
                </div>
              )}

              <div className="statement-body">
                {parsedStatement?.body.length > 0 ? (
                  parsedStatement.body.map((p, idx) => renderFormattedParagraph(p, `body-${idx}`))
                ) : (
                  <p className="stmt-paragraph stmt-muted">Условие задачи отсутствует.</p>
                )}

                {parsedStatement?.inputSpec.length > 0 && (
                  <div className="stmt-section">
                    <h3>{activeStmtLang === 'ru' ? 'Входные данные' : 'Input'}</h3>
                    {parsedStatement.inputSpec.map((p, idx) =>
                      renderFormattedParagraph(p, `in-${idx}`),
                    )}
                  </div>
                )}

                {parsedStatement?.outputSpec.length > 0 && (
                  <div className="stmt-section">
                    <h3>{activeStmtLang === 'ru' ? 'Выходные данные' : 'Output'}</h3>
                    {parsedStatement.outputSpec.map((p, idx) =>
                      renderFormattedParagraph(p, `out-${idx}`),
                    )}
                  </div>
                )}

                {parsedStatement?.samples.length > 0 && (
                  <div className="stmt-section">
                    <h3>{activeStmtLang === 'ru' ? 'Примеры' : 'Examples'}</h3>
                    <div className="samples-list">
                      {parsedStatement.samples.map((sample, idx) => (
                        <div key={idx} className="sample-card">
                          <div className="sample-col">
                            <div className="sample-col-head">
                              <span>
                                {activeStmtLang === 'ru' ? 'Вход' : 'Input'} #{idx + 1}
                              </span>
                              <div className="sample-col-actions">
                                <button
                                  type="button"
                                  className="sample-copy-btn"
                                  onClick={() => handleUseSampleInput(sample.input)}
                                >
                                  <IconTerminal size={12} />
                                  <span>В тест</span>
                                </button>
                                <button
                                  type="button"
                                  className="sample-copy-btn"
                                  onClick={() => handleCopySample(sample.input, idx)}
                                >
                                  <IconCopy size={13} />
                                  <span>{copiedSampleIdx === idx ? 'Скопировано' : 'Копировать'}</span>
                                </button>
                              </div>
                            </div>
                            <pre className="sample-pre">{sample.input}</pre>
                          </div>
                          <div className="sample-col">
                            <div className="sample-col-head">
                              <span>
                                {activeStmtLang === 'ru' ? 'Выход' : 'Output'} #{idx + 1}
                              </span>
                            </div>
                            <pre className="sample-pre">{sample.output}</pre>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {parsedStatement?.note.length > 0 && (
                  <div className="stmt-section">
                    <h3>{activeStmtLang === 'ru' ? 'Примечание' : 'Note'}</h3>
                    {parsedStatement.note.map((p, idx) =>
                      renderFormattedParagraph(p, `note-${idx}`),
                    )}
                  </div>
                )}
              </div>
            </section>

            {/* ===== RIGHT: EDITOR, VERDICT & AI MENTOR ===== */}
            <section className="editor-column" aria-label="Редактор решения и проверка">
              <div
                className={`workspace-panel editor-panel ${isDragOver ? 'editor-panel-drag' : ''}`}
                onDragOver={(e) => {
                  e.preventDefault();
                  if (!isChecking) setIsDragOver(true);
                }}
                onDragLeave={() => setIsDragOver(false)}
                onDrop={handleEditorDrop}
              >
                <div className="editor-toolbar">
                  <div className="editor-lang-group">
                    <label htmlFor="workspace-lang" className="sr-only">
                      Язык программирования
                    </label>
                    <select
                      id="workspace-lang"
                      className="input input-compact editor-lang-select"
                      value={language}
                      onChange={(e) => setLanguage(e.target.value)}
                      disabled={isChecking}
                    >
                      <option value="cpp">C++20 (g++ -O2)</option>
                      <option value="python">Python 3</option>
                    </select>
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept=".cpp,.cc,.cxx,.c++,.py"
                      className="sr-only"
                      onChange={handleFileChange}
                    />
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => fileInputRef.current?.click()}
                      disabled={isChecking}
                    >
                      <IconUpload size={14} />
                      <span>Загрузить файл</span>
                    </button>
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      onClick={() => {
                        setCurrentCode(STARTER_CODE[language]);
                        setUploadedFileName('');
                      }}
                      disabled={isChecking}
                    >
                      Шаблон
                    </button>
                  </div>

                  <span className="code-size-info">
                    {codeBytes.toLocaleString('ru-RU')} Б
                  </span>
                </div>

                {uploadedFileName && (
                  <div className="uploaded-file-bar">
                    <span>
                      Загружен файл: <code>{uploadedFileName}</code>
                    </span>
                    <button
                      type="button"
                      className="uploaded-file-clear"
                      onClick={() => setUploadedFileName('')}
                      aria-label="Скрыть имя файла"
                    >
                      <IconClose size={13} />
                    </button>
                  </div>
                )}

                <div className="code-editor-shell">
                  <div className="code-gutter" ref={gutterRef} aria-hidden="true">
                    {Array.from({ length: lineCount }, (_, idx) => (
                      <span key={idx + 1}>{idx + 1}</span>
                    ))}
                  </div>
                  <div className="code-editor-stage">
                    <pre className="code-highlight" ref={highlightRef} aria-hidden="true">
                      {highlightedTokens.map((tok, idx) =>
                        tok.type === 'plain' ? (
                          <span key={idx}>{tok.value}</span>
                        ) : (
                          <span key={idx} className={`tok-${tok.type}`}>
                            {tok.value}
                          </span>
                        ),
                      )}
                      {'\n'}
                    </pre>
                    <textarea
                      id="code-editor-input"
                      name="source_code"
                      className="code-editor"
                      value={currentCode}
                      onChange={(e) => setCurrentCode(e.target.value)}
                      onKeyDown={handleCodeKeyDown}
                      onScroll={handleEditorScroll}
                      spellCheck={false}
                      autoCapitalize="off"
                      autoCorrect="off"
                      wrap="off"
                      placeholder="Напиши решение здесь или перетащи файл .cpp / .py..."
                      aria-label="Исходный код решения"
                    />
                  </div>
                </div>

                {submitError && (
                  <div className="alert-error editor-alert" role="alert">
                    <IconAlert size={16} />
                    <span>{submitError}</span>
                    {pollStopped && submission && submission.status !== 'done' && (
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm verdict-load-code"
                        onClick={handleResumeStatusCheck}
                      >
                        <IconRefresh size={13} />
                        <span>Обновить статус</span>
                      </button>
                    )}
                  </div>
                )}

                <div className="editor-footer">
                  <button
                    type="button"
                    className={`btn btn-sm ${customOpen ? 'btn-secondary' : 'btn-ghost'}`}
                    onClick={() => setCustomOpen((prev) => !prev)}
                  >
                    <IconTerminal size={14} />
                    <span>{customOpen ? 'Скрыть свой тест' : 'Свой тест'}</span>
                  </button>

                  <div className="editor-footer-actions">
                    <button
                      type="button"
                      className="btn btn-secondary"
                      onClick={handleCustomRun}
                      disabled={isCustomBusy}
                    >
                      {isCustomBusy ? <IconLoader size={14} /> : <IconTerminal size={14} />}
                      <span>{isCustomBusy ? 'Запуск...' : 'Запустить'}</span>
                    </button>
                    <button
                      type="button"
                      className="btn btn-primary"
                      onClick={handleSubmit}
                      disabled={isChecking}
                    >
                      {isChecking ? <IconLoader size={15} /> : <IconPlay size={14} />}
                      <span>
                        {submitting
                          ? 'Отправляем...'
                          : isChecking
                            ? 'Проверяется...'
                            : user
                              ? 'Отправить на проверку'
                              : 'Войти и отправить'}
                      </span>
                    </button>
                  </div>
                </div>
              </div>

              {/* ===== CUSTOM RUN PANEL ===== */}
              {customOpen && (
                <div className="workspace-panel custom-run-card">
                  <div className="custom-run-head">
                    <div className="custom-run-title">
                      <IconTerminal size={15} />
                      <span>Запуск на своих данных (isolate)</span>
                    </div>
                    {parsedStatement?.samples?.[0]?.input && (
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        onClick={() => setCustomInput(parsedStatement.samples[0].input)}
                      >
                        Вставить Пример #1
                      </button>
                    )}
                  </div>

                  <div className="field">
                    <label htmlFor="custom-stdin">Входные данные (stdin)</label>
                    <textarea
                      id="custom-stdin"
                      className="custom-stdin-input"
                      rows={4}
                      value={customInput}
                      onChange={(e) => setCustomInput(e.target.value)}
                      spellCheck={false}
                      placeholder="Вставь входные данные для проверки программы..."
                    />
                  </div>

                  {customError && (
                    <div className="alert-error" role="alert">
                      <IconAlert size={16} />
                      <span>{customError}</span>
                    </div>
                  )}

                  {customResult && (
                    <div className="custom-output-box">
                      <div className="custom-output-head">
                        <span
                          className={`custom-status-badge ${
                            customResult.status !== 'done'
                              ? 'custom-status-pending'
                              : customVerdictInfo
                                ? `custom-status-${customVerdictInfo.tone}`
                                : ''
                          }`}
                        >
                          {customResult.status !== 'done' ? (
                            <>
                              <IconLoader size={13} />
                              <span>
                                {customResult.status === 'running'
                                  ? 'Выполняется...'
                                  : 'В очереди...'}
                              </span>
                            </>
                          ) : (
                            <>
                              <span>{customResult.verdict}</span>
                              <span>·</span>
                              <span>
                                {customResult.verdict === 'OK'
                                  ? 'Успешно выполнено'
                                  : customVerdictInfo?.label || 'Готово'}
                              </span>
                            </>
                          )}
                        </span>

                        {customResult.status === 'done' && (
                          <span className="verdict-stats-row">
                            <span>{formatSeconds(customResult.time)}</span>
                            <span className="meta-sep">/</span>
                            <span>{formatMemoryKb(customResult.memory_kb)}</span>
                          </span>
                        )}
                      </div>

                      {customResult.status === 'done' && (
                        <>
                          {customResult.compile_error ? (
                            <div className="compile-log-wrap">
                              <div className="compile-log-label">Ошибка компиляции</div>
                              <pre className="compile-log">{customResult.compile_error}</pre>
                            </div>
                          ) : (
                            <div className="custom-io-block">
                              <div className="compile-log-label">Выходные данные (stdout)</div>
                              <pre className="custom-stdout">
                                {customResult.stdout || '(пустой вывод)'}
                              </pre>
                            </div>
                          )}

                          {customResult.stderr && (
                            <div className="compile-log-wrap">
                              <div className="compile-log-label">Поток ошибок (stderr)</div>
                              <pre className="compile-log">{customResult.stderr}</pre>
                            </div>
                          )}
                        </>
                      )}
                    </div>
                  )}
                </div>
              )}

              {/* ===== VERDICT CARD ===== */}
              {submission && (
                <div
                  className={`workspace-panel verdict-card ${
                    submission.status !== 'done'
                      ? 'verdict-card-pending'
                      : verdictInfo
                        ? `verdict-card-${verdictInfo.tone}`
                        : ''
                  }`}
                >
                  <div className="verdict-card-head">
                    <div className="verdict-card-title">
                      {submission.status !== 'done' ? (
                        <>
                          <IconLoader size={16} />
                          <span>
                            {submission.status === 'running'
                              ? 'Компиляция и прогон тестов в isolate...'
                              : 'Посылка в очереди на проверку...'}
                          </span>
                        </>
                      ) : (
                        <>
                          {submission.verdict === 'OK' ? (
                            <IconCheckCircle size={18} />
                          ) : (
                            <IconAlert size={18} />
                          )}
                          <span className="verdict-code">{submission.verdict}</span>
                          <span className="verdict-desc">
                            {verdictInfo?.label || 'Проверка завершена'}
                          </span>
                        </>
                      )}
                    </div>
                    <span className="submission-id-tag">#{submission.id}</span>
                  </div>

                  {submission.status === 'done' && (
                    <div className="verdict-stats-row">
                      <span>Время: {formatSeconds(submission.max_time)}</span>
                      <span className="meta-sep">/</span>
                      <span>Память: {formatMemoryKb(submission.max_memory_kb)}</span>
                      {submission.failed_test && (
                        <>
                          <span className="meta-sep">/</span>
                          <span>Тест #{submission.failed_test}</span>
                        </>
                      )}
                      {submission.source_code && (
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm verdict-load-code"
                          onClick={handleLoadSubmissionCode}
                        >
                          Загрузить код в редактор
                        </button>
                      )}
                    </div>
                  )}

                  {submission.compile_error && (
                    <div className="compile-log-wrap">
                      <div className="compile-log-label">Лог компилятора</div>
                      <pre className="compile-log">{submission.compile_error}</pre>
                    </div>
                  )}

                  {canRequestHint && !hintData && (
                    <div className="verdict-hint-action">
                      <button
                        type="button"
                        className="btn btn-secondary btn-full"
                        onClick={handleAskHint}
                        disabled={hintLoading}
                      >
                        {hintLoading ? <IconLoader size={15} /> : <IconMentor size={16} />}
                        <span>
                          {hintLoading
                            ? 'ИИ-наставник анализирует код...'
                            : 'Получить подсказку ИИ-наставника'}
                        </span>
                      </button>
                    </div>
                  )}

                  {hintError && (
                    <div className="alert-error" role="alert">
                      <IconAlert size={16} />
                      <span>{hintError}</span>
                    </div>
                  )}
                </div>
              )}

              {/* ===== AI LOCKED NOTICE (CONTEST MODE) ===== */}
              {aiLocked && (
                <div className="workspace-panel contest-ai-locked-card">
                  <IconShieldCheck size={16} />
                  <span>
                    ИИ-наставник отключён на время раунда. Разбор ошибок и теги задач откроются
                    сразу после финиша.
                  </span>
                </div>
              )}

              {/* ===== AI MENTOR RESPONSE CARD ===== */}
              {!aiLocked && hintData && (
                <div className="workspace-panel mentor-card">
                  <div className="mentor-card-head">
                    <div className="mentor-header">
                      <span className="mentor-icon">
                        <IconMentor size={16} />
                      </span>
                      <span className="mentor-label">Разбор от ИИ-наставника</span>
                    </div>
                    <span className="mentor-badge">
                      {hintData.hints_used && hintData.hints_limit
                        ? `Подсказка ${hintData.hints_used} / ${hintData.hints_limit}`
                        : 'Без готового кода'}
                    </span>
                  </div>

                  {hintData.warning && (
                    <div className="alert-warning" role="status">
                      <IconAlert size={15} />
                      <span>{hintData.warning}</span>
                    </div>
                  )}

                  <div className="mentor-body">{renderHintContent(hintData.hint)}</div>
                </div>
              )}

              {/* ===== AI MENTOR READY TEASER ===== */}
              {!aiLocked && !submission && !hintData && (
                <div className="workspace-panel mentor-ready-card">
                  <div className="mentor-ready-left">
                    <span className="mentor-icon">
                      <IconMentor size={16} />
                    </span>
                    <div>
                      <div className="mentor-label">ИИ-наставник готов помочь</div>
                      <p className="mentor-ready-sub">
                        {latestFailedHistory
                          ? `В истории есть посылка #${latestFailedHistory.id} (${latestFailedHistory.verdict}) — можно разобрать ошибку прямо сейчас.`
                          : 'Отправь решение в isolate. Если будет ошибка, наставник укажет причину без готового кода.'}
                      </p>
                    </div>
                  </div>
                  {latestFailedHistory && (
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => handleSelectHistorySubmission(latestFailedHistory.id)}
                      disabled={loadingSubId === latestFailedHistory.id}
                    >
                      {loadingSubId === latestFailedHistory.id
                        ? 'Открываем...'
                        : `Открыть #${latestFailedHistory.id}`}
                    </button>
                  )}
                </div>
              )}

              {/* ===== SUBMISSION HISTORY ===== */}
              {user && historyItems.length > 0 && (
                <div className="workspace-panel history-card">
                  <div className="history-head">
                    <span>Твои посылки по задаче</span>
                    <span className="history-count">нажми для разбора · {historyItems.length}</span>
                  </div>
                  <div className="history-list">
                    {historyItems.map((item) => {
                      const tone = VERDICT_META[item.verdict]?.tone || 'pending';
                      const isActive = submission?.id === item.id;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          className={`history-row history-row-btn ${isActive ? 'history-row-active' : ''}`}
                          onClick={() => handleSelectHistorySubmission(item.id)}
                          disabled={loadingSubId === item.id}
                        >
                          <span className={`history-verdict history-verdict-${tone}`}>
                            {item.verdict || item.status}
                          </span>
                          <span className="history-lang">{item.language}</span>
                          <span className="history-metrics">
                            {formatSeconds(item.max_time)} · {formatMemoryKb(item.max_memory_kb)}
                          </span>
                          <span className="history-date">
                            {loadingSubId === item.id ? '...' : formatShortTime(item.created_at)}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </section>
          </div>
        )}
    </>
  );

  if (embedded) {
    return workspaceContent;
  }

  return (
    <main className="workspace-page">
      <div className="container workspace-container">{workspaceContent}</div>
    </main>
  );
}
