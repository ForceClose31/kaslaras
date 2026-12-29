import { Hono } from 'hono';
import crypto from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import { z } from 'zod';
import { createAuthMiddleware, type AuthUser } from '../middleware/auth.js';

const budgetSchema = z.object({
  category: z.string().trim().min(1).max(60),
  bucket: z.enum(['needs', 'wants', 'savings', 'debt']),
  month: z.string().regex(/^\d{4}-\d{2}$/, 'Format bulan harus YYYY-MM'),
  limitAmount: z.number().int().positive().max(1_000_000_000_000)
});

const recurringSchema = z.object({
  name: z.string().trim().min(1).max(80),
  category: z.string().trim().min(1).max(60),
  amount: z.number().int().positive().max(1_000_000_000_000),
  accountId: z.string().min(1),
  frequency: z.enum(['monthly', 'weekly', 'yearly']),
  nextDueDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/)
});

function advanceDueDate(dateStr: string, frequency: 'monthly' | 'weekly' | 'yearly'): string {
  const [yStr, mStr, dStr] = dateStr.split('-');
  const d = new Date(Date.UTC(Number(yStr), Number(mStr) - 1, Number(dStr)));
  if (frequency === 'weekly') {
    d.setUTCDate(d.getUTCDate() + 7);
  } else if (frequency === 'monthly') {
    d.setUTCMonth(d.getUTCMonth() + 1);
  } else {
    d.setUTCFullYear(d.getUTCFullYear() + 1);
  }
  return d.toISOString().slice(0, 10);
}

