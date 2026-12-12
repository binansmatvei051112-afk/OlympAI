import { useEffect, useMemo, useState } from 'react';
import { getMyAnalytics } from '../api';
import { IconAlert, IconArrowRight, IconChart, IconRefresh } from './Icons';

const VERDICT_COLORS = {
  OK: '#4ade80',
  WA: '#f87171',
  CE: '#c084fc',
  TLE: '#fbbf24',
  MLE: '#60a5fa',
  RE: '#fb7185',
  SE: '#8d96a8',
};

const RATING_BAR_COLORS = {
  '800–1000': '#9ca3af',
  '1100–1300': '#4ade80',
  '1400–1600': '#22d3ee',
  '1700–1900': '#60a5fa',
  '2000+': '#fbbf24',
};

const RANK_COLORS = {
  unrated: '#8d96a8',
  newbie: '#a1a1aa',
  pupil: '#4ade80',
  specialist: '#8ed773',
  expert: '#60a5fa',
  cm: '#c084fc',
  master: '#fbbf24',
};

const MONTHS_RU = ['Янв', 'Фев', 'Мар', 'Апр', 'Май', 'Июн', 'Июл', 'Авг', 'Сен', 'Окт', 'Ноя', 'Дек'];

function parseIsoDate(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}

function toIsoDate(dt) {
  const y = dt.getUTCFullYear();
  const m = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const d = String(dt.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function formatShortDateRu(iso) {
  const dt = parseIsoDate(iso);
  return `${dt.getUTCDate()} ${MONTHS_RU[dt.getUTCMonth()].toLowerCase()} ${dt.getUTCFullYear()}`;
}

function pluralRu(n, one, few, many) {
  const abs = Math.abs(n) % 100;
  const last = abs % 10;
  if (abs > 10 && abs < 20) return many;
  if (last > 1 && last < 5) return few;
  if (last === 1) return one;
  return many;
}

function getHeatmapLevel(submissions, solved) {
  if (!submissions) return 0;
  if (solved >= 4 || submissions >= 8) return 4;
  if (solved >= 2 || submissions >= 5) return 3;
  if (solved >= 1 || submissions >= 2) return 2;
  return 1;
}

function buildHeatmapWeeks(activity365d, todayIso) {
  const map = new Map();
  for (const item of activity365d || []) {
    map.set(item.date, item);
  }

  const today = todayIso ? parseIsoDate(todayIso) : new Date();
  const endUtc = new Date(
    Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate()),
  );
  const startUtc = new Date(endUtc);
  startUtc.setUTCDate(startUtc.getUTCDate() - 364);

  // Выравниваем начало сетки на понедельник (0 = Пн, 6 = Вс)
  const startDow = (startUtc.getUTCDay() + 6) % 7;
  const gridStart = new Date(startUtc);
  gridStart.setUTCDate(gridStart.getUTCDate() - startDow);

  const weeks = [];
  const monthLabels = [];
  let cursor = new Date(gridStart);
  let weekIdx = 0;
  let lastMonth = -1;

  while (cursor <= endUtc) {
    const days = [];
    for (let dow = 0; dow < 7; dow += 1) {
      const iso = toIsoDate(cursor);
      const inRange = cursor >= startUtc && cursor <= endUtc;
      const rec = inRange ? map.get(iso) : null;
      const submissions = rec ? rec.submissions : 0;
      const solved = rec ? rec.solved : 0;

      if (dow === 0 && inRange) {
        const m = cursor.getUTCMonth();
        if (m !== lastMonth) {
          monthLabels.push({ weekIdx, label: MONTHS_RU[m] });
          lastMonth = m;
        }
      }

      days.push({
        iso,
        inRange,
        submissions,
        solved,
        level: inRange ? getHeatmapLevel(submissions, solved) : -1,
      });

      cursor = new Date(cursor);
      cursor.setUTCDate(cursor.getUTCDate() + 1);
    }
    weeks.push(days);
    weekIdx += 1;
  }

  return { weeks, monthLabels };
}

function RatingChart({ history }) {
  if (!history || history.length === 0) return null;

  const points = history.map((h, i) => ({
    idx: i,
    rating: h.rating_after,
    delta: h.rating_delta,
    title: h.title,
    date: h.finished_at ? h.finished_at.slice(0, 10) : '',
  }));

  const ratings = points.map((p) => p.rating);
  const minR = Math.floor((Math.min(...ratings, 1000) - 100) / 100) * 100;
  const maxR = Math.ceil((Math.max(...ratings, 1400) + 100) / 100) * 100;
  const span = Math.max(200, maxR - minR);

  const W = 560;
  const H = 175;
  const padL = 44;
  const padR = 16;
  const padT = 16;
  const padB = 26;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;

  const xFor = (i) =>
    points.length === 1 ? padL + plotW / 2 : padL + (i / (points.length - 1)) * plotW;
  const yFor = (r) => padT + plotH - ((r - minR) / span) * plotH;

  const polyline = points.map((p) => `${xFor(p.idx).toFixed(1)},${yFor(p.rating).toFixed(1)}`).join(' ');
  const gridTicks = [minR, Math.round((minR + maxR) / 2), maxR];

  return (
    <div className="rating-chart-wrap">
      <svg viewBox={`0 0 ${W} ${H}`} className="rating-svg" role="img" aria-label="График рейтинга Elo">
        {gridTicks.map((tick) => {
          const y = yFor(tick);
          return (
            <g key={tick}>
              <line
                x1={padL}
                y1={y}
                x2={W - padR}
                y2={y}
                stroke="rgba(255,255,255,0.07)"
                strokeDasharray="3 4"
              />
              <text
                x={padL - 8}
                y={y + 3}
                textAnchor="end"
                fill="#7a7a86"
                fontSize="10"
                fontFamily="var(--font-mono)"
              >
                {tick}
              </text>
            </g>
          );
        })}

        {points.length > 1 && (
          <polyline
            fill="none"
            stroke="var(--accent)"
            strokeWidth="2"
            points={polyline}
          />
        )}

        {points.map((p) => {
          const cx = xFor(p.idx);
          const cy = yFor(p.rating);
          const sign = p.delta >= 0 ? `+${p.delta}` : `${p.delta}`;
          return (
            <g key={`${p.idx}-${p.date}`}>
              <title>
                {p.title}: {p.rating} ({sign})
              </title>
              <circle
                cx={cx}
                cy={cy}
                r="4"
                fill={p.delta >= 0 ? '#4ade80' : '#f87171'}
                stroke="#09090b"
                strokeWidth="1.5"
              />
            </g>
          );
        })}
      </svg>
    </div>
  );
}

export function ProgressDashboard({ user, onRequireAuth, onTrainTopic, onGoCatalog }) {
  const [nonce, setNonce] = useState(0);
  const [hoveredDay, setHoveredDay] = useState(null);
  const requestKey = `${user?.user_id || 'guest'}|${nonce}`;
  const [state, setState] = useState({ key: '', data: null, error: '' });

  const isLoading = Boolean(user) && state.key !== requestKey;

  useEffect(() => {
    if (!user) return undefined;
    let cancelled = false;

    getMyAnalytics()
      .then((data) => {
        if (!cancelled) setState({ key: requestKey, data, error: '' });
      })
      .catch((err) => {
        if (!cancelled) {
          setState({
            key: requestKey,
            data: null,
            error: err.message || 'Не удалось загрузить аналитику.',
          });
        }
      });

    return () => {
      cancelled = true;
    };
  }, [user, requestKey]);

  const data = state.key === requestKey ? state.data : null;
  const summary = data?.summary;
  const verdicts = data?.verdicts || [];
  const ratingBuckets = data?.rating_buckets || [];
  const strongTopics = data?.strong_topics || [];
  const weakTopics = data?.weak_topics || [];
  const ratingHistory = data?.rating_history || [];

  const heatmap = useMemo(
    () => buildHeatmapWeeks(data?.activity_365d || [], summary?.today),
    [data?.activity_365d, summary?.today],
  );

  if (!user) {
    return (
      <main className="catalog-page">
        <div className="container">
          <div className="catalog-card">
            <div className="catalog-empty">
              <div className="progress-empty-icon">
                <IconChart size={24} />
              </div>
              <h3>Аналитика роста и слабые темы</h3>
              <p>
                Войди в аккаунт, чтобы видеть тепловую карту активности за год, рейтинг по раундам,
                распределение вердиктов и темы для тренировки.
              </p>
              <button type="button" className="btn btn-primary" onClick={onRequireAuth}>
                Войти в аккаунт
              </button>
            </div>
          </div>
        </div>
      </main>
    );
  }

  const totalVerdicts = Math.max(1, verdicts.reduce((acc, v) => acc + v.count, 0));
  const maxBucket = Math.max(1, ...ratingBuckets.map((b) => b.count));
  const ratingInfo = summary?.rating_info || { tier: 'unrated', rank: 'Без рейтинга' };
  const rankTier = ratingInfo.tier || 'unrated';
  const rankColor = RANK_COLORS[rankTier] || RANK_COLORS.unrated;
  const rankClass = `rank-${rankTier}`;

  return (
    <main className="catalog-page">
      <div className="container">
        {state.error ? (
          <div className="catalog-card">
            <div className="catalog-empty">
              <div className="catalog-empty-icon">
                <IconAlert size={22} />
              </div>
              <h3>Не удалось загрузить аналитику</h3>
              <p>{state.error}</p>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setNonce((n) => n + 1)}
              >
                Повторить
              </button>
            </div>
          </div>
        ) : isLoading || !summary ? (
          <div className="progress-skeleton-stack">
            <div className="workspace-panel skeleton-panel">
              <span className="skeleton-block" style={{ width: '32%', height: '24px' }} />
              <span className="skeleton-block" style={{ width: '100%', height: '64px' }} />
            </div>
            <div className="workspace-panel skeleton-panel">
              <span className="skeleton-block" style={{ width: '28%' }} />
              <span className="skeleton-block" style={{ width: '100%', height: '120px' }} />
            </div>
          </div>
        ) : (
          <div className="progress-stack">
            {/* ===== CODEFORCES-STYLE PROFILE HEADER & KPI STRIP ===== */}
            <section className="cf-profile-card" aria-label="Профиль ученика">
              <div className="cf-profile-top">
                <div className="cf-identity">
                  <div className="cf-identity-row">
                    <h1 className="cf-username" style={{ color: rankColor }}>
                      {user.username}
                    </h1>
                    <span className={`cf-rank-badge tabular ${rankClass}`}>
                      {summary.rating !== null && summary.rating !== undefined
                        ? `${summary.rating} · ${ratingInfo.rank}`
                        : ratingInfo.rank}
                    </span>
                  </div>
                  <p className="cf-identity-sub">
                    Уровень практики: <strong>{summary.rank}</strong> · Раундов сыграно:{' '}
                    <span className="tabular">{summary.contests_played || 0}</span>
                  </p>
                </div>

                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => setNonce((n) => n + 1)}
                  disabled={isLoading}
                >
                  <IconRefresh size={15} />
                  <span>Обновить</span>
                </button>
              </div>

              <div className="cf-stats-strip">
                <div className="cf-stat-cell">
                  <span className="cf-stat-label">Решено задач</span>
                  <span className="cf-stat-value tabular">{summary.solved}</span>
                  <span className="cf-stat-sub">уникальных задач</span>
                </div>

                <div className="cf-stat-cell">
                  <span className="cf-stat-label">Рейтинг Elo</span>
                  <span className="cf-stat-value tabular" style={{ color: rankColor }}>
                    {summary.rating ?? '—'}
                  </span>
                  <span className="cf-stat-sub">
                    {summary.contests_played > 0
                      ? `раундов: ${summary.contests_played}`
                      : 'нет сыгранных раундов'}
                  </span>
                </div>

                <div className="cf-stat-cell">
                  <span className="cf-stat-label">Серия дней</span>
                  <span className="cf-stat-value tabular">{summary.streak}</span>
                  <span className="cf-stat-sub">
                    макс. за год: {summary.max_streak_365d ?? summary.streak}
                  </span>
                </div>

                <div className="cf-stat-cell">
                  <span className="cf-stat-label">Точность</span>
                  <span className="cf-stat-value tabular">{summary.accuracy_pct}%</span>
                  <span className="cf-stat-sub tabular">
                    {summary.accepted_submissions} OK / {summary.total_submissions}
                  </span>
                </div>

                <div className="cf-stat-cell">
                  <span className="cf-stat-label">Макс. сложность</span>
                  <span className="cf-stat-value tabular">{summary.max_solved_rating || '—'}</span>
                  <span className="cf-stat-sub tabular">
                    {summary.avg_solved_rating
                      ? `средняя: ${summary.avg_solved_rating}`
                      : 'реши первую задачу'}
                  </span>
                </div>
              </div>
            </section>

            {/* ===== 365-DAY CONTRIBUTION HEATMAP ===== */}
            <section className="cf-panel heatmap-panel" aria-label="Активность за 365 дней">
              <div className="heatmap-head">
                <div>
                  <h2>Активность за 365 дней</h2>
                  <p className="heatmap-sub">
                    {hoveredDay ? (
                      <>
                        <strong>{formatShortDateRu(hoveredDay.iso)}</strong>:{' '}
                        <span className="tabular">{hoveredDay.submissions}</span>{' '}
                        {pluralRu(hoveredDay.submissions, 'посылка', 'посылки', 'посылок')},{' '}
                        <span className="tabular">{hoveredDay.solved}</span> OK
                      </>
                    ) : (
                      <>
                        Активных дней за год:{' '}
                        <strong className="tabular">{summary.active_days_365d || 0}</strong> ·
                        наведи на клетку для деталей
                      </>
                    )}
                  </p>
                </div>

                <div className="heatmap-legend" aria-hidden="true">
                  <span>Меньше</span>
                  <span className="hm-cell hm-l0" />
                  <span className="hm-cell hm-l1" />
                  <span className="hm-cell hm-l2" />
                  <span className="hm-cell hm-l3" />
                  <span className="hm-cell hm-l4" />
                  <span>Больше</span>
                </div>
              </div>

              <div className="heatmap-scroll">
                <div className="heatmap-inner">
                  <div className="heatmap-months" aria-hidden="true">
                    {heatmap.monthLabels.map((m) => (
                      <span
                        key={`${m.weekIdx}-${m.label}`}
                        className="heatmap-month-label"
                        style={{ gridColumnStart: m.weekIdx + 2 }}
                      >
                        {m.label}
                      </span>
                    ))}
                  </div>

                  <div className="heatmap-body">
                    <div className="heatmap-dows" aria-hidden="true">
                      <span>Пн</span>
                      <span />
                      <span>Ср</span>
                      <span />
                      <span>Пт</span>
                      <span />
                      <span />
                    </div>

                    <div className="heatmap-weeks" onMouseLeave={() => setHoveredDay(null)}>
                      {heatmap.weeks.map((week, wIdx) => (
                        <div key={wIdx} className="heatmap-col">
                          {week.map((day) =>
                            day.inRange ? (
                              <button
                                key={day.iso}
                                type="button"
                                className={`hm-cell hm-l${day.level}`}
                                aria-label={`${formatShortDateRu(day.iso)}: ${day.submissions} ${pluralRu(day.submissions, 'посылка', 'посылки', 'посылок')}, ${day.solved} OK`}
                                title={`${formatShortDateRu(day.iso)}: ${day.submissions} ${pluralRu(day.submissions, 'посылка', 'посылки', 'посылок')}, ${day.solved} OK`}
                                onMouseEnter={() => setHoveredDay(day)}
                                onFocus={() => setHoveredDay(day)}
                              />
                            ) : (
                              <span key={day.iso} className="hm-cell hm-empty" aria-hidden="true" />
                            ),
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            </section>

            {/* ===== RATING CURVE & CONTEST HISTORY ===== */}
            <section className="cf-panel rating-panel" aria-label="Динамика рейтинга Elo">
              <div className="cf-panel-head">
                <div>
                  <h2>Динамика рейтинга Elo</h2>
                  <p>Пересчитывается после каждого завершённого виртуального или общего раунда</p>
                </div>
                {summary.rating !== null && summary.rating !== undefined && (
                  <span className={`cf-rank-badge tabular ${rankClass}`}>{summary.rating}</span>
                )}
              </div>

              {ratingHistory.length === 0 ? (
                <div className="rating-empty-note">
                  История рейтинга появится после первого завершённого раунда. В практике задачи не
                  влияют на Elo — тренируйся спокойно.
                </div>
              ) : (
                <div className="rating-content-grid">
                  <RatingChart history={ratingHistory} />
                  <div className="rating-history-list">
                    {ratingHistory
                      .slice(-5)
                      .reverse()
                      .map((item) => {
                        const sign = item.rating_delta >= 0 ? `+${item.rating_delta}` : `${item.rating_delta}`;
                        return (
                          <div key={item.participation_id} className="rating-history-row">
                            <div className="rating-history-main">
                              <span className="rating-history-title">{item.title}</span>
                              <span className="rating-history-meta tabular">
                                {item.solved_count} OK · штраф {item.penalty_min}
                              </span>
                            </div>
                            <div className="rating-history-right tabular">
                              <span className="rating-history-val">{item.rating_after}</span>
                              <span
                                className={
                                  item.rating_delta >= 0
                                    ? 'rating-delta-pos'
                                    : 'rating-delta-neg'
                                }
                              >
                                {sign}
                              </span>
                            </div>
                          </div>
                        );
                      })}
                  </div>
                </div>
              )}
            </section>

            {/* ===== BOTTOM 2-COLUMN ANALYTICS ===== */}
            <section className="analytics-grid">
              {/* Verdicts + Difficulty Buckets */}
              <div className="cf-panel analytics-card">
                <div className="analytics-card-head">
                  <h3>Вердикты и сложность</h3>
                  <p>Распределение посылок и решённых задач по рейтингу Codeforces</p>
                </div>

                {verdicts.length === 0 ? (
                  <div className="analytics-muted-empty">
                    Пока нет завершённых посылок. Реши задачу из каталога, чтобы увидеть статистику.
                  </div>
                ) : (
                  <>
                    <div className="verdict-stacked-bar">
                      {verdicts.map((v) => (
                        <div
                          key={v.verdict}
                          className="verdict-bar-seg"
                          style={{
                            width: `${(v.count / totalVerdicts) * 100}%`,
                            backgroundColor: VERDICT_COLORS[v.verdict] || '#8d96a8',
                          }}
                          title={`${v.verdict}: ${v.count}`}
                        />
                      ))}
                    </div>

                    <div className="verdict-pills-grid">
                      {verdicts.map((v) => {
                        const pct = Math.round((v.count / totalVerdicts) * 100);
                        return (
                          <div key={v.verdict} className="verdict-mini-stat">
                            <span
                              className="legend-dot"
                              style={{ backgroundColor: VERDICT_COLORS[v.verdict] || '#8d96a8' }}
                            />
                            <span className="legend-code">{v.verdict}</span>
                            <span className="verdict-mini-num tabular">
                              {v.count} ({pct}%)
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </>
                )}

                <div className="analytics-divider" />

                <div className="bucket-list">
                  {ratingBuckets.map((bucket) => {
                    const widthPct =
                      bucket.count > 0 ? Math.max(6, (bucket.count / maxBucket) * 100) : 0;
                    return (
                      <div key={bucket.label} className="bucket-row">
                        <span className="bucket-label tabular">{bucket.label}</span>
                        <div className="bucket-track">
                          <div
                            className="bucket-fill"
                            style={{
                              width: `${widthPct}%`,
                              backgroundColor: RATING_BAR_COLORS[bucket.label] || '#4b8bf5',
                            }}
                          />
                        </div>
                        <span className="bucket-count tabular">{bucket.count}</span>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Strong & Weak Topics */}
              <div className="cf-panel analytics-card">
                <div className="analytics-card-head">
                  <h3>Темы: сильные и на тренировку</h3>
                  <p>Нажми на тему, чтобы сразу открыть задачи по ней в каталоге</p>
                </div>

                {strongTopics.length === 0 && weakTopics.length === 0 ? (
                  <div className="analytics-muted-empty">
                    <p>
                      Реши пару задач, и здесь появятся твои сильные и слабые алгоритмические темы.
                    </p>
                    <button type="button" className="btn btn-secondary" onClick={onGoCatalog}>
                      Открыть каталог
                    </button>
                  </div>
                ) : (
                  <div className="topics-columns">
                    <div>
                      <div className="topics-subtitle">На тренировку</div>
                      {weakTopics.length === 0 ? (
                        <p className="field-hint">Пока нет проседающих тем.</p>
                      ) : (
                        <div className="topic-stat-list">
                          {weakTopics.map((t) => (
                            <button
                              key={t.tag}
                              type="button"
                              className="topic-stat-row"
                              onClick={() => onTrainTopic(t.tag)}
                            >
                              <span className="topic-stat-name">{t.tag}</span>
                              <span className="topic-stat-action">
                                <span className="topic-stat-warn tabular">{t.accuracy}%</span>
                                <IconArrowRight size={13} />
                              </span>
                            </button>
                          ))}
                        </div>
                      )}
                    </div>

                    <div>
                      <div className="topics-subtitle">Уверенные темы</div>
                      {strongTopics.length === 0 ? (
                        <p className="field-hint">
                          Реши задачи с точностью от 60%, чтобы тема стала уверенной.
                        </p>
                      ) : (
                        <div className="topic-stat-list">
                          {strongTopics.map((t) => (
                            <button
                              key={t.tag}
                              type="button"
                              className="topic-stat-row"
                              onClick={() => onTrainTopic(t.tag)}
                            >
                              <span className="topic-stat-name">{t.tag}</span>
                              <span className="topic-stat-meta topic-stat-good tabular">
                                {t.solved} OK · {t.accuracy}%
                              </span>
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>
            </section>
          </div>
        )}
      </div>
    </main>
  );
}
