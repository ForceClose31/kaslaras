import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { api } from '../lib/api';
import { formatCompactIDR, formatDateID, formatIDR, formatMonthID } from '../lib/format';
import { type NavKey } from '../components/AppShell';
import {
  btnPrimaryClass,
  btnSecondaryClass,
  EmptyState,
  ErrorState,
  fieldClass,
  LoadingState,
  Modal,
  StatusTag
} from '../components/Primitives';

interface OverviewData {
  hasData: boolean;
  month: string;
  netWorth: number;
  totalAssets: number;
  totalLiabilities: number;
  totalReceivables: number;
  liquidCash: number;
  monthlyIncome: number;
  monthlyExpense: number;
  savingsRatePct: number;
  emergencyRunwayMonths: number;
  dtiPct: number;
  safeToSpendToday: number;
  healthScore: number;
  pillars: Array<{ key: string; label: string; score: number; max: number; detail: string }>;
  accounts: Array<{
    id: string;
    name: string;
    type: 'bank' | 'ewallet' | 'cash' | 'investment';
    balance: number;
    institution: string;
  }>;
  cashflow6m: Array<{ month: string; income: number; expense: number; net: number }>;
  upcomingBills: Array<{
    id: string;
    name: string;
    category: string;
    amount: number;
    next_due_date: string;
    account_name: string;
  }>;
  recentTransactions: Array<{
    id: string;
    type: 'income' | 'expense' | 'transfer';
    amount: number;
    category: string;
    description: string;
    occurred_at: string;
    account_name: string;
  }>;
}

const ACCOUNT_TYPE_LABELS: Record<string, string> = {
  bank: 'Bank',
  ewallet: 'Dompet Digital',
  cash: 'Tunai',
  investment: 'Investasi'
};

