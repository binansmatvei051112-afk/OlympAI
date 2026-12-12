import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  finishContest,
  getContest,
  getContestStandings,
  joinScheduledContest,
} from '../api';
import {
  IconAlert,
  IconCheckCircle,
  IconChevronLeft,
  IconClock,
  IconLoader,
  IconRefresh,
  IconShieldCheck,
} from './Icons';
import { ProblemWorkspace } from './ProblemWorkspace';

function formatCountdown(totalSeconds) {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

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

function badgeToneClass(problem) {
  if (problem.solved) return 'icpc-cell-ok';
  if (problem.upsolved) return 'icpc-cell-upsolved';
  if (problem.pending) return 'icpc-cell-pending';
  if (problem.wrong_attempts > 0) return 'icpc-cell-fail';
  return 'icpc-cell-idle';
}

export function ContestRoom({
  contestId,
  user,
  solvedSet,
  onBack,
  onRequireAuth,
  onSessionUpdated,
  onUnauthorized,
}) {
  const [reloadNonce, setReloadNonce] = useState(0);
  const requestKey = `${contestId}|${user?.user_id || 'guest'}|${reloadNonce}`;
  const [roomState, setRoomState] = useState({ key: '', contest: null, standings: null, error: '' });
  const [actionError, setActionError] = useState('');
  const [activeTab, setActiveTab] = useState('A');
  const [confirmFinish, setConfirmFinish] = useState(false);
  const [finishing, setFinishing] = useState(false);
  const [joining, setJoining] = useState(false);
  const [refreshingStandings, setRefreshingStandings] = useState(false);

  // Синхронизация таймера относительно серверного времени
  const [clockOffsetMs, setClockOffsetMs] = useState(0);
  const [nowTick, setNowTick] = useState(() => Date.now());
  const autoFinalizedRef = useRef(false);

  const loading = roomState.key !== requestKey;
  const contest = roomState.key === requestKey ? roomState.contest : null;
  const standings = roomState.key === requestKey ? roomState.standings : null;
  const error = roomState.key === requestKey ? roomState.error : '';

  const applyFetchedData = useCallback((key, detail, stand) => {
    setRoomState((prev) => ({
      key,
      contest: detail,
      standings: stand ?? prev.standings,
      error: '',
    }));

    if (detail?.server_now) {
      const srvMs = Date.parse(detail.server_now);
      if (!Number.isNaN(srvMs)) {
        setClockOffsetMs(Date.now() - srvMs);
      }
    }

    setActiveTab((prev) => {
      const letters = (detail?.problems || []).map((p) => p.letter);
      if (prev === 'standings') return prev;
      if (letters.includes(prev)) return prev;
      return letters[0] || 'standings';
    });
  }, []);

  const refreshSilently = useCallback(async () => {
    try {
      const [detail, stand] = await Promise.all([
        getContest(contestId),
        getContestStandings(contestId).catch(() => null),
      ]);
      applyFetchedData(requestKey, detail, stand);
    } catch (err) {
      if (err.status === 401) {
        onUnauthorized();
      }
    }
  }, [contestId, requestKey, applyFetchedData, onUnauthorized]);

  useEffect(() => {
    let cancelled = false;
    autoFinalizedRef.current = false;

    Promise.all([
      getContest(contestId),
      getContestStandings(contestId).catch(() => null),
    ])
      .then(([detail, stand]) => {
        if (!cancelled) {
          applyFetchedData(requestKey, detail, stand);
        }
      })
      .catch((err) => {
        if (cancelled) return;
        if (err.status === 401) {
          onUnauthorized();
        } else {
          setRoomState({
            key: requestKey,
            contest: null,
            standings: null,
            error: err.message || 'Не удалось загрузить раунд.',
          });
        }
      });

    return () => {
      cancelled = true;
    };
  }, [contestId, requestKey, applyFetchedData, onUnauthorized]);

  const participation = contest?.participation || null;
  const isParticipantActive = participation?.status === 'active';
  const isParticipantFinished = participation?.status === 'finished';

  const targetEndsIso = isParticipantActive
    ? participation.ends_at
    : contest?.phase === 'upcoming'
      ? contest.starts_at
      : contest?.phase === 'live'
        ? contest.ends_at
        : null;

  const shouldTick = Boolean(targetEndsIso) && (isParticipantActive || contest?.phase !== 'finished');

  useEffect(() => {
    if (!shouldTick) return undefined;
    const id = setInterval(() => {
      setNowTick(Date.now());
    }, 1000);
    return () => clearInterval(id);
  }, [shouldTick]);

  const remainingSec = useMemo(() => {
    if (!targetEndsIso) return 0;
    const endMs = Date.parse(targetEndsIso);
    if (Number.isNaN(endMs)) return 0;
    const estServerNow = nowTick - clockOffsetMs;
    return Math.max(0, Math.floor((endMs - estServerNow) / 1000));
  }, [targetEndsIso, nowTick, clockOffsetMs]);

  useEffect(() => {
    if (!isParticipantActive || !targetEndsIso) return;
    if (remainingSec <= 0 && !autoFinalizedRef.current) {
      autoFinalizedRef.current = true;
      refreshSilently().then(() => {
        onSessionUpdated?.();
      });
    }
  }, [isParticipantActive, targetEndsIso, remainingSec, refreshSilently, onSessionUpdated]);

  const handleFinish = async () => {
    if (!user) {
      onRequireAuth();
      return;
    }
    setActionError('');
    setFinishing(true);
    try {
      await finishContest(contestId);
      setConfirmFinish(false);
      await refreshSilently();
      onSessionUpdated?.();
    } catch (err) {
      if (err.status === 401) {
        onUnauthorized();
      } else {
        setActionError(err.message || 'Не удалось завершить раунд.');
      }
    } finally {
      setFinishing(false);
    }
  };

  const handleJoin = async () => {
    if (!user) {
      onRequireAuth();
      return;
    }
    setActionError('');
    setJoining(true);
    try {
      await joinScheduledContest(contestId);
      await refreshSilently();
    } catch (err) {
      if (err.status === 401) {
        onUnauthorized();
      } else {
        setActionError(err.message || 'Не удалось присоединиться к раунду.');
      }
    } finally {
      setJoining(false);
    }
  };

  const handleRefreshStandings = async () => {
    setRefreshingStandings(true);
    try {
      const stand = await getContestStandings(contestId);
      setRoomState((prev) => ({ ...prev, standings: stand }));
    } catch {
      /* ignore transient refresh failure */
    } finally {
      setRefreshingStandings(false);
    }
  };

  const handleSubmissionDone = useCallback(() => {
    refreshSilently();
    onSessionUpdated?.();
  }, [refreshSilently, onSessionUpdated]);

  const problems = contest?.problems || [];
  const activeProblem = problems.find((p) => p.letter === activeTab) || null;
  const timerUrgent = isParticipantActive && remainingSec > 0 && remainingSec < 600;

  if (loading) {
    return (
      <main className="workspace-page">
        <div className="container workspace-container">
          <div className="contest-room-skeleton">
            <div className="cf-panel skeleton-panel">
              <span className="skeleton-block" style={{ width: '35%', height: '24px' }} />
              <span className="skeleton-block" style={{ width: '65%' }} />
            </div>
            <div className="cf-panel skeleton-panel">
              <span className="skeleton-block" style={{ width: '100%', height: '240px' }} />
            </div>
          </div>
        </div>
      </main>
    );
  }

  if (error || !contest) {
    return (
      <main className="catalog-page">
        <div className="container">
          <div className="catalog-card">
            <div className="catalog-empty">
              <div className="catalog-empty-icon">
                <IconAlert size={22} />
              </div>
              <h3>Не удалось открыть раунд #{contestId}</h3>
              <p>{error || 'Раунд не найден или недоступен.'}</p>
              <div className="hero-actions">
                <button type="button" className="btn btn-secondary" onClick={onBack}>
                  К списку раундов
                </button>
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => setReloadNonce((n) => n + 1)}
                >
                  Повторить
                </button>
              </div>
            </div>
          </div>
        </div>
      </main>
    );
  }

  const ratingTier = participation?.rating_info?.tier || 'unrated';
  const ratingRankName = participation?.rating_info?.rank || '';
  const deltaStr =
    participation?.rating_delta !== null && participation?.rating_delta !== undefined
      ? participation.rating_delta >= 0
        ? `+${participation.rating_delta}`
        : `${participation.rating_delta}`
      : null;

  return (
    <main className="workspace-page contest-room-page">
      <div className="container workspace-container">
        {/* ===== CONTEST HEADER BAR ===== */}
        <section className="cf-panel contest-header-bar" aria-label="Панель раунда">
          <div className="contest-header-top">
            <div className="contest-header-left">
              <button type="button" className="btn btn-ghost btn-sm" onClick={onBack}>
                <IconChevronLeft size={16} />
                <span>К раундам</span>
              </button>
              <div className="contest-title-block">
                <div className="contest-title-line">
                  <h1>{contest.title}</h1>
                  <span className="contest-meta-pill tabular">{contest.division}</span>
                  <span className="contest-meta-pill">
                    {contest.mode === 'virtual' ? 'Виртуальный' : 'Общий'}
                  </span>
                </div>
              </div>
            </div>

            <div className="contest-header-right">
              {isParticipantActive && (
                <>
                  <div
                    className={`contest-timer-box tabular ${timerUrgent ? 'contest-timer-urgent' : ''}`}
                    title="Оставшееся время раунда"
                  >
                    <IconClock size={14} />
                    <span>{formatCountdown(remainingSec)}</span>
                  </div>

                  <span className="contest-lock-badge" title="ИИ-наставник отключён на сервере до конца раунда">
                    <IconShieldCheck size={14} />
                    <span>ИИ отключён</span>
                  </span>

                  {!confirmFinish ? (
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => setConfirmFinish(true)}
                    >
                      Завершить раунд
                    </button>
                  ) : (
                    <div className="contest-confirm-inline" role="group" aria-label="Подтверждение завершения">
                      <span className="contest-confirm-label">Завершить досрочно?</span>
                      <button
                        type="button"
                        className="btn btn-primary btn-sm"
                        onClick={handleFinish}
                        disabled={finishing}
                      >
                        {finishing ? <IconLoader size={13} /> : 'Да, завершить'}
                      </button>
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        onClick={() => setConfirmFinish(false)}
                        disabled={finishing}
                      >
                        Отмена
                      </button>
                    </div>
                  )}
                </>
              )}

              {isParticipantFinished && (
                <span className="contest-upsolve-badge">
                  <IconCheckCircle size={14} />
                  <span>Дорешивание (Upsolving) · ИИ доступен</span>
                </span>
              )}

              {!participation && contest.phase === 'live' && (
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={handleJoin}
                  disabled={joining}
                >
                  {joining ? <IconLoader size={13} /> : 'Войти в раунд'}
                </button>
              )}

              {!participation && contest.phase === 'upcoming' && (
                <div className="contest-timer-box tabular">
                  <IconClock size={14} />
                  <span>До старта: {formatCountdown(remainingSec)}</span>
                </div>
              )}
            </div>
          </div>

          {/* ===== POST-FINISH ELO SUMMARY STRIP ===== */}
          {isParticipantFinished && (
            <div className="contest-summary-strip">
              <div className="contest-summary-item">
                <span className="contest-summary-label">Решено в раунде</span>
                <span className="contest-summary-val tabular">
                  {participation.solved_count} / {problems.length}
                </span>
              </div>
              <div className="contest-summary-item">
                <span className="contest-summary-label">ICPC штраф</span>
                <span className="contest-summary-val tabular">{participation.penalty_min} мин</span>
              </div>
              <div className="contest-summary-item">
                <span className="contest-summary-label">Изменение Elo</span>
                <span className="contest-summary-val tabular">
                  {participation.rating_before ?? '—'} →{' '}
                  <span className={`cf-rank-badge rank-${ratingTier}`}>
                    {participation.rating_after ?? '—'}
                    {ratingRankName ? ` · ${ratingRankName}` : ''}
                  </span>{' '}
                  {deltaStr && (
                    <span
                      className={
                        participation.rating_delta >= 0 ? 'rating-delta-pos' : 'rating-delta-neg'
                      }
                    >
                      ({deltaStr})
                    </span>
                  )}
                </span>
              </div>
            </div>
          )}

          {/* ===== PROBLEM STRIP + STANDINGS TABS ===== */}
          <div className="contest-tabs-bar" role="tablist" aria-label="Задачи и таблица раунда">
            {problems.map((p) => {
              const selected = activeTab === p.letter;
              const badgeText = p.upsolved && !p.solved ? 'up' : p.badge;
              return (
                <button
                  key={p.cf_id}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  className="contest-tab-btn"
                  onClick={() => setActiveTab(p.letter)}
                >
                  <span className="contest-tab-letter tabular">{p.letter}</span>
                  <span className={`icpc-mini-badge tabular ${badgeToneClass(p)}`}>
                    {badgeText}
                  </span>
                </button>
              );
            })}

            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'standings'}
              className="contest-tab-btn contest-tab-standings"
              onClick={() => {
                setActiveTab('standings');
                handleRefreshStandings();
              }}
            >
              <span>Таблица (Standings)</span>
              {standings?.standings && (
                <span className="contest-tab-count tabular">{standings.standings.length}</span>
              )}
            </button>
          </div>
        </section>

        {actionError && (
          <div className="alert-error contest-banner-alert" role="alert">
            <IconAlert size={16} />
            <span>{actionError}</span>
          </div>
        )}

        {/* ===== UPCOMING PLACEHOLDER ===== */}
        {contest.phase === 'upcoming' && problems.length === 0 ? (
          <section className="cf-panel contest-upcoming-card">
            <h2>Раунд ещё не начался</h2>
            <p>
              Старт запланирован на <strong className="tabular">{formatDateTimeRu(contest.starts_at)}</strong>.
              Условия задач откроются автоматически сразу после старта.
            </p>
          </section>
        ) : activeTab === 'standings' ? (
          /* ===== STANDINGS TABLE ===== */
          <section className="cf-panel standings-panel" role="tabpanel" aria-label="Таблица результатов">
            <div className="standings-head">
              <div>
                <h2>Таблица результатов (ICPC)</h2>
                <p>Сортировка по числу решённых задач, затем по меньшему штрафу.</p>
              </div>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={handleRefreshStandings}
                disabled={refreshingStandings}
              >
                <IconRefresh size={14} />
                <span>{refreshingStandings ? 'Обновляем...' : 'Обновить'}</span>
              </button>
            </div>

            {!standings || standings.standings.length === 0 ? (
              <div className="contests-empty-inline">Пока нет участников в таблице.</div>
            ) : (
              <div
                className="standings-table-wrap"
                tabIndex={0}
                role="region"
                aria-label="Таблица результатов раунда"
              >
                <table className="standings-table">
                  <thead>
                    <tr>
                      <th scope="col" className="col-place">
                        #
                      </th>
                      <th scope="col" className="col-user">
                        Участник
                      </th>
                      <th scope="col" className="col-num">
                        =
                      </th>
                      <th scope="col" className="col-num">
                        Штраф
                      </th>
                      {(standings.letters || []).map((l) => (
                        <th key={l.cf_id} scope="col" className="col-prob tabular">
                          <button
                            type="button"
                            className="standings-col-btn"
                            onClick={() => setActiveTab(l.letter)}
                            title={`Открыть задачу ${l.letter}`}
                          >
                            {l.letter}
                          </button>
                        </th>
                      ))}
                      <th scope="col" className="col-elo">
                        Elo
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {standings.standings.map((row) => {
                      const isMe = user && row.user_id === user.user_id;
                      const tier = row.rating_info?.tier || 'unrated';
                      const rDelta =
                        row.rating_delta !== null && row.rating_delta !== undefined
                          ? row.rating_delta >= 0
                            ? `+${row.rating_delta}`
                            : `${row.rating_delta}`
                          : null;
                      return (
                        <tr key={row.user_id} className={isMe ? 'standings-row-me' : ''}>
                          <td className="col-place tabular">{row.place}</td>
                          <th scope="row" className="col-user">
                            <span className={`standings-username rank-text-${tier}`}>
                              {row.username}
                            </span>
                            {isMe && <span className="standings-me-tag">вы</span>}
                          </th>
                          <td className="col-num tabular">
                            <strong>{row.solved_count}</strong>
                          </td>
                          <td className="col-num tabular">{row.penalty_min}</td>
                          {(row.problems || []).map((cell, idx) => (
                            <td
                              key={`${row.user_id}-${idx}`}
                              className={`col-prob tabular ${badgeToneClass(cell)}`}
                            >
                              <span className="standings-badge">{cell.badge}</span>
                              {cell.solved && cell.solve_min !== null && cell.solve_min !== undefined && (
                                <span className="standings-min">
                                  {String(Math.floor(cell.solve_min / 60)).padStart(2, '0')}:
                                  {String(cell.solve_min % 60).padStart(2, '0')}
                                </span>
                              )}
                            </td>
                          ))}
                          <td className="col-elo tabular">
                            {row.rating_after !== null && row.rating_after !== undefined ? (
                              <span className="elo-change-inline">
                                <span>{row.rating_after}</span>
                                {rDelta && (
                                  <span
                                    className={
                                      row.rating_delta >= 0
                                        ? 'rating-delta-pos'
                                        : 'rating-delta-neg'
                                    }
                                  >
                                    {rDelta}
                                  </span>
                                )}
                              </span>
                            ) : (
                              <span className="stmt-muted">—</span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        ) : activeProblem ? (
          /* ===== ACTIVE PROBLEM WORKSPACE INSIDE CONTEST ===== */
          <div role="tabpanel" aria-label={`Задача ${activeProblem.letter}`}>
            <ProblemWorkspace
              key={`${contestId}-${activeProblem.cf_id}`}
              cfId={activeProblem.cf_id}
              user={user}
              isSolved={
                activeProblem.solved ||
                activeProblem.upsolved ||
                solvedSet.has(activeProblem.cf_id)
              }
              embedded
              problemLabel={activeProblem.letter}
              participationId={isParticipantActive ? participation.participation_id : null}
              aiLocked={Boolean(contest.ai_locked)}
              hideRatingAndTags={Boolean(contest.ai_locked)}
              onBack={onBack}
              onRequireAuth={onRequireAuth}
              onSolved={handleSubmissionDone}
              onSubmissionDone={handleSubmissionDone}
              onUnauthorized={onUnauthorized}
            />
          </div>
        ) : null}
      </div>
    </main>
  );
}
