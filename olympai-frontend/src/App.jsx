import { useCallback, useEffect, useState } from 'react';
import { clearToken, getMe, getMyStats, getToken } from './api';
import './App.css';
import { AuthModal } from './components/AuthModal';
import { IconClose } from './components/Icons';
import { Landing } from './components/Landing';
import { Navbar } from './components/Navbar';
import { ProfileModal } from './components/ProfileModal';

function App() {
  const [user, setUser] = useState(null);
  const [stats, setStats] = useState(null);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [profileModalOpen, setProfileModalOpen] = useState(false);
  const [notice, setNotice] = useState(null);

  const refreshSession = useCallback(async () => {
    if (!getToken()) {
      setUser(null);
      setStats(null);
      return;
    }

    try {
      const [meData, statsData] = await Promise.all([getMe(), getMyStats()]);
      setUser(meData);
      setStats(statsData);
    } catch (err) {
      if (err.status === 401) {
        clearToken();
        setUser(null);
        setStats(null);
        setNotice('Сессия истекла — войди в аккаунт снова.');
      }
    }
  }, []);

  useEffect(() => {
    if (!getToken()) return undefined;
    let cancelled = false;

    Promise.all([getMe(), getMyStats()])
      .then(([meData, statsData]) => {
        if (!cancelled) {
          setUser(meData);
          setStats(statsData);
        }
      })
      .catch((err) => {
        if (!cancelled && err.status === 401) {
          clearToken();
          setUser(null);
          setStats(null);
          setNotice('Сессия истекла — войди в аккаунт снова.');
        }
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const handleAuthSuccess = async (userData) => {
    setUser(userData);
    setAuthModalOpen(false);
    setNotice(`Добро пожаловать, ${userData.username}.`);
    try {
      const statsData = await getMyStats();
      setStats(statsData);
    } catch {
      setStats({ streak: 0, solved: 0, rank: 'Новичок' });
    }
  };

  const handleLogout = () => {
    clearToken();
    setUser(null);
    setStats(null);
    setProfileModalOpen(false);
    setNotice('Ты вышел из аккаунта.');
  };

  const handleStartClick = () => {
    setNotice('Каталог из 3 500 задач и редактор решений подключим на следующем шаге (Фазы 4–5).');
  };

  return (
    <>
      <Navbar
        user={user}
        stats={stats}
        onAuthClick={() => setAuthModalOpen(true)}
        onStartClick={handleStartClick}
        onProfileClick={() => setProfileModalOpen(true)}
        onLogout={handleLogout}
      />

      <Landing
        onAuthClick={() => (user ? setProfileModalOpen(true) : setAuthModalOpen(true))}
        onStartClick={handleStartClick}
      />

      {authModalOpen && (
        <AuthModal
          onClose={() => setAuthModalOpen(false)}
          onAuthSuccess={handleAuthSuccess}
        />
      )}

      {profileModalOpen && user && (
        <ProfileModal
          user={user}
          stats={stats}
          onClose={() => setProfileModalOpen(false)}
          onRefresh={refreshSession}
          onLogout={handleLogout}
        />
      )}

      {notice && (
        <div className="notice-banner" role="status">
          <span>{notice}</span>
          <button
            type="button"
            className="notice-close"
            onClick={() => setNotice(null)}
            aria-label="Закрыть уведомление"
          >
            <IconClose size={15} />
          </button>
        </div>
      )}
    </>
  );
}

export default App;
