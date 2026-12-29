import { useState, type FormEvent } from 'react';
import { api } from '../lib/api';
import { BrandMark, IconTheme } from './Icons';
import { btnPrimaryClass, fieldClass } from './Primitives';

export interface UserSession {
  id: string;
  name: string;
  email: string;
  monthlyIncome: number;
  currency: string;
}

export function AuthView({
  onAuthenticated,
  theme,
  onToggleTheme
}: {
  onAuthenticated: (user: UserSession) => void;
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
}) {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [monthlyIncome, setMonthlyIncome] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      if (mode === 'login') {
        const res = await api<{ user: UserSession }>('/api/auth/login', {
          method: 'POST',
          body: JSON.stringify({ email, password })
        });
        onAuthenticated(res.user);
      } else {
        const incomeNum = monthlyIncome ? Number(monthlyIncome.replace(/\D/g, '')) : 0;
        const res = await api<{ user: UserSession }>('/api/auth/register', {
          method: 'POST',
          body: JSON.stringify({ name, email, password, monthlyIncome: incomeNum })
        });
        onAuthenticated(res.user);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Terjadi kesalahan autentikasi.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-dvh bg-[var(--bg-canvas)] text-[var(--text-primary)] flex flex-col">
      <header className="px-6 py-4 flex items-center justify-between border-b border-[var(--border-subtle)] bg-[var(--bg-surface)]">
        <div className="flex items-center gap-3">
          <BrandMark className="w-8 h-8" />
          <span className="font-display font-semibold text-xl">KasLaras</span>
        </div>
        <button
          type="button"
          onClick={onToggleTheme}
          aria-label={theme === 'dark' ? 'Aktifkan mode terang' : 'Aktifkan mode gelap'}
          className="min-h-[44px] px-3 rounded-[4px] border border-[var(--border-control)] text-xs font-medium flex items-center gap-2 hover:bg-[var(--bg-well)]"
        >
          <IconTheme />
          <span>{theme === 'dark' ? 'Mode Terang' : 'Mode Gelap'}</span>
        </button>
      </header>

      <main className="flex-1 grid grid-cols-1 lg:grid-cols-12 max-w-[1200px] w-full mx-auto px-4 sm:px-8 py-8 lg:py-14 gap-10 items-start">
        <section className="lg:col-span-7 pt-2 space-y-6">
          <div className="ledger-rule-top pt-5">
            <h1 className="font-display text-3xl sm:text-5xl font-semibold leading-tight text-[var(--text-primary)]">
              Buku kas pribadi yang rapi untuk keputusan finansial harian.
            </h1>
            <p className="mt-4 text-base text-[var(--text-muted)] max-w-xl leading-relaxed">
              Catat mutasi dengan cepat, pantau laju anggaran bulanan, simulasikan pelunasan utang
              Avalanche dibanding Snowball, dan simpan catatan keputusan uang dalam satu ruang kerja.
            </p>
          </div>

          <div className="border-t border-[var(--border-subtle)] pt-6 grid grid-cols-1 sm:grid-cols-2 gap-6">
            <div>
              <h2 className="font-display text-lg font-semibold">Simulasi Pelunasan Utang</h2>
              <p className="text-sm text-[var(--text-muted)] mt-1">
                Hitung selisih bunga dan bulan lunas antara strategi bunga tertinggi dan saldo terkecil.
              </p>
            </div>
            <div>
              <h2 className="font-display text-lg font-semibold">Kontrol Laju Anggaran</h2>
              <p className="text-sm text-[var(--text-muted)] mt-1">
                Bandingkan realisasi pengeluaran terhadap hari berjalan di bulan ini agar kas tidak bocor.
              </p>
            </div>
            <div>
              <h2 className="font-display text-lg font-semibold">Penasihat Berbasis Data</h2>
              <p className="text-sm text-[var(--text-muted)] mt-1">
                Mesin audit lokal membaca angka aktual Anda, dengan opsi menyambungkan penyedia LLM sendiri.
              </p>
            </div>
            <div>
              <h2 className="font-display text-lg font-semibold">Privasi & Penyimpanan Lokal</h2>
              <p className="text-sm text-[var(--text-muted)] mt-1">
                Data tersimpan di basis data SQLite milik Anda dengan sesi HttpOnly dan ekspor JSON/CSV penuh.
              </p>
            </div>
          </div>
        </section>

        <section className="lg:col-span-5 bg-[var(--bg-surface)] border border-[var(--border-control)] rounded-[6px] p-6 sm:p-8 ledger-rule-top">
          <div className="flex border-b border-[var(--border-subtle)] mb-6" role="tablist" aria-label="Mode akses">
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'login'}
              onClick={() => {
                setMode('login');
                setError('');
              }}
              className={`flex-1 min-h-[44px] text-sm font-semibold border-b-2 transition-colors ${
                mode === 'login'
                  ? 'border-[var(--accent)] text-[var(--text-primary)]'
                  : 'border-transparent text-[var(--text-muted)]'
              }`}
            >
              Masuk Akun
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'register'}
              onClick={() => {
                setMode('register');
                setError('');
              }}
              className={`flex-1 min-h-[44px] text-sm font-semibold border-b-2 transition-colors ${
                mode === 'register'
                  ? 'border-[var(--accent)] text-[var(--text-primary)]'
                  : 'border-transparent text-[var(--text-muted)]'
              }`}
            >
              Buat Akun Baru
            </button>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            {mode === 'register' && (
              <div>
                <label htmlFor="auth-name" className="block text-sm font-medium mb-1.5">
                  Nama Lengkap
                </label>
                <input
                  id="auth-name"
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Nama Anda"
                  className={fieldClass}
                />
              </div>
            )}

            <div>
              <label htmlFor="auth-email" className="block text-sm font-medium mb-1.5">
                Alamat Email
              </label>
              <input
                id="auth-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="email@contoh.com"
                className={fieldClass}
              />
            </div>

            <div>
              <label htmlFor="auth-password" className="block text-sm font-medium mb-1.5">
                Kata Sandi
              </label>
              <input
                id="auth-password"
                type="password"
                required
                minLength={8}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Minimal 8 karakter"
                className={fieldClass}
              />
            </div>

            {mode === 'register' && (
              <div>
                <label htmlFor="auth-income" className="block text-sm font-medium mb-1.5">
                  Estimasi Pemasukan Bulanan (IDR, opsional)
                </label>
                <input
                  id="auth-income"
                  type="text"
                  inputMode="numeric"
                  value={monthlyIncome}
                  onChange={(e) => setMonthlyIncome(e.target.value)}
                  placeholder="Contoh: 12000000"
                  className={`${fieldClass} tabular`}
                />
              </div>
            )}

            {error && (
              <div
                role="alert"
                className="p-3 rounded-[4px] border border-[var(--danger)] bg-[var(--danger-soft)] text-sm text-[var(--danger)]"
              >
                {error}
              </div>
            )}

            <button type="submit" disabled={loading} className={`${btnPrimaryClass} w-full`}>
              {loading
                ? 'Memproses...'
                : mode === 'login'
                  ? 'Masuk ke Buku Kas'
                  : 'Buka Buku Kas'}
            </button>
          </form>
        </section>
      </main>
    </div>
  );
}
