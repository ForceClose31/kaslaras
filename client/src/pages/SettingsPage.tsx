import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { api } from '../lib/api';
import { formatDateID } from '../lib/format';
import type { UserSession } from '../components/AuthView';
import {
  btnPrimaryClass,
  btnSecondaryClass,
  ErrorState,
  fieldClass,
  LoadingState,
  StatusTag
} from '../components/Primitives';

interface SessionRow {
  id: string;
  user_agent: string;
  ip_address: string;
  expires_at: string;
  created_at: string;
  isCurrent: boolean;
}

export function SettingsPage({
  user,
  onUserUpdated,
  theme,
  onToggleTheme
}: {
  user: UserSession;
  onUserUpdated: (user: UserSession) => void;
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
}) {
  const [name, setName] = useState(user.name);
  const [monthlyIncome, setMonthlyIncome] = useState(String(user.monthlyIncome));
  const [profileMsg, setProfileMsg] = useState('');

  // Password
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [pwMsg, setPwMsg] = useState('');

  // AI settings
  const [baseUrl, setBaseUrl] = useState('');
  const [model, setModel] = useState('');
  const [apiKey, setApiKey] = useState('');
  const [hasApiKey, setHasApiKey] = useState(false);
  const [shareSnapshot, setShareSnapshot] = useState(true);
  const [aiMsg, setAiMsg] = useState('');

  // Sessions
  const [sessions, setSessions] = useState<SessionRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [sandboxMsg, setSandboxMsg] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [sRes, aiRes] = await Promise.all([
        api<{ sessions: SessionRow[] }>('/api/auth/sessions'),
        api<{
          settings: {
            baseUrl: string;
            model: string;
            hasApiKey: boolean;
            shareSnapshot: boolean;
          };
        }>('/api/ai/settings')
      ]);
      setSessions(sRes.sessions);
      setBaseUrl(aiRes.settings.baseUrl);
      setModel(aiRes.settings.model);
      setHasApiKey(aiRes.settings.hasApiKey);
      setShareSnapshot(aiRes.settings.shareSnapshot);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat pengaturan.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const handleSaveProfile = async (e: FormEvent) => {
    e.preventDefault();
    setProfileMsg('');
    try {
      const res = await api<{ user: UserSession }>('/api/auth/profile', {
        method: 'PATCH',
        body: JSON.stringify({
          name,
          monthlyIncome: Number(monthlyIncome.replace(/\D/g, '')) || 0
        })
      });
      onUserUpdated(res.user);
      setProfileMsg('Profil diperbarui.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memperbarui profil.');
    }
  };

  const handleChangePassword = async (e: FormEvent) => {
    e.preventDefault();
    setPwMsg('');
    try {
      await api('/api/auth/password', {
        method: 'POST',
        body: JSON.stringify({ currentPassword, newPassword })
      });
      setCurrentPassword('');
      setNewPassword('');
      setPwMsg('Kata sandi diperbarui. Sesi perangkat lain telah dicabut.');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mengubah kata sandi.');
    }
  };

  const handleSaveAi = async (e: FormEvent) => {
    e.preventDefault();
    setAiMsg('');
    try {
      const res = await api<{ hasApiKey: boolean }>('/api/ai/settings', {
        method: 'PUT',
        body: JSON.stringify({
          baseUrl,
          model,
          apiKey: apiKey || undefined,
          shareSnapshot
        })
      });
      setHasApiKey(res.hasApiKey);
      setApiKey('');
      setAiMsg('Konfigurasi penyedia AI tersimpan (API key dienkripsi AES-256-GCM).');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan pengaturan AI.');
    }
  };

  const handleClearAiKey = async () => {
    const res = await api<{ hasApiKey: boolean }>('/api/ai/settings', {
      method: 'PUT',
      body: JSON.stringify({ baseUrl, model, clearApiKey: true, shareSnapshot })
    });
    setHasApiKey(res.hasApiKey);
    setAiMsg('API key dihapus. Penasihat kembali ke Mesin Lokal.');
  };

  const handleRevokeSession = async (id: string) => {
    await api(`/api/auth/sessions/${id}`, { method: 'DELETE' });
    await load();
  };

  const handleSeedSandbox = async () => {
    await api('/api/sandbox/seed', { method: 'POST', body: JSON.stringify({}) });
    setSandboxMsg('Dataset simulasi [CONTOH] berhasil dimuat.');
  };

  const handleResetSandbox = async () => {
    await api('/api/sandbox/reset', { method: 'POST', body: JSON.stringify({}) });
    setSandboxMsg('Seluruh data keuangan telah dikosongkan.');
  };

  if (loading) return <LoadingState label="Memuat pengaturan akun dan keamanan..." />;

  return (
    <div className="space-y-8">
      <header className="ledger-rule-top pt-4">
        <p className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
          Akun, Keamanan & Preferensi
        </p>
        <h1 className="font-display text-3xl font-semibold mt-1">Pengaturan</h1>
      </header>

      {error && <ErrorState message={error} onRetry={load} />}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Profile */}
        <form
          onSubmit={handleSaveProfile}
          className="bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-[6px] p-6 space-y-4"
        >
          <h2 className="font-display text-xl font-semibold">Profil & Patokan Pemasukan</h2>
          <div>
            <label htmlFor="set-name" className="block text-sm font-medium mb-1">
              Nama
            </label>
            <input
              id="set-name"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              className={fieldClass}
            />
          </div>
          <div>
            <label htmlFor="set-income" className="block text-sm font-medium mb-1">
              Patokan Pemasukan Bulanan (IDR)
            </label>
            <input
              id="set-income"
              inputMode="numeric"
              value={monthlyIncome}
              onChange={(e) => setMonthlyIncome(e.target.value)}
              className={`${fieldClass} tabular`}
            />
          </div>
          <div className="flex items-center justify-between pt-2">
            <span className="text-xs text-[var(--accent)]">{profileMsg}</span>
            <button type="submit" className={btnPrimaryClass}>
              Simpan Profil
            </button>
          </div>
        </form>

        {/* Password */}
        <form
          onSubmit={handleChangePassword}
          className="bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-[6px] p-6 space-y-4"
        >
          <h2 className="font-display text-xl font-semibold">Ubah Kata Sandi</h2>
          <div>
            <label htmlFor="pw-cur" className="block text-sm font-medium mb-1">
              Kata Sandi Saat Ini
            </label>
            <input
              id="pw-cur"
              type="password"
              required
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              className={fieldClass}
            />
          </div>
          <div>
            <label htmlFor="pw-new" className="block text-sm font-medium mb-1">
              Kata Sandi Baru (min. 8 karakter)
            </label>
            <input
              id="pw-new"
              type="password"
              required
              minLength={8}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              className={fieldClass}
            />
          </div>
          <div className="flex items-center justify-between pt-2">
            <span className="text-xs text-[var(--accent)]">{pwMsg}</span>
            <button type="submit" className={btnPrimaryClass}>
              Perbarui Sandi
            </button>
          </div>
        </form>

        {/* Optional BYOK AI */}
        <form
          onSubmit={handleSaveAi}
          className="bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-[6px] p-6 space-y-4"
        >
          <div className="flex items-center justify-between">
            <h2 className="font-display text-xl font-semibold">Penyedia AI Eksternal (Opsional)</h2>
            <StatusTag
              tone={hasApiKey ? 'ok' : 'neutral'}
              label={hasApiKey ? 'Key Tersimpan' : 'Mesin Lokal'}
            />
          </div>
          <div>
            <label htmlFor="ai-url" className="block text-sm font-medium mb-1">
              Base URL (OpenAI-Compatible)
            </label>
            <input
              id="ai-url"
              value={baseUrl}
              onChange={(e) => setBaseUrl(e.target.value)}
              placeholder="https://api.openai.com/v1"
              className={fieldClass}
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="ai-model" className="block text-sm font-medium mb-1">
                Model
              </label>
              <input
                id="ai-model"
                value={model}
                onChange={(e) => setModel(e.target.value)}
                placeholder="gpt-4o-mini"
                className={fieldClass}
              />
            </div>
            <div>
              <label htmlFor="ai-key" className="block text-sm font-medium mb-1">
                API Key {hasApiKey ? '(biarkan kosong jika tetap)' : ''}
              </label>
              <input
                id="ai-key"
                type="password"
                value={apiKey}
                onChange={(e) => setApiKey(e.target.value)}
                placeholder="sk-..."
                className={fieldClass}
              />
            </div>
          </div>
          <label className="inline-flex items-center gap-2 text-sm min-h-[44px]">
            <input
              type="checkbox"
              checked={shareSnapshot}
              onChange={(e) => setShareSnapshot(e.target.checked)}
              className="w-4 h-4 accent-[var(--accent)]"
            />
            <span>Sertakan ringkasan saldo teragregasi saat bertanya</span>
          </label>
          <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
            <span className="text-xs text-[var(--accent)]">{aiMsg}</span>
            <div className="flex gap-2">
              {hasApiKey && (
                <button type="button" onClick={handleClearAiKey} className={btnSecondaryClass}>
                  Hapus Key
                </button>
              )}
              <button type="submit" className={btnPrimaryClass}>
                Simpan Konfigurasi AI
              </button>
            </div>
          </div>
        </form>

        {/* Appearance, Backup & Sandbox */}
        <div className="bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-[6px] p-6 space-y-5">
          <h2 className="font-display text-xl font-semibold">Tampilan & Cadangan Data</h2>

          <div className="flex items-center justify-between py-2 border-b border-[var(--border-subtle)]">
            <div>
              <p className="text-sm font-medium">Tema Antarmuka</p>
              <p className="text-xs text-[var(--text-muted)]">
                Saat ini: {theme === 'dark' ? 'Charcoal Gelap' : 'Alabaster Terang'}
              </p>
            </div>
            <button type="button" onClick={onToggleTheme} className={btnSecondaryClass}>
              Ganti Tema
            </button>
          </div>

          <div className="flex flex-wrap gap-2">
            <a
              href="/api/backup/export"
              download="kaslaras-backup.json"
              className={btnSecondaryClass}
            >
              Unduh Backup JSON
            </a>
            <button type="button" onClick={handleSeedSandbox} className={btnSecondaryClass}>
              Muat Data Simulasi [CONTOH]
            </button>
            <button
              type="button"
              onClick={handleResetSandbox}
              className="min-h-[44px] px-4 py-2 rounded-[4px] border border-[var(--danger)] text-xs font-semibold text-[var(--danger)] hover:bg-[var(--danger-soft)]"
            >
              Kosongkan Semua Data
            </button>
          </div>
          {sandboxMsg && <p className="text-xs text-[var(--accent)] font-medium">{sandboxMsg}</p>}
        </div>
      </div>

      {/* Active Sessions */}
      <section className="bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-[6px] p-6 space-y-4">
        <h2 className="font-display text-xl font-semibold">Sesi Perangkat Aktif</h2>
        <ul className="divide-y divide-[var(--border-subtle)]">
          {sessions.map((s) => (
            <li key={s.id} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-sm">
              <div className="min-w-0">
                <p className="font-medium truncate">
                  {s.user_agent || 'Perangkat tidak diketahui'}{' '}
                  {s.isCurrent && <StatusTag tone="ok" label="Sesi Ini" />}
                </p>
                <p className="text-xs text-[var(--text-muted)] tabular">
                  IP: {s.ip_address} · Berlaku hingga {formatDateID(s.expires_at)}
                </p>
              </div>
              {!s.isCurrent && (
                <button
                  type="button"
                  onClick={() => handleRevokeSession(s.id)}
                  className="min-h-[44px] px-3 text-xs font-semibold text-[var(--danger)] hover:underline self-start sm:self-center"
                >
                  Cabut Sesi
                </button>
              )}
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
