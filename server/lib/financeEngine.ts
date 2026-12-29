import type { DatabaseSync } from 'node:sqlite';

export interface DebtItemInput {
  id: string;
  name: string;
  remaining_amount: number;
  annual_interest_pct: number;
  min_monthly_payment: number;
}

export interface DebtStrategyResult {
  months: number;
  debtFreeMonth: string;
  totalInterestPaid: number;
  totalPaid: number;
  payoffOrder: Array<{ id: string; name: string; payoffMonth: number }>;
  timeline: Array<{ month: number; remaining: number }>;
}

export interface DebtSimulationComparison {
  avalanche: DebtStrategyResult;
  snowball: DebtStrategyResult;
  interestSavedByAvalanche: number;
  monthsSavedByAvalanche: number;
  recommendedStrategy: 'avalanche' | 'snowball';
}

function addMonths(baseMonth: string, offset: number): string {
  const [y, m] = baseMonth.split('-').map(Number);
  const d = new Date(Date.UTC(y ?? 2026, (m ?? 1) - 1 + offset, 1));
  return d.toISOString().slice(0, 7);
}

function runPayoffStrategy(
  debts: DebtItemInput[],
  extraMonthly: number,
  mode: 'avalanche' | 'snowball'
): DebtStrategyResult {
  const active = debts
    .filter((d) => d.remaining_amount > 0)
    .map((d) => ({
      id: d.id,
      name: d.name,
      balance: d.remaining_amount,
      rateMonthly: d.annual_interest_pct / 100 / 12,
      minPay: Math.max(d.min_monthly_payment, 10000)
    }));

  const currentMonth = new Date().toISOString().slice(0, 7);
  if (active.length === 0) {
    return {
      months: 0,
      debtFreeMonth: currentMonth,
      totalInterestPaid: 0,
      totalPaid: 0,
      payoffOrder: [],
      timeline: [{ month: 0, remaining: 0 }]
    };
  }

  active.sort((a, b) => {
    if (mode === 'avalanche') {
      if (b.rateMonthly !== a.rateMonthly) return b.rateMonthly - a.rateMonthly;
      return a.balance - b.balance;
    }
    if (a.balance !== b.balance) return a.balance - b.balance;
    return b.rateMonthly - a.rateMonthly;
  });

  let month = 0;
  let totalInterestPaid = 0;
  let totalPaid = 0;
  const payoffOrder: Array<{ id: string; name: string; payoffMonth: number }> = [];
  const totalInitial = active.reduce((s, d) => s + d.balance, 0);
  const timeline: Array<{ month: number; remaining: number }> = [{ month: 0, remaining: totalInitial }];

  const MAX_MONTHS = 360;
  while (active.some((d) => d.balance > 0) && month < MAX_MONTHS) {
    month += 1;

    // Accrue monthly interest first.
    for (const d of active) {
      if (d.balance <= 0) continue;
      const interest = Math.round(d.balance * d.rateMonthly);
      d.balance += interest;
      totalInterestPaid += interest;
    }

    let extraPool = Math.max(0, extraMonthly);

    // Pay minimum on all active debts; freed minimums roll into the extra pool.
    for (const d of active) {
      if (d.balance <= 0) {
        extraPool += d.minPay;
        continue;
      }
      const pay = Math.min(d.balance, d.minPay);
      d.balance -= pay;
      totalPaid += pay;
      if (d.balance === 0) {
        payoffOrder.push({ id: d.id, name: d.name, payoffMonth: month });
        extraPool += d.minPay - pay;
      }
    }

    // Direct remaining extra pool toward priority target(s).
    for (const d of active) {
      if (d.balance <= 0 || extraPool <= 0) continue;
      const pay = Math.min(d.balance, extraPool);
      d.balance -= pay;
      totalPaid += pay;
      extraPool -= pay;
      if (d.balance === 0) {
        payoffOrder.push({ id: d.id, name: d.name, payoffMonth: month });
      }
    }

    const remaining = active.reduce((s, d) => s + d.balance, 0);
    if (month <= 60 || month % 3 === 0 || remaining === 0) {
      timeline.push({ month, remaining });
    }
  }

  return {
    months: month,
    debtFreeMonth: addMonths(currentMonth, month),
    totalInterestPaid,
    totalPaid,
    payoffOrder,
    timeline
  };
}

