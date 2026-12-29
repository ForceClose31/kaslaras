import { Hono } from 'hono';
import crypto from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import { z } from 'zod';
import { createAuthMiddleware, type AuthUser } from '../middleware/auth.js';
import { parseQuickEntry } from '../lib/quickParse.js';

const txSchema = z.object({
  accountId: z.string().min(1),
  transferAccountId: z.string().min(1).nullable().optional(),
  type: z.enum(['income', 'expense', 'transfer']),
  amount: z.number().int().positive('Nominal harus lebih dari 0').max(1_000_000_000_000),
  category: z.string().trim().min(1).max(60),
  bucket: z.enum(['needs', 'wants', 'savings', 'debt', 'income']).optional(),
  description: z.string().trim().max(240).optional().default(''),
  occurredAt: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Format tanggal harus YYYY-MM-DD')
});

const importRowSchema = z.object({
  occurredAt: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  type: z.enum(['income', 'expense', 'transfer']),
  amount: z.number().int().positive(),
  category: z.string().trim().min(1).max(60),
  bucket: z.enum(['needs', 'wants', 'savings', 'debt', 'income']),
  description: z.string().trim().max(240),
  accountId: z.string().min(1)
});

function sanitizeCsvCell(value: string | number): string {
  const str = String(value);
  // Neutralize spreadsheet formula triggers on export.
  const safe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  return `"${safe.replace(/"/g, '""')}"`;
}

function applyBalanceDelta(
  db: DatabaseSync,
  type: 'income' | 'expense' | 'transfer',
  amount: number,
  accountId: string,
  transferAccountId: string | null,
  sign: 1 | -1
) {
  if (type === 'income') {
    db.prepare('UPDATE accounts SET balance = balance + ? WHERE id = ?').run(sign * amount, accountId);
  } else if (type === 'expense') {
    db.prepare('UPDATE accounts SET balance = balance - ? WHERE id = ?').run(sign * amount, accountId);
  } else if (type === 'transfer') {
    db.prepare('UPDATE accounts SET balance = balance - ? WHERE id = ?').run(sign * amount, accountId);
    if (transferAccountId) {
      db.prepare('UPDATE accounts SET balance = balance + ? WHERE id = ?').run(
        sign * amount,
        transferAccountId
      );
    }
  }
}

