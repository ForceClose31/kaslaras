import { useCallback, useEffect, useState, type FormEvent } from 'react';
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

interface DebtRow {
  id: string;
  direction: 'payable' | 'receivable';
  name: string;
  counterparty: string;
  principal_amount: number;
  remaining_amount: number;
  annual_interest_pct: number;
  min_monthly_payment: number;
  due_day: number;
  notes: string;
  status: 'active' | 'paid';
}

interface SimulationData {
  extraMonthly: number;
  activeCount: number;
  simulation: {
    avalanche: {
      months: number;
      debtFreeMonth: string;
      totalInterestPaid: number;
      timeline: Array<{ month: number; remaining: number }>;
    };
    snowball: {
      months: number;
      debtFreeMonth: string;
      totalInterestPaid: number;
      timeline: Array<{ month: number; remaining: number }>;
    };
    interestSavedByAvalanche: number;
    monthsSavedByAvalanche: number;
    recommendedStrategy: 'avalanche' | 'snowball';
  };
}

export function DebtsPage() {
  const [debts, setDebts] = useState<DebtRow[]>([]);
  const [accounts, setAccounts] = useState<Array<{ id: string; name: string }>>([]);
  const [sim, setSim] = useState<SimulationData | null>(null);
  const [extraMonthly, setExtraMonthly] = useState(500000);
  const [tab, setTab] = useState<'payable' | 'receivable'>('payable');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Create debt modal
  const [createOpen, setCreateOpen] = useState(false);
  const [direction, setDirection] = useState<'payable' | 'receivable'>('payable');
  const [name, setName] = useState('');
  const [counterparty, setCounterparty] = useState('');
  const [principal, setPrincipal] = useState('');
  const [interestPct, setInterestPct] = useState('0');
  const [minPay, setMinPay] = useState('');
  const [dueDay, setDueDay] = useState('15');

  // Pay modal
  const [payDebt, setPayDebt] = useState<DebtRow | null>(null);
  const [payAmount, setPayAmount] = useState('');
  const [payAccountId, setPayAccountId] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [dRes, aRes, sRes] = await Promise.all([
        api<{ debts: DebtRow[] }>('/api/debts'),
        api<{ accounts: Array<{ id: string; name: string }> }>('/api/accounts'),
        api<SimulationData>(`/api/debts/simulate?extra=${extraMonthly}`)
      ]);
      setDebts(dRes.debts);
      setAccounts(aRes.accounts);
      setSim(sRes);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat data utang & piutang.');
    } finally {
      setLoading(false);
    }
  }, [extraMonthly]);

  useEffect(() => {
    load();
  }, [load]);

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    try {
      await api('/api/debts', {
        method: 'POST',
        body: JSON.stringify({
          direction,
          name,
          counterparty,
          principalAmount: Number(principal.replace(/\D/g, '')),
          annualInterestPct: Number(interestPct) || 0,
          minMonthlyPayment: Number(minPay.replace(/\D/g, '')) || 0,
          dueDay: Number(dueDay) || 1
        })
      });
      setCreateOpen(false);
      setName('');
      setCounterparty('');
      setPrincipal('');
      setMinPay('');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan catatan.');
    }
  };

  const handlePay = async (e: FormEvent) => {
    e.preventDefault();
    if (!payDebt) return;
    try {
      await api(`/api/debts/${payDebt.id}/pay`, {
        method: 'POST',
        body: JSON.stringify({
          amount: Number(payAmount.replace(/\D/g, '')),
          accountId: payAccountId || null
        })
      });
      setPayDebt(null);
      setPayAmount('');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mencatat pembayaran.');
    }
  };

  const handleDelete = async (id: string) => {
    await api(`/api/debts/${id}`, { method: 'DELETE' });
    await load();
  };

  const filtered = debts.filter((d) => d.direction === tab);

  return (
    <div className="space-y-8">
      <header className="ledger-rule-top pt-4 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
            Kewajiban, Tagihan & Simulasi Pelunasan
          </p>
          <h1 className="font-display text-3xl font-semibold mt-1">Utang & Piutang</h1>
        </div>
        <button
          type="button"
          onClick={() => {
            setDirection(tab);
            setCreateOpen(true);
          }}
          className={btnPrimaryClass}
        >
          Tambah Catatan
        </button>
      </header>

      {/* Tabs */}
      <div className="flex border-b border-[var(--border-subtle)]" role="tablist" aria-label="Kategori utang dan piutang">
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'payable'}
          onClick={() => setTab('payable')}
          className={`min-h-[44px] px-5 text-sm font-semibold border-b-2 ${
            tab === 'payable'
              ? 'border-[var(--accent)] text-[var(--text-primary)]'
              : 'border-transparent text-[var(--text-muted)]'
          }`}
        >
          Utang (Kewajiban)
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'receivable'}
          onClick={() => setTab('receivable')}
          className={`min-h-[44px] px-5 text-sm font-semibold border-b-2 ${
            tab === 'receivable'
              ? 'border-[var(--accent)] text-[var(--text-primary)]'
              : 'border-transparent text-[var(--text-muted)]'
          }`}
        >
          Piutang (Tagihan Orang Lain)
        </button>
      </div>

      {loading ? (
        <LoadingState label="Menghitung jadwal amortisasi utang..." />
      ) : error ? (
        <ErrorState message={error} onRetry={load} />
      ) : (
        <div className="space-y-8">
          {/* Interactive Debt Payoff Simulator (only when payables exist) */}
          {tab === 'payable' && sim && sim.activeCount > 0 && (
            <section className="bg-[var(--bg-surface)] border border-[var(--border-control)] rounded-[6px] p-6 space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <h2 className="font-display text-xl font-semibold">
                    Simulasi Pelunasan: Avalanche vs Snowball
                  </h2>
                  <p className="text-xs text-[var(--text-muted)] mt-1">
                    Geser tambahan cicilan bulanan untuk melihat selisih bunga dan bulan bebas utang.
                  </p>
                </div>
                <StatusTag
                  tone="ok"
                  label={
                    sim.simulation.recommendedStrategy === 'avalanche'
                      ? 'Rekomendasi: Avalanche'
                      : 'Rekomendasi: Snowball'
                  }
                />
              </div>

              <div>
                <div className="flex justify-between text-sm mb-2">
                  <label htmlFor="extra-debt-slider" className="font-medium">
                    Ekstra Dana Cicilan per Bulan
                  </label>
                  <span className="tabular font-semibold text-[var(--accent)]">
                    +{formatIDR(extraMonthly)}/bln
                  </span>
                </div>
                <input
                  id="extra-debt-slider"
                  type="range"
                  min={0}
                  max={10000000}
                  step={100000}
                  value={extraMonthly}
                  onChange={(e) => setExtraMonthly(Number(e.target.value))}
                  className="w-full accent-[var(--accent)]"
                />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="p-4 rounded-[4px] bg-[var(--bg-well)] border border-[var(--border-subtle)]">
                  <p className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                    Metode Avalanche (Bunga Tertinggi Dulu)
                  </p>
                  <p className="tabular text-2xl font-semibold mt-1">
                    {sim.simulation.avalanche.months} bulan
                  </p>
                  <p className="text-xs text-[var(--text-muted)] tabular mt-1">
                    Lunas {formatMonthID(sim.simulation.avalanche.debtFreeMonth)} · Total bunga{' '}
                    {formatIDR(sim.simulation.avalanche.totalInterestPaid)}
                  </p>
                </div>
                <div className="p-4 rounded-[4px] bg-[var(--bg-well)] border border-[var(--border-subtle)]">
                  <p className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                    Metode Snowball (Saldo Terkecil Dulu)
                  </p>
                  <p className="tabular text-2xl font-semibold mt-1">
                    {sim.simulation.snowball.months} bulan
                  </p>
                  <p className="text-xs text-[var(--text-muted)] tabular mt-1">
                    Lunas {formatMonthID(sim.simulation.snowball.debtFreeMonth)} · Total bunga{' '}
                    {formatIDR(sim.simulation.snowball.totalInterestPaid)}
                  </p>
                </div>
              </div>

              {sim.simulation.interestSavedByAvalanche > 0 && (
                <p className="text-sm text-[var(--accent)] font-medium">
                  Avalanche menghemat bunga sebesar{' '}
                  <span className="tabular font-semibold">
                    {formatIDR(sim.simulation.interestSavedByAvalanche)}
                  </span>
                  {sim.simulation.monthsSavedByAvalanche > 0
                    ? ` dan mempercepat pelunasan ${sim.simulation.monthsSavedByAvalanche} bulan.`
                    : '.'}
                </p>
              )}
            </section>
          )}

          {filtered.length === 0 ? (
            <EmptyState
              title={tab === 'payable' ? 'Tidak ada utang tercatat' : 'Tidak ada piutang tercatat'}
              description={
                tab === 'payable'
                  ? 'Tambahkan cicilan atau pinjaman aktif untuk memantau bunga dan jadwal pelunasan.'
                  : 'Catat dana yang Anda pinjamkan ke pihak lain agar tanggal penagihannya tidak terlewat.'
              }
            />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {filtered.map((d) => {
                const paidPct = Math.min(
                  100,
                  Math.round(((d.principal_amount - d.remaining_amount) / d.principal_amount) * 100)
                );
                return (
                  <article
                    key={d.id}
                    className="bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-[6px] p-5 space-y-3"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <h3 className="font-display text-lg font-semibold">{d.name}</h3>
                        <p className="text-xs text-[var(--text-muted)]">
                          {d.counterparty || 'Pihak terkait'} · Bunga {d.annual_interest_pct}%/thn · Tgl{' '}
                          {d.due_day}
                        </p>
                      </div>
                      <StatusTag
                        tone={d.status === 'paid' ? 'ok' : d.direction === 'payable' ? 'danger' : 'warn'}
                        label={d.status === 'paid' ? 'Lunas' : 'Aktif'}
                      />
                    </div>

                    <div className="flex justify-between items-baseline">
                      <span className="text-xs text-[var(--text-muted)]">Sisa Pokok</span>
                      <span className="tabular text-lg font-semibold">
                        {formatIDR(d.remaining_amount)}
                      </span>
                    </div>

                    <div className="h-2 bg-[var(--bg-well)] rounded-[2px] overflow-hidden">
                      <div className="h-full bg-[var(--accent)]" style={{ width: `${paidPct}%` }} />
                    </div>

                    <div className="flex items-center justify-between pt-2 text-xs">
                      <span className="tabular text-[var(--text-muted)]">
                        Min. cicilan: {formatIDR(d.min_monthly_payment)}/bln
                      </span>
                      <div className="flex items-center gap-2">
                        {d.status === 'active' && (
                          <button
                            type="button"
                            onClick={() => {
                              setPayDebt(d);
                              setPayAmount(String(d.min_monthly_payment || d.remaining_amount));
                            }}
                            className="min-h-[44px] px-2.5 font-semibold text-[var(--accent)] hover:underline"
                          >
                            {d.direction === 'payable' ? 'Bayar Cicilan' : 'Terima Pelunasan'}
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => handleDelete(d.id)}
                          className="min-h-[44px] px-2 text-[var(--danger)] hover:underline"
                        >
                          Hapus
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      )}

      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="Tambah Catatan Utang / Piutang">
        <form onSubmit={handleCreate} className="space-y-4">
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setDirection('payable')}
              className={`min-h-[44px] rounded-[4px] border text-xs font-semibold ${
                direction === 'payable'
                  ? 'bg-[var(--accent)] text-[var(--accent-ink)] border-[var(--accent)]'
                  : 'border-[var(--border-control)]'
              }`}
            >
              Utang (Kewajiban)
            </button>
            <button
              type="button"
              onClick={() => setDirection('receivable')}
              className={`min-h-[44px] rounded-[4px] border text-xs font-semibold ${
                direction === 'receivable'
                  ? 'bg-[var(--accent)] text-[var(--accent-ink)] border-[var(--accent)]'
                  : 'border-[var(--border-control)]'
              }`}
            >
              Piutang (Tagihan)
            </button>
          </div>
          <div>
            <label htmlFor="d-name" className="block text-sm font-medium mb-1">
              Nama Catatan
            </label>
            <input
              id="d-name"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Contoh: Cicilan Laptop"
              className={fieldClass}
            />
          </div>
          <div>
            <label htmlFor="d-cp" className="block text-sm font-medium mb-1">
              Pihak Terkait / Bank
            </label>
            <input
              id="d-cp"
              value={counterparty}
              onChange={(e) => setCounterparty(e.target.value)}
              placeholder="Contoh: Bank Mandiri"
              className={fieldClass}
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="d-prin" className="block text-sm font-medium mb-1">
                Sisa Pokok Saat Ini (IDR)
              </label>
              <input
                id="d-prin"
                required
                inputMode="numeric"
                value={principal}
                onChange={(e) => setPrincipal(e.target.value)}
                placeholder="7500000"
                className={`${fieldClass} tabular`}
              />
            </div>
            <div>
              <label htmlFor="d-rate" className="block text-sm font-medium mb-1">
                Bunga Tahunan (% APR)
              </label>
              <input
                id="d-rate"
                type="number"
                step="0.1"
                min="0"
                value={interestPct}
                onChange={(e) => setInterestPct(e.target.value)}
                className={`${fieldClass} tabular`}
              />
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="d-min" className="block text-sm font-medium mb-1">
                Cicilan Minimum / Bulan (IDR)
              </label>
              <input
                id="d-min"
                inputMode="numeric"
                value={minPay}
                onChange={(e) => setMinPay(e.target.value)}
                placeholder="850000"
                className={`${fieldClass} tabular`}
              />
            </div>
            <div>
              <label htmlFor="d-day" className="block text-sm font-medium mb-1">
                Tanggal Jatuh Tempo (1-31)
              </label>
              <input
                id="d-day"
                type="number"
                min="1"
                max="31"
                value={dueDay}
                onChange={(e) => setDueDay(e.target.value)}
                className={`${fieldClass} tabular`}
              />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setCreateOpen(false)} className={btnSecondaryClass}>
              Batal
            </button>
            <button type="submit" className={btnPrimaryClass}>
              Simpan
            </button>
          </div>
        </form>
      </Modal>

      <Modal
        open={Boolean(payDebt)}
        onClose={() => setPayDebt(null)}
        title={`Catat Pembayaran: ${payDebt?.name ?? ''}`}
      >
        <form onSubmit={handlePay} className="space-y-4">
          <div>
            <label htmlFor="pay-amt" className="block text-sm font-medium mb-1">
              Nominal Pembayaran (IDR)
            </label>
            <input
              id="pay-amt"
              required
              inputMode="numeric"
              value={payAmount}
              onChange={(e) => setPayAmount(e.target.value)}
              className={`${fieldClass} tabular`}
            />
          </div>
          <div>
            <label htmlFor="pay-acct" className="block text-sm font-medium mb-1">
              Rekening Terkait (opsional)
            </label>
            <select
              id="pay-acct"
              value={payAccountId}
              onChange={(e) => setPayAccountId(e.target.value)}
              className={fieldClass}
            >
              <option value="">Tanpa mutasi saldo rekening</option>
              {accounts.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </select>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setPayDebt(null)} className={btnSecondaryClass}>
              Batal
            </button>
            <button type="submit" className={btnPrimaryClass}>
              Konfirmasi Pembayaran
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
