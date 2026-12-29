import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { motion } from 'motion/react';
import { api } from '../lib/api';
import { currentMonthISO, formatDateID, formatIDR, formatMonthID, todayISO } from '../lib/format';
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

interface BudgetItem {
  id: string;
  category: string;
  bucket: 'needs' | 'wants' | 'savings' | 'debt';
  limit_amount: number;
  spent: number;
  remaining: number;
  percentUsed: number;
  pacingPct: number;
  status: 'on_track' | 'near' | 'fast' | 'over';
}

interface BudgetsResponse {
  month: string;
  pacingPct: number;
  monthlyIncomeActual: number;
  monthlyIncomeBaseline: number;
  bucketTotals: { needs: number; wants: number; savings: number; debt: number };
  budgets: BudgetItem[];
}

interface BillItem {
  id: string;
  name: string;
  category: string;
  amount: number;
  account_id: string;
  account_name: string;
  frequency: 'monthly' | 'weekly' | 'yearly';
  next_due_date: string;
}

const CATEGORIES = [
  'Makanan & Minuman',
  'Hunian & Utilitas',
  'Transportasi',
  'Kesehatan',
  'Hiburan & Gaya Hidup',
  'Cicilan & Utang',
  'Tabungan & Investasi',
  'Lainnya'
];

