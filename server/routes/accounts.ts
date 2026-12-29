import { Hono } from 'hono';
import crypto from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import { z } from 'zod';
import { createAuthMiddleware, type AuthUser } from '../middleware/auth.js';

const accountSchema = z.object({
  name: z.string().trim().min(1, 'Nama rekening wajib diisi').max(60),
  type: z.enum(['bank', 'ewallet', 'cash', 'investment']),
  balance: z.number().int().min(-10_000_000_000).max(1_000_000_000_000),
  institution: z.string().trim().max(60).optional().default('')
});

const accountUpdateSchema = z.object({
  name: z.string().trim().min(1).max(60).optional(),
  type: z.enum(['bank', 'ewallet', 'cash', 'investment']).optional(),
  balance: z.number().int().min(-10_000_000_000).max(1_000_000_000_000).optional(),
  institution: z.string().trim().max(60).optional(),
  isArchived: z.boolean().optional()
});

export function createAccountRoutes(db: DatabaseSync) {
  const app = new Hono<{ Variables: { user: AuthUser } }>();
  app.use('*', createAuthMiddleware(db));

  app.get('/', (c) => {
    const user = c.get('user');
    const rows = db
      .prepare(
        `SELECT id, name, type, balance, institution, is_archived, created_at
         FROM accounts
         WHERE user_id = ?
         ORDER BY is_archived ASC, created_at ASC`
      )
      .all(user.id);

    return c.json({ accounts: rows });
  });

  app.post('/', async (c) => {
    const user = c.get('user');
    const body = await c.req.json().catch(() => null);
    const parsed = accountSchema.safeParse(body);
    if (!parsed.success) {
      return c.json({ error: parsed.error.issues[0]?.message ?? 'Data rekening tidak valid.' }, 400);
    }

    const id = crypto.randomUUID();
    const now = new Date().toISOString();

    db.prepare(
      `INSERT INTO accounts (id, user_id, name, type, balance, institution, is_archived, created_at)
       VALUES (?, ?, ?, ?, ?, ?, 0, ?)`
    ).run(id, user.id, parsed.data.name, parsed.data.type, parsed.data.balance, parsed.data.institution, now);

    const created = db.prepare('SELECT * FROM accounts WHERE id = ?').get(id);
    return c.json({ account: created }, 201);
  });

  app.patch('/:id', async (c) => {
    const user = c.get('user');
    const id = c.req.param('id');
    const existing = db
      .prepare('SELECT * FROM accounts WHERE id = ? AND user_id = ?')
      .get(id, user.id) as
      | {
          id: string;
          name: string;
          type: string;
          balance: number;
          institution: string;
          is_archived: number;
        }
      | undefined;

    if (!existing) {
      return c.json({ error: 'Rekening tidak ditemukan.' }, 404);
    }

    const body = await c.req.json().catch(() => null);
    const parsed = accountUpdateSchema.safeParse(body);
    if (!parsed.success) {
      return c.json({ error: parsed.error.issues[0]?.message ?? 'Data pembaruan tidak valid.' }, 400);
    }

    db.prepare(
      `UPDATE accounts
       SET name = ?, type = ?, balance = ?, institution = ?, is_archived = ?
       WHERE id = ? AND user_id = ?`
    ).run(
      parsed.data.name ?? existing.name,
      parsed.data.type ?? existing.type,
      parsed.data.balance ?? existing.balance,
      parsed.data.institution ?? existing.institution,
      parsed.data.isArchived !== undefined ? (parsed.data.isArchived ? 1 : 0) : existing.is_archived,
      id,
      user.id
    );

    const updated = db.prepare('SELECT * FROM accounts WHERE id = ?').get(id);
    return c.json({ account: updated });
  });

  app.delete('/:id', (c) => {
    const user = c.get('user');
    const id = c.req.param('id');
    const result = db.prepare('DELETE FROM accounts WHERE id = ? AND user_id = ?').run(id, user.id);
    if (result.changes === 0) {
      return c.json({ error: 'Rekening tidak ditemukan.' }, 404);
    }
    return c.json({ ok: true });
  });

  return app;
}