export function simulateDebtPayoff(
  debts: DebtItemInput[],
  extraMonthly: number
): DebtSimulationComparison {
  const avalanche = runPayoffStrategy(debts, extraMonthly, 'avalanche');
  const snowball = runPayoffStrategy(debts, extraMonthly, 'snowball');
  const interestSaved = Math.max(0, snowball.totalInterestPaid - avalanche.totalInterestPaid);
  const monthsSaved = Math.max(0, snowball.months - avalanche.months);

  return {
    avalanche,
    snowball,
    interestSavedByAvalanche: interestSaved,
    monthsSavedByAvalanche: monthsSaved,
    recommendedStrategy: interestSaved > 0 || monthsSaved > 0 ? 'avalanche' : 'snowball'
  };
}

export function projectGoalMonths(goal: {
  target_amount: number;
  current_amount: number;
  monthly_contribution: number;
  annual_yield_pct: number;
}): { months: number | null; projectedMonth: string | null } {
  const remaining = goal.target_amount - goal.current_amount;
  if (remaining <= 0) {
    return { months: 0, projectedMonth: new Date().toISOString().slice(0, 7) };
  }
  if (goal.monthly_contribution <= 0 && goal.annual_yield_pct <= 0) {
    return { months: null, projectedMonth: null };
  }

  let balance = goal.current_amount;
  const r = goal.annual_yield_pct / 100 / 12;
  let months = 0;

  while (balance < goal.target_amount && months < 600) {
    months += 1;
    balance = Math.round(balance * (1 + r)) + goal.monthly_contribution;
  }

  if (balance < goal.target_amount) {
    return { months: null, projectedMonth: null };
  }

  return {
    months,
    projectedMonth: addMonths(new Date().toISOString().slice(0, 7), months)
  };
}

