import { useCallback, useEffect, useMemo, useState } from 'react';
import { clearToken, getMe, getMySolved, getMyStats, getToken, logoutWeb } from './api';
import './App.css';
import { AuthModal } from './components/AuthModal';
import { ContestRoom } from './components/ContestRoom';
import { ContestsList } from './components/ContestsList';
import { IconClose } from './components/Icons';
import { Landing } from './components/Landing';
import { LegalModal } from './components/LegalModal';
import { Navbar } from './components/Navbar';
import { ProblemList } from './components/ProblemList';
import { ProblemWorkspace } from './components/ProblemWorkspace';
import { ProfileModal } from './components/ProfileModal';
import { ProgressDashboard } from './components/ProgressDashboard';

function parseHashRoute() {
  const raw = window.location.hash.replace(/^#/, '') || '/';
  const [pathPart, queryPart] = raw.split('?');
  const searchParams = new URLSearchParams(queryPart || '');

  if (pathPart === '/problems') {
    return {
      screen: 'problems',
      problemId: null,
      tag: searchParams.get('tag') || '',
    };
  }
  if (pathPart === '/progress') {
    return { screen: 'progress', problemId: null, contestId: null, tag: '' };
  }
  if (pathPart === '/contests') {
    return { screen: 'contests', problemId: null, contestId: null, tag: '' };
  }
  const contestMatch = pathPart.match(/^\/contest\/([0-9]+)$/);
  if (contestMatch) {
    return {
      screen: 'contest',
      problemId: null,
      contestId: Number(contestMatch[1]),
      tag: '',
    };
  }
  const problemMatch = pathPart.match(/^\/problem\/([0-9]{1,5}[A-Za-z][0-9]?)$/);
  if (problemMatch) {
    return {
      screen: 'workspace',
      problemId: problemMatch[1].toUpperCase(),
      contestId: null,
      tag: '',
    };
  }
  return { screen: 'landing', problemId: null, contestId: null, tag: '' };
}

function App() {
  const [route, setRoute] = useState(() => parseHashRoute());
  const screen = route.screen;
  const selectedProblemId = route.problemId;
  const [user, setUser] = useState(null);
  const [stats, setStats] = useState(null);
  const [solvedIds, setSolvedIds] = useState([]);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [profileModalOpen, setProfileModalOpen] = useState(false);
  const [legalDoc, setLegalDoc] = useState(null);
  const [notice, setNotice] = useState(null);

  const solvedSet = useMemo(() => new Set(solvedIds), [solvedIds]);

  const handleUnauthorized = useCallback(() => {
    clearToken();
    setUser(null);
    setStats(null);
    setSolvedIds([]);
    setProfileModalOpen(false);
    setAuthModalOpen(true);
    setNotice('Сессия истекла — войди в аккаунт снова.');
  }, []);

  const refreshSession = useCallback(async () => {
    if (!getToken()) {
      setUser(null);
      setStats(null);
      setSolvedIds([]);
      return;
    }

    try {
      const [meData, statsData, solvedData] = await Promise.all([
        getMe(),
        getMyStats(),
        getMySolved().catch(() => ({ solved_ids: [] })),
      ]);
      setUser(meData);
      setStats(statsData);
      setSolvedIds(solvedData.solved_ids || []);
    } catch (err) {
      if (err.status === 401) {
        handleUnauthorized();
      }
    }
  }, [handleUnauthorized]);

  useEffect(() => {
    if (!getToken()) return undefined;
    let cancelled = false;

    Promise.all([
      getMe(),
      getMyStats(),
      getMySolved().catch(() => ({ solved_ids: [] })),
    ])
      .then(([meData, statsData, solvedData]) => {
        if (!cancelled) {
          setUser(meData);
          setStats(statsData);
          setSolvedIds(solvedData.solved_ids || []);
        }
      })
      .catch((err) => {
        if (!cancelled && err.status === 401) {
          clearToken();
          setUser(null);
          setStats(null);
          setSolvedIds([]);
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
      const [statsData, solvedData] = await Promise.all([
        getMyStats(),
        getMySolved().catch(() => ({ solved_ids: [] })),
      ]);
      setStats(statsData);
      setSolvedIds(solvedData.solved_ids || []);
    } catch {
      setStats({ streak: 0, solved: 0, rank: 'Новичок' });
      setSolvedIds([]);
    }
  };

  const handleLogout = () => {
    if (getToken()) {
      logoutWeb().catch(() => {});
    }
    clearToken();
    setUser(null);
    setStats(null);
    setSolvedIds([]);
    setProfileModalOpen(false);
    setNotice('Ты вышел из аккаунта.');
  };

  useEffect(() => {
    const onHashChange = () => {
      setRoute(parseHashRoute());
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  const navigateHash = (nextHash) => {
    if (window.location.hash !== nextHash) {
      window.location.hash = nextHash;
    } else {
      setRoute(parseHashRoute());
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const goToHome = () => navigateHash('#/');
  const goToCatalog = () => navigateHash('#/problems');
  const goToContests = () => navigateHash('#/contests');
  const goToContest = (contestId) => {
    setNotice(null);
    navigateHash(`#/contest/${contestId}`);
  };
  const goToProgress = () => navigateHash('#/progress');

  const handleTrainTopic = (tag) => {
    navigateHash(`#/problems?tag=${encodeURIComponent(tag)}`);
  };

  const handleSelectProblem = (problem) => {
    setNotice(null);
    navigateHash(`#/problem/${problem.cf_id}`);
  };

  return (
    <>
      <Navbar
        screen={screen}
        user={user}
        stats={stats}
        onGoHome={goToHome}
        onGoCatalog={goToCatalog}
        onGoContests={goToContests}
        onGoProgress={goToProgress}
        onAuthClick={() => setAuthModalOpen(true)}
        onProfileClick={() => setProfileModalOpen(true)}
        onLogout={handleLogout}
      />

      {screen === 'landing' && (
        <Landing
          user={user}
          onAuthClick={() => (user ? setProfileModalOpen(true) : setAuthModalOpen(true))}
          onStartClick={goToCatalog}
          onProgressClick={goToProgress}
          onOpenLegal={setLegalDoc}
        />
      )}

      {screen === 'problems' && (
        <ProblemList
          key={route.tag || 'all-tags'}
          user={user}
          initialTag={route.tag}
          solvedSet={solvedSet}
          onSelectProblem={handleSelectProblem}
        />
      )}

      {screen === 'contests' && (
        <ContestsList
          user={user}
          onRequireAuth={() => setAuthModalOpen(true)}
          onOpenContest={goToContest}
          onUnauthorized={handleUnauthorized}
        />
      )}

      {screen === 'contest' && route.contestId && (
        <ContestRoom
          key={route.contestId}
          contestId={route.contestId}
          user={user}
          solvedSet={solvedSet}
          onBack={goToContests}
          onRequireAuth={() => setAuthModalOpen(true)}
          onSessionUpdated={refreshSession}
          onUnauthorized={handleUnauthorized}
        />
      )}

      {screen === 'progress' && (
        <ProgressDashboard
          user={user}
          onRequireAuth={() => setAuthModalOpen(true)}
          onTrainTopic={handleTrainTopic}
          onGoCatalog={goToCatalog}
        />
      )}

      {screen === 'workspace' && selectedProblemId && (
        <ProblemWorkspace
          key={selectedProblemId}
          cfId={selectedProblemId}
          user={user}
          isSolved={solvedSet.has(selectedProblemId)}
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
          onOpenLegal={setLegalDoc}
        />
      )}

      {legalDoc && <LegalModal doc={legalDoc} onClose={() => setLegalDoc(null)} />}

      {profileModalOpen && user && (
        <ProfileModal
          user={user}
          stats={stats}
          onClose={() => setProfileModalOpen(false)}
          onRefresh={refreshSession}
          onOpenProblem={(cfId) => {
            setProfileModalOpen(false);
            handleSelectProblem({ cf_id: cfId });
          }}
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
