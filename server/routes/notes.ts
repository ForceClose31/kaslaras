import { Hono } from 'hono';
import crypto from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import { z } from 'zod';
import { createAuthMiddleware, type AuthUser } from '../middleware/auth.js';

const noteSchema = z.object({
  title: z.string().trim().min(1, 'Judul catatan wajib diisi').max(120),
  content: z.string().max(10000).optional().default(''),
  tag: z.string().trim().min(1).max(32).optional().default('umum'),
  linkedAmount: z.number().int().min(0).nullable().optional(),
  isPinned: z.boolean().optional().default(false)
});

export function createNoteRoutes(db: DatabaseSync) {
  const app = new Hono<{ Variables: { user: AuthUser } }>();
  app.use('*', createAuthMiddleware(db));

  app.get('/', (c) => {
    const user = c.get('user');
    const q = c.req.query('q')?.trim() ?? '';
    const tag = c.req.query('tag')?.trim() ?? '';

    const conditions = ['user_id = ?'];
    const params: string[] = [user.id];

    if (q) {
      conditions.push('(title LIKE ? OR content LIKE ?)');
      params.push(`%${q}%`, `%${q}%`);
    }
    if (tag && tag !== 'semua') {
      conditions.push('tag = ?');
      params.push(tag);
    }

    const notes = db
      .prepare(
        `SELECT * FROM notes
         WHERE ${conditions.join(' AND ')}
         ORDER BY is_pinned DESC, updated_at DESC`
      )
      .all(...params);

    return c.json({ notes });
  });

  app.post('/', async (c) => {
    const user = c.get('user');
    const body = await c.req.json().catch(() => null);
    const parsed = noteSchema.safeParse(body);
    if (!parsed.success) {
      return c.json({ error: parsed.error.issues[0]?.message ?? 'Catatan tidak valid.' }, 400);
    }

    const d = parsed.data;
    const id = crypto.randomUUID();
    const now = new Date().toISOString();

    db.prepare(
      `INSERT INTO notes (id, user_id, title, content, tag, linked_amount, is_pinned, updated_at, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(id, user.id, d.title, d.content, d.tag, d.linkedAmount ?? null, d.isPinned ? 1 : 0, now, now);

    const created = db.prepare('SELECT * FROM notes WHERE id = ?').get(id);
    return c.json({ note: created }, 201);
  });

  app.patch('/:id', async (c) => {
    const user = c.get('user');
    const id = c.req.param('id');
    const existing = db.prepare('SELECT * FROM notes WHERE id = ? AND user_id = ?').get(id, user.id) as
      | {
          title: string;
          content: string;
          tag: string;
          linked_amount: number | null;
          is_pinned: number;
        }
      | undefined;

    if (!existing) return c.json({ error: 'Catatan tidak ditemukan.' }, 404);

    const body = await c.req.json().catch(() => null);
    const parsed = noteSchema.partial().safeParse(body);
    if (!parsed.success) {
      return c.json({ error: parsed.error.issues[0]?.message ?? 'Pembaruan catatan tidak valid.' }, 400);
    }

    const d = parsed.data;
    const now = new Date().toISOString();

    db.prepare(
      `UPDATE notes
       SET title = ?, content = ?, tag = ?, linked_amount = ?, is_pinned = ?, updated_at = ?
       WHERE id = ? AND user_id = ?`
    ).run(
      d.title ?? existing.title,
      d.content ?? existing.content,
      d.tag ?? existing.tag,
      d.linkedAmount !== undefined ? d.linkedAmount : existing.linked_amount,
      d.isPinned !== undefined ? (d.isPinned ? 1 : 0) : existing.is_pinned,
      now,
      id,
      user.id
    );

    const updated = db.prepare('SELECT * FROM notes WHERE id = ?').get(id);
    return c.json({ note: updated });
  });

  app.delete('/:id', (c) => {
    const user = c.get('user');
    const result = db.prepare('DELETE FROM notes WHERE id = ? AND user_id = ?').run(c.req.param('id'), user.id);
    if (result.changes === 0) return c.json({ error: 'Catatan tidak ditemukan.' }, 404);
    return c.json({ ok: true });
  });

  return app;
}
