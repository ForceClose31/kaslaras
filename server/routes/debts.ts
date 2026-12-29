import { Hono } from 'hono';
import crypto from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import { z } from 'zod';
import { createAuthMiddleware, type AuthUser } from '../middleware/auth.js';
import { simulateDebtPayoff, type DebtItemInput } from '../lib/financeEngine.js';

const debtSchema = z.object({
  direction: z.enum(['payable', 'receivable']),
  name: z.string().trim().min(1, 'Nama utang/piutang wajib diisi').max(80),
  counterparty: z.string().trim().max(80).optional().default(''),
  principalAmount: z.number().int().positive(),
  remainingAmount: z.number().int().min(0).optional(),
  annualInterestPct: z.number().min(0).max(200).optional().default(0),
  minMonthlyPayment: z.number().int().min(0).optional().default(0),
  dueDay: z.number().int().min(1).max(31).optional().default(1),
  notes: z.string().trim().max(240).optional().default('')
});

const payDebtSchema = z.object({
  amount: z.number().int().positive(),
  accountId: z.string().min(1).nullable().optional()
});

export function createDebtRoutes(db: DatabaseSync) {
  const app = new Hono<{ Variables: { user: AuthUser } }>();
  app.use('*', createAuthMiddleware(db));

  app.get('/', (c) => {
    const user = c.get('user');
    const rows = db
      .prepare(
        `SELECT * FROM debts WHERE user_id = ? ORDER BY status ASC, annual_interest_pct DESC, created_at DESC`
      )
      .all(user.id);
    return c.json({ debts: rows });
  });

  app.get('/simulate', (c) => {
    const user = c.get('user');
    const extra = Math.max(0, Math.min(100_000_000, Number(c.req.query('extra') ?? 0) || 0));
    const activePayables = db
      .prepare(
        `SELECT id, name, remaining_amount, annual_interest_pct, min_monthly_payment
         FROM debts
         WHERE user_id = ? AND direction = 'payable' AND status = 'active' AND remaining_amount > 0`
      )
      .all(user.id) as unknown as DebtItemInput[];

    return c.json({
      extraMonthly: extra,
      activeCount: activePayables.length,
      simulation: simulateDebtPayoff(activePayables, extra)
    });
  });

  app.post('/', async (c) => {
    const user = c.get('user');
    const body = await c.req.json().catch(() => null);
    const parsed = debtSchema.safeParse(body);
    if (!parsed.success) {
      return c.json({ error: parsed.error.issues[0]?.message ?? 'Data utang tidak valid.' }, 400);
    }

    const d = parsed.data;
    const remaining = d.remainingAmount ?? d.principalAmount;
    const status = remaining === 0 ? 'paid' : 'active';
    const id = crypto.randomUUID();

    db.prepare(
      `INSERT INTO debts (id, user_id, direction, name, counterparty, principal_amount, remaining_amount, annual_interest_pct, min_monthly_payment, due_day, notes, status, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      id,
      user.id,
      d.direction,
      d.name,
      d.counterparty,
      d.principalAmount,
      remaining,
      d.annualInterestPct,
      d.minMonthlyPayment,
      d.dueDay,
      d.notes,
      status,
      new Date().toISOString()
    );

    return c.json({ id }, 201);
  });

  app.post('/:id/pay', async (c) => {
    const user = c.get('user');
    const id = c.req.param('id');
    const debt = db.prepare('SELECT * FROM debts WHERE id = ? AND user_id = ?').get(id, user.id) as
      | {
          id: string;
          direction: 'payable' | 'receivable';
          name: string;
          remaining_amount: number;
          annual_interest_pct: number;
        }
      | undefined;

    if (!debt) return c.json({ error: 'Catatan utang/piutang tidak ditemukan.' }, 404);

    const body = await c.req.json().catch(() => null);
    const parsed = payDebtSchema.safeParse(body);
    if (!parsed.success) {
      return c.json({ error: 'Nominal pembayaran tidak valid.' }, 400);
    }

    const d = parsed.data;
    if (d.accountId) {
      const acct = db.prepare('SELECT id FROM accounts WHERE id = ? AND user_id = ?').get(d.accountId, user.id);
      if (!acct) return c.json({ error: 'Rekening tidak ditemukan.' }, 404);
    }

    const monthlyInterest = Math.round(debt.remaining_amount * (debt.annual_interest_pct / 100 / 12));
    const interestPart = Math.min(d.amount, monthlyInterest);
    const principalPart = Math.max(0, d.amount - interestPart);
    const nextRemaining = Math.max(0, debt.remaining_amount - d.amount);
    const nextStatus = nextRemaining === 0 ? 'paid' : 'active';
    const today = new Date().toISOString().slice(0, 10);
    const now = new Date().toISOString();

    db.exec('BEGIN IMMEDIATE;');
    try {
      db.prepare('UPDATE debts SET remaining_amount = ?, status = ? WHERE id = ?').run(
        nextRemaining,
        nextStatus,
        debt.id
      );

      db.prepare(
        `INSERT INTO debt_payments (id, debt_id, user_id, amount, principal_part, interest_part, account_id, occurred_at, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        crypto.randomUUID(),
        debt.id,
        user.id,
        d.amount,
        principalPart,
        interestPart,
        d.accountId ?? null,
        today,
        now
      );

      if (d.accountId) {
        if (debt.direction === 'payable') {
          db.prepare('UPDATE accounts SET balance = balance - ? WHERE id = ?').run(d.amount, d.accountId);
          db.prepare(
            `INSERT INTO transactions (id, user_id, account_id, transfer_account_id, type, amount, category, bucket, description, occurred_at, created_at)
             VALUES (?, ?, ?, NULL, 'expense', ?, 'Cicilan & Utang', 'debt', ?, ?, ?)`
          ).run(crypto.randomUUID(), user.id, d.accountId, d.amount, `Cicilan: ${debt.name}`, today, now);
        } else {
          db.prepare('UPDATE accounts SET balance = balance + ? WHERE id = ?').run(d.amount, d.accountId);
          db.prepare(
            `INSERT INTO transactions (id, user_id, account_id, transfer_account_id, type, amount, category, bucket, description, occurred_at, created_at)
             VALUES (?, ?, ?, NULL, 'income', ?, 'Pelunasan Piutang', 'income', ?, ?, ?)`
          ).run(crypto.randomUUID(), user.id, d.accountId, d.amount, `Terima piutang: ${debt.name}`, today, now);
        }
      }

      db.exec('COMMIT;');
    } catch (err) {
      db.exec('ROLLBACK;');
      throw err;
    }

    return c.json({ ok: true, remainingAmount: nextRemaining, status: nextStatus });
  });

  app.delete('/:id', (c) => {
    const user = c.get('user');
    const result = db.prepare('DELETE FROM debts WHERE id = ? AND user_id = ?').run(c.req.param('id'), user.id);
    if (result.changes === 0) return c.json({ error: 'Data tidak ditemukan.' }, 404);
    return c.json({ ok: true });
  });

  return app;
}