export function computeOverview(db: DatabaseSync, userId: string, monthInput?: string) {
  const now = new Date();
  const month = monthInput || now.toISOString().slice(0, 7);

  const accounts = db
    .prepare(
      `SELECT id, name, type, balance, institution, is_archived
       FROM accounts WHERE user_id = ? AND is_archived = 0
       ORDER BY created_at ASC`
    )
    .all(userId) as Array<{
    id: string;
    name: string;
    type: 'bank' | 'ewallet' | 'cash' | 'investment';
    balance: number;
    institution: string;
  }>;

  const totalAssets = accounts.reduce((s, a) => s + a.balance, 0);
  const liquidCash = accounts
    .filter((a) => a.type === 'bank' || a.type === 'ewallet' || a.type === 'cash')
    .reduce((s, a) => s + a.balance, 0);

  const debtRows = db
    .prepare(
      `SELECT id, direction, name, counterparty, remaining_amount, annual_interest_pct, min_monthly_payment, due_day
       FROM debts WHERE user_id = ? AND status = 'active'`
    )
    .all(userId) as Array<{
    id: string;
    direction: 'payable' | 'receivable';
    name: string;
    counterparty: string;
    remaining_amount: number;
    annual_interest_pct: number;
    min_monthly_payment: number;
    due_day: number;
  }>;

  const totalLiabilities = debtRows
    .filter((d) => d.direction === 'payable')
    .reduce((s, d) => s + d.remaining_amount, 0);
  const totalReceivables = debtRows
    .filter((d) => d.direction === 'receivable')
    .reduce((s, d) => s + d.remaining_amount, 0);
  const monthlyDebtService = debtRows
    .filter((d) => d.direction === 'payable')
    .reduce((s, d) => s + d.min_monthly_payment, 0);

  const netWorth = totalAssets - totalLiabilities;

  const monthTotals = db
    .prepare(
      `SELECT
         COALESCE(SUM(CASE WHEN type = 'income' THEN amount ELSE 0 END), 0) AS income,
         COALESCE(SUM(CASE WHEN type = 'expense' THEN amount ELSE 0 END), 0) AS expense,
         COALESCE(SUM(CASE WHEN type = 'expense' AND bucket = 'needs' THEN amount ELSE 0 END), 0) AS needs_expense
       FROM transactions
       WHERE user_id = ? AND substr(occurred_at, 1, 7) = ?`
    )
    .get(userId, month) as { income: number; expense: number; needs_expense: number };

  const userRow = db
    .prepare('SELECT monthly_income FROM users WHERE id = ?')
    .get(userId) as { monthly_income: number } | undefined;

  const incomeBase = Math.max(monthTotals.income, userRow?.monthly_income ?? 0);
  const savingsRatePct =
    incomeBase > 0 ? Math.round(((incomeBase - monthTotals.expense) / incomeBase) * 100) : 0;

  // Average monthly expense over up to 3 months for emergency runway.
  const avgExpRow = db
    .prepare(
      `SELECT COALESCE(AVG(m_total), 0) AS avg_exp FROM (
         SELECT substr(occurred_at, 1, 7) AS ym, SUM(amount) AS m_total
         FROM transactions
         WHERE user_id = ? AND type = 'expense'
         GROUP BY ym
         ORDER BY ym DESC
         LIMIT 3
       )`
    )
    .get(userId) as { avg_exp: number };

  const monthlyBurn = Math.max(avgExpRow.avg_exp, monthTotals.expense);
  const emergencyRunwayMonths = monthlyBurn > 0 ? Number((liquidCash / monthlyBurn).toFixed(1)) : 0;

  const dtiPct = incomeBase > 0 ? Math.round((monthlyDebtService / incomeBase) * 100) : 0;

  const budgets = db
    .prepare('SELECT category, limit_amount FROM budgets WHERE user_id = ? AND month = ?')
    .all(userId, month) as Array<{ category: string; limit_amount: number }>;

  const totalBudgetLimit = budgets.reduce((s, b) => s + b.limit_amount, 0);

  // Safe-to-spend today: remaining budget (or 80% of income base minus spent) divided by remaining days.
  const [yr, mo] = month.split('-').map(Number);
  const daysInMonth = new Date(Date.UTC(yr ?? now.getFullYear(), mo ?? now.getMonth() + 1, 0)).getUTCDate();
  const remainingDays = Math.max(1, daysInMonth - now.getDate() + 1);
  const spendingCap = totalBudgetLimit > 0 ? totalBudgetLimit : Math.round(incomeBase * 0.8);
  const remainingCap = Math.max(0, spendingCap - monthTotals.expense);
  const safeToSpendToday = Math.floor(remainingCap / remainingDays);

  // 5-pillar Financial Health Score (0-100)
  const hasData = accounts.length > 0 || monthTotals.income > 0 || monthTotals.expense > 0;
  let healthScore = 0;
  let pillars: Array<{ key: string; label: string; score: number; max: number; detail: string }> = [];

  if (hasData) {
    const savingsScore = Math.max(0, Math.min(25, Math.round((Math.max(0, savingsRatePct) / 20) * 25)));
    const runwayScore = Math.max(0, Math.min(25, Math.round((emergencyRunwayMonths / 6) * 25)));
    const dtiScore = incomeBase === 0 ? 15 : dtiPct <= 15 ? 20 : dtiPct <= 30 ? 12 : dtiPct <= 40 ? 6 : 0;
    const needsPct = incomeBase > 0 ? Math.round((monthTotals.needs_expense / incomeBase) * 100) : 50;
    const needsScore = needsPct <= 50 ? 15 : needsPct <= 65 ? 9 : 4;
    const budgetDiscipline =
      budgets.length === 0
        ? 8
        : monthTotals.expense <= totalBudgetLimit
          ? 15
          : Math.max(0, 15 - Math.round(((monthTotals.expense - totalBudgetLimit) / totalBudgetLimit) * 15));

    healthScore = savingsScore + runwayScore + dtiScore + needsScore + budgetDiscipline;
    pillars = [
      { key: 'savings', label: 'Rasio Tabungan', score: savingsScore, max: 25, detail: `${savingsRatePct}%` },
      { key: 'runway', label: 'Dana Darurat', score: runwayScore, max: 25, detail: `${emergencyRunwayMonths} bln` },
      { key: 'dti', label: 'Beban Cicilan', score: dtiScore, max: 20, detail: `${dtiPct}% DTI` },
      { key: 'needs', label: 'Porsi Kebutuhan', score: needsScore, max: 15, detail: `${needsPct}%` },
      { key: 'discipline', label: 'Disiplin Anggaran', score: budgetDiscipline, max: 15, detail: budgets.length ? 'Aktif' : 'Belum diatur' }
    ];
  }

  // 6-month cashflow series
  const months6: string[] = [];
  for (let i = 5; i >= 0; i -= 1) {
    const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 1));
    months6.push(d.toISOString().slice(0, 7));
  }

  const cashflowRows = db
    .prepare(
      `SELECT substr(occurred_at, 1, 7) AS ym,
              COALESCE(SUM(CASE WHEN type = 'income' THEN amount ELSE 0 END), 0) AS income,
              COALESCE(SUM(CASE WHEN type = 'expense' THEN amount ELSE 0 END), 0) AS expense
       FROM transactions
       WHERE user_id = ? AND substr(occurred_at, 1, 7) >= ?
       GROUP BY ym`
    )
    .all(userId, months6[0] ?? month) as Array<{ ym: string; income: number; expense: number }>;

  const cfMap = new Map(cashflowRows.map((r) => [r.ym, r]));
  const cashflow6m = months6.map((ym) => {
    const r = cfMap.get(ym);
    const inc = r?.income ?? 0;
    const exp = r?.expense ?? 0;
    return { month: ym, income: inc, expense: exp, net: inc - exp };
  });

  const upcomingBills = db
    .prepare(
      `SELECT r.id, r.name, r.category, r.amount, r.next_due_date, a.name AS account_name
       FROM recurring_bills r
       JOIN accounts a ON a.id = r.account_id
       WHERE r.user_id = ? AND r.is_active = 1
       ORDER BY r.next_due_date ASC
       LIMIT 5`
    )
    .all(userId);

  const recentTransactions = db
    .prepare(
      `SELECT t.*, a.name AS account_name, ta.name AS transfer_account_name
       FROM transactions t
       JOIN accounts a ON a.id = t.account_id
       LEFT JOIN accounts ta ON ta.id = t.transfer_account_id
       WHERE t.user_id = ?
       ORDER BY t.occurred_at DESC, t.created_at DESC
       LIMIT 8`
    )
    .all(userId);

  return {
    hasData,
    month,
    netWorth,
    totalAssets,
    totalLiabilities,
    totalReceivables,
    liquidCash,
    monthlyIncome: monthTotals.income,
    monthlyExpense: monthTotals.expense,
    savingsRatePct,
    emergencyRunwayMonths,
    dtiPct,
    safeToSpendToday,
    healthScore,
    pillars,
    accounts,
    cashflow6m,
    upcomingBills,
    recentTransactions
  };
}

