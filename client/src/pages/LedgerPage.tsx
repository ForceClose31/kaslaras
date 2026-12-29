import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { api } from '../lib/api';
import { formatDateID, formatIDR, todayISO } from '../lib/format';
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

interface AccountRow {
  id: string;
  name: string;
  type: string;
  balance: number;
}

interface TransactionRow {
  id: string;
  account_id: string;
  transfer_account_id: string | null;
  type: 'income' | 'expense' | 'transfer';
  amount: number;
  category: string;
  bucket: 'needs' | 'wants' | 'savings' | 'debt' | 'income';
  description: string;
  occurred_at: string;
  account_name: string;
  transfer_account_name: string | null;
}

interface QuickParsed {
  type: 'income' | 'expense' | 'transfer';
  amount: number | null;
  description: string;
  category: string;
  bucket: 'needs' | 'wants' | 'savings' | 'debt' | 'income';
  accountHint: string | null;
}

const CATEGORIES = [
  'Makanan & Minuman',
  'Hunian & Utilitas',
  'Transportasi',
  'Kesehatan',
  'Hiburan & Gaya Hidup',
  'Cicilan & Utang',
  'Tabungan & Investasi',
  'Gaji',
  'Bonus & Komisi',
  'Freelance',
  'Lainnya'
];