export function createBudgetRoutes(db: DatabaseSync) {
  const app = new Hono<{ Variables: { user: AuthUser } }>();
  app.use('*', createAuthMiddleware(db));

  app.get('/budgets', (c) => {
    const user = c.get('user');
    const month = c.req.query('month') || new Date().toISOString().slice(0, 7);

    const budgets = db
      .prepare(
        `SELECT id, category, bucket, month, limit_amount, created_at
         FROM budgets
         WHERE user_id = ? AND month = ?
         ORDER BY limit_amount DESC`
      )
      .all(user.id, month) as Array<{
      id: string;
      category: string;
      bucket: 'needs' | 'wants' | 'savings' | 'debt';
      month: string;
      limit_amount: number;
    }>;

    const spentRows = db
      .prepare(
        `SELECT category, bucket, COALESCE(SUM(amount), 0) AS total
         FROM transactions
         WHERE user_id = ? AND type = 'expense' AND substr(occurred_at, 1, 7) = ?
         GROUP BY category, bucket`
      )
      .all(user.id, month) as Array<{ category: string; bucket: string; total: number }>;

    const spentByCategory = new Map<string, number>();
    const bucketTotals = { needs: 0, wants: 0, savings: 0, debt: 0 };

    for (const r of spentRows) {
      spentByCategory.set(r.category, (spentByCategory.get(r.category) ?? 0) + r.total);
      if (r.bucket in bucketTotals) {
        bucketTotals[r.bucket as keyof typeof bucketTotals] += r.total;
      }
    }

    const incomeRow = db
      .prepare(
        `SELECT COALESCE(SUM(amount), 0) AS total
         FROM transactions
         WHERE user_id = ? AND type = 'income' AND substr(occurred_at, 1, 7) = ?`
      )
      .get(user.id, month) as { total: number };

    const now = new Date();
    const [yr, mo] = month.split('-').map(Number);
    const daysInMonth = new Date(Date.UTC(yr ?? now.getFullYear(), mo ?? now.getMonth() + 1, 0)).getUTCDate();
    const currentMonth = now.toISOString().slice(0, 7);
    const elapsedDays = month === currentMonth ? now.getDate() : month < currentMonth ? daysInMonth : 1;
    const pacingPct = Math.round((elapsedDays / daysInMonth) * 100);

    const enriched = budgets.map((b) => {
      const spent = spentByCategory.get(b.category) ?? 0;
      const pct = Math.round((spent / b.limit_amount) * 100);
      const status =
        pct >= 100 ? 'over' : pct > pacingPct + 12 ? 'fast' : pct >= 80 ? 'near' : 'on_track';
      return {
        ...b,
        spent,
        remaining: b.limit_amount - spent,
        percentUsed: pct,
        pacingPct,
        status
      };
    });

    return c.json({
      month,
      pacingPct,
      monthlyIncomeActual: incomeRow.total,
      monthlyIncomeBaseline: user.monthlyIncome,
      bucketTotals,
      budgets: enriched
    });
  });

  app.post('/budgets', async (c) => {
    const user = c.get('user');
    const body = await c.req.json().catch(() => null);
    const parsed = budgetSchema.safeParse(body);
    if (!parsed.success) {
      return c.json({ error: parsed.error.issues[0]?.message ?? 'Data anggaran tidak valid.' }, 400);
    }

    const d = parsed.data;
    const existing = db
      .prepare('SELECT id FROM budgets WHERE user_id = ? AND category = ? AND month = ?')
      .get(user.id, d.category, d.month) as { id: string } | undefined;

    if (existing) {
      db.prepare('UPDATE budgets SET bucket = ?, limit_amount = ? WHERE id = ?').run(
        d.bucket,
        d.limitAmount,
        existing.id
      );
      return c.json({ id: existing.id, updated: true });
    }

    const id = crypto.randomUUID();
    db.prepare(
      `INSERT INTO budgets (id, user_id, category, bucket, month, limit_amount, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    ).run(id, user.id, d.category, d.bucket, d.month, d.limitAmount, new Date().toISOString());

    return c.json({ id, created: true }, 201);
  });

  app.delete('/budgets/:id', (c) => {
    const user = c.get('user');
    const result = db.prepare('DELETE FROM budgets WHERE id = ? AND user_id = ?').run(c.req.param('id'), user.id);
    if (result.changes === 0) return c.json({ error: 'Anggaran tidak ditemukan.' }, 404);
    return c.json({ ok: true });
  });

  app.get('/recurring', (c) => {
    const user = c.get('user');
    const rows = db
      .prepare(
        `SELECT r.*, a.name AS account_name
         FROM recurring_bills r
         JOIN accounts a ON a.id = r.account_id
         WHERE r.user_id = ?
         ORDER BY r.is_active DESC, r.next_due_date ASC`
      )
      .all(user.id);
    return c.json({ bills: rows });
  });

  app.post('/recurring', async (c) => {
    const user = c.get('user');
    const body = await c.req.json().catch(() => null);
    const parsed = recurringSchema.safeParse(body);
    if (!parsed.success) {
      return c.json({ error: parsed.error.issues[0]?.message ?? 'Data tagihan tidak valid.' }, 400);
    }

    const d = parsed.data;
    const acct = db.prepare('SELECT id FROM accounts WHERE id = ? AND user_id = ?').get(d.accountId, user.id);
    if (!acct) return c.json({ error: 'Rekening tidak ditemukan.' }, 404);

    const id = crypto.randomUUID();
    db.prepare(
      `INSERT INTO recurring_bills (id, user_id, name, category, amount, account_id, frequency, next_due_date, is_active, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, ?)`
    ).run(id, user.id, d.name, d.category, d.amount, d.accountId, d.frequency, d.nextDueDate, new Date().toISOString());

    return c.json({ id }, 201);
  });

  app.post('/recurring/:id/pay', (c) => {
    const user = c.get('user');
    const id = c.req.param('id');
    const bill = db
      .prepare('SELECT * FROM recurring_bills WHERE id = ? AND user_id = ?')
      .get(id, user.id) as
      | {
          id: string;
          name: string;
          category: string;
          amount: number;
          account_id: string;
          frequency: 'monthly' | 'weekly' | 'yearly';
          next_due_date: string;
        }
      | undefined;

    if (!bill) return c.json({ error: 'Tagihan rutin tidak ditemukan.' }, 404);

    const today = new Date().toISOString().slice(0, 10);
    const now = new Date().toISOString();
    const nextDue = advanceDueDate(bill.next_due_date, bill.frequency);

    db.exec('BEGIN IMMEDIATE;');
    try {
      db.prepare(
        `INSERT INTO transactions (id, user_id, account_id, transfer_account_id, type, amount, category, bucket, description, occurred_at, created_at)
         VALUES (?, ?, ?, NULL, 'expense', ?, ?, 'needs', ?, ?, ?)`
      ).run(crypto.randomUUID(), user.id, bill.account_id, bill.amount, bill.category, `Bayar tagihan: ${bill.name}`, today, now);

      db.prepare('UPDATE accounts SET balance = balance - ? WHERE id = ?').run(bill.amount, bill.account_id);
      db.prepare('UPDATE recurring_bills SET next_due_date = ? WHERE id = ?').run(nextDue, bill.id);
      db.exec('COMMIT;');
    } catch (err) {
      db.exec('ROLLBACK;');
      throw err;
    }

    return c.json({ ok: true, nextDueDate: nextDue });
  });

  app.delete('/recurring/:id', (c) => {
    const user = c.get('user');
    const result = db.prepare('DELETE FROM recurring_bills WHERE id = ? AND user_id = ?').run(c.req.param('id'), user.id);
    if (result.changes === 0) return c.json({ error: 'Tagihan tidak ditemukan.' }, 404);
    return c.json({ ok: true });
  });

  return app;
}