export function computeAnalytics(db: DatabaseSync, userId: string, range: string) {
  const now = new Date();
  const monthsCount = range === '1m' ? 1 : range === '3m' ? 3 : range === '1y' ? 12 : 6;
  const startD = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - (monthsCount - 1), 1));
  const startDate = startD.toISOString().slice(0, 10);

  const categories = db
    .prepare(
      `SELECT category, bucket, COALESCE(SUM(amount), 0) AS total, COUNT(*) AS tx_count
       FROM transactions
       WHERE user_id = ? AND type = 'expense' AND occurred_at >= ?
       GROUP BY category, bucket
       ORDER BY total DESC`
    )
    .all(userId, startDate) as Array<{
    category: string;
    bucket: string;
    total: number;
    tx_count: number;
  }>;

  const totalExpense = categories.reduce((s, c) => s + c.total, 0);
  const categoryBreakdown = categories.map((c) => ({
    ...c,
    sharePct: totalExpense > 0 ? Number(((c.total / totalExpense) * 100).toFixed(1)) : 0
  }));

  // Daily spend rhythm for last 30 days
  const thirtyDaysAgo = new Date(now.getTime() - 29 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
  const dailyRows = db
    .prepare(
      `SELECT occurred_at AS date, COALESCE(SUM(amount), 0) AS total
       FROM transactions
       WHERE user_id = ? AND type = 'expense' AND occurred_at >= ?
       GROUP BY occurred_at
       ORDER BY occurred_at ASC`
    )
    .all(userId, thirtyDaysAgo) as Array<{ date: string; total: number }>;

  const nonZeroDays = dailyRows.filter((d) => d.total > 0);
  const dailyAverage =
    nonZeroDays.length > 0
      ? Math.round(nonZeroDays.reduce((s, d) => s + d.total, 0) / nonZeroDays.length)
      : 0;
  const anomalies = dailyRows
    .filter((d) => dailyAverage > 0 && d.total > dailyAverage * 1.8)
    .sort((a, b) => b.total - a.total)
    .slice(0, 5);

  // Monthly savings rate trend
  const monthlyRows = db
    .prepare(
      `SELECT substr(occurred_at, 1, 7) AS month,
              COALESCE(SUM(CASE WHEN type = 'income' THEN amount ELSE 0 END), 0) AS income,
              COALESCE(SUM(CASE WHEN type = 'expense' THEN amount ELSE 0 END), 0) AS expense
       FROM transactions
       WHERE user_id = ? AND occurred_at >= ?
       GROUP BY month
       ORDER BY month ASC`
    )
    .all(userId, startDate) as Array<{ month: string; income: number; expense: number }>;

  const monthlyTrend = monthlyRows.map((m) => ({
    ...m,
    savings: m.income - m.expense,
    savingsRatePct: m.income > 0 ? Math.round(((m.income - m.expense) / m.income) * 100) : 0
  }));

  return {
    range,
    totalExpense,
    categoryBreakdown,
    dailySpend: dailyRows,
    dailyAverage,
    anomalies,
    monthlyTrend
  };
}

