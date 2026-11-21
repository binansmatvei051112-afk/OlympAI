import { useCallback, useEffect, useState } from 'react';
import { clearToken, getMe, getMyStats, getToken } from './api';
import './App.css';
import { AuthModal } from './components/AuthModal';
import { IconClose } from './components/Icons';
import { Landing } from './components/Landing';
import { Navbar } from './components/Navbar';
import { ProblemList } from './components/ProblemList';
import { ProblemWorkspace } from './components/ProblemWorkspace';
import { ProfileModal } from './components/ProfileModal';

function App() {
  const [screen, setScreen] = useState('landing');
  const [selectedProblemId, setSelectedProblemId] = useState(null);
  const [user, setUser] = useState(null);
  const [stats, setStats] = useState(null);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [profileModalOpen, setProfileModalOpen] = useState(false);
  const [notice, setNotice] = useState(null);

  const handleUnauthorized = useCallback(() => {
    clearToken();
    setUser(null);
    setStats(null);
    setProfileModalOpen(false);
    setAuthModalOpen(true);
    setNotice('Сессия истекла — войди в аккаунт снова.');
  }, []);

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
        handleUnauthorized();
      }
    }
  }, [handleUnauthorized]);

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

  const goToHome = () => {
    setScreen('landing');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const goToCatalog = () => {
    setScreen('problems');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSelectProblem = (problem) => {
    setSelectedProblemId(problem.cf_id);
    setScreen('workspace');
    setNotice(null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <>
      <Navbar
        screen={screen}
        user={user}
        stats={stats}
        onGoHome={goToHome}
        onGoCatalog={goToCatalog}
        onAuthClick={() => setAuthModalOpen(true)}
        onProfileClick={() => setProfileModalOpen(true)}
        onLogout={handleLogout}
      />

      {screen === 'landing' && (
        <Landing
          onAuthClick={() => (user ? setProfileModalOpen(true) : setAuthModalOpen(true))}
          onStartClick={goToCatalog}
        />
      )}

      {screen === 'problems' && <ProblemList onSelectProblem={handleSelectProblem} />}

      {screen === 'workspace' && selectedProblemId && (
        <ProblemWorkspace
          key={selectedProblemId}
          cfId={selectedProblemId}
          user={user}
          onBack={goToCatalog}
          onRequireAuth={() => setAuthModalOpen(true)}
          onSolved={refreshSession}
          onUnauthorized={handleUnauthorized}
        />
      )}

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
