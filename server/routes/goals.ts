import { Hono } from 'hono';
import crypto from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import { z } from 'zod';
import { createAuthMiddleware, type AuthUser } from '../middleware/auth.js';
import { projectGoalMonths } from '../lib/financeEngine.js';

const goalSchema = z.object({
  name: z.string().trim().min(1, 'Nama target wajib diisi').max(80),
  targetAmount: z.number().int().positive('Nominal target harus lebih dari 0'),
  currentAmount: z.number().int().min(0).optional().default(0),
  monthlyContribution: z.number().int().min(0).optional().default(0),
  annualYieldPct: z.number().min(0).max(50).optional().default(0),
  deadline: z.string().max(20).optional().default(''),
  priority: z.number().int().min(1).max(10).optional().default(1)
});

const contributeSchema = z.object({
  amount: z.number().int().positive(),
  accountId: z.string().min(1).nullable().optional(),
  note: z.string().trim().max(160).optional().default('')
});

export function createGoalRoutes(db: DatabaseSync) {
  const app = new Hono<{ Variables: { user: AuthUser } }>();
  app.use('*', createAuthMiddleware(db));

  app.get('/', (c) => {
    const user = c.get('user');
    const rows = db
      .prepare(
        `SELECT * FROM goals WHERE user_id = ? ORDER BY priority ASC, created_at ASC`
      )
      .all(user.id) as Array<{
      id: string;
      name: string;
      target_amount: number;
      current_amount: number;
      monthly_contribution: number;
      annual_yield_pct: number;
      deadline: string;
      priority: number;
      created_at: string;
    }>;

    const goals = rows.map((g) => {
      const proj = projectGoalMonths(g);
      const progressPct = Math.min(100, Math.round((g.current_amount / g.target_amount) * 100));
      return {
        ...g,
        progressPct,
        remaining: Math.max(0, g.target_amount - g.current_amount),
        projectedMonths: proj.months,
        projectedMonth: proj.projectedMonth
      };
    });

    return c.json({ goals });
  });

  app.post('/', async (c) => {
    const user = c.get('user');
    const body = await c.req.json().catch(() => null);
    const parsed = goalSchema.safeParse(body);
    if (!parsed.success) {
      return c.json({ error: parsed.error.issues[0]?.message ?? 'Data target tidak valid.' }, 400);
    }

    const d = parsed.data;
    const id = crypto.randomUUID();
    db.prepare(
      `INSERT INTO goals (id, user_id, name, target_amount, current_amount, monthly_contribution, annual_yield_pct, deadline, priority, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      id,
      user.id,
      d.name,
      d.targetAmount,
      d.currentAmount,
      d.monthlyContribution,
      d.annualYieldPct,
      d.deadline,
      d.priority,
      new Date().toISOString()
    );

    return c.json({ id }, 201);
  });

  app.patch('/:id', async (c) => {
    const user = c.get('user');
    const id = c.req.param('id');
    const existing = db.prepare('SELECT * FROM goals WHERE id = ? AND user_id = ?').get(id, user.id) as
      | {
          name: string;
          target_amount: number;
          current_amount: number;
          monthly_contribution: number;
          annual_yield_pct: number;
          deadline: string;
          priority: number;
        }
      | undefined;

    if (!existing) return c.json({ error: 'Target tidak ditemukan.' }, 404);

    const body = await c.req.json().catch(() => null);
    const parsed = goalSchema.partial().safeParse(body);
    if (!parsed.success) {
      return c.json({ error: parsed.error.issues[0]?.message ?? 'Data pembaruan tidak valid.' }, 400);
    }

    const d = parsed.data;
    db.prepare(
      `UPDATE goals
       SET name = ?, target_amount = ?, current_amount = ?, monthly_contribution = ?, annual_yield_pct = ?, deadline = ?, priority = ?
       WHERE id = ? AND user_id = ?`
    ).run(
      d.name ?? existing.name,
      d.targetAmount ?? existing.target_amount,
      d.currentAmount ?? existing.current_amount,
      d.monthlyContribution ?? existing.monthly_contribution,
      d.annualYieldPct ?? existing.annual_yield_pct,
      d.deadline ?? existing.deadline,
      d.priority ?? existing.priority,
      id,
      user.id
    );

    return c.json({ ok: true });
  });

  app.post('/:id/contribute', async (c) => {
    const user = c.get('user');
    const id = c.req.param('id');
    const goal = db.prepare('SELECT * FROM goals WHERE id = ? AND user_id = ?').get(id, user.id) as
      | { id: string; name: string }
      | undefined;

    if (!goal) return c.json({ error: 'Target tidak ditemukan.' }, 404);

    const body = await c.req.json().catch(() => null);
    const parsed = contributeSchema.safeParse(body);
    if (!parsed.success) {
      return c.json({ error: parsed.error.issues[0]?.message ?? 'Nominal setoran tidak valid.' }, 400);
    }

    const d = parsed.data;
    if (d.accountId) {
      const acct = db.prepare('SELECT id FROM accounts WHERE id = ? AND user_id = ?').get(d.accountId, user.id);
      if (!acct) return c.json({ error: 'Rekening sumber tidak ditemukan.' }, 404);
    }

    const today = new Date().toISOString().slice(0, 10);
    const now = new Date().toISOString();

    db.exec('BEGIN IMMEDIATE;');
    try {
      db.prepare('UPDATE goals SET current_amount = current_amount + ? WHERE id = ?').run(d.amount, goal.id);
      db.prepare(
        `INSERT INTO goal_contributions (id, goal_id, user_id, amount, account_id, note, occurred_at, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(crypto.randomUUID(), goal.id, user.id, d.amount, d.accountId ?? null, d.note, today, now);

      if (d.accountId) {
        db.prepare('UPDATE accounts SET balance = balance - ? WHERE id = ?').run(d.amount, d.accountId);
        db.prepare(
          `INSERT INTO transactions (id, user_id, account_id, transfer_account_id, type, amount, category, bucket, description, occurred_at, created_at)
           VALUES (?, ?, ?, NULL, 'expense', ?, 'Tabungan & Investasi', 'savings', ?, ?, ?)`
        ).run(crypto.randomUUID(), user.id, d.accountId, d.amount, `Setor target: ${goal.name}`, today, now);
      }

      db.exec('COMMIT;');
    } catch (err) {
      db.exec('ROLLBACK;');
      throw err;
    }

    return c.json({ ok: true });
  });

  app.delete('/:id', (c) => {
    const user = c.get('user');
    const result = db.prepare('DELETE FROM goals WHERE id = ? AND user_id = ?').run(c.req.param('id'), user.id);
    if (result.changes === 0) return c.json({ error: 'Target tidak ditemukan.' }, 404);
    return c.json({ ok: true });
  });

  return app;
}
