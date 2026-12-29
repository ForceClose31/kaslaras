import { Hono } from 'hono';
import crypto from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import { createAuthMiddleware, type AuthUser } from '../middleware/auth.js';

function isoDateOffset(daysOffset: number): string {
  const d = new Date(Date.now() + daysOffset * 24 * 60 * 60 * 1000);
  return d.toISOString().slice(0, 10);
}

export function createSandboxRoutes(db: DatabaseSync) {
  const app = new Hono<{ Variables: { user: AuthUser } }>();
  app.use('*', createAuthMiddleware(db));

  app.post('/sandbox/seed', (c) => {
    const user = c.get('user');
    const now = new Date().toISOString();
    const currentMonth = now.slice(0, 7);

    db.exec('BEGIN IMMEDIATE;');
    try {
      // Clear existing user financial data before loading clean simulation dataset.
      db.prepare('DELETE FROM transactions WHERE user_id = ?').run(user.id);
      db.prepare('DELETE FROM recurring_bills WHERE user_id = ?').run(user.id);
      db.prepare('DELETE FROM budgets WHERE user_id = ?').run(user.id);
      db.prepare('DELETE FROM goal_contributions WHERE user_id = ?').run(user.id);
      db.prepare('DELETE FROM goals WHERE user_id = ?').run(user.id);
      db.prepare('DELETE FROM debt_payments WHERE user_id = ?').run(user.id);
      db.prepare('DELETE FROM debts WHERE user_id = ?').run(user.id);
      db.prepare('DELETE FROM notes WHERE user_id = ?').run(user.id);
      db.prepare('DELETE FROM accounts WHERE user_id = ?').run(user.id);

      const bcaId = crypto.randomUUID();
      const jagoId = crypto.randomUUID();
      const gopayId = crypto.randomUUID();
      const bibitId = crypto.randomUUID();

      const insertAcct = db.prepare(
        `INSERT INTO accounts (id, user_id, name, type, balance, institution, is_archived, created_at)
         VALUES (?, ?, ?, ?, ?, ?, 0, ?)`
      );
      insertAcct.run(bcaId, user.id, 'BCA Utama', 'bank', 18_450_000, 'Bank BCA', now);
      insertAcct.run(jagoId, user.id, 'Jago Darurat', 'bank', 36_000_000, 'Bank Jago', now);
      insertAcct.run(gopayId, user.id, 'GoPay Harian', 'ewallet', 1_250_000, 'GoPay', now);
      insertAcct.run(bibitId, user.id, 'Reksa Dana Pasar Uang', 'investment', 24_500_000, 'Bibit', now);

      db.prepare('UPDATE users SET monthly_income = ? WHERE id = ?').run(16_500_000, user.id);

      const insertTx = db.prepare(
        `INSERT INTO transactions (id, user_id, account_id, transfer_account_id, type, amount, category, bucket, description, occurred_at, created_at)
         VALUES (?, ?, ?, NULL, ?, ?, ?, ?, ?, ?, ?)`
      );

      // Current month transactions
      insertTx.run(crypto.randomUUID(), user.id, bcaId, 'income', 16_500_000, 'Gaji', 'income', 'Gaji bulanan [CONTOH]', `${currentMonth}-01`, now);
      insertTx.run(crypto.randomUUID(), user.id, bcaId, 'expense', 3_200_000, 'Hunian & Utilitas', 'needs', 'Sewa apartemen & IPL', `${currentMonth}-03`, now);
      insertTx.run(crypto.randomUUID(), user.id, bcaId, 'expense', 650_000, 'Hunian & Utilitas', 'needs', 'Listrik & Internet Fiber', `${currentMonth}-05`, now);
      insertTx.run(crypto.randomUUID(), user.id, gopayId, 'expense', 1_450_000, 'Makanan & Minuman', 'needs', 'Belanja bahan makan & kopi', `${currentMonth}-07`, now);
      insertTx.run(crypto.randomUUID(), user.id, gopayId, 'expense', 520_000, 'Transportasi', 'needs', 'BBM dan tol bulanan', `${currentMonth}-09`, now);
      insertTx.run(crypto.randomUUID(), user.id, bcaId, 'expense', 890_000, 'Hiburan & Gaya Hidup', 'wants', 'Buku teknis & makan malam', `${currentMonth}-11`, now);

      // Previous months for 6-month cashflow chart
      for (let m = 1; m <= 4; m += 1) {
        const d = new Date();
        d.setUTCMonth(d.getUTCMonth() - m);
        const ym = d.toISOString().slice(0, 7);
        insertTx.run(crypto.randomUUID(), user.id, bcaId, 'income', 16_000_000 + m * 250_000, 'Gaji', 'income', 'Gaji bulanan [CONTOH]', `${ym}-01`, now);
        insertTx.run(crypto.randomUUID(), user.id, bcaId, 'expense', 8_200_000 + m * 350_000, 'Makanan & Minuman', 'needs', 'Pengeluaran rutin bulanan', `${ym}-14`, now);
      }

      const insertBudget = db.prepare(
        `INSERT INTO budgets (id, user_id, category, bucket, month, limit_amount, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)`
      );
      insertBudget.run(crypto.randomUUID(), user.id, 'Makanan & Minuman', 'needs', currentMonth, 2_500_000, now);
      insertBudget.run(crypto.randomUUID(), user.id, 'Hunian & Utilitas', 'needs', currentMonth, 4_200_000, now);
      insertBudget.run(crypto.randomUUID(), user.id, 'Transportasi', 'needs', currentMonth, 1_000_000, now);
      insertBudget.run(crypto.randomUUID(), user.id, 'Hiburan & Gaya Hidup', 'wants', currentMonth, 1_500_000, now);

      db.prepare(
        `INSERT INTO recurring_bills (id, user_id, name, category, amount, account_id, frequency, next_due_date, is_active, created_at)
         VALUES (?, ?, ?, ?, ?, ?, 'monthly', ?, 1, ?)`
      ).run(crypto.randomUUID(), user.id, 'Internet Fiber Rumah', 'Hunian & Utilitas', 385_000, bcaId, isoDateOffset(4), now);

      const insertGoal = db.prepare(
        `INSERT INTO goals (id, user_id, name, target_amount, current_amount, monthly_contribution, annual_yield_pct, deadline, priority, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      );
      insertGoal.run(crypto.randomUUID(), user.id, 'Dana Darurat 6 Bulan', 60_000_000, 36_000_000, 2_500_000, 4.5, '2027-08', 1, now);
      insertGoal.run(crypto.randomUUID(), user.id, 'DP Rumah Pertama', 180_000_000, 48_000_000, 3_500_000, 6.2, '2029-12', 2, now);

      const insertDebt = db.prepare(
        `INSERT INTO debts (id, user_id, direction, name, counterparty, principal_amount, remaining_amount, annual_interest_pct, min_monthly_payment, due_day, notes, status, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'active', ?)`
      );
      insertDebt.run(crypto.randomUUID(), user.id, 'payable', 'Cicilan Laptop Kerja', 'Bank Mandiri', 18_000_000, 7_500_000, 14.5, 950_000, 15, 'Tenor tersisa 8 bulan', now);
      insertDebt.run(crypto.randomUUID(), user.id, 'payable', 'Kredit Motor Harian', 'Adira', 24_000_000, 11_200_000, 9.8, 1_150_000, 25, 'Bunga tetap tahunan', now);
      insertDebt.run(crypto.randomUUID(), user.id, 'receivable', 'Talangan Proyek Klien', 'PT Sinar Karya', 4_500_000, 4_500_000, 0, 0, 28, 'Jatuh tempo akhir bulan', now);

      db.prepare(
        `INSERT INTO notes (id, user_id, title, content, tag, linked_amount, is_pinned, updated_at, created_at)
         VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?)`
      ).run(
        crypto.randomUUID(),
        user.id,
        'Rencana Alokasi Bonus Kuartal [CONTOH]',
        '50% langsung masuk ke Dana Darurat Bank Jago, 30% percepat pelunasan cicilan laptop (bunga tertinggi 14.5%), 20% untuk biaya perawatan tahunan kendaraan.',
        'strategi',
        12_000_000,
        now,
        now
      );

      db.exec('COMMIT;');
    } catch (err) {
      db.exec('ROLLBACK;');
      throw err;
    }

    return c.json({ ok: true });
  });

  app.post('/sandbox/reset', (c) => {
    const user = c.get('user');
    db.exec('BEGIN IMMEDIATE;');
    try {
      db.prepare('DELETE FROM transactions WHERE user_id = ?').run(user.id);
      db.prepare('DELETE FROM recurring_bills WHERE user_id = ?').run(user.id);
      db.prepare('DELETE FROM budgets WHERE user_id = ?').run(user.id);
      db.prepare('DELETE FROM goal_contributions WHERE user_id = ?').run(user.id);
      db.prepare('DELETE FROM goals WHERE user_id = ?').run(user.id);
      db.prepare('DELETE FROM debt_payments WHERE user_id = ?').run(user.id);
      db.prepare('DELETE FROM debts WHERE user_id = ?').run(user.id);
      db.prepare('DELETE FROM notes WHERE user_id = ?').run(user.id);
      db.prepare('DELETE FROM accounts WHERE user_id = ?').run(user.id);
      db.prepare('DELETE FROM ai_messages WHERE user_id = ?').run(user.id);
      db.exec('COMMIT;');
    } catch (err) {
      db.exec('ROLLBACK;');
      throw err;
    }
    return c.json({ ok: true });
  });

  app.get('/backup/export', (c) => {
    const user = c.get('user');
    const payload = {
      exportedAt: new Date().toISOString(),
      version: 1,
      accounts: db.prepare('SELECT * FROM accounts WHERE user_id = ?').all(user.id),
      transactions: db.prepare('SELECT * FROM transactions WHERE user_id = ?').all(user.id),
      budgets: db.prepare('SELECT * FROM budgets WHERE user_id = ?').all(user.id),
      recurring_bills: db.prepare('SELECT * FROM recurring_bills WHERE user_id = ?').all(user.id),
      goals: db.prepare('SELECT * FROM goals WHERE user_id = ?').all(user.id),
      debts: db.prepare('SELECT * FROM debts WHERE user_id = ?').all(user.id),
      notes: db.prepare('SELECT * FROM notes WHERE user_id = ?').all(user.id)
    };
    c.header('Content-Disposition', 'attachment; filename="kaslaras-backup.json"');
    return c.json(payload);
  });

  return app;
}