export function BudgetsPage() {
  const [month, setMonth] = useState(currentMonthISO());
  const [data, setData] = useState<BudgetsResponse | null>(null);
  const [bills, setBills] = useState<BillItem[]>([]);
  const [accounts, setAccounts] = useState<Array<{ id: string; name: string }>>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Budget Modal
  const [budgetModal, setBudgetModal] = useState(false);
  const [bCat, setBCat] = useState('Makanan & Minuman');
  const [bBucket, setBBucket] = useState<'needs' | 'wants' | 'savings' | 'debt'>('needs');
  const [bLimit, setBLimit] = useState('');

  // Bill Modal
  const [billModal, setBillModal] = useState(false);
  const [billName, setBillName] = useState('');
  const [billCat, setBillCat] = useState('Hunian & Utilitas');
  const [billAmount, setBillAmount] = useState('');
  const [billAccountId, setBillAccountId] = useState('');
  const [billFreq, setBillFreq] = useState<'monthly' | 'weekly' | 'yearly'>('monthly');
  const [billDue, setBillDue] = useState(todayISO());

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [bRes, rRes, aRes] = await Promise.all([
        api<BudgetsResponse>(`/api/budgets?month=${month}`),
        api<{ bills: BillItem[] }>('/api/recurring'),
        api<{ accounts: Array<{ id: string; name: string }> }>('/api/accounts')
      ]);
      setData(bRes);
      setBills(rRes.bills);
      setAccounts(aRes.accounts);
      if (!billAccountId && aRes.accounts[0]) setBillAccountId(aRes.accounts[0].id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat anggaran.');
    } finally {
      setLoading(false);
    }
  }, [month, billAccountId]);

  useEffect(() => {
    load();
  }, [load]);

  const handleSaveBudget = async (e: FormEvent) => {
    e.preventDefault();
    try {
      await api('/api/budgets', {
        method: 'POST',
        body: JSON.stringify({
          category: bCat,
          bucket: bBucket,
          month,
          limitAmount: Number(bLimit.replace(/\D/g, ''))
        })
      });
      setBudgetModal(false);
      setBLimit('');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan anggaran.');
    }
  };

  const handleSaveBill = async (e: FormEvent) => {
    e.preventDefault();
    try {
      await api('/api/recurring', {
        method: 'POST',
        body: JSON.stringify({
          name: billName,
          category: billCat,
          amount: Number(billAmount.replace(/\D/g, '')),
          accountId: billAccountId,
          frequency: billFreq,
          nextDueDate: billDue
        })
      });
      setBillModal(false);
      setBillName('');
      setBillAmount('');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan tagihan rutin.');
    }
  };

  const handlePayBill = async (id: string) => {
    try {
      await api(`/api/recurring/${id}/pay`, { method: 'POST', body: JSON.stringify({}) });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mencatat pembayaran.');
    }
  };

  const handleDeleteBudget = async (id: string) => {
    await api(`/api/budgets/${id}`, { method: 'DELETE' });
    await load();
  };

  const handleDeleteBill = async (id: string) => {
    await api(`/api/recurring/${id}`, { method: 'DELETE' });
    await load();
  };

  if (loading) return <LoadingState label="Memuat amplop anggaran dan tagihan..." />;
  if (error) return <ErrorState message={error} onRetry={load} />;
  if (!data) return null;

  const incomeRef = Math.max(data.monthlyIncomeActual, data.monthlyIncomeBaseline, 1);
  const needsPct = Math.round((data.bucketTotals.needs / incomeRef) * 100);
  const wantsPct = Math.round((data.bucketTotals.wants / incomeRef) * 100);

  return (
    <div className="space-y-8">
      <header className="ledger-rule-top pt-4 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
            Alokasi & Laju Pengeluaran · {formatMonthID(month)}
          </p>
          <h1 className="font-display text-3xl font-semibold mt-1">Anggaran & Tagihan</h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <label htmlFor="budget-month" className="sr-only">
            Pilih bulan
          </label>
          <input
            id="budget-month"
            type="month"
            value={month}
            onChange={(e) => setMonth(e.target.value)}
            className={`${fieldClass} w-auto tabular`}
          />
          <button type="button" onClick={() => setBudgetModal(true)} className={btnPrimaryClass}>
            Atur Anggaran
          </button>
        </div>
      </header>

      {/* 50/30/20 Diagnostic Strip */}
      <section className="bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-[6px] p-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-[var(--border-subtle)]">
          <h2 className="font-display text-lg font-semibold">Diagnostik Alokasi 50 / 30 / 20</h2>
          <span className="text-xs text-[var(--text-muted)] tabular">
            Laju waktu bulan berjalan: {data.pacingPct}%
          </span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mt-4">
          <div>
            <p className="text-xs text-[var(--text-muted)]">Kebutuhan Pokok (Patokan 50%)</p>
            <p className="tabular text-lg font-semibold mt-0.5">
              {formatIDR(data.bucketTotals.needs)}{' '}
              <span className="text-xs font-normal text-[var(--text-muted)]">({needsPct}%)</span>
            </p>
          </div>
          <div>
            <p className="text-xs text-[var(--text-muted)]">Keinginan (Patokan 30%)</p>
            <p className="tabular text-lg font-semibold mt-0.5">
              {formatIDR(data.bucketTotals.wants)}{' '}
              <span className="text-xs font-normal text-[var(--text-muted)]">({wantsPct}%)</span>
            </p>
          </div>
          <div>
            <p className="text-xs text-[var(--text-muted)]">Cicilan & Tabungan Terkait</p>
            <p className="tabular text-lg font-semibold mt-0.5">
              {formatIDR(data.bucketTotals.debt + data.bucketTotals.savings)}
            </p>
          </div>
        </div>
      </section>

      {/* Budget Envelopes */}
      <section className="space-y-4">
        <h2 className="font-display text-xl font-semibold">Amplop Anggaran Kategori</h2>
        {data.budgets.length === 0 ? (
          <EmptyState
            title="Belum ada batas anggaran untuk bulan ini"
            description="Tetapkan batas pengeluaran per kategori agar sistem dapat memantau laju konsumsi Anda terhadap hari berjalan."
            action={
              <button type="button" onClick={() => setBudgetModal(true)} className={btnPrimaryClass}>
                Buat Anggaran Pertama
              </button>
            }
          />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {data.budgets.map((b) => {
              const barColor =
                b.status === 'over'
                  ? 'var(--danger)'
                  : b.status === 'fast' || b.status === 'near'
                    ? 'var(--caution)'
                    : 'var(--accent)';
              const tagTone =
                b.status === 'over'
                  ? 'danger'
                  : b.status === 'fast' || b.status === 'near'
                    ? 'warn'
                    : 'ok';
              const tagLabel =
                b.status === 'over'
                  ? 'Melebihi Batas'
                  : b.status === 'fast'
                    ? 'Laju Cepat'
                    : b.status === 'near'
                      ? 'Mendekati Batas'
                      : 'Terkendali';

              return (
                <article
                  key={b.id}
                  className="bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-[6px] p-5 space-y-3"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <h3 className="font-semibold text-base">{b.category}</h3>
                      <p className="text-xs text-[var(--text-muted)] tabular mt-0.5">
                        Terpakai {formatIDR(b.spent)} dari {formatIDR(b.limit_amount)}
                      </p>
                    </div>
                    <StatusTag tone={tagTone} label={tagLabel} />
                  </div>

                  <div className="relative h-2.5 bg-[var(--bg-well)] rounded-[2px] overflow-hidden">
                    <motion.div
                      initial={{ width: 0 }}
                      animate={{ width: `${Math.min(100, b.percentUsed)}%` }}
                      transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
                      className="h-full"
                      style={{ backgroundColor: barColor }}
                    />
                    <span
                      title={`Posisi hari berjalan: ${b.pacingPct}%`}
                      style={{ left: `${Math.min(98, b.pacingPct)}%` }}
                      className="absolute top-0 bottom-0 w-[2px] bg-[var(--text-primary)]"
                    />
                  </div>

                  <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
                    <span className="tabular">
                      Sisa:{' '}
                      <strong className={b.remaining < 0 ? 'text-[var(--danger)]' : 'text-[var(--text-primary)]'}>
                        {formatIDR(b.remaining)}
                      </strong>
                    </span>
                    <button
                      type="button"
                      onClick={() => handleDeleteBudget(b.id)}
                      className="min-h-[44px] px-2 text-[var(--danger)] hover:underline"
                    >
                      Hapus
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* Recurring Bills */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-xl font-semibold">Tagihan Rutin & Langganan</h2>
          <button
            type="button"
            disabled={accounts.length === 0}
            onClick={() => setBillModal(true)}
            className={btnSecondaryClass}
          >
            Tambah Tagihan
          </button>
        </div>

        {bills.length === 0 ? (
          <EmptyState
            title="Belum ada tagihan rutin"
            description="Catat tagihan bulanan seperti listrik, internet, atau sewa agar Anda bisa melunasinya dalam satu klik tanpa lupa jatuh tempo."
          />
        ) : (
          <div className="bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-[6px] divide-y divide-[var(--border-subtle)]">
            {bills.map((bill) => (
              <div
                key={bill.id}
                className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div>
                  <p className="font-medium text-sm">{bill.name}</p>
                  <p className="text-xs text-[var(--text-muted)] tabular">
                    {bill.category} · {bill.account_name} · Jatuh tempo {formatDateID(bill.next_due_date)}
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  <span className="tabular font-semibold text-sm">{formatIDR(bill.amount)}</span>
                  <button
                    type="button"
                    onClick={() => handlePayBill(bill.id)}
                    className={btnPrimaryClass}
                  >
                    Catat Bayar
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteBill(bill.id)}
                    className="min-h-[44px] px-2 text-xs text-[var(--danger)] hover:underline"
                  >
                    Hapus
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      <Modal open={budgetModal} onClose={() => setBudgetModal(false)} title="Atur Batas Anggaran">
        <form onSubmit={handleSaveBudget} className="space-y-4">
          <div>
            <label htmlFor="b-cat" className="block text-sm font-medium mb-1">
              Kategori
            </label>
            <select
              id="b-cat"
              value={bCat}
              onChange={(e) => setBCat(e.target.value)}
              className={fieldClass}
            >
              {CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="b-bucket" className="block text-sm font-medium mb-1">
              Kelompok Pos
            </label>
            <select
              id="b-bucket"
              value={bBucket}
              onChange={(e) => setBBucket(e.target.value as typeof bBucket)}
              className={fieldClass}
            >
              <option value="needs">Kebutuhan Pokok</option>
              <option value="wants">Keinginan</option>
              <option value="savings">Tabungan</option>
              <option value="debt">Cicilan & Utang</option>
            </select>
          </div>
          <div>
            <label htmlFor="b-limit" className="block text-sm font-medium mb-1">
              Batas Maksimal Bulan Ini (IDR)
            </label>
            <input
              id="b-limit"
              required
              inputMode="numeric"
              value={bLimit}
              onChange={(e) => setBLimit(e.target.value)}
              placeholder="2500000"
              className={`${fieldClass} tabular`}
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setBudgetModal(false)} className={btnSecondaryClass}>
              Batal
            </button>
            <button type="submit" className={btnPrimaryClass}>
              Simpan Anggaran
            </button>
          </div>
        </form>
      </Modal>

      <Modal open={billModal} onClose={() => setBillModal(false)} title="Tambah Tagihan Rutin">
        <form onSubmit={handleSaveBill} className="space-y-4">
          <div>
            <label htmlFor="bill-name" className="block text-sm font-medium mb-1">
              Nama Tagihan
            </label>
            <input
              id="bill-name"
              required
              value={billName}
              onChange={(e) => setBillName(e.target.value)}
              placeholder="Contoh: Listrik PLN"
              className={fieldClass}
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="bill-amt" className="block text-sm font-medium mb-1">
                Nominal (IDR)
              </label>
              <input
                id="bill-amt"
                required
                inputMode="numeric"
                value={billAmount}
                onChange={(e) => setBillAmount(e.target.value)}
                placeholder="350000"
                className={`${fieldClass} tabular`}
              />
            </div>
            <div>
              <label htmlFor="bill-acct" className="block text-sm font-medium mb-1">
                Rekening Pembayar
              </label>
              <select
                id="bill-acct"
                value={billAccountId}
                onChange={(e) => setBillAccountId(e.target.value)}
                className={fieldClass}
              >
                {accounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="bill-freq" className="block text-sm font-medium mb-1">
                Frekuensi
              </label>
              <select
                id="bill-freq"
                value={billFreq}
                onChange={(e) => setBillFreq(e.target.value as typeof billFreq)}
                className={fieldClass}
              >
                <option value="monthly">Bulanan</option>
                <option value="weekly">Mingguan</option>
                <option value="yearly">Tahunan</option>
              </select>
            </div>
            <div>
              <label htmlFor="bill-due" className="block text-sm font-medium mb-1">
                Jatuh Tempo Berikutnya
              </label>
              <input
                id="bill-due"
                type="date"
                required
                value={billDue}
                onChange={(e) => setBillDue(e.target.value)}
                className={`${fieldClass} tabular`}
              />
            </div>
          </div>
          <div>
            <label htmlFor="bill-cat" className="block text-sm font-medium mb-1">
              Kategori
            </label>
            <select
              id="bill-cat"
              value={billCat}
              onChange={(e) => setBillCat(e.target.value)}
              className={fieldClass}
            >
              {CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setBillModal(false)} className={btnSecondaryClass}>
              Batal
            </button>
            <button type="submit" className={btnPrimaryClass}>
              Simpan Tagihan
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
