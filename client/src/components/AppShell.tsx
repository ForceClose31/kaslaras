import { useEffect, useRef, useState, type ReactNode } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  BrandMark,
  IconAdvisor,
  IconAnalytics,
  IconBudget,
  IconClose,
  IconCollapse,
  IconDebts,
  IconGoals,
  IconLedger,
  IconMenu,
  IconNotes,
  IconOverview,
  IconPlus,
  IconSettings,
  IconTheme
} from './Icons';

export type NavKey =
  | 'overview'
  | 'ledger'
  | 'budgets'
  | 'analytics'
  | 'goals'
  | 'debts'
  | 'notes'
  | 'advisor'
  | 'settings';

interface NavGroup {
  label: string;
  items: Array<{ key: NavKey; label: string; icon: typeof IconOverview }>;
}

const NAV_GROUPS: NavGroup[] = [
  {
    label: 'Kas Harian',
    items: [
      { key: 'overview', label: 'Ringkasan', icon: IconOverview },
      { key: 'ledger', label: 'Buku Kas', icon: IconLedger },
      { key: 'budgets', label: 'Anggaran', icon: IconBudget }
    ]
  },
  {
    label: 'Strategi & Kewajiban',
    items: [
      { key: 'analytics', label: 'Analisis', icon: IconAnalytics },
      { key: 'goals', label: 'Target', icon: IconGoals },
      { key: 'debts', label: 'Utang & Piutang', icon: IconDebts }
    ]
  },
  {
    label: 'Catatan & Sistem',
    items: [
      { key: 'notes', label: 'Catatan', icon: IconNotes },
      { key: 'advisor', label: 'Penasihat', icon: IconAdvisor },
      { key: 'settings', label: 'Pengaturan', icon: IconSettings }
    ]
  }
];

const MOBILE_PRIMARY: Array<{ key: NavKey; label: string; icon: typeof IconOverview }> = [
  { key: 'overview', label: 'Ringkasan', icon: IconOverview },
  { key: 'ledger', label: 'Buku Kas', icon: IconLedger },
  { key: 'budgets', label: 'Anggaran', icon: IconBudget },
  { key: 'advisor', label: 'Penasihat', icon: IconAdvisor }
];

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/);
  if (parts.length >= 2) {
    return `${parts[0]?.[0] ?? ''}${parts[1]?.[0] ?? ''}`.toUpperCase();
  }
  return name.slice(0, 2).toUpperCase() || 'KL';
}

