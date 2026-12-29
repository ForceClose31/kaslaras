import { useCallback, useEffect, useState } from 'react';
import { api } from '../lib/api';
import { formatCompactIDR, formatDateID, formatIDR, formatMonthID } from '../lib/format';
import { EmptyState, ErrorState, LoadingState, StatusTag } from '../components/Primitives';

interface AnalyticsResponse {
  range: string;
  totalExpense: number;
  categoryBreakdown: Array<{
    category: string;
    bucket: string;
    total: number;
    tx_count: number;
    sharePct: number;
  }>;
  dailySpend: Array<{ date: string; total: number }>;
  dailyAverage: number;
  anomalies: Array<{ date: string; total: number }>;
  monthlyTrend: Array<{
    month: string;
    income: number;
    expense: number;
    savings: number;
    savingsRatePct: number;
  }>;
}

const RANGES = [
  { key: '1m', label: '1 Bulan' },
  { key: '3m', label: '3 Bulan' },
  { key: '6m', label: '6 Bulan' },
  { key: '1y', label: '1 Tahun' }
];

export function AnalyticsPage() {
  const [range, setRange] = useState('6m');
  const [data, setData] = useState<AnalyticsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api<AnalyticsResponse>(`/api/analytics?range=${range}`);
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat analisis.');
    } finally {
      setLoading(false);
    }
  }, [range]);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <div className="space-y-8">
      <header className="ledger-rule-top pt-4 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
            Diagnostik Pengeluaran & Tren
          </p>
          <h1 className="font-display text-3xl font-semibold mt-1">Analisis Kas</h1>
        </div>
        <div className="inline-flex border border-[var(--border-control)] rounded-[4px] bg-[var(--bg-surface)] p-0.5" role="group" aria-label="Rentang waktu analisis">
          {RANGES.map((r) => (
            <button
              key={r.key}
              type="button"
              onClick={() => setRange(r.key)}
              aria-pressed={range === r.key}
              className={`min-h-[40px] px-3 text-xs font-semibold rounded-[3px] transition-colors ${
                range === r.key
                  ? 'bg-[var(--accent)] text-[var(--accent-ink)]'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
              }`}
            >
              {r.label}
            </button>
          ))}
        </div>
      </header>

      {loading ? (
        <LoadingState label="Menghitung komposisi dan tren pengeluaran..." />
      ) : error ? (
        <ErrorState message={error} onRetry={load} />
      ) : !data || (data.categoryBreakdown.length === 0 && data.monthlyTrend.length === 0) ? (
        <EmptyState
          title="Belum cukup data untuk analisis"
          description="Catat beberapa transaksi pemasukan dan pengeluaran di Buku Kas agar grafik komposisi kategori dan tren rasio tabungan dapat dihitung."
        />
      ) : (
        <div className="space-y-6">
          {/* Question 1: Where does the money go? */}
          <section className="bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-[6px] p-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 border-b border-[var(--border-subtle)]">
              <h2 className="font-display text-xl font-semibold">
                Ke mana pengeluaran terbesar mengalir?
              </h2>
              <span className="tabular text-sm font-semibold">
                Total: {formatIDR(data.totalExpense)}
              </span>
            </div>

            <ul className="mt-5 space-y-3.5">
              {data.categoryBreakdown.map((c) => (
                <li key={c.category}>
                  <div className="flex items-center justify-between text-sm mb-1.5">
                    <span className="font-medium">
                      {c.category}{' '}
                      <span className="text-xs text-[var(--text-muted)]">({c.tx_count}x)</span>
                    </span>
                    <span className="tabular font-semibold">
                      {formatIDR(c.total)}{' '}
                      <span className="text-xs font-normal text-[var(--text-muted)]">
                        ({c.sharePct}%)
                      </span>
                    </span>
                  </div>
                  <div className="h-2.5 bg-[var(--bg-well)] rounded-[2px] overflow-hidden">
                    <div
                      className="h-full bg-[var(--accent)]"
                      style={{ width: `${Math.max(2, c.sharePct)}%` }}
                    />
                  </div>
                </li>
              ))}
            </ul>
          </section>

          {/* Question 2 & 3: Daily spikes + Savings Rate trend */}
          <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-6 bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-[6px] p-6">
              <h2 className="font-display text-lg font-semibold">
                Hari mana pengeluaran melonjak di atas rata-rata?
              </h2>
              <p className="text-xs text-[var(--text-muted)] mt-1">
                Rata-rata hari aktif (30 hari):{' '}
                <strong className="tabular text-[var(--text-primary)]">
                  {formatIDR(data.dailyAverage)}
                </strong>
              </p>

              {data.dailySpend.length === 0 ? (
                <p className="text-sm text-[var(--text-muted)] py-6">
                  Belum ada pengeluaran dalam 30 hari terakhir.
                </p>
              ) : (
                <>
                  <div className="mt-4">
                    <svg
                      viewBox="0 0 420 150"
                      className="w-full h-36"
                      role="img"
                      aria-label="Ritme pengeluaran harian 30 hari terakhir"
                    >
                      {(() => {
                        const maxD = Math.max(1, ...data.dailySpend.map((d) => d.total));
                        const barW = Math.max(6, Math.floor(400 / data.dailySpend.length) - 3);
                        const avgY = 130 - Math.round((data.dailyAverage / maxD) * 110);
                        return (
                          <>
                            {data.dailySpend.map((d, idx) => {
                              const h = Math.max(3, Math.round((d.total / maxD) * 110));
                              const x = idx * (barW + 3) + 10;
                              const isSpike = data.dailyAverage > 0 && d.total > data.dailyAverage * 1.8;
                              return (
                                <rect
                                  key={d.date}
                                  x={x}
                                  y={130 - h}
                                  width={barW}
                                  height={h}
                                  rx={1}
                                  fill={isSpike ? 'var(--danger)' : 'var(--accent)'}
                                >
                                  <title>
                                    {formatDateID(d.date)}: {formatIDR(d.total)}
                                  </title>
                                </rect>
                              );
                            })}
                            {data.dailyAverage > 0 && (
                              <line
                                x1="8"
                                y1={avgY}
                                x2="412"
                                y2={avgY}
                                stroke="var(--caution)"
                                strokeWidth="1.5"
                                strokeDasharray="4 3"
                              />
                            )}
                            <line x1="8" y1="130" x2="412" y2="130" stroke="var(--border-control)" strokeWidth="1" />
                          </>
                        );
                      })()}
                    </svg>
                  </div>

                  {data.anomalies.length > 0 && (
                    <div className="mt-4 pt-3 border-t border-[var(--border-subtle)] space-y-2">
                      <p className="text-xs font-semibold text-[var(--text-muted)]">
                        Lonjakan tercatat (&gt; 1.8x rata-rata):
                      </p>
                      <ul className="space-y-1.5 text-xs">
                        {data.anomalies.map((a) => (
                          <li key={a.date} className="flex justify-between">
                            <span className="tabular">{formatDateID(a.date)}</span>
                            <span className="tabular font-semibold text-[var(--danger)]">
                              {formatIDR(a.total)}
                            </span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </>
              )}
            </div>

            <div className="lg:col-span-6 bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-[6px] p-6">
              <h2 className="font-display text-lg font-semibold">
                Bagaimana tren rasio tabungan per bulan?
              </h2>
              <p className="text-xs text-[var(--text-muted)] mt-1">
                Persentase surplus bersih dari pemasukan bulanan (patokan sehat &ge; 20%)
              </p>

              <ul className="mt-5 divide-y divide-[var(--border-subtle)]">
                {data.monthlyTrend.map((m) => (
                  <li key={m.month} className="py-3 flex items-center justify-between gap-3 text-sm">
                    <div>
                      <p className="font-medium tabular">{formatMonthID(m.month)}</p>
                      <p className="text-xs text-[var(--text-muted)] tabular">
                        Masuk {formatCompactIDR(m.income)} · Keluar {formatCompactIDR(m.expense)}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="tabular font-semibold">
                        {m.savings >= 0 ? '+' : ''}
                        {formatCompactIDR(m.savings)}
                      </span>
                      <StatusTag
                        tone={m.savingsRatePct >= 20 ? 'ok' : m.savingsRatePct >= 0 ? 'warn' : 'danger'}
                        label={`${m.savingsRatePct}%`}
                      />
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