export function OverviewPage({ onNavigate }: { onNavigate: (key: NavKey) => void }) {
  const [data, setData] = useState<OverviewData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [acctModalOpen, setAcctModalOpen] = useState(false);
  const [acctName, setAcctName] = useState('');
  const [acctType, setAcctType] = useState<'bank' | 'ewallet' | 'cash' | 'investment'>('bank');
  const [acctBalance, setAcctBalance] = useState('');
  const [acctInstitution, setAcctInstitution] = useState('');
  const [savingAcct, setSavingAcct] = useState(false);
  const [seeding, setSeeding] = useState(false);
  const [hoverMonthIdx, setHoverMonthIdx] = useState<number | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api<OverviewData>('/api/overview');
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat ringkasan.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const handleAddAccount = async (e: FormEvent) => {
    e.preventDefault();
    setSavingAcct(true);
    try {
      await api('/api/accounts', {
        method: 'POST',
        body: JSON.stringify({
          name: acctName,
          type: acctType,
          balance: Number(acctBalance.replace(/\D/g, '')) || 0,
          institution: acctInstitution
        })
      });
      setAcctName('');
      setAcctBalance('');
      setAcctInstitution('');
      setAcctModalOpen(false);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan rekening.');
    } finally {
      setSavingAcct(false);
    }
  };

  const handleSeedDemo = async () => {
    setSeeding(true);
    try {
      await api('/api/sandbox/seed', { method: 'POST', body: JSON.stringify({}) });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat data simulasi.');
    } finally {
      setSeeding(false);
    }
  };

  if (loading) return <LoadingState label="Menghitung posisi kas dan kekayaan bersih..." />;
  if (error) return <ErrorState message={error} onRetry={load} />;
  if (!data) return null;

  if (!data.hasData) {
    return (
      <div className="space-y-6">
        <header className="ledger-rule-top pt-4 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              Posisi Keuangan
            </p>
            <h1 className="font-display text-3xl font-semibold mt-1">Ringkasan Kas</h1>
          </div>
          <button type="button" onClick={() => setAcctModalOpen(true)} className={btnPrimaryClass}>
            Tambah Rekening Pertama
          </button>
        </header>

        <EmptyState
          title="Buku kas Anda masih kosong"
          description="Mulai dengan menambahkan satu rekening bank, dompet digital, atau kas tunai. Anda juga dapat memuat dataset simulasi berlabel [CONTOH] untuk meninjau simulasi anggaran, grafik arus kas, dan pelunasan utang."
          action={
            <>
              <button type="button" onClick={() => setAcctModalOpen(true)} className={btnPrimaryClass}>
                Tambah Rekening
              </button>
              <button
                type="button"
                onClick={handleSeedDemo}
                disabled={seeding}
                className={btnSecondaryClass}
              >
                {seeding ? 'Memuat...' : 'Muat Data Simulasi [CONTOH]'}
              </button>
            </>
          }
        />

        <Modal open={acctModalOpen} onClose={() => setAcctModalOpen(false)} title="Tambah Rekening">
          <form onSubmit={handleAddAccount} className="space-y-4">
            <div>
              <label htmlFor="acct-name" className="block text-sm font-medium mb-1">
                Nama Rekening
              </label>
              <input
                id="acct-name"
                required
                value={acctName}
                onChange={(e) => setAcctName(e.target.value)}
                placeholder="Contoh: BCA Utama"
                className={fieldClass}
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="acct-type" className="block text-sm font-medium mb-1">
                  Jenis
                </label>
                <select
                  id="acct-type"
                  value={acctType}
                  onChange={(e) => setAcctType(e.target.value as typeof acctType)}
                  className={fieldClass}
                >
                  <option value="bank">Bank</option>
                  <option value="ewallet">Dompet Digital</option>
                  <option value="cash">Tunai</option>
                  <option value="investment">Investasi</option>
                </select>
              </div>
              <div>
                <label htmlFor="acct-bal" className="block text-sm font-medium mb-1">
                  Saldo Awal (IDR)
                </label>
                <input
                  id="acct-bal"
                  required
                  inputMode="numeric"
                  value={acctBalance}
                  onChange={(e) => setAcctBalance(e.target.value)}
                  placeholder="0"
                  className={`${fieldClass} tabular`}
                />
              </div>
            </div>
            <div>
              <label htmlFor="acct-inst" className="block text-sm font-medium mb-1">
                Institusi (opsional)
              </label>
              <input
                id="acct-inst"
                value={acctInstitution}
                onChange={(e) => setAcctInstitution(e.target.value)}
                placeholder="Contoh: Bank BCA"
                className={fieldClass}
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setAcctModalOpen(false)} className={btnSecondaryClass}>
                Batal
              </button>
              <button type="submit" disabled={savingAcct} className={btnPrimaryClass}>
                {savingAcct ? 'Menyimpan...' : 'Simpan Rekening'}
              </button>
            </div>
          </form>
        </Modal>
      </div>
    );
  }

  const maxAbsCf = Math.max(
    1,
    ...data.cashflow6m.map((m) => Math.max(m.income, m.expense, Math.abs(m.net)))
  );
  const activeCf = hoverMonthIdx !== null ? data.cashflow6m[hoverMonthIdx] : data.cashflow6m[data.cashflow6m.length - 1];

  return (
    <div className="space-y-8">
      <header className="ledger-rule-top pt-4 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
            Posisi Keuangan · {formatMonthID(data.month)}
          </p>
          <h1 className="font-display text-3xl font-semibold mt-1">Ringkasan Kas</h1>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => setAcctModalOpen(true)} className={btnSecondaryClass}>
            Tambah Rekening
          </button>
          <button type="button" onClick={() => onNavigate('ledger')} className={btnPrimaryClass}>
            Catat Mutasi
          </button>
        </div>
      </header>

      {/* Band 1: Asymmetric 7:5 Net Worth + Health Score */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <div className="lg:col-span-7 bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-[6px] p-6 flex flex-col justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              Kekayaan Bersih (Aset dikurangi Utang)
            </p>
            <p className="tabular text-3xl sm:text-4xl font-semibold mt-2 text-[var(--text-primary)]">
              {formatIDR(data.netWorth)}
            </p>
          </div>

          <dl className="grid grid-cols-2 sm:grid-cols-3 gap-4 mt-6 pt-5 border-t border-[var(--border-subtle)]">
            <div>
              <dt className="text-xs text-[var(--text-muted)]">Total Aset</dt>
              <dd className="tabular text-base font-semibold mt-0.5">{formatIDR(data.totalAssets)}</dd>
            </div>
            <div>
              <dt className="text-xs text-[var(--text-muted)]">Utang Aktif</dt>
              <dd className="tabular text-base font-semibold mt-0.5 text-[var(--danger)]">
                {formatIDR(data.totalLiabilities)}
              </dd>
            </div>
            <div className="col-span-2 sm:col-span-1">
              <dt className="text-xs text-[var(--text-muted)]">Batas Aman Harian</dt>
              <dd className="tabular text-base font-semibold mt-0.5 text-[var(--accent)]">
                {formatIDR(data.safeToSpendToday)}/hr
              </dd>
            </div>
          </dl>
        </div>

        <div className="lg:col-span-5 bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-[6px] p-6 flex flex-col justify-between">
          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                Skor Kesehatan Kas
              </p>
              <p className="tabular text-3xl font-semibold mt-1">
                {data.healthScore}
                <span className="text-base font-normal text-[var(--text-muted)]">/100</span>
              </p>
            </div>
            <StatusTag
              tone={data.healthScore >= 75 ? 'ok' : data.healthScore >= 50 ? 'warn' : 'danger'}
              label={data.healthScore >= 75 ? 'Sehat' : data.healthScore >= 50 ? 'Cukup' : 'Perlu Perhatian'}
            />
          </div>

          <ul className="mt-5 space-y-2.5">
            {data.pillars.map((p) => (
              <li key={p.key} className="text-xs">
                <div className="flex justify-between mb-1">
                  <span className="font-medium text-[var(--text-primary)]">{p.label}</span>
                  <span className="tabular text-[var(--text-muted)]">
                    {p.detail} ({p.score}/{p.max})
                  </span>
                </div>
                <div className="h-1.5 bg-[var(--bg-well)] rounded-[2px] overflow-hidden">
                  <div
                    className="h-full bg-[var(--accent)]"
                    style={{ width: `${Math.round((p.score / p.max) * 100)}%` }}
                  />
                </div>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* Band 2: Asymmetric 5:7 Accounts Ledger + 6-Month Cashflow Question Chart */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-5 bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-[6px] p-5">
          <div className="flex items-center justify-between pb-3 border-b border-[var(--border-subtle)]">
            <h2 className="font-display text-lg font-semibold">Saldo Rekening</h2>
            <span className="tabular text-xs text-[var(--text-muted)]">
              Likuid: {formatCompactIDR(data.liquidCash)}
            </span>
          </div>
          <ul className="divide-y divide-[var(--border-subtle)]">
            {data.accounts.map((a) => (
              <li key={a.id} className="py-3 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-sm font-medium truncate">{a.name}</p>
                  <p className="text-xs text-[var(--text-muted)]">
                    {ACCOUNT_TYPE_LABELS[a.type] ?? a.type}
                    {a.institution ? ` · ${a.institution}` : ''}
                  </p>
                </div>
                <span className="tabular text-sm font-semibold shrink-0">{formatIDR(a.balance)}</span>
              </li>
            ))}
          </ul>
        </div>

        <div className="lg:col-span-7 bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-[6px] p-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 border-b border-[var(--border-subtle)]">
            <div>
              <h2 className="font-display text-lg font-semibold">
                Berapa surplus kas bersih setiap bulan?
              </h2>
              <p className="text-xs text-[var(--text-muted)]">
                Perbandingan pemasukan vs pengeluaran 6 bulan terakhir
              </p>
            </div>
            {activeCf && (
              <div className="text-xs tabular bg-[var(--bg-well)] px-3 py-1.5 rounded-[4px]">
                <span className="font-semibold">{formatMonthID(activeCf.month)}</span>:{' '}
                <span className={activeCf.net >= 0 ? 'text-[var(--accent)]' : 'text-[var(--danger)]'}>
                  {activeCf.net >= 0 ? '+' : ''}
                  {formatCompactIDR(activeCf.net)}
                </span>
              </div>
            )}
          </div>

          <div className="mt-5">
            <svg
              viewBox="0 0 600 200"
              className="w-full h-48 overflow-visible"
              role="img"
              aria-label="Grafik arus kas 6 bulan terakhir"
            >
              {data.cashflow6m.map((m, idx) => {
                const groupX = idx * 96 + 24;
                const incH = Math.max(4, Math.round((m.income / maxAbsCf) * 140));
                const expH = Math.max(4, Math.round((m.expense / maxAbsCf) * 140));
                return (
                  <g
                    key={m.month}
                    tabIndex={0}
                    onMouseEnter={() => setHoverMonthIdx(idx)}
                    onFocus={() => setHoverMonthIdx(idx)}
                    onClick={() => setHoverMonthIdx(idx)}
                    className="cursor-pointer"
                  >
                    <rect
                      x={groupX}
                      y={160 - incH}
                      width={24}
                      height={incH}
                      rx={2}
                      fill="var(--accent)"
                    />
                    <rect
                      x={groupX + 28}
                      y={160 - expH}
                      width={24}
                      height={expH}
                      rx={2}
                      fill="var(--danger)"
                      opacity={0.85}
                    />
                    <text
                      x={groupX + 26}
                      y={184}
                      textAnchor="middle"
                      fontSize="11"
                      fill="var(--text-muted)"
                      className="tabular"
                    >
                      {m.month.slice(5)}/{m.month.slice(2, 4)}
                    </text>
                  </g>
                );
              })}
              <line x1="12" y1="160" x2="588" y2="160" stroke="var(--border-control)" strokeWidth="1" />
            </svg>
            <div className="flex items-center gap-5 text-xs text-[var(--text-muted)] mt-2">
              <span className="flex items-center gap-1.5">
                <span className="w-3 h-3 inline-block bg-[var(--accent)] rounded-[2px]" /> Pemasukan
              </span>
              <span className="flex items-center gap-1.5">
                <span className="w-3 h-3 inline-block bg-[var(--danger)] rounded-[2px]" /> Pengeluaran
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* Band 3: Recent Mutations + Upcoming Bills */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-8 bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-[6px] p-5">
          <div className="flex items-center justify-between pb-3 border-b border-[var(--border-subtle)]">
            <h2 className="font-display text-lg font-semibold">Mutasi Terakhir</h2>
            <button
              type="button"
              onClick={() => onNavigate('ledger')}
              className="text-xs font-semibold text-[var(--accent)] underline underline-offset-4 min-h-[44px] px-2"
            >
              Lihat Semua
            </button>
          </div>
          {data.recentTransactions.length === 0 ? (
            <p className="text-sm text-[var(--text-muted)] py-6">
              Belum ada mutasi tercatat. Catat transaksi pertama Anda di Buku Kas.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-[var(--border-subtle)] text-xs text-[var(--text-muted)]">
                    <th className="py-2.5 pr-3 font-medium">Tanggal</th>
                    <th className="py-2.5 pr-3 font-medium">Keterangan</th>
                    <th className="py-2.5 pr-3 font-medium">Rekening</th>
                    <th className="py-2.5 text-right font-medium">Nominal</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-subtle)]">
                  {data.recentTransactions.map((tx) => (
                    <tr key={tx.id}>
                      <td className="py-2.5 pr-3 tabular text-xs text-[var(--text-muted)] whitespace-nowrap">
                        {formatDateID(tx.occurred_at)}
                      </td>
                      <td className="py-2.5 pr-3">
                        <p className="font-medium text-[var(--text-primary)]">{tx.description || tx.category}</p>
                        <p className="text-xs text-[var(--text-muted)]">{tx.category}</p>
                      </td>
                      <td className="py-2.5 pr-3 text-xs text-[var(--text-muted)]">{tx.account_name}</td>
                      <td
                        className={`py-2.5 text-right tabular font-semibold whitespace-nowrap ${
                          tx.type === 'income'
                            ? 'text-[var(--accent)]'
                            : tx.type === 'expense'
                              ? 'text-[var(--danger)]'
                              : 'text-[var(--text-primary)]'
                        }`}
                      >
                        {tx.type === 'income' ? '+' : tx.type === 'expense' ? '-' : ''}
                        {formatIDR(tx.amount)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="lg:col-span-4 bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-[6px] p-5">
          <div className="flex items-center justify-between pb-3 border-b border-[var(--border-subtle)]">
            <h2 className="font-display text-lg font-semibold">Tagihan Mendatang</h2>
            <button
              type="button"
              onClick={() => onNavigate('budgets')}
              className="text-xs font-semibold text-[var(--accent)] underline underline-offset-4 min-h-[44px] px-2"
            >
              Kelola
            </button>
          </div>
          {data.upcomingBills.length === 0 ? (
            <p className="text-sm text-[var(--text-muted)] py-6">
              Tidak ada tagihan rutin yang dijadwalkan.
            </p>
          ) : (
            <ul className="divide-y divide-[var(--border-subtle)]">
              {data.upcomingBills.map((b) => (
                <li key={b.id} className="py-3 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-medium truncate">{b.name}</p>
                    <p className="text-xs text-[var(--text-muted)] tabular">
                      Jatuh tempo {formatDateID(b.next_due_date)}
                    </p>
                  </div>
                  <span className="tabular text-sm font-semibold shrink-0">{formatIDR(b.amount)}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>

      <Modal open={acctModalOpen} onClose={() => setAcctModalOpen(false)} title="Tambah Rekening">
        <form onSubmit={handleAddAccount} className="space-y-4">
          <div>
            <label htmlFor="acct-name-2" className="block text-sm font-medium mb-1">
              Nama Rekening
            </label>
            <input
              id="acct-name-2"
              required
              value={acctName}
              onChange={(e) => setAcctName(e.target.value)}
              placeholder="Contoh: Bank Mandiri"
              className={fieldClass}
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="acct-type-2" className="block text-sm font-medium mb-1">
                Jenis
              </label>
              <select
                id="acct-type-2"
                value={acctType}
                onChange={(e) => setAcctType(e.target.value as typeof acctType)}
                className={fieldClass}
              >
                <option value="bank">Bank</option>
                <option value="ewallet">Dompet Digital</option>
                <option value="cash">Tunai</option>
                <option value="investment">Investasi</option>
              </select>
            </div>
            <div>
              <label htmlFor="acct-bal-2" className="block text-sm font-medium mb-1">
                Saldo Awal (IDR)
              </label>
              <input
                id="acct-bal-2"
                required
                inputMode="numeric"
                value={acctBalance}
                onChange={(e) => setAcctBalance(e.target.value)}
                placeholder="0"
                className={`${fieldClass} tabular`}
              />
            </div>
          </div>
          <div>
            <label htmlFor="acct-inst-2" className="block text-sm font-medium mb-1">
              Institusi (opsional)
            </label>
            <input
              id="acct-inst-2"
              value={acctInstitution}
              onChange={(e) => setAcctInstitution(e.target.value)}
              placeholder="Contoh: Mandiri"
              className={fieldClass}
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setAcctModalOpen(false)} className={btnSecondaryClass}>
              Batal
            </button>
            <button type="submit" disabled={savingAcct} className={btnPrimaryClass}>
              {savingAcct ? 'Menyimpan...' : 'Simpan Rekening'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