export function AppShell({
  user,
  activeNav,
  onNavigate,
  theme,
  onToggleTheme,
  onQuickAdd,
  onLogout,
  children
}: {
  user: { name: string; email: string };
  activeNav: NavKey;
  onNavigate: (key: NavKey) => void;
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
  onQuickAdd: () => void;
  onLogout: () => void;
  children: ReactNode;
}) {
  const [collapsed, setCollapsed] = useState(false);
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const menuButtonRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (!mobileDrawerOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMobileDrawerOpen(false);
        menuButtonRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [mobileDrawerOpen]);

  const handleSelectNav = (key: NavKey) => {
    onNavigate(key);
    setMobileDrawerOpen(false);
  };

  return (
    <div className="min-h-dvh flex flex-col lg:flex-row bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      <a href="#main-content" className="skip-link">
        Loncat ke konten utama
      </a>

      {/* Mobile & Tablet Top Bar (< 1024px) */}
      <header className="lg:hidden sticky top-0 z-30 h-14 px-3 bg-[var(--bg-surface)] border-b border-[var(--border-subtle)] flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <BrandMark className="w-7 h-7 shrink-0" />
          <span className="font-display font-semibold text-base truncate">KasLaras</span>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={onQuickAdd}
            className="min-h-[44px] px-3 rounded-[4px] bg-[var(--accent)] text-[var(--accent-ink)] text-xs font-semibold flex items-center gap-1.5"
          >
            <IconPlus className="w-4 h-4" />
            <span>Catat</span>
          </button>
          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={theme === 'dark' ? 'Aktifkan mode terang' : 'Aktifkan mode gelap'}
            className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-[4px] border border-[var(--border-subtle)] text-[var(--text-primary)]"
          >
            <IconTheme />
          </button>
          <button
            ref={menuButtonRef}
            type="button"
            onClick={() => setMobileDrawerOpen(true)}
            aria-expanded={mobileDrawerOpen}
            aria-controls="mobile-nav-drawer"
            className="min-h-[44px] px-3 flex items-center gap-1.5 rounded-[4px] border border-[var(--border-control)] text-xs font-medium"
          >
            <IconMenu className="w-4 h-4" />
            <span>Menu</span>
          </button>
        </div>
      </header>

      {/* Desktop Sidebar Rail (>= 1024px) */}
      <aside
        aria-label="Navigasi utama"
        className={`hidden lg:flex lg:flex-col lg:sticky lg:top-0 lg:h-dvh shrink-0 bg-[var(--bg-surface)] border-r border-[var(--border-subtle)] transition-[width] duration-200 ${
          collapsed ? 'w-[76px]' : 'w-[248px]'
        }`}
      >
        <div className="h-16 px-4 border-b border-[var(--border-subtle)] flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <BrandMark className="w-7 h-7 shrink-0" />
            {!collapsed && (
              <span className="font-display font-semibold text-lg tracking-tight truncate">
                KasLaras
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={() => setCollapsed((v) => !v)}
            aria-expanded={!collapsed}
            aria-label={collapsed ? 'Perluas sidebar' : 'Ciutkan sidebar'}
            className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-[4px] text-[var(--text-muted)] hover:bg-[var(--bg-well)] hover:text-[var(--text-primary)]"
          >
            <IconCollapse />
          </button>
        </div>

        <div className="p-3">
          <button
            type="button"
            onClick={onQuickAdd}
            aria-label="Catat transaksi baru"
            className={`w-full min-h-[44px] rounded-[4px] bg-[var(--accent)] text-[var(--accent-ink)] font-semibold text-sm flex items-center justify-center gap-2 hover:opacity-90 ${
              collapsed ? 'px-0' : 'px-3'
            }`}
          >
            <IconPlus className="w-4 h-4 shrink-0" />
            {!collapsed && <span>Catat Mutasi</span>}
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto px-2 pb-4 space-y-5">
          {NAV_GROUPS.map((group) => (
            <div key={group.label}>
              {!collapsed && (
                <p className="px-3 mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                  {group.label}
                </p>
              )}
              <ul className="space-y-1">
                {group.items.map((item) => {
                  const Icon = item.icon;
                  const active = activeNav === item.key;
                  return (
                    <li key={item.key}>
                      <button
                        type="button"
                        onClick={() => handleSelectNav(item.key)}
                        aria-current={active ? 'page' : undefined}
                        aria-label={collapsed ? item.label : undefined}
                        title={collapsed ? item.label : undefined}
                        className={`relative w-full min-h-[44px] px-3 rounded-[4px] flex items-center gap-3 text-sm transition-colors ${
                          collapsed ? 'justify-center px-0' : ''
                        } ${
                          active
                            ? 'bg-[var(--bg-well)] text-[var(--text-primary)] font-semibold'
                            : 'text-[var(--text-muted)] hover:bg-[var(--bg-well)] hover:text-[var(--text-primary)]'
                        }`}
                      >
                        {active && (
                          <motion.span
                            layoutId="nav-active-bar"
                            className="absolute left-0 top-2 bottom-2 w-[3px] bg-[var(--accent)] rounded-r-[2px]"
                          />
                        )}
                        <Icon className="shrink-0" />
                        {!collapsed && <span className="truncate">{item.label}</span>}
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </nav>

        <div className="p-3 border-t border-[var(--border-subtle)] space-y-2">
          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={theme === 'dark' ? 'Ganti ke mode terang' : 'Ganti ke mode gelap'}
            className={`w-full min-h-[44px] px-3 rounded-[4px] border border-[var(--border-subtle)] text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-well)] flex items-center gap-2.5 ${
              collapsed ? 'justify-center px-0' : ''
            }`}
          >
            <IconTheme className="shrink-0" />
            {!collapsed && <span>{theme === 'dark' ? 'Mode Terang' : 'Mode Gelap'}</span>}
          </button>

          <div className={`flex items-center gap-2.5 px-2 py-1.5 ${collapsed ? 'justify-center px-0' : ''}`}>
            <div
              aria-hidden="true"
              className="w-8 h-8 rounded-[4px] bg-[var(--bg-well)] border border-[var(--border-control)] flex items-center justify-center text-xs font-semibold tabular shrink-0"
            >
              {getInitials(user.name)}
            </div>
            {!collapsed && (
              <div className="min-w-0 flex-1">
                <p className="text-xs font-semibold truncate">{user.name}</p>
                <button
                  type="button"
                  onClick={onLogout}
                  className="text-xs text-[var(--text-muted)] hover:text-[var(--danger)] underline underline-offset-2"
                >
                  Keluar
                </button>
              </div>
            )}
          </div>
        </div>
      </aside>

      {/* Mobile Slide-Over Sheet Drawer */}
      <AnimatePresence>
        {mobileDrawerOpen && (
          <div
            id="mobile-nav-drawer"
            role="dialog"
            aria-modal="true"
            aria-label="Menu navigasi"
            className="fixed inset-0 z-50 lg:hidden flex justify-end"
          >
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => {
                setMobileDrawerOpen(false);
                menuButtonRef.current?.focus();
              }}
              className="fixed inset-0 bg-black/50"
              aria-hidden="true"
            />
            <motion.div
              initial={{ x: '100%' }}
              animate={{ x: 0 }}
              exit={{ x: '100%' }}
              transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
              style={{ boxShadow: 'var(--shadow-overlay)' }}
              className="relative z-10 w-[290px] max-w-[85vw] h-full bg-[var(--bg-surface)] border-l border-[var(--border-subtle)] flex flex-col"
            >
              <div className="h-14 px-4 border-b border-[var(--border-subtle)] flex items-center justify-between">
                <span className="font-display font-semibold text-base">Menu KasLaras</span>
                <button
                  type="button"
                  onClick={() => {
                    setMobileDrawerOpen(false);
                    menuButtonRef.current?.focus();
                  }}
                  aria-label="Tutup menu"
                  className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-[4px]"
                >
                  <IconClose />
                </button>
              </div>
              <nav className="flex-1 overflow-y-auto p-3 space-y-5">
                {NAV_GROUPS.map((group) => (
                  <div key={group.label}>
                    <p className="px-3 mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                      {group.label}
                    </p>
                    <ul className="space-y-1">
                      {group.items.map((item) => {
                        const Icon = item.icon;
                        const active = activeNav === item.key;
                        return (
                          <li key={item.key}>
                            <button
                              type="button"
                              onClick={() => handleSelectNav(item.key)}
                              aria-current={active ? 'page' : undefined}
                              className={`w-full min-h-[44px] px-3 rounded-[4px] flex items-center gap-3 text-sm ${
                                active
                                  ? 'bg-[var(--bg-well)] text-[var(--text-primary)] font-semibold border-l-[3px] border-[var(--accent)]'
                                  : 'text-[var(--text-muted)] hover:bg-[var(--bg-well)]'
                              }`}
                            >
                              <Icon />
                              <span>{item.label}</span>
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                ))}
              </nav>
              <div className="p-4 border-t border-[var(--border-subtle)] flex items-center justify-between">
                <div className="min-w-0">
                  <p className="text-sm font-semibold truncate">{user.name}</p>
                  <p className="text-xs text-[var(--text-muted)] truncate">{user.email}</p>
                </div>
                <button
                  type="button"
                  onClick={onLogout}
                  className="min-h-[44px] px-3 rounded-[4px] border border-[var(--danger)] text-xs font-semibold text-[var(--danger)]"
                >
                  Keluar
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Main Content */}
      <main
        id="main-content"
        className="flex-1 min-w-0 px-4 sm:px-6 lg:px-10 py-6 pb-24 lg:pb-10 max-w-[1320px] w-full mx-auto"
      >
        {children}
      </main>

      {/* Mobile Bottom Navigation (< 640px) */}
      <nav
        aria-label="Navigasi cepat bawah"
        className="sm:hidden fixed bottom-0 inset-x-0 z-30 bg-[var(--bg-surface)] border-t border-[var(--border-subtle)] pb-[env(safe-area-inset-bottom)]"
      >
        <ul className="grid grid-cols-4">
          {MOBILE_PRIMARY.map((item) => {
            const Icon = item.icon;
            const active = activeNav === item.key;
            return (
              <li key={item.key}>
                <button
                  type="button"
                  onClick={() => handleSelectNav(item.key)}
                  aria-current={active ? 'page' : undefined}
                  className={`w-full min-h-[54px] flex flex-col items-center justify-center gap-0.5 text-[11px] ${
                    active ? 'text-[var(--accent)] font-semibold' : 'text-[var(--text-muted)]'
                  }`}
                >
                  <Icon className="w-[18px] h-[18px]" />
                  <span>{item.label}</span>
                </button>
              </li>
            );
          })}
        </ul>
      </nav>
    </div>
  );
}