export function buildLocalCfoMemo(db: DatabaseSync, userId: string): {
  headline: string;
  observations: string[];
  actions: string[];
} {
  const ov = computeOverview(db, userId);
  if (!ov.hasData) {
    return {
      headline: 'Belum ada data kas untuk diaudit.',
      observations: [
        'Tambahkan minimal satu rekening dan catat transaksi pertama Anda agar mesin analisis dapat menghitung rasio tabungan, dana darurat, dan laju pengeluaran.'
      ],
      actions: ['Buka menu Buku Kas untuk mencatat transaksi pertama atau muat data simulasi dari Pengaturan.']
    };
  }

  const observations: string[] = [];
  const actions: string[] = [];

  if (ov.savingsRatePct >= 20) {
    observations.push(`Rasio tabungan bulan ini sehat di ${ov.savingsRatePct}% (surplus Rp ${(ov.monthlyIncome - ov.monthlyExpense).toLocaleString('id-ID')}).`);
  } else if (ov.monthlyIncome > 0) {
    observations.push(`Rasio tabungan bulan ini ${ov.savingsRatePct}%, masih di bawah patokan ideal 20%.`);
    actions.push('Tinjau pos Keinginan di halaman Anggaran dan pangkas kategori non-esensial sebesar 10% bulan depan.');
  }

  if (ov.emergencyRunwayMonths < 3) {
    observations.push(`Dana darurat likuid saat ini cukup untuk ${ov.emergencyRunwayMonths} bulan pengeluaran (target minimum 3 sampai 6 bulan).`);
    actions.push('Prioritaskan alokasi surplus bulanan ke target Dana Darurat sebelum menambah instrumen berisiko.');
  } else {
    observations.push(`Ketahanan dana darurat likuid berada di ${ov.emergencyRunwayMonths} bulan pengeluaran.`);
  }

  if (ov.totalLiabilities > 0) {
    observations.push(`Total kewajiban utang aktif sebesar Rp ${ov.totalLiabilities.toLocaleString('id-ID')} dengan beban cicilan ${ov.dtiPct}% dari pemasukan.`);
    if (ov.dtiPct > 30) {
      actions.push('Rasio cicilan melampaui 30%. Gunakan simulator Avalanche di halaman Utang & Piutang untuk memangkas bunga tertinggi.');
    }
  }

  if (actions.length === 0) {
    actions.push('Pertahankan disiplin pencatatan harian dan arahkan kelebihan likuiditas ke target investasi jangka panjang.');
  }

  const headline =
    ov.healthScore >= 75
      ? `Kondisi kas solid dengan skor kesehatan ${ov.healthScore}/100.`
      : ov.healthScore >= 50
        ? `Kondisi kas cukup stabil (skor ${ov.healthScore}/100), ada ruang perbaikan di rasio cadangan.`
        : `Perlu penataan ulang arus kas segera (skor ${ov.healthScore}/100).`;

  return { headline, observations, actions };
}

