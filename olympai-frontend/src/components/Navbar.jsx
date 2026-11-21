import {
  BrandLogo,
  IconArrowRight,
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
  onAuthClick,
  onProfileClick,
  onLogout,
}) {
  return (
    <header className="navbar">
      <div className="container navbar-inner">
        <button type="button" className="brand-link brand-btn" onClick={onGoHome}>
          <BrandLogo size={34} />
          <div className="brand-text">
            <span className="brand-name">OlympAI</span>
            <span className="brand-tag">beta</span>
          </div>
        </button>

        <nav className="nav-links" aria-label="Основная навигация">
          <button
            type="button"
            className={`nav-link-btn ${screen === 'landing' ? 'nav-link-active' : ''}`}
            onClick={onGoHome}
          >
            Главная
          </button>
          <button
            type="button"
            className={`nav-link-btn ${screen === 'problems' || screen === 'workspace' ? 'nav-link-active' : ''}`}
            onClick={onGoCatalog}
          >
            Каталог задач
          </button>
          {screen === 'landing' && (
            <>
              <a href="#features">Возможности</a>
              <a href="#workflow">Как работает</a>
            </>
          )}
        </nav>

        <div className="nav-actions">
          {user ? (
            <>
              <div className="nav-stats" title="Твоя статистика">
                <span className="stat-chip stat-chip-streak">
                  <IconFlame size={14} />
                  <span>{stats?.streak ?? 0}</span>
                </span>
                <span className="stat-chip stat-chip-solved">
                  <IconCheckCircle size={14} />
                  <span>{stats?.solved ?? 0}</span>
                </span>
              </div>
              <button
                type="button"
                className="btn btn-secondary btn-profile"
                onClick={onProfileClick}
              >
                <IconUser size={15} />
                <span>{user.username}</span>
              </button>
              <button
                type="button"
                className="icon-btn"
                onClick={onLogout}
                title="Выйти"
                aria-label="Выйти из аккаунта"
              >
                <IconLogout size={16} />
              </button>
            </>
          ) : (
            <>
              <button type="button" className="btn btn-ghost" onClick={onAuthClick}>
                Войти
              </button>
              {screen !== 'problems' && (
                <button type="button" className="btn btn-primary" onClick={onGoCatalog}>
                  <span>К задачам</span>
                  <IconArrowRight size={15} />
                </button>
              )}
            </>
          )}
        </div>
      </div>
    </header>
  );
}