export function createTransactionRoutes(db: DatabaseSync) {
  const app = new Hono<{ Variables: { user: AuthUser } }>();
  app.use('*', createAuthMiddleware(db));

  app.post('/parse', async (c) => {
    const body = await c.req.json().catch(() => null);
    const text = typeof body?.text === 'string' ? body.text : '';
    if (!text.trim()) {
      return c.json({ error: 'Teks transaksi kosong.' }, 400);
    }
    return c.json({ parsed: parseQuickEntry(text) });
  });

  app.get('/', (c) => {
    const user = c.get('user');
    const q = c.req.query('q')?.trim() ?? '';
    const type = c.req.query('type') ?? '';
    const category = c.req.query('category') ?? '';
    const accountId = c.req.query('accountId') ?? '';
    const from = c.req.query('from') ?? '';
    const to = c.req.query('to') ?? '';
    const sort = c.req.query('sort') ?? 'date_desc';
    const limit = Math.min(Math.max(Number(c.req.query('limit') ?? 100), 1), 500);
    const offset = Math.max(Number(c.req.query('offset') ?? 0), 0);

    const conditions = ['t.user_id = ?'];
    const params: Array<string | number> = [user.id];

    if (q) {
      conditions.push('(t.description LIKE ? OR t.category LIKE ?)');
      params.push(`%${q}%`, `%${q}%`);
    }
    if (type && ['income', 'expense', 'transfer'].includes(type)) {
      conditions.push('t.type = ?');
      params.push(type);
    }
    if (category) {
      conditions.push('t.category = ?');
      params.push(category);
    }
    if (accountId) {
      conditions.push('(t.account_id = ? OR t.transfer_account_id = ?)');
      params.push(accountId, accountId);
    }
    if (from) {
      conditions.push('t.occurred_at >= ?');
      params.push(from);
    }
    if (to) {
      conditions.push('t.occurred_at <= ?');
      params.push(to);
    }

    const orderMap: Record<string, string> = {
      date_desc: 't.occurred_at DESC, t.created_at DESC',
      date_asc: 't.occurred_at ASC, t.created_at ASC',
      amount_desc: 't.amount DESC',
      amount_asc: 't.amount ASC'
    };
    const orderBy = orderMap[sort] ?? orderMap.date_desc;

    const rows = db
      .prepare(
        `SELECT t.*, a.name AS account_name, ta.name AS transfer_account_name
         FROM transactions t
         JOIN accounts a ON a.id = t.account_id
         LEFT JOIN accounts ta ON ta.id = t.transfer_account_id
         WHERE ${conditions.join(' AND ')}
         ORDER BY ${orderBy}
         LIMIT ? OFFSET ?`
      )
      .all(...params, limit, offset);

    return c.json({ transactions: rows });
  });

  app.get('/export.csv', (c) => {
    const user = c.get('user');
    const rows = db
      .prepare(
        `SELECT t.occurred_at, t.type, t.category, t.bucket, t.description, t.amount, a.name AS account_name
         FROM transactions t
         JOIN accounts a ON a.id = t.account_id
         WHERE t.user_id = ?
         ORDER BY t.occurred_at DESC, t.created_at DESC`
      )
      .all(user.id) as Array<{
      occurred_at: string;
      type: string;
      category: string;
      bucket: string;
      description: string;
      amount: number;
      account_name: string;
    }>;

    const lines = [
      ['Tanggal', 'Tipe', 'Kategori', 'Pos', 'Keterangan', 'Rekening', 'Nominal'].join(',')
    ];
    for (const r of rows) {
      lines.push(
        [
          sanitizeCsvCell(r.occurred_at),
          sanitizeCsvCell(r.type),
          sanitizeCsvCell(r.category),
          sanitizeCsvCell(r.bucket),
          sanitizeCsvCell(r.description),
          sanitizeCsvCell(r.account_name),
          sanitizeCsvCell(r.amount)
        ].join(',')
      );
    }

    c.header('Content-Type', 'text/csv; charset=utf-8');
    c.header('Content-Disposition', 'attachment; filename="kaslaras-mutasi.csv"');
    return c.body(lines.join('\n'));
  });

  app.post('/import.csv', async (c) => {
    const user = c.get('user');
    const body = await c.req.json().catch(() => null);
    const rowsInput = Array.isArray(body?.rows) ? body.rows : [];
    if (rowsInput.length === 0 || rowsInput.length > 500) {
      return c.json({ error: 'Jumlah baris impor harus antara 1 dan 500.' }, 400);
    }

    const parsedRows: Array<z.infer<typeof importRowSchema>> = [];
    for (const item of rowsInput) {
      const res = importRowSchema.safeParse(item);
      if (!res.success) {
        return c.json({ error: 'Ada baris CSV yang formatnya tidak valid.' }, 400);
      }
      const acct = db
        .prepare('SELECT id FROM accounts WHERE id = ? AND user_id = ?')
        .get(res.data.accountId, user.id);
      if (!acct) {
        return c.json({ error: 'Rekening tujuan impor tidak ditemukan.' }, 400);
      }
      parsedRows.push(res.data);
    }

    const now = new Date().toISOString();
    db.exec('BEGIN IMMEDIATE;');
    try {
      const insertStmt = db.prepare(
        `INSERT INTO transactions (id, user_id, account_id, transfer_account_id, type, amount, category, bucket, description, occurred_at, created_at)
         VALUES (?, ?, ?, NULL, ?, ?, ?, ?, ?, ?, ?)`
      );
      for (const r of parsedRows) {
        insertStmt.run(
          crypto.randomUUID(),
          user.id,
          r.accountId,
          r.type,
          r.amount,
          r.category,
          r.bucket,
          r.description,
          r.occurredAt,
          now
        );
        applyBalanceDelta(db, r.type, r.amount, r.accountId, null, 1);
      }
      db.exec('COMMIT;');
    } catch (err) {
      db.exec('ROLLBACK;');
      throw err;
    }

    return c.json({ imported: parsedRows.length }, 201);
  });

  app.post('/', async (c) => {
    const user = c.get('user');
    const body = await c.req.json().catch(() => null);
    const parsed = txSchema.safeParse(body);
    if (!parsed.success) {
      return c.json({ error: parsed.error.issues[0]?.message ?? 'Data transaksi tidak valid.' }, 400);
    }

    const d = parsed.data;
    const sourceAccount = db
      .prepare('SELECT id FROM accounts WHERE id = ? AND user_id = ?')
      .get(d.accountId, user.id);
    if (!sourceAccount) {
      return c.json({ error: 'Rekening sumber tidak ditemukan.' }, 404);
    }

    let transferAccountId: string | null = null;
    if (d.type === 'transfer') {
      if (!d.transferAccountId || d.transferAccountId === d.accountId) {
        return c.json({ error: 'Pilih rekening tujuan yang berbeda untuk transfer.' }, 400);
      }
      const targetAccount = db
        .prepare('SELECT id FROM accounts WHERE id = ? AND user_id = ?')
        .get(d.transferAccountId, user.id);
      if (!targetAccount) {
        return c.json({ error: 'Rekening tujuan tidak ditemukan.' }, 404);
      }
      transferAccountId = d.transferAccountId;
    }

    const bucket = d.bucket ?? (d.type === 'income' ? 'income' : d.type === 'transfer' ? 'savings' : 'needs');
    const id = crypto.randomUUID();
    const now = new Date().toISOString();

    db.exec('BEGIN IMMEDIATE;');
    try {
      db.prepare(
        `INSERT INTO transactions (id, user_id, account_id, transfer_account_id, type, amount, category, bucket, description, occurred_at, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        id,
        user.id,
        d.accountId,
        transferAccountId,
        d.type,
        d.amount,
        d.category,
        bucket,
        d.description,
        d.occurredAt,
        now
      );

      applyBalanceDelta(db, d.type, d.amount, d.accountId, transferAccountId, 1);
      db.exec('COMMIT;');
    } catch (err) {
      db.exec('ROLLBACK;');
      throw err;
    }

    const created = db
      .prepare(
        `SELECT t.*, a.name AS account_name, ta.name AS transfer_account_name
         FROM transactions t
         JOIN accounts a ON a.id = t.account_id
         LEFT JOIN accounts ta ON ta.id = t.transfer_account_id
         WHERE t.id = ?`
      )
      .get(id);

    return c.json({ transaction: created }, 201);
  });

  app.patch('/:id', async (c) => {
    const user = c.get('user');
    const id = c.req.param('id');
    const existing = db
      .prepare('SELECT * FROM transactions WHERE id = ? AND user_id = ?')
      .get(id, user.id) as
      | {
          id: string;
          account_id: string;
          transfer_account_id: string | null;
          type: 'income' | 'expense' | 'transfer';
          amount: number;
        }
      | undefined;

    if (!existing) {
      return c.json({ error: 'Transaksi tidak ditemukan.' }, 404);
    }

    const body = await c.req.json().catch(() => null);
    const parsed = txSchema.safeParse(body);
    if (!parsed.success) {
      return c.json({ error: parsed.error.issues[0]?.message ?? 'Data pembaruan tidak valid.' }, 400);
    }

    const d = parsed.data;
    const sourceAcct = db
      .prepare('SELECT id FROM accounts WHERE id = ? AND user_id = ?')
      .get(d.accountId, user.id);
    if (!sourceAcct) {
      return c.json({ error: 'Rekening sumber tidak ditemukan.' }, 404);
    }

    let transferAccountId: string | null = null;
    if (d.type === 'transfer') {
      if (!d.transferAccountId || d.transferAccountId === d.accountId) {
        return c.json({ error: 'Pilih rekening tujuan yang berbeda untuk transfer.' }, 400);
      }
      const targetAcct = db
        .prepare('SELECT id FROM accounts WHERE id = ? AND user_id = ?')
        .get(d.transferAccountId, user.id);
      if (!targetAcct) {
        return c.json({ error: 'Rekening tujuan tidak ditemukan.' }, 404);
      }
      transferAccountId = d.transferAccountId;
    }

    const bucket = d.bucket ?? (d.type === 'income' ? 'income' : d.type === 'transfer' ? 'savings' : 'needs');

    db.exec('BEGIN IMMEDIATE;');
    try {
      applyBalanceDelta(
        db,
        existing.type,
        existing.amount,
        existing.account_id,
        existing.transfer_account_id,
        -1
      );

      db.prepare(
        `UPDATE transactions
         SET account_id = ?, transfer_account_id = ?, type = ?, amount = ?, category = ?, bucket = ?, description = ?, occurred_at = ?
         WHERE id = ? AND user_id = ?`
      ).run(
        d.accountId,
        transferAccountId,
        d.type,
        d.amount,
        d.category,
        bucket,
        d.description,
        d.occurredAt,
        id,
        user.id
      );

      applyBalanceDelta(db, d.type, d.amount, d.accountId, transferAccountId, 1);
      db.exec('COMMIT;');
    } catch (err) {
      db.exec('ROLLBACK;');
      throw err;
    }

    const updated = db
      .prepare(
        `SELECT t.*, a.name AS account_name, ta.name AS transfer_account_name
         FROM transactions t
         JOIN accounts a ON a.id = t.account_id
         LEFT JOIN accounts ta ON ta.id = t.transfer_account_id
         WHERE t.id = ?`
      )
      .get(id);

    return c.json({ transaction: updated });
  });

  app.delete('/:id', (c) => {
    const user = c.get('user');
    const id = c.req.param('id');
    const existing = db
      .prepare('SELECT * FROM transactions WHERE id = ? AND user_id = ?')
      .get(id, user.id) as
      | {
          account_id: string;
          transfer_account_id: string | null;
          type: 'income' | 'expense' | 'transfer';
          amount: number;
        }
      | undefined;

    if (!existing) {
      return c.json({ error: 'Transaksi tidak ditemukan.' }, 404);
    }

    db.exec('BEGIN IMMEDIATE;');
    try {
      applyBalanceDelta(
        db,
        existing.type,
        existing.amount,
        existing.account_id,
        existing.transfer_account_id,
        -1
      );
      db.prepare('DELETE FROM transactions WHERE id = ? AND user_id = ?').run(id, user.id);
      db.exec('COMMIT;');
    } catch (err) {
      db.exec('ROLLBACK;');
      throw err;
    }

    return c.json({ ok: true });
  });

  return app;
}