export function LedgerPage({ quickAddSignal }: { quickAddSignal: number }) {
  const [accounts, setAccounts] = useState<AccountRow[]>([]);
  const [transactions, setTransactions] = useState<TransactionRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Quick parse bar
  const [quickText, setQuickText] = useState('');
  const [parsedPreview, setParsedPreview] = useState<QuickParsed | null>(null);
  const [quickSaving, setQuickSaving] = useState(false);

  // Filters
  const [searchQ, setSearchQ] = useState('');
  const [filterType, setFilterType] = useState('');
  const [filterAccount, setFilterAccount] = useState('');
  const [sortOrder, setSortOrder] = useState('date_desc');

  // Form modal
  const [modalOpen, setModalOpen] = useState(false);
  const [txType, setTxType] = useState<'income' | 'expense' | 'transfer'>('expense');
  const [accountId, setAccountId] = useState('');
  const [transferAccountId, setTransferAccountId] = useState('');
  const [amount, setAmount] = useState('');
  const [category, setCategory] = useState('Makanan & Minuman');
  const [bucket, setBucket] = useState<'needs' | 'wants' | 'savings' | 'debt' | 'income'>('needs');
  const [description, setDescription] = useState('');
  const [occurredAt, setOccurredAt] = useState(todayISO());
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = new URLSearchParams();
      if (searchQ.trim()) params.set('q', searchQ.trim());
      if (filterType) params.set('type', filterType);
      if (filterAccount) params.set('accountId', filterAccount);
      params.set('sort', sortOrder);

      const [acctRes, txRes] = await Promise.all([
        api<{ accounts: AccountRow[] }>('/api/accounts'),
        api<{ transactions: TransactionRow[] }>(`/api/transactions?${params.toString()}`)
      ]);
      setAccounts(acctRes.accounts);
      setTransactions(txRes.transactions);
      if (!accountId && acctRes.accounts[0]) {
        setAccountId(acctRes.accounts[0].id);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat buku kas.');
    } finally {
      setLoading(false);
    }
  }, [searchQ, filterType, filterAccount, sortOrder, accountId]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    if (quickAddSignal > 0) {
      setModalOpen(true);
    }
  }, [quickAddSignal]);

  // Live preview quick parse
  useEffect(() => {
    const trimmed = quickText.trim();
    if (!trimmed) {
      setParsedPreview(null);
      return;
    }
    const timer = window.setTimeout(async () => {
      try {
        const res = await api<{ parsed: QuickParsed }>('/api/transactions/parse', {
          method: 'POST',
          body: JSON.stringify({ text: trimmed })
        });
        setParsedPreview(res.parsed);
      } catch {
        setParsedPreview(null);
      }
    }, 220);
    return () => window.clearTimeout(timer);
  }, [quickText]);

  const handleQuickSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!parsedPreview || !parsedPreview.amount || accounts.length === 0) return;
    setQuickSaving(true);
    try {
      const matchedAcct = parsedPreview.accountHint
        ? accounts.find((a) => a.name.toLowerCase().includes(parsedPreview.accountHint!))
        : undefined;
      const targetAcct = matchedAcct ?? accounts[0]!;
      const secondaryAcct = accounts.find((a) => a.id !== targetAcct.id);

      await api('/api/transactions', {
        method: 'POST',
        body: JSON.stringify({
          accountId: targetAcct.id,
          transferAccountId: parsedPreview.type === 'transfer' ? secondaryAcct?.id ?? null : null,
          type: parsedPreview.type,
          amount: parsedPreview.amount,
          category: parsedPreview.category,
          bucket: parsedPreview.bucket,
          description: parsedPreview.description,
          occurredAt: todayISO()
        })
      });
      setQuickText('');
      setParsedPreview(null);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan mutasi cepat.');
    } finally {
      setQuickSaving(false);
    }
  };

  const handleCreateTx = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    try {
      await api('/api/transactions', {
        method: 'POST',
        body: JSON.stringify({
          accountId,
          transferAccountId: txType === 'transfer' ? transferAccountId : null,
          type: txType,
          amount: Number(amount.replace(/\D/g, '')),
          category,
          bucket: txType === 'income' ? 'income' : bucket,
          description,
          occurredAt
        })
      });
      setModalOpen(false);
      setAmount('');
      setDescription('');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan transaksi.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await api(`/api/transactions/${id}`, { method: 'DELETE' });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menghapus transaksi.');
    }
  };

  return (
    <div className="space-y-6">
      <header className="ledger-rule-top pt-4 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
            Pencatatan & Mutasi
          </p>
          <h1 className="font-display text-3xl font-semibold mt-1">Buku Kas</h1>
        </div>
        <div className="flex flex-wrap gap-2">
          <a
            href="/api/transactions/export.csv"
            download="kaslaras-mutasi.csv"
            className={btnSecondaryClass}
          >
            Ekspor CSV
          </a>
          <button
            type="button"
            disabled={accounts.length === 0}
            onClick={() => setModalOpen(true)}
            className={btnPrimaryClass}
          >
            Catat Transaksi
          </button>
        </div>
      </header>

      {/* Quick Entry Natural Parser */}
      <form
        onSubmit={handleQuickSubmit}
        className="bg-[var(--bg-surface)] border border-[var(--border-control)] rounded-[6px] p-4 space-y-3"
      >
        <label htmlFor="quick-parse-input" className="block text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
          Catat Cepat (ketik nominal & keterangan, misal: kopi 32rb bca atau gaji 12.5jt mandiri)
        </label>
        <div className="flex flex-col sm:flex-row gap-2.5">
          <input
            id="quick-parse-input"
            value={quickText}
            onChange={(e) => setQuickText(e.target.value)}
            placeholder="Contoh: makan siang 45rb gopay"
            className={`${fieldClass} flex-1`}
          />
          <button
            type="submit"
            disabled={!parsedPreview?.amount || accounts.length === 0 || quickSaving}
            className={btnPrimaryClass}
          >
            {quickSaving ? 'Menyimpan...' : 'Simpan Cepat'}
          </button>
        </div>
        {parsedPreview && (
          <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--text-muted)] pt-1">
            <StatusTag
              tone={parsedPreview.type === 'income' ? 'ok' : parsedPreview.type === 'expense' ? 'danger' : 'neutral'}
              label={parsedPreview.type === 'income' ? 'Pemasukan' : parsedPreview.type === 'expense' ? 'Pengeluaran' : 'Transfer'}
            />
            <span className="tabular font-semibold text-[var(--text-primary)]">
              {parsedPreview.amount ? formatIDR(parsedPreview.amount) : 'Nominal belum terbaca'}
            </span>
            <span>· {parsedPreview.category}</span>
            <span>· {parsedPreview.description}</span>
          </div>
        )}
      </form>

      {/* Filter Bar */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <div>
          <label htmlFor="filter-q" className="sr-only">
            Cari mutasi
          </label>
          <input
            id="filter-q"
            value={searchQ}
            onChange={(e) => setSearchQ(e.target.value)}
            placeholder="Cari keterangan atau kategori..."
            className={fieldClass}
          />
        </div>
        <div>
          <label htmlFor="filter-type" className="sr-only">
            Filter tipe
          </label>
          <select
            id="filter-type"
            value={filterType}
            onChange={(e) => setFilterType(e.target.value)}
            className={fieldClass}
          >
            <option value="">Semua Tipe</option>
            <option value="expense">Pengeluaran</option>
            <option value="income">Pemasukan</option>
            <option value="transfer">Transfer</option>
          </select>
        </div>
        <div>
          <label htmlFor="filter-acct" className="sr-only">
            Filter rekening
          </label>
          <select
            id="filter-acct"
            value={filterAccount}
            onChange={(e) => setFilterAccount(e.target.value)}
            className={fieldClass}
          >
            <option value="">Semua Rekening</option>
            {accounts.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="filter-sort" className="sr-only">
            Urutkan
          </label>
          <select
            id="filter-sort"
            value={sortOrder}
            onChange={(e) => setSortOrder(e.target.value)}
            className={fieldClass}
          >
            <option value="date_desc">Terbaru</option>
            <option value="date_asc">Terlama</option>
            <option value="amount_desc">Nominal Terbesar</option>
            <option value="amount_asc">Nominal Terkecil</option>
          </select>
        </div>
      </div>

      {error && <ErrorState message={error} onRetry={load} />}

      {loading ? (
        <LoadingState label="Memuat daftar mutasi..." />
      ) : accounts.length === 0 ? (
        <EmptyState
          title="Belum ada rekening"
          description="Tambahkan rekening terlebih dahulu di halaman Ringkasan sebelum mencatat transaksi."
        />
      ) : transactions.length === 0 ? (
        <EmptyState
          title="Tidak ada mutasi ditemukan"
          description="Belum ada transaksi yang cocok dengan filter ini, atau Anda belum mencatat transaksi pertama."
          action={
            <button type="button" onClick={() => setModalOpen(true)} className={btnPrimaryClass}>
              Catat Transaksi Pertama
            </button>
          }
        />
      ) : (
        <div className="bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-[6px] overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-[var(--border-subtle)] text-xs text-[var(--text-muted)]">
                <th className="py-3 px-4 font-medium">Tanggal</th>
                <th className="py-3 px-4 font-medium">Keterangan & Kategori</th>
                <th className="py-3 px-4 font-medium">Rekening</th>
                <th className="py-3 px-4 text-right font-medium">Nominal</th>
                <th className="py-3 px-4 text-right font-medium">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)]">
              {transactions.map((tx) => (
                <tr key={tx.id}>
                  <td className="py-3 px-4 tabular text-xs text-[var(--text-muted)] whitespace-nowrap">
                    {formatDateID(tx.occurred_at)}
                  </td>
                  <td className="py-3 px-4">
                    <p className="font-medium text-[var(--text-primary)]">{tx.description || tx.category}</p>
                    <p className="text-xs text-[var(--text-muted)]">{tx.category}</p>
                  </td>
                  <td className="py-3 px-4 text-xs text-[var(--text-muted)]">
                    {tx.account_name}
                    {tx.transfer_account_name ? ` -> ${tx.transfer_account_name}` : ''}
                  </td>
                  <td
                    className={`py-3 px-4 text-right tabular font-semibold whitespace-nowrap ${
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
                  <td className="py-3 px-4 text-right">
                    <button
                      type="button"
                      onClick={() => handleDelete(tx.id)}
                      className="min-h-[44px] px-2.5 text-xs font-medium text-[var(--danger)] hover:underline"
                    >
                      Hapus
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Catat Transaksi Baru">
        <form onSubmit={handleCreateTx} className="space-y-4">
          <div className="grid grid-cols-3 gap-2">
            {(['expense', 'income', 'transfer'] as const).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setTxType(t)}
                className={`min-h-[44px] rounded-[4px] border text-xs font-semibold ${
                  txType === t
                    ? 'bg-[var(--accent)] text-[var(--accent-ink)] border-[var(--accent)]'
                    : 'bg-[var(--bg-surface)] text-[var(--text-primary)] border-[var(--border-control)]'
                }`}
              >
                {t === 'expense' ? 'Pengeluaran' : t === 'income' ? 'Pemasukan' : 'Transfer'}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="tx-acct" className="block text-sm font-medium mb-1">
                {txType === 'transfer' ? 'Dari Rekening' : 'Rekening'}
              </label>
              <select
                id="tx-acct"
                value={accountId}
                onChange={(e) => setAccountId(e.target.value)}
                className={fieldClass}
              >
                {accounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </select>
            </div>
            {txType === 'transfer' ? (
              <div>
                <label htmlFor="tx-transfer-acct" className="block text-sm font-medium mb-1">
                  Ke Rekening
                </label>
                <select
                  id="tx-transfer-acct"
                  required
                  value={transferAccountId}
                  onChange={(e) => setTransferAccountId(e.target.value)}
                  className={fieldClass}
                >
                  <option value="">Pilih rekening tujuan</option>
                  {accounts
                    .filter((a) => a.id !== accountId)
                    .map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.name}
                      </option>
                    ))}
                </select>
              </div>
            ) : (
              <div>
                <label htmlFor="tx-date" className="block text-sm font-medium mb-1">
                  Tanggal
                </label>
                <input
                  id="tx-date"
                  type="date"
                  required
                  value={occurredAt}
                  onChange={(e) => setOccurredAt(e.target.value)}
                  className={`${fieldClass} tabular`}
                />
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="tx-amount" className="block text-sm font-medium mb-1">
                Nominal (IDR)
              </label>
              <input
                id="tx-amount"
                required
                inputMode="numeric"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="150000"
                className={`${fieldClass} tabular`}
              />
            </div>
            <div>
              <label htmlFor="tx-category" className="block text-sm font-medium mb-1">
                Kategori
              </label>
              <select
                id="tx-category"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className={fieldClass}
              >
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {txType === 'expense' && (
            <div>
              <label htmlFor="tx-bucket" className="block text-sm font-medium mb-1">
                Kelompok Pos (50/30/20)
              </label>
              <select
                id="tx-bucket"
                value={bucket}
                onChange={(e) => setBucket(e.target.value as typeof bucket)}
                className={fieldClass}
              >
                <option value="needs">Kebutuhan Pokok</option>
                <option value="wants">Keinginan / Gaya Hidup</option>
                <option value="savings">Tabungan & Investasi</option>
                <option value="debt">Cicilan & Utang</option>
              </select>
            </div>
          )}

          <div>
            <label htmlFor="tx-desc" className="block text-sm font-medium mb-1">
              Keterangan
            </label>
            <input
              id="tx-desc"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Catatan singkat transaksi"
              className={fieldClass}
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setModalOpen(false)} className={btnSecondaryClass}>
              Batal
            </button>
            <button type="submit" disabled={saving} className={btnPrimaryClass}>
              {saving ? 'Menyimpan...' : 'Simpan Mutasi'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
