import {
  BrandLogo,
  IconCheckCircle,
  IconFlame,
  IconLogout,
  IconUser,
} from './Icons';

export function Navbar({
  screen,
  user,
  stats,
  onGoHome,
  onGoCatalog,
  onGoContests,
  onGoProgress,
  onAuthClick,
  onProfileClick,
  onLogout,
}) {
  const isCatalog = screen === 'problems' || screen === 'workspace';
  const isContests = screen === 'contests' || screen === 'contest';

  return (
    <header className="navbar">
      <div className="container navbar-inner">
        <button type="button" className="brand-link brand-btn" onClick={onGoHome}>
          <BrandLogo size={28} />
          <div className="brand-text">
            <span className="brand-name">OlympAI</span>
          </div>
        </button>

        <nav className="nav-links" aria-label="Основная навигация">
          <button
            type="button"
            className={`nav-link-btn ${screen === 'landing' ? 'nav-link-active' : ''}`}
            aria-current={screen === 'landing' ? 'page' : undefined}
            onClick={onGoHome}
          >
            Главная
          </button>
          <button
            type="button"
            className={`nav-link-btn ${isCatalog ? 'nav-link-active' : ''}`}
            aria-current={isCatalog ? 'page' : undefined}
            onClick={onGoCatalog}
          >
            Задачи
          </button>
          <button
            type="button"
            className={`nav-link-btn ${isContests ? 'nav-link-active' : ''}`}
            aria-current={isContests ? 'page' : undefined}
            onClick={onGoContests}
          >
            Раунды
          </button>
          <button
            type="button"
            className={`nav-link-btn ${screen === 'progress' ? 'nav-link-active' : ''}`}
            aria-current={screen === 'progress' ? 'page' : undefined}
            onClick={onGoProgress}
          >
            Прогресс
          </button>
        </nav>

        <div className="nav-actions">
          {user ? (
            <>
              <div className="nav-stats tabular" title="Серия дней и решённые задачи">
                <span className="stat-chip stat-chip-streak">
                  <IconFlame size={13} />
                  <span>{stats?.streak ?? 0}</span>
                </span>
                <span className="stat-chip stat-chip-solved">
                  <IconCheckCircle size={13} />
                  <span>{stats?.solved ?? 0}</span>
                </span>
              </div>
              <button
                type="button"
                className="btn btn-secondary btn-profile"
                onClick={onProfileClick}
              >
                <IconUser size={14} />
                <span className="btn-profile-name">{user.username}</span>
              </button>
              <button
                type="button"
                className="icon-btn"
                onClick={onLogout}
                title="Выйти"
                aria-label="Выйти из аккаунта"
              >
                <IconLogout size={15} />
              </button>
            </>
          ) : (
            <>
              <button type="button" className="btn btn-ghost btn-sm" onClick={onAuthClick}>
                Войти
              </button>
              {screen !== 'problems' && (
                <button type="button" className="btn btn-primary btn-sm" onClick={onGoCatalog}>
                  К задачам
                </button>
              )}
            </>
          )}
        </div>
      </div>

      {/* Compact navigation on narrow viewports (320px-680px) */}
      <nav className="mobile-nav" aria-label="Мобильная навигация">
        <button
          type="button"
          className={`mobile-nav-btn ${screen === 'landing' ? 'mobile-nav-active' : ''}`}
          aria-current={screen === 'landing' ? 'page' : undefined}
          onClick={onGoHome}
        >
          Главная
        </button>
        <button
          type="button"
          className={`mobile-nav-btn ${isCatalog ? 'mobile-nav-active' : ''}`}
          aria-current={isCatalog ? 'page' : undefined}
          onClick={onGoCatalog}
        >
          Задачи
        </button>
        <button
          type="button"
          className={`mobile-nav-btn ${isContests ? 'mobile-nav-active' : ''}`}
          aria-current={isContests ? 'page' : undefined}
          onClick={onGoContests}
        >
          Раунды
        </button>
        <button
          type="button"
          className={`mobile-nav-btn ${screen === 'progress' ? 'mobile-nav-active' : ''}`}
          aria-current={screen === 'progress' ? 'page' : undefined}
          onClick={onGoProgress}
        >
          Прогресс
        </button>
      </nav>
    </header>
  );
}