export function answerLocalFinanceQuery(db: DatabaseSync, userId: string, question: string): string {
  const q = question.toLowerCase();
  const ov = computeOverview(db, userId);

  if (!ov.hasData) {
    return 'Data keuangan Anda masih kosong. Catat rekening dan beberapa transaksi terlebih dahulu agar saya dapat membaca angka aktual Anda.';
  }

  if (q.includes('utang') || q.includes('hutang') || q.includes('cicilan') || q.includes('avalanche') || q.includes('snowball')) {
    const debts = db
      .prepare(
        `SELECT id, name, remaining_amount, annual_interest_pct, min_monthly_payment
         FROM debts WHERE user_id = ? AND direction = 'payable' AND status = 'active'`
      )
      .all(userId) as unknown as DebtItemInput[];

    if (debts.length === 0) {
      return 'Anda tidak memiliki utang aktif yang tercatat saat ini. Rasio cicilan terhadap pemasukan adalah 0%.';
    }
    const sim = simulateDebtPayoff(debts, 500_000);
    return [
      `Anda memiliki ${debts.length} utang aktif dengan total sisa Rp ${ov.totalLiabilities.toLocaleString('id-ID')}.`,
      `Jika menambah ekstra cicilan Rp 500.000/bulan:`,
      `1. Metode Avalanche (bunga tertinggi dulu): lunas dalam ${sim.avalanche.months} bulan (${sim.avalanche.debtFreeMonth}), total bunga Rp ${sim.avalanche.totalInterestPaid.toLocaleString('id-ID')}.`,
      `2. Metode Snowball (saldo terkecil dulu): lunas dalam ${sim.snowball.months} bulan (${sim.snowball.debtFreeMonth}), total bunga Rp ${sim.snowball.totalInterestPaid.toLocaleString('id-ID')}.`,
      sim.interestSavedByAvalanche > 0
        ? `Rekomendasi: Avalanche menghemat bunga sebesar Rp ${sim.interestSavedByAvalanche.toLocaleString('id-ID')}.`
        : 'Kedua metode menghasilkan total bunga yang seimbang; Snowball cocok untuk menjaga momentum psikologis.'
    ].join('\n');
  }

  if (q.includes('boros') || q.includes('terbesar') || q.includes('pengeluaran') || q.includes('hemat')) {
    const analytics = computeAnalytics(db, userId, '1m');
    if (analytics.categoryBreakdown.length === 0) {
      return 'Belum ada catatan pengeluaran pada bulan ini.';
    }
    const top3 = analytics.categoryBreakdown
      .slice(0, 3)
      .map((c, i) => `${i + 1}. ${c.category}: Rp ${c.total.toLocaleString('id-ID')} (${c.sharePct}%)`)
      .join('\n');
    return `Total pengeluaran 1 bulan terakhir adalah Rp ${analytics.totalExpense.toLocaleString('id-ID')}.\nPos terbesar:\n${top3}\n\nBatas aman belanja harian Anda hingga akhir bulan adalah Rp ${ov.safeToSpendToday.toLocaleString('id-ID')}/hari.`;
  }

  if (q.includes('darurat') || q.includes('aman') || q.includes('skor') || q.includes('kesehatan')) {
    const pillarLines = ov.pillars
      .map((p) => `- ${p.label}: ${p.score}/${p.max} (${p.detail})`)
      .join('\n');
    return `Skor kesehatan keuangan Anda saat ini ${ov.healthScore}/100 dengan ketahanan dana darurat ${ov.emergencyRunwayMonths} bulan (kas likuid Rp ${ov.liquidCash.toLocaleString('id-ID')}).\n\nRincian 5 pilar:\n${pillarLines}`;
  }

  const memo = buildLocalCfoMemo(db, userId);
  return `${memo.headline}\n\nRingkasan:\n- Kekayaan Bersih: Rp ${ov.netWorth.toLocaleString('id-ID')}\n- Pemasukan Bulan Ini: Rp ${ov.monthlyIncome.toLocaleString('id-ID')}\n- Pengeluaran Bulan Ini: Rp ${ov.monthlyExpense.toLocaleString('id-ID')}\n- Batas Aman Harian: Rp ${ov.safeToSpendToday.toLocaleString('id-ID')}\n\nSaran:\n${memo.actions.map((a) => `- ${a}`).join('\n')}`;
}
