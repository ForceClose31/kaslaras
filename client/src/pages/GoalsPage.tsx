import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { motion } from 'motion/react';
import { api } from '../lib/api';
import { formatIDR, formatMonthID } from '../lib/format';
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

interface GoalItem {
  id: string;
  name: string;
  target_amount: number;
  current_amount: number;
  monthly_contribution: number;
  annual_yield_pct: number;
  deadline: string;
  priority: number;
  progressPct: number;
  remaining: number;
  projectedMonths: number | null;
  projectedMonth: string | null;
}

export function GoalsPage() {
  const [goals, setGoals] = useState<GoalItem[]>([]);
  const [accounts, setAccounts] = useState<Array<{ id: string; name: string }>>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Create modal
  const [createOpen, setCreateOpen] = useState(false);
  const [name, setName] = useState('');
  const [targetAmount, setTargetAmount] = useState('');
  const [currentAmount, setCurrentAmount] = useState('');
  const [monthlyContribution, setMonthlyContribution] = useState('');
  const [annualYield, setAnnualYield] = useState('4.5');
  const [priority, setPriority] = useState('1');

  // Deposit modal
  const [depositGoal, setDepositGoal] = useState<GoalItem | null>(null);
  const [depositAmount, setDepositAmount] = useState('');
  const [depositAccountId, setDepositAccountId] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [gRes, aRes] = await Promise.all([
        api<{ goals: GoalItem[] }>('/api/goals'),
        api<{ accounts: Array<{ id: string; name: string }> }>('/api/accounts')
      ]);
      setGoals(gRes.goals);
      setAccounts(aRes.accounts);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat target dana.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    try {
      await api('/api/goals', {
        method: 'POST',
        body: JSON.stringify({
          name,
          targetAmount: Number(targetAmount.replace(/\D/g, '')),
          currentAmount: Number(currentAmount.replace(/\D/g, '')) || 0,
          monthlyContribution: Number(monthlyContribution.replace(/\D/g, '')) || 0,
          annualYieldPct: Number(annualYield) || 0,
          priority: Number(priority) || 1
        })
      });
      setCreateOpen(false);
      setName('');
      setTargetAmount('');
      setCurrentAmount('');
      setMonthlyContribution('');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal membuat target.');
    }
  };

  const handleContribute = async (e: FormEvent) => {
    e.preventDefault();
    if (!depositGoal) return;
    try {
      await api(`/api/goals/${depositGoal.id}/contribute`, {
        method: 'POST',
        body: JSON.stringify({
          amount: Number(depositAmount.replace(/\D/g, '')),
          accountId: depositAccountId || null
        })
      });
      setDepositGoal(null);
      setDepositAmount('');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mencatat setoran.');
    }
  };

  const handleDelete = async (id: string) => {
    await api(`/api/goals/${id}`, { method: 'DELETE' });
    await load();
  };

  if (loading) return <LoadingState label="Memuat target dan proyeksi dana..." />;
  if (error) return <ErrorState message={error} onRetry={load} />;

  const leadGoal = goals[0];
  const secondaryGoals = goals.slice(1);

  return (
    <div className="space-y-8">
      <header className="ledger-rule-top pt-4 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
            Akumulasi & Proyeksi Imbal Hasil
          </p>
          <h1 className="font-display text-3xl font-semibold mt-1">Target Dana</h1>
        </div>
        <button type="button" onClick={() => setCreateOpen(true)} className={btnPrimaryClass}>
          Buat Target Baru
        </button>
      </header>

      {goals.length === 0 ? (
        <EmptyState
          title="Belum ada target dana"
          description="Buat target seperti Dana Darurat 6 Bulan, DP Rumah, atau Dana Pendidikan untuk melihat proyeksi tanggal tercapai beserta efek imbal hasil tahunan."
          action={
            <button type="button" onClick={() => setCreateOpen(true)} className={btnPrimaryClass}>
              Buat Target Pertama
            </button>
          }
        />
      ) : (
        <div className="space-y-6">
          {/* Asymmetric Lead Goal */}
          {leadGoal && (
            <article className="bg-[var(--bg-surface)] border border-[var(--border-control)] rounded-[6px] p-6 ledger-rule-top">
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                <div>
                  <StatusTag tone="ok" label={`Prioritas #${leadGoal.priority}`} />
                  <h2 className="font-display text-2xl font-semibold mt-2">{leadGoal.name}</h2>
                  <p className="text-sm text-[var(--text-muted)] mt-1 tabular">
                    Terkumpul {formatIDR(leadGoal.current_amount)} dari target{' '}
                    {formatIDR(leadGoal.target_amount)}
                  </p>
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setDepositGoal(leadGoal)}
                    className={btnPrimaryClass}
                  >
                    Setor Dana
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDelete(leadGoal.id)}
                    className={btnSecondaryClass}
                  >
                    Hapus
                  </button>
                </div>
              </div>

              <div className="mt-5 h-3 bg-[var(--bg-well)] rounded-[2px] overflow-hidden">
                <motion.div
                  initial={{ width: 0 }}
                  animate={{ width: `${leadGoal.progressPct}%` }}
                  transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
                  className="h-full bg-[var(--accent)]"
                />
              </div>

              <dl className="grid grid-cols-2 sm:grid-cols-4 gap-4 mt-5 pt-4 border-t border-[var(--border-subtle)] text-xs">
                <div>
                  <dt className="text-[var(--text-muted)]">Progres</dt>
                  <dd className="tabular text-base font-semibold mt-0.5">{leadGoal.progressPct}%</dd>
                </div>
                <div>
                  <dt className="text-[var(--text-muted)]">Setoran Rutin</dt>
                  <dd className="tabular text-base font-semibold mt-0.5">
                    {formatIDR(leadGoal.monthly_contribution)}/bln
                  </dd>
                </div>
                <div>
                  <dt className="text-[var(--text-muted)]">Asumsi Imbal Hasil</dt>
                  <dd className="tabular text-base font-semibold mt-0.5">{leadGoal.annual_yield_pct}%/thn</dd>
                </div>
                <div>
                  <dt className="text-[var(--text-muted)]">Estimasi Tercapai</dt>
                  <dd className="tabular text-base font-semibold mt-0.5 text-[var(--accent)]">
                    {leadGoal.projectedMonth
                      ? `${formatMonthID(leadGoal.projectedMonth)} (${leadGoal.projectedMonths} bln)`
                      : 'Setor rutin belum diatur'}
                  </dd>
                </div>
              </dl>
            </article>
          )}

          {/* Secondary Goals */}
          {secondaryGoals.length > 0 && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {secondaryGoals.map((g) => (
                <article
                  key={g.id}
                  className="bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-[6px] p-5 space-y-3"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <h3 className="font-display text-lg font-semibold">{g.name}</h3>
                      <p className="text-xs text-[var(--text-muted)] tabular mt-0.5">
                        {formatIDR(g.current_amount)} / {formatIDR(g.target_amount)} ({g.progressPct}%)
                      </p>
                    </div>
                    <StatusTag tone="neutral" label={`Prioritas #${g.priority}`} />
                  </div>

                  <div className="h-2 bg-[var(--bg-well)] rounded-[2px] overflow-hidden">
                    <div
                      className="h-full bg-[var(--accent)]"
                      style={{ width: `${g.progressPct}%` }}
                    />
                  </div>

                  <div className="flex items-center justify-between pt-2 text-xs text-[var(--text-muted)]">
                    <span className="tabular">
                      {g.projectedMonth ? `Est. ${formatMonthID(g.projectedMonth)}` : 'Belum ada setoran rutin'}
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setDepositGoal(g)}
                        className="min-h-[44px] px-2.5 font-semibold text-[var(--accent)] hover:underline"
                      >
                        Setor
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(g.id)}
                        className="min-h-[44px] px-2 text-[var(--danger)] hover:underline"
                      >
                        Hapus
                      </button>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          )}
        </div>
      )}

      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="Buat Target Dana">
        <form onSubmit={handleCreate} className="space-y-4">
          <div>
            <label htmlFor="g-name" className="block text-sm font-medium mb-1">
              Nama Target
            </label>
            <input
              id="g-name"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Contoh: Dana Darurat 6 Bulan"
              className={fieldClass}
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="g-target" className="block text-sm font-medium mb-1">
                Nominal Target (IDR)
              </label>
              <input
                id="g-target"
                required
                inputMode="numeric"
                value={targetAmount}
                onChange={(e) => setTargetAmount(e.target.value)}
                placeholder="60000000"
                className={`${fieldClass} tabular`}
              />
            </div>
            <div>
              <label htmlFor="g-current" className="block text-sm font-medium mb-1">
                Dana Awal (IDR)
              </label>
              <input
                id="g-current"
                inputMode="numeric"
                value={currentAmount}
                onChange={(e) => setCurrentAmount(e.target.value)}
                placeholder="0"
                className={`${fieldClass} tabular`}
              />
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label htmlFor="g-monthly" className="block text-sm font-medium mb-1">
                Setoran / Bulan
              </label>
              <input
                id="g-monthly"
                inputMode="numeric"
                value={monthlyContribution}
                onChange={(e) => setMonthlyContribution(e.target.value)}
                placeholder="2000000"
                className={`${fieldClass} tabular`}
              />
            </div>
            <div>
              <label htmlFor="g-yield" className="block text-sm font-medium mb-1">
                Imbal Hasil (% / thn)
              </label>
              <input
                id="g-yield"
                type="number"
                step="0.1"
                min="0"
                max="50"
                value={annualYield}
                onChange={(e) => setAnnualYield(e.target.value)}
                className={`${fieldClass} tabular`}
              />
            </div>
            <div>
              <label htmlFor="g-prio" className="block text-sm font-medium mb-1">
                Prioritas (1-10)
              </label>
              <input
                id="g-prio"
                type="number"
                min="1"
                max="10"
                value={priority}
                onChange={(e) => setPriority(e.target.value)}
                className={`${fieldClass} tabular`}
              />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setCreateOpen(false)} className={btnSecondaryClass}>
              Batal
            </button>
            <button type="submit" className={btnPrimaryClass}>
              Simpan Target
            </button>
          </div>
        </form>
      </Modal>

      <Modal
        open={Boolean(depositGoal)}
        onClose={() => setDepositGoal(null)}
        title={`Setor Dana: ${depositGoal?.name ?? ''}`}
      >
        <form onSubmit={handleContribute} className="space-y-4">
          <div>
            <label htmlFor="dep-amt" className="block text-sm font-medium mb-1">
              Nominal Setoran (IDR)
            </label>
            <input
              id="dep-amt"
              required
              inputMode="numeric"
              value={depositAmount}
              onChange={(e) => setDepositAmount(e.target.value)}
              placeholder="1000000"
              className={`${fieldClass} tabular`}
            />
          </div>
          <div>
            <label htmlFor="dep-acct" className="block text-sm font-medium mb-1">
              Potong dari Rekening (opsional)
            </label>
            <select
              id="dep-acct"
              value={depositAccountId}
              onChange={(e) => setDepositAccountId(e.target.value)}
              className={fieldClass}
            >
              <option value="">Catat progres saja tanpa mutasi rekening</option>
              {accounts.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </select>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setDepositGoal(null)} className={btnSecondaryClass}>
              Batal
            </button>
            <button type="submit" className={btnPrimaryClass}>
              Konfirmasi Setoran
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
