import { useEffect, useState } from 'react';
import { getMyAnalytics } from '../api';
import {
  IconActivity,
  IconAlert,
  IconArrowRight,
  IconChart,
  IconCheckCircle,
  IconFlame,
  IconRefresh,
  IconShieldCheck,
} from './Icons';

const VERDICT_COLORS = {
  OK: '#4fcf8e',
  WA: '#f26b6b',
  CE: '#f5b942',
  TLE: '#e89b48',
  MLE: '#c28bff',
  RE: '#e05882',
  SE: '#8d96a8',
};

const RATING_BAR_COLORS = {
  '800–1000': '#9aa6be',
  '1100–1300': '#4fcf8e',
  '1400–1600': '#46d6d6',
  '1700–1900': '#4f8ef7',
  '2000+': '#f5b942',
};

export function ProgressDashboard({ user, onRequireAuth, onTrainTopic, onGoCatalog }) {
  const [nonce, setNonce] = useState(0);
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
                Войди в аккаунт, чтобы отслеживать динамику по дням, распределение вердиктов,
                сложность решённых задач и темы, которые стоит подтянуть.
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

  const data = state.key === requestKey ? state.data : null;
  const summary = data?.summary;
  const activity = data?.activity_14d || [];
  const verdicts = data?.verdicts || [];
  const ratingBuckets = data?.rating_buckets || [];
  const strongTopics = data?.strong_topics || [];
  const weakTopics = data?.weak_topics || [];

  const maxDailySub = Math.max(1, ...activity.map((d) => d.submissions));
  const totalVerdicts = Math.max(1, verdicts.reduce((acc, v) => acc + v.count, 0));
  const maxBucket = Math.max(1, ...ratingBuckets.map((b) => b.count));

  return (
    <main className="catalog-page">
      <div className="container">
        <div className="catalog-header">
          <div>
            <div className="catalog-title-row">
              <h1>Прогресс ученика</h1>
              {summary && <span className="catalog-count-pill">{summary.rank}</span>}
            </div>
            <p className="catalog-subtitle">
              Динамика решений, точность посылок и рекомендации по алгоритмическим темам.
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
          <div className="analytics-kpi-grid">
            {Array.from({ length: 4 }).map((_, idx) => (
              <div key={idx} className="workspace-panel skeleton-panel">
                <span className="skeleton-block" style={{ width: '50%' }} />
                <span className="skeleton-block" style={{ width: '35%', height: '26px' }} />
              </div>
            ))}
          </div>
        ) : (
          <>
            {/* ===== KPI CARDS ===== */}
            <section className="analytics-kpi-grid" aria-label="Ключевые показатели">
              <div className="kpi-card">
                <div className="kpi-head">
                  <span>Решено задач</span>
                  <span className="kpi-icon kpi-icon-green">
                    <IconCheckCircle size={17} />
                  </span>
                </div>
                <div className="kpi-value">{summary.solved}</div>
                <div className="kpi-sub">уникальных задач Codeforces</div>
              </div>

              <div className="kpi-card">
                <div className="kpi-head">
                  <span>Текущая серия</span>
                  <span className="kpi-icon kpi-icon-amber">
                    <IconFlame size={17} />
                  </span>
                </div>
                <div className="kpi-value">{summary.streak}</div>
                <div className="kpi-sub">дней подряд с решениями</div>
              </div>

              <div className="kpi-card">
                <div className="kpi-head">
                  <span>Точность посылок</span>
                  <span className="kpi-icon kpi-icon-blue">
                    <IconActivity size={17} />
                  </span>
                </div>
                <div className="kpi-value">{summary.accuracy_pct}%</div>
                <div className="kpi-sub">
                  {summary.accepted_submissions} OK из {summary.total_submissions} посылок
                </div>
              </div>

              <div className="kpi-card">
                <div className="kpi-head">
                  <span>Макс. сложность</span>
                  <span className="kpi-icon kpi-icon-blue">
                    <IconShieldCheck size={17} />
                  </span>
                </div>
                <div className="kpi-value">{summary.max_solved_rating || '—'}</div>
                <div className="kpi-sub">
                  {summary.avg_solved_rating
                    ? `средний рейтинг: ${summary.avg_solved_rating}`
                    : 'реши первую задачу'}
                </div>
              </div>
            </section>

            {/* ===== CHARTS ROW ===== */}
            <section className="analytics-grid">
              {/* 14-day activity SVG chart */}
              <div className="workspace-panel analytics-card">
                <div className="analytics-card-head">
                  <div>
                    <h3>Активность за 14 дней</h3>
                    <p>Все попытки (синий) и решённые задачи (зелёный)</p>
                  </div>
                </div>

                <div className="activity-chart-wrap">
                  <svg
                    viewBox="0 0 560 190"
                    className="activity-svg"
                    role="img"
                    aria-label="График активности за 14 дней"
                  >
                    {[0.25, 0.5, 0.75, 1].map((step) => {
                      const y = 152 - step * 124;
                      return (
                        <line
                          key={step}
                          x1="8"
                          y1={y}
                          x2="552"
                          y2={y}
                          stroke="rgba(255,255,255,0.06)"
                          strokeDasharray="3 4"
                        />
                      );
                    })}
                    <line
                      x1="8"
                      y1="152"
                      x2="552"
                      y2="152"
                      stroke="rgba(255,255,255,0.12)"
                    />

                    {activity.map((day, idx) => {
                      const slot = 544 / 14;
                      const xCenter = 8 + slot * idx + slot / 2;
                      const subH = day.submissions > 0 ? Math.max(6, (day.submissions / maxDailySub) * 124) : 2;
                      const okH = day.solved > 0 ? Math.max(6, (day.solved / maxDailySub) * 124) : 0;
                      const showLabel = idx % 2 === 0 || idx === activity.length - 1;

                      return (
                        <g key={day.date}>
                          <title>
                            {day.label}: посылок {day.submissions}, решено {day.solved}
                          </title>
                          <rect
                            x={xCenter - 10}
                            y={152 - subH}
                            width="20"
                            height={subH}
                            rx="4"
                            fill={day.submissions > 0 ? 'rgba(79, 142, 247, 0.45)' : 'rgba(255,255,255,0.06)'}
                          />
                          {okH > 0 && (
                            <rect
                              x={xCenter - 10}
                              y={152 - okH}
                              width="20"
                              height={okH}
                              rx="4"
                              fill="#4fcf8e"
                            />
                          )}
                          {day.submissions > 0 && (
                            <text
                              x={xCenter}
                              y={146 - subH}
                              textAnchor="middle"
                              fill="rgba(242,244,250,0.72)"
                              fontSize="10"
                              fontFamily="var(--font-mono)"
                            >
                              {day.submissions}
                            </text>
                          )}
                          {showLabel && (
                            <text
                              x={xCenter}
                              y="174"
                              textAnchor="middle"
                              fill="rgba(242,244,250,0.45)"
                              fontSize="10"
                              fontFamily="var(--font-mono)"
                            >
                              {day.label}
                            </text>
                          )}
                        </g>
                      );
                    })}
                  </svg>
                </div>
              </div>

              {/* Verdicts distribution */}
              <div className="workspace-panel analytics-card">
                <div className="analytics-card-head">
                  <div>
                    <h3>Распределение вердиктов</h3>
                    <p>По всем завершённым посылкам в isolate</p>
                  </div>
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

                    <div className="verdict-legend-list">
                      {verdicts.map((v) => {
                        const pct = Math.round((v.count / totalVerdicts) * 100);
                        return (
                          <div key={v.verdict} className="verdict-legend-row">
                            <span className="verdict-legend-left">
                              <span
                                className="legend-dot"
                                style={{ backgroundColor: VERDICT_COLORS[v.verdict] || '#8d96a8' }}
                              />
                              <span className="legend-code">{v.verdict}</span>
                            </span>
                            <span className="verdict-legend-right">
                              <strong>{v.count}</strong> ({pct}%)
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </>
                )}
              </div>

              {/* Difficulty growth buckets */}
              <div className="workspace-panel analytics-card">
                <div className="analytics-card-head">
                  <div>
                    <h3>Рост по сложности</h3>
                    <p>Решённые задачи по диапазонам рейтинга Codeforces</p>
                  </div>
                </div>

                <div className="bucket-list">
                  {ratingBuckets.map((bucket) => {
                    const widthPct = bucket.count > 0 ? Math.max(8, (bucket.count / maxBucket) * 100) : 0;
                    return (
                      <div key={bucket.label} className="bucket-row">
                        <span className="bucket-label">{bucket.label}</span>
                        <div className="bucket-track">
                          <div
                            className="bucket-fill"
                            style={{
                              width: `${widthPct}%`,
                              backgroundColor: RATING_BAR_COLORS[bucket.label] || '#4f8ef7',
                            }}
                          />
                        </div>
                        <span className="bucket-count">{bucket.count}</span>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Strong & weak topics */}
              <div className="workspace-panel analytics-card">
                <div className="analytics-card-head">
                  <div>
                    <h3>Темы: сильные и на тренировку</h3>
                    <p>Нажми на тему, чтобы сразу открыть задачи по ней</p>
                  </div>
                </div>

                {strongTopics.length === 0 && weakTopics.length === 0 ? (
                  <div className="analytics-muted-empty">
                    <p>Реши пару задач, и здесь появятся твои сильные и слабые алгоритмические темы.</p>
                    <button type="button" className="btn btn-secondary btn-sm" onClick={onGoCatalog}>
                      Открыть каталог
                    </button>
                  </div>
                ) : (
                  <div className="topics-columns">
                    <div>
                      <div className="topics-subtitle">Решённые темы</div>
                      {strongTopics.length === 0 ? (
                        <p className="field-hint">Пока нет решённых тем.</p>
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
                              <span className="topic-stat-meta topic-stat-good">
                                {t.solved} OK · {t.accuracy}%
                              </span>
                            </button>
                          ))}
                        </div>
                      )}
                    </div>

                    <div>
                      <div className="topics-subtitle">Стоит потренировать</div>
                      {weakTopics.length === 0 ? (
                        <p className="field-hint">Отличная точность — слабых тем пока нет.</p>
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
                                <span className="topic-stat-warn">{t.accuracy}%</span>
                                <IconArrowRight size={13} />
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
          </>
        )}
      </div>
    </main>
  );
}
