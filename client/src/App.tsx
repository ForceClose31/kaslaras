import { useCallback, useEffect, useState } from 'react';
import { MotionConfig } from 'motion/react';
import { api } from './lib/api';
import { AppShell, type NavKey } from './components/AppShell';
import { AuthView, type UserSession } from './components/AuthView';
import { LoadingState } from './components/Primitives';
import { OverviewPage } from './pages/OverviewPage';
import { LedgerPage } from './pages/LedgerPage';
import { BudgetsPage } from './pages/BudgetsPage';
import { AnalyticsPage } from './pages/AnalyticsPage';
import { GoalsPage } from './pages/GoalsPage';
import { DebtsPage } from './pages/DebtsPage';
import { NotesPage } from './pages/NotesPage';
import { AdvisorPage } from './pages/AdvisorPage';
import { SettingsPage } from './pages/SettingsPage';

export function App() {
  const [user, setUser] = useState<UserSession | null>(null);
  const [authChecked, setAuthChecked] = useState(false);
  const [activeNav, setActiveNav] = useState<NavKey>('overview');
  const [quickAddTick, setQuickAddTick] = useState(0);
  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    const attr = document.documentElement.getAttribute('data-theme');
    return attr === 'dark' ? 'dark' : 'light';
  });

  const toggleTheme = useCallback(() => {
    setTheme((prev) => {
      const next = prev === 'dark' ? 'light' : 'dark';
      document.documentElement.setAttribute('data-theme', next);
      localStorage.setItem('kaslaras-theme', next);
      return next;
    });
  }, []);

  const fetchMe = useCallback(async () => {
    try {
      const res = await api<{ user: UserSession }>('/api/auth/me');
      setUser(res.user);
    } catch {
      setUser(null);
    } finally {
      setAuthChecked(true);
    }
  }, []);

  useEffect(() => {
    fetchMe();
  }, [fetchMe]);

  const handleLogout = async () => {
    await api('/api/auth/logout', { method: 'POST', body: JSON.stringify({}) }).catch(() => {});
    setUser(null);
    setActiveNav('overview');
  };

  const handleQuickAdd = () => {
    setActiveNav('ledger');
    setQuickAddTick((t) => t + 1);
  };

  if (!authChecked) {
    return (
      <div className="min-h-dvh flex items-center justify-center p-6 bg-[var(--bg-canvas)]">
        <LoadingState label="Memeriksa sesi Anda..." />
      </div>
    );
  }

  return (
    <MotionConfig reducedMotion="user">
      {!user ? (
        <AuthView onAuthenticated={setUser} theme={theme} onToggleTheme={toggleTheme} />
      ) : (
        <AppShell
          user={user}
          activeNav={activeNav}
          onNavigate={setActiveNav}
          theme={theme}
          onToggleTheme={toggleTheme}
          onQuickAdd={handleQuickAdd}
          onLogout={handleLogout}
        >
          {activeNav === 'overview' && <OverviewPage onNavigate={setActiveNav} />}
          {activeNav === 'ledger' && <LedgerPage quickAddSignal={quickAddTick} />}
          {activeNav === 'budgets' && <BudgetsPage />}
          {activeNav === 'analytics' && <AnalyticsPage />}
          {activeNav === 'goals' && <GoalsPage />}
          {activeNav === 'debts' && <DebtsPage />}
          {activeNav === 'notes' && <NotesPage />}
          {activeNav === 'advisor' && <AdvisorPage onNavigate={setActiveNav} />}
          {activeNav === 'settings' && (
            <SettingsPage
              user={user}
              onUserUpdated={setUser}
              theme={theme}
              onToggleTheme={toggleTheme}
            />
          )}
        </AppShell>
      )}
    </MotionConfig>
  );
}
