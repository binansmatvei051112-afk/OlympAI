import { useEffect, useState } from 'react';
import { getContests, joinScheduledContest, startVirtualContest } from '../api';
import {
  IconAlert,
  IconArrowRight,
  IconCheckCircle,
  IconClock,
  IconLoader,
  IconPlay,
  IconRefresh,
} from './Icons';

function formatDateTimeRu(iso) {
  if (!iso) return '—';
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return '—';
  return dt.toLocaleString('ru-RU', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function formatDelta(delta) {
  if (delta === null || delta === undefined) return null;
  return delta >= 0 ? `+${delta}` : `${delta}`;
}

export function ContestsList({ user, onRequireAuth, onOpenContest, onUnauthorized }) {
  const [nonce, setNonce] = useState(0);
  const requestKey = `${user?.user_id || 'guest'}|${nonce}`;
  const [state, setState] = useState({ key: '', data: null, error: '' });
  const [busyDivision, setBusyDivision] = useState(null);
  const [busyJoinId, setBusyJoinId] = useState(null);
  const [actionError, setActionError] = useState('');

  const isLoading = state.key !== requestKey;
  const data = state.key === requestKey ? state.data : null;

  useEffect(() => {
    let cancelled = false;

    getContests()
      .then((res) => {
        if (!cancelled) setState({ key: requestKey, data: res, error: '' });
      })
      .catch((err) => {
        if (!cancelled) {
          setState({
            key: requestKey,
            data: null,
            error: err.message || 'Не удалось загрузить список раундов.',
          });
        }
      });

    return () => {
      cancelled = true;
    };
  }, [requestKey]);

  const handleStartVirtual = async (division) => {
    if (!user) {
      onRequireAuth();
      return;
    }
    setActionError('');
    setBusyDivision(division);
    try {
      const res = await startVirtualContest(division);
      onOpenContest(res.contest_id);
    } catch (err) {
      if (err.status === 401) {
        onUnauthorized();
      } else {
        setActionError(err.message || 'Не удалось запустить виртуальный раунд.');
        setNonce((n) => n + 1);
      }
    } finally {
      setBusyDivision(null);
    }
  };

  const handleJoinScheduled = async (contest) => {
    if (!user) {
      onRequireAuth();
      return;
    }
    if (contest.joined || contest.phase === 'finished') {
      onOpenContest(contest.contest_id);
      return;
    }
    setActionError('');
    setBusyJoinId(contest.contest_id);
    try {
      await joinScheduledContest(contest.contest_id);
      onOpenContest(contest.contest_id);
    } catch (err) {
      if (err.status === 401) {
        onUnauthorized();
      } else {
        setActionError(err.message || 'Не удалось войти в раунд.');
      }
    } finally {
      setBusyJoinId(null);
    }
  };

  const divisions = data?.divisions || [];
  const scheduled = data?.scheduled || [];
  const myParticipations = data?.my_participations || [];
  const activeContestId = data?.active_contest_id || null;

  return (
    <main className="catalog-page">
      <div className="container">
        <div className="catalog-header">
          <div>
            <div className="catalog-title-row">
              <h1>Соревновательные раунды</h1>
              <span className="catalog-count-pill tabular">ICPC · Elo</span>
            </div>
            <p className="catalog-subtitle">
              Незнакомые задачи из скрытого пула, строгий таймер, штраф +20 мин за неудачные попытки
              и отключённый ИИ-наставник до финиша.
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

        {actionError && (
          <div className="alert-error contest-banner-alert" role="alert">
            <IconAlert size={16} />
            <span>{actionError}</span>
          </div>
        )}

        {activeContestId && (
          <section className="contest-active-banner" aria-label="Активный раунд">
            <div className="contest-active-left">
              <span className="contest-live-dot" aria-hidden="true" />
              <div>
                <div className="contest-active-title">
                  У тебя сейчас идёт раунд <span className="tabular">#{activeContestId}</span>
                </div>
                <p className="contest-active-sub">
                  Таймер тикает, ИИ-наставник отключён. Заверши этот раунд, чтобы открыть итоги и
                  дорешивание.
                </p>
              </div>
            </div>
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => onOpenContest(activeContestId)}
            >
              <span>Вернуться в раунд</span>
              <IconArrowRight size={15} />
            </button>
          </section>
        )}

        {state.error ? (
          <div className="catalog-card">
            <div className="catalog-empty">
              <div className="catalog-empty-icon">
                <IconAlert size={22} />
              </div>
              <h3>Не удалось загрузить раунды</h3>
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
        ) : isLoading ? (
          <div className="contest-skeleton-grid">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="cf-panel skeleton-panel">
                <span className="skeleton-block" style={{ width: '40%', height: '20px' }} />
                <span className="skeleton-block" style={{ width: '80%' }} />
                <span className="skeleton-block" style={{ width: '60%' }} />
              </div>
            ))}
          </div>
        ) : (
          <div className="contests-stack">
            {/* ===== VIRTUAL DIVISIONS ===== */}
            <section className="cf-panel contests-section" aria-label="Виртуальные раунды">
              <div className="contests-section-head">
                <div>
                  <h2>Виртуальные раунды 24/7</h2>
                  <p>
                    Подбираются персонально без уже решённых тобой задач. После финиша открывается
                    дорешивание с ИИ-наставником.
                  </p>
                </div>
                <span className="contests-rule-pill tabular">
                  CE / SE без штрафа · WA / TLE / RE +20 мин
                </span>
              </div>

              <div className="division-list">
                {divisions.map((div) => {
                  const isStarting = busyDivision === div.division;
                  const disabled = Boolean(busyDivision) || Boolean(activeContestId);
                  return (
                    <article key={div.division} className="division-row">
                      <div className="division-main">
                        <div className="division-title-row">
                          <h3 className="division-name">{div.division}</h3>
                          <span className="division-range tabular">{div.rating_range}</span>
                        </div>
                        <p className="division-desc">{div.description}</p>
                      </div>

                      <div className="division-specs tabular">
                        <span className="division-spec-chip">
                          {div.problems_count} {div.problems_count === 3 ? 'задачи' : 'задач'}
                        </span>
                        <span className="division-spec-chip">
                          <IconClock size={13} />
                          <span>{div.duration_min} мин</span>
                        </span>
                      </div>

                      <div className="division-action">
                        <button
                          type="button"
                          className="btn btn-primary btn-sm"
                          disabled={disabled}
                          onClick={() => handleStartVirtual(div.division)}
                          title={
                            activeContestId
                              ? `Сначала заверши активный раунд #${activeContestId}`
                              : `Запустить ${div.division}`
                          }
                        >
                          {isStarting ? <IconLoader size={14} /> : <IconPlay size={13} />}
                          <span>
                            {isStarting
                              ? 'Подбираем задачи...'
                              : user
                                ? 'Начать раунд'
                                : 'Войти и начать'}
                          </span>
                        </button>
                      </div>
                    </article>
                  );
                })}
              </div>
            </section>

            {/* ===== SCHEDULED CONTESTS ===== */}
            {scheduled.length > 0 && (
              <section className="cf-panel contests-section" aria-label="Общие раунды">
                <div className="contests-section-head">
                  <div>
                    <h2>Общие раунды по расписанию</h2>
                    <p>Единый набор задач и общая таблица результатов (Standings) для всех участников.</p>
                  </div>
                </div>

                <div
                  className="contest-table-wrap contest-table-desktop"
                  tabIndex={0}
                  role="region"
                  aria-label="Общие раунды"
                >
                  <table className="contest-data-table">
                    <thead>
                      <tr>
                        <th scope="col">Раунд</th>
                        <th scope="col">Дивизион</th>
                        <th scope="col">Старт</th>
                        <th scope="col">Статус</th>
                        <th scope="col">Участники</th>
                        <th scope="col" className="col-right">
                          Действие
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {scheduled.map((c) => {
                        const joining = busyJoinId === c.contest_id;
                        const phaseLabel =
                          c.phase === 'live'
                            ? 'Идёт сейчас'
                            : c.phase === 'upcoming'
                              ? 'Скоро'
                              : 'Завершён';
                        return (
                          <tr key={c.contest_id}>
                            <th scope="row" className="contest-row-title">
                              {c.title}
                            </th>
                            <td className="tabular">{c.division}</td>
                            <td className="tabular">{formatDateTimeRu(c.starts_at)}</td>
                            <td>
                              <span className={`phase-pill phase-${c.phase}`}>{phaseLabel}</span>
                            </td>
                            <td className="tabular">{c.participants_count}</td>
                            <td className="col-right">
                              {c.phase === 'upcoming' ? (
                                <button
                                  type="button"
                                  className="btn btn-secondary btn-sm"
                                  onClick={() => onOpenContest(c.contest_id)}
                                >
                                  Страница раунда
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  className={`btn btn-sm ${
                                    c.phase === 'live' && !c.joined ? 'btn-primary' : 'btn-secondary'
                                  }`}
                                  disabled={joining}
                                  onClick={() => handleJoinScheduled(c)}
                                >
                                  {joining ? (
                                    <IconLoader size={13} />
                                  ) : c.joined ? (
                                    'Открыть'
                                  ) : c.phase === 'live' ? (
                                    'Участвовать'
                                  ) : (
                                    'Результаты'
                                  )}
                                </button>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                <div className="contest-mobile-cards">
                  {scheduled.map((c) => {
                    const joining = busyJoinId === c.contest_id;
                    const phaseLabel =
                      c.phase === 'live'
                        ? 'Идёт сейчас'
                        : c.phase === 'upcoming'
                          ? 'Скоро'
                          : 'Завершён';
                    return (
                      <article key={c.contest_id} className="contest-mobile-card">
                        <div className="contest-mobile-card-head">
                          <div className="contest-mobile-card-title">{c.title}</div>
                          <span className={`phase-pill phase-${c.phase}`}>{phaseLabel}</span>
                        </div>
                        <div className="contest-mobile-card-meta tabular">
                          <span>{c.division}</span>
                          <span>{formatDateTimeRu(c.starts_at)}</span>
                          <span>Участники: {c.participants_count}</span>
                        </div>
                        <div className="contest-mobile-card-actions">
                          {c.phase === 'upcoming' ? (
                            <button
                              type="button"
                              className="btn btn-secondary btn-sm"
                              onClick={() => onOpenContest(c.contest_id)}
                            >
                              Страница раунда
                            </button>
                          ) : (
                            <button
                              type="button"
                              className={`btn btn-sm ${
                                c.phase === 'live' && !c.joined ? 'btn-primary' : 'btn-secondary'
                              }`}
                              disabled={joining}
                              onClick={() => handleJoinScheduled(c)}
                            >
                              {joining ? (
                                <IconLoader size={13} />
                              ) : c.joined ? (
                                'Открыть'
                              ) : c.phase === 'live' ? (
                                'Участвовать'
                              ) : (
                                'Результаты'
                              )}
                            </button>
                          )}
                        </div>
                      </article>
                    );
                  })}
                </div>
              </section>
            )}

            {/* ===== MY CONTEST HISTORY ===== */}
            {user && (
              <section className="cf-panel contests-section" aria-label="История моих раундов">
                <div className="contests-section-head">
                  <div>
                    <h2>Мои раунды</h2>
                    <p>Открой завершённый раунд, чтобы посмотреть Standings и дорешать задачи с ИИ.</p>
                  </div>
                  <span className="contests-rule-pill tabular">
                    Всего: {myParticipations.length}
                  </span>
                </div>

                {myParticipations.length === 0 ? (
                  <div className="contests-empty-inline">
                    Ты ещё не запускал раунды. Выбери подходящий дивизион выше (например,{' '}
                    <strong>Div. 4</strong> или <strong>Blitz</strong>), чтобы открыть рейтинг Elo.
                  </div>
                ) : (
                  <>
                    <div
                      className="contest-table-wrap contest-table-desktop"
                      tabIndex={0}
                      role="region"
                      aria-label="История моих раундов"
                    >
                      <table className="contest-data-table">
                      <thead>
                        <tr>
                          <th scope="col">Раунд</th>
                          <th scope="col">Статус</th>
                          <th scope="col">Решено</th>
                          <th scope="col">Штраф</th>
                          <th scope="col">Рейтинг Elo</th>
                          <th scope="col">Дата</th>
                          <th scope="col" className="col-right">
                            Дорешивание
                          </th>
                        </tr>
                      </thead>
                      <tbody>
                        {myParticipations.map((p) => {
                          const deltaStr = formatDelta(p.rating_delta);
                          return (
                            <tr key={p.participation_id}>
                              <th scope="row" className="contest-row-title">
                                <span>{p.title}</span>
                                <span className="contest-row-sub tabular">#{p.contest_id}</span>
                              </th>
                              <td>
                                {p.status === 'active' ? (
                                  <span className="phase-pill phase-live">Идёт</span>
                                ) : (
                                  <span className="phase-pill phase-finished">
                                    <IconCheckCircle size={12} />
                                    <span>Завершён</span>
                                  </span>
                                )}
                              </td>
                              <td className="tabular">
                                <strong>{p.solved_count}</strong> / {p.total_problems}
                              </td>
                              <td className="tabular">{p.penalty_min} мин</td>
                              <td className="tabular">
                                {p.rating_after !== null && p.rating_after !== undefined ? (
                                  <span className="elo-change-inline">
                                    <span>{p.rating_after}</span>
                                    {deltaStr && (
                                      <span
                                        className={
                                          p.rating_delta >= 0
                                            ? 'rating-delta-pos'
                                            : 'rating-delta-neg'
                                        }
                                      >
                                        {deltaStr}
                                      </span>
                                    )}
                                  </span>
                                ) : (
                                  <span className="stmt-muted">—</span>
                                )}
                              </td>
                              <td className="tabular">{formatDateTimeRu(p.started_at)}</td>
                              <td className="col-right">
                                <button
                                  type="button"
                                  className="btn btn-secondary btn-sm"
                                  onClick={() => onOpenContest(p.contest_id)}
                                >
                                  {p.status === 'active' ? 'Продолжить' : 'Открыть'}
                                </button>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                    </div>

                    <div className="contest-mobile-cards">
                      {myParticipations.map((p) => {
                        const deltaStr = formatDelta(p.rating_delta);
                        return (
                          <article key={p.participation_id} className="contest-mobile-card">
                            <div className="contest-mobile-card-head">
                              <div className="contest-mobile-card-title-wrap">
                                <span className="contest-mobile-card-title">{p.title}</span>
                                <span className="contest-row-sub tabular">#{p.contest_id}</span>
                              </div>
                              {p.status === 'active' ? (
                                <span className="phase-pill phase-live">Идёт</span>
                              ) : (
                                <span className="phase-pill phase-finished">
                                  <IconCheckCircle size={12} />
                                  <span>Завершён</span>
                                </span>
                              )}
                            </div>

                            <div className="contest-mobile-card-stats tabular">
                              <div className="contest-mobile-stat">
                                <span className="contest-mobile-stat-label">Решено</span>
                                <span className="contest-mobile-stat-val">
                                  <strong>{p.solved_count}</strong> / {p.total_problems}
                                </span>
                              </div>
                              <div className="contest-mobile-stat">
                                <span className="contest-mobile-stat-label">Штраф</span>
                                <span className="contest-mobile-stat-val">{p.penalty_min} мин</span>
                              </div>
                              <div className="contest-mobile-stat">
                                <span className="contest-mobile-stat-label">Elo</span>
                                <span className="contest-mobile-stat-val">
                                  {p.rating_after !== null && p.rating_after !== undefined ? (
                                    <span className="elo-change-inline">
                                      <span>{p.rating_after}</span>
                                      {deltaStr && (
                                        <span
                                          className={
                                            p.rating_delta >= 0
                                              ? 'rating-delta-pos'
                                              : 'rating-delta-neg'
                                          }
                                        >
                                          {deltaStr}
                                        </span>
                                      )}
                                    </span>
                                  ) : (
                                    <span className="stmt-muted">—</span>
                                  )}
                                </span>
                              </div>
                            </div>

                            <div className="contest-mobile-card-footer">
                              <span className="contest-mobile-date tabular">
                                {formatDateTimeRu(p.started_at)}
                              </span>
                              <button
                                type="button"
                                className="btn btn-secondary btn-sm"
                                onClick={() => onOpenContest(p.contest_id)}
                              >
                                {p.status === 'active' ? 'Продолжить' : 'Открыть'}
                              </button>
                            </div>
                          </article>
                        );
                      })}
                    </div>
                  </>
                )}
              </section>
            )}
          </div>
        )}
      </div>
    </main>
  );
}
