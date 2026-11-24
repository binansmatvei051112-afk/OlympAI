import { useEffect, useState } from 'react';
import { getMySubmissions, requestLinkTelegramCode } from '../api';
import {
  IconAlert,
  IconArrowRight,
  IconCheckCircle,
  IconClose,
  IconCopy,
  IconLink,
  IconLogout,
  IconRefresh,
  IconTelegram,
  IconUser,
} from './Icons';

const TG_BOT_USERNAME = (import.meta.env.VITE_TELEGRAM_BOT_USERNAME || 'OlympAI_tutor_bot').replace(/^@/, '');
const TG_BOT_URL = `https://t.me/${TG_BOT_USERNAME}`;

function getVerdictTone(verdict) {
  if (verdict === 'OK') return 'ok';
  if (verdict === 'TLE' || verdict === 'MLE' || verdict === 'CE') return 'warn';
  if (verdict === 'WA' || verdict === 'RE' || verdict === 'SE') return 'fail';
  return 'pending';
}

function formatTimer(seconds) {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function ProfileModal({ user, stats, onClose, onRefresh, onOpenProblem, onLogout }) {
  const [linkCode, setLinkCode] = useState(null);
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [loadingCode, setLoadingCode] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState('');
  const [recentSubs, setRecentSubs] = useState([]);

  useEffect(() => {
    let cancelled = false;
    getMySubmissions({ limit: 6 })
      .then((data) => {
        if (!cancelled) setRecentSubs(data.submissions || []);
      })
      .catch(() => {
        /* ignore non-blocking history error */
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  useEffect(() => {
    if (secondsLeft <= 0) return undefined;
    const id = setInterval(() => {
      setSecondsLeft((prev) => (prev > 1 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(id);
  }, [secondsLeft]);

  const handleGenerateCode = async () => {
    setError('');
    setCopied(false);
    setLoadingCode(true);
    try {
      const data = await requestLinkTelegramCode();
      setLinkCode(data.code);
      setSecondsLeft(data.expires_in || 300);
    } catch (err) {
      setError(err.message || 'Не удалось создать код привязки');
    } finally {
      setLoadingCode(false);
    }
  };

  const handleCopyCommand = async () => {
    if (!linkCode) return;
    try {
      await navigator.clipboard.writeText(`/link ${linkCode}`);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setError('Не удалось скопировать — выдели команду вручную.');
    }
  };

  const handleRefresh = async () => {
    setRefreshing(true);
    setError('');
    try {
      await onRefresh();
    } catch (err) {
      setError(err.message || 'Не удалось обновить профиль');
    } finally {
      setRefreshing(false);
    }
  };

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="profile-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="modal-card modal-card-wide">
        <div className="modal-header">
          <div className="modal-title-row">
            <span className="profile-avatar">
              <IconUser size={18} />
            </span>
            <div>
              <h2 id="profile-modal-title">{user.username}</h2>
              <span className="profile-sub">ID #{user.user_id}</span>
            </div>
          </div>
          <button
            type="button"
            className="icon-btn"
            onClick={onClose}
            aria-label="Закрыть профиль"
          >
            <IconClose size={18} />
          </button>
        </div>

        <div className="profile-stats-grid">
          <div className="profile-stat">
            <span className="profile-stat-value">{stats?.streak ?? 0}</span>
            <span className="profile-stat-label">Серия дней</span>
          </div>
          <div className="profile-stat">
            <span className="profile-stat-value">{stats?.solved ?? 0}</span>
            <span className="profile-stat-label">Решено задач</span>
          </div>
          <div className="profile-stat">
            <span className="profile-stat-value">{stats?.rank ?? 'Новичок'}</span>
            <span className="profile-stat-label">Ранг</span>
          </div>
        </div>

        <div className="telegram-box">
          <div className="telegram-box-head">
            <div className="telegram-box-title">
              <IconTelegram size={17} />
              <span>Telegram-аккаунт</span>
            </div>
            <span
              className={`tg-status-pill ${user.has_telegram ? 'tg-status-linked' : 'tg-status-unlinked'}`}
            >
              {user.has_telegram ? (
                <>
                  <IconCheckCircle size={13} />
                  <span>Привязан</span>
                </>
              ) : (
                <span>Не привязан</span>
              )}
            </span>
          </div>

          <p className="telegram-box-desc">
            {user.has_telegram
              ? 'Прогресс и напоминания о стрике синхронизированы с ботом. Если сменишь Telegram, здесь можно перепривязать новый аккаунт.'
              : 'Привяжи Telegram-бота, чтобы получать ежедневные напоминания о серии решений и входить на сайт в один клик.'}
          </p>

          {linkCode && secondsLeft > 0 ? (
            <div className="link-code-panel">
              <div className="link-code-top">
                <span className="link-code-label">Отправь боту команду:</span>
                <span className="link-code-timer">{formatTimer(secondsLeft)}</span>
              </div>
              <div className="link-command-row">
                <code className="link-command">/link {linkCode}</code>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={handleCopyCommand}
                >
                  <IconCopy size={14} />
                  <span>{copied ? 'Скопировано' : 'Копировать'}</span>
                </button>
              </div>
              <div className="link-actions-row">
                <a
                  href={TG_BOT_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn btn-secondary btn-sm"
                >
                  <IconTelegram size={14} />
                  <span>Открыть @{TG_BOT_USERNAME}</span>
                </a>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={handleRefresh}
                  disabled={refreshing}
                >
                  <IconRefresh size={14} />
                  <span>{refreshing ? 'Обновляем...' : 'Обновить статус'}</span>
                </button>
              </div>
            </div>
          ) : (
            <div className="link-actions-row">
              <button
                type="button"
                className="btn btn-secondary"
                onClick={handleGenerateCode}
                disabled={loadingCode}
              >
                <IconLink size={15} />
                <span>
                  {loadingCode
                    ? 'Создаем код...'
                    : user.has_telegram
                      ? 'Перепривязать Telegram'
                      : 'Получить код для Telegram'}
                </span>
              </button>
              <a
                href={TG_BOT_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="btn btn-ghost"
              >
                <IconTelegram size={15} />
                <span>Открыть бота</span>
              </a>
            </div>
          )}
        </div>

        {error && (
          <div className="alert-error" role="alert">
            <IconAlert size={16} />
            <span>{error}</span>
          </div>
        )}

        {recentSubs.length > 0 && (
          <div className="profile-history">
            <div className="profile-history-title">Последние посылки</div>
            <div className="history-list">
              {recentSubs.map((sub) => (
                <button
                  key={sub.id}
                  type="button"
                  className="history-row history-row-btn"
                  onClick={() => onOpenProblem?.(sub.problem_id)}
                >
                  <span className={`history-verdict history-verdict-${getVerdictTone(sub.verdict)}`}>
                    {sub.verdict || sub.status}
                  </span>
                  <span className="history-problem-id">{sub.problem_id}</span>
                  <span className="history-problem-name">{sub.problem_name}</span>
                  <IconArrowRight size={14} />
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="modal-footer">
          <button type="button" className="btn btn-ghost" onClick={handleRefresh} disabled={refreshing}>
            <IconRefresh size={15} />
            <span>Обновить</span>
          </button>
          <button type="button" className="btn btn-danger-ghost" onClick={onLogout}>
            <IconLogout size={15} />
            <span>Выйти из аккаунта</span>
          </button>
        </div>
      </div>
    </div>
  );
}
