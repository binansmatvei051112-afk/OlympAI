import { useEffect, useState } from 'react';
import { loginWeb, loginWithCode, registerWeb, setToken } from '../api';
import { BrandLogo, IconAlert, IconArrowRight, IconClose, IconTelegram } from './Icons';

const TG_BOT_USERNAME = (import.meta.env.VITE_TELEGRAM_BOT_USERNAME || 'OlympAI_tutor_bot').replace(/^@/, '');
const TG_BOT_URL = `https://t.me/${TG_BOT_USERNAME}`;

export function AuthModal({ initialTab = 'login', onClose, onAuthSuccess, onOpenLegal }) {
  const [tab, setTab] = useState(initialTab);
  const [code, setCode] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const switchTab = (nextTab) => {
    setTab(nextTab);
    setError('');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      let data;
      if (tab === 'telegram') {
        const cleanCode = code.replace(/\D/g, '');
        if (cleanCode.length !== 6) {
          setError('Введи ровно 6 цифр кода из Telegram-бота.');
          setLoading(false);
          return;
        }
        data = await loginWithCode(cleanCode);
      } else if (tab === 'login') {
        if (!username.trim() || !password) {
          setError('Заполни никнейм и пароль.');
          setLoading(false);
          return;
        }
        data = await loginWeb(username.trim(), password);
      } else {
        if (!username.trim() || password.length < 6) {
          setError('Никнейм 3–20 символов (латиница/цифры/_) и пароль от 6 символов.');
          setLoading(false);
          return;
        }
        data = await registerWeb(username.trim(), password);
      }

      setToken(data.access_token);
      setCode('');
      setPassword('');
      onAuthSuccess({
        user_id: data.user_id,
        username: data.username,
        has_telegram: data.has_telegram,
      });
    } catch (err) {
      setError(err.message || 'Ошибка авторизации');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="modal-card">
        <div className="modal-header">
          <div className="modal-title-row">
            <BrandLogo size={28} />
            <h2 id="auth-modal-title">Аккаунт OlympAI</h2>
          </div>
          <button
            type="button"
            className="icon-btn"
            onClick={onClose}
            aria-label="Закрыть окно"
          >
            <IconClose size={18} />
          </button>
        </div>

        <div className="tab-group" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'login'}
            className={`tab-btn ${tab === 'login' ? 'tab-btn-active' : ''}`}
            onClick={() => switchTab('login')}
          >
            Вход
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'register'}
            className={`tab-btn ${tab === 'register' ? 'tab-btn-active' : ''}`}
            onClick={() => switchTab('register')}
          >
            Регистрация
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'telegram'}
            className={`tab-btn ${tab === 'telegram' ? 'tab-btn-active' : ''}`}
            onClick={() => switchTab('telegram')}
          >
            <IconTelegram size={14} />
            <span>Код из TG</span>
          </button>
        </div>

        <form className="modal-form" onSubmit={handleSubmit}>
          {tab === 'telegram' ? (
            <>
              <div className="helper-steps">
                <div>1. Открой Telegram-бота OlympAI и нажми <code>/start</code></div>
                <div>2. Отправь команду <code>/login</code>, чтобы получить код</div>
                <div>3. Введи 6-значный код ниже (действует 5 минут)</div>
              </div>

              <a
                href={TG_BOT_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="btn btn-secondary btn-full tg-bot-link"
              >
                <IconTelegram size={16} />
                <span>Открыть @{TG_BOT_USERNAME}</span>
                <IconArrowRight size={14} />
              </a>

              <div className="field">
                <label htmlFor="tg-code-input">Одноразовый код</label>
                <input
                  id="tg-code-input"
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  autoFocus
                  autoComplete="one-time-code"
                  placeholder="000000"
                  className="input input-code"
                  value={code}
                  onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                />
              </div>
            </>
          ) : (
            <>
              <div className="field">
                <label htmlFor="auth-username">Никнейм</label>
                <input
                  id="auth-username"
                  type="text"
                  autoFocus
                  autoComplete="username"
                  placeholder="Например, alex_cpp"
                  className="input"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                />
              </div>

              <div className="field">
                <label htmlFor="auth-password">Пароль</label>
                <input
                  id="auth-password"
                  type="password"
                  autoComplete={tab === 'register' ? 'new-password' : 'current-password'}
                  placeholder={tab === 'register' ? 'Минимум 6 символов' : 'Твой пароль'}
                  className="input"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
              </div>

              {tab === 'register' && (
                <p className="field-hint">
                  Можно создать аккаунт без Telegram и привязать бота позже в профиле.
                </p>
              )}
            </>
          )}

          {error && (
            <div className="alert-error" role="alert">
              <IconAlert size={16} />
              <span>{error}</span>
            </div>
          )}

          <button type="submit" className="btn btn-primary btn-lg btn-full" disabled={loading}>
            {loading
              ? 'Проверяем...'
              : tab === 'telegram'
                ? 'Войти по коду'
                : tab === 'login'
                  ? 'Войти в аккаунт'
                  : 'Создать аккаунт'}
          </button>

          <p className="auth-legal-note">
            Продолжая, ты принимаешь{' '}
            <button
              type="button"
              className="legal-link-btn"
              onClick={() => onOpenLegal?.('terms')}
            >
              пользовательское соглашение
            </button>{' '}
            и{' '}
            <button
              type="button"
              className="legal-link-btn"
              onClick={() => onOpenLegal?.('privacy')}
            >
              политику обработки данных
            </button>
            .
          </p>
        </form>
      </div>
    </div>
  );
}
