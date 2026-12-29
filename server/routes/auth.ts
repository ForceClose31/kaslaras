import { Hono } from 'hono';
import { setCookie, deleteCookie, getCookie } from 'hono/cookie';
import crypto from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import { z } from 'zod';
import {
  generateSessionToken,
  hashPassword,
  hashToken,
  verifyPassword
} from '../lib/crypto.js';
import { createAuthMiddleware, SESSION_COOKIE_NAME, type AuthUser } from '../middleware/auth.js';
import { createRateLimiter } from '../middleware/security.js';

const registerSchema = z.object({
  name: z.string().trim().min(2, 'Nama minimal 2 karakter').max(80),
  email: z.string().trim().email('Format email tidak valid').max(120),
  password: z.string().min(8, 'Kata sandi minimal 8 karakter').max(128),
  monthlyIncome: z.number().int().min(0).max(1_000_000_000_000).optional()
});

const loginSchema = z.object({
  email: z.string().trim().email('Format email tidak valid'),
  password: z.string().min(1, 'Kata sandi wajib diisi')
});

const profileSchema = z.object({
  name: z.string().trim().min(2).max(80),
  monthlyIncome: z.number().int().min(0).max(1_000_000_000_000)
});

const passwordSchema = z.object({
  currentPassword: z.string().min(1),
  newPassword: z.string().min(8, 'Kata sandi baru minimal 8 karakter').max(128)
});

const SESSION_DAYS = 14;

function issueSession(db: DatabaseSync, userId: string, userAgent: string, ip: string) {
  const token = generateSessionToken();
  const tokenHash = hashToken(token);
  const sessionId = crypto.randomUUID();
  const now = new Date();
  const expires = new Date(now.getTime() + SESSION_DAYS * 24 * 60 * 60 * 1000);

  db.prepare(
    `INSERT INTO sessions (id, user_id, token_hash, user_agent, ip_address, expires_at, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  ).run(sessionId, userId, tokenHash, userAgent.slice(0, 200), ip.slice(0, 64), expires.toISOString(), now.toISOString());

  return { token, expires };
}

export function createAuthRoutes(db: DatabaseSync) {
  const app = new Hono<{ Variables: { user: AuthUser } }>();
  const authLimiter = createRateLimiter({ windowMs: 15 * 60 * 1000, max: 25, keyPrefix: 'auth' });
  const requireAuth = createAuthMiddleware(db);

  app.post('/register', authLimiter, async (c) => {
    const body = await c.req.json().catch(() => null);
    const parsed = registerSchema.safeParse(body);
    if (!parsed.success) {
      return c.json({ error: parsed.error.issues[0]?.message ?? 'Data registrasi tidak valid.' }, 400);
    }

    const email = parsed.data.email.toLowerCase();
    const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(email);
    if (existing) {
      return c.json({ error: 'Email tersebut sudah terdaftar.' }, 409);
    }

    const userId = crypto.randomUUID();
    const now = new Date().toISOString();
    const monthlyIncome = parsed.data.monthlyIncome ?? 0;

    db.prepare(
      `INSERT INTO users (id, name, email, password_hash, monthly_income, currency, created_at)
       VALUES (?, ?, ?, ?, ?, 'IDR', ?)`
    ).run(userId, parsed.data.name, email, hashPassword(parsed.data.password), monthlyIncome, now);

    const ua = c.req.header('user-agent') ?? '';
    const ip = c.req.header('x-forwarded-for')?.split(',')[0]?.trim() ?? 'local';
    const { token, expires } = issueSession(db, userId, ua, ip);

    setCookie(c, SESSION_COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: 'Lax',
      secure: process.env.NODE_ENV === 'production',
      path: '/',
      expires
    });

    return c.json(
      {
        user: {
          id: userId,
          name: parsed.data.name,
          email,
          monthlyIncome,
          currency: 'IDR'
        }
      },
      201
    );
  });

  app.post('/login', authLimiter, async (c) => {
    const body = await c.req.json().catch(() => null);
    const parsed = loginSchema.safeParse(body);
    if (!parsed.success) {
      return c.json({ error: parsed.error.issues[0]?.message ?? 'Data masuk tidak valid.' }, 400);
    }

    const email = parsed.data.email.toLowerCase();
    const user = db
      .prepare('SELECT id, name, email, password_hash, monthly_income, currency FROM users WHERE email = ?')
      .get(email) as
      | {
          id: string;
          name: string;
          email: string;
          password_hash: string;
          monthly_income: number;
          currency: string;
        }
      | undefined;

    if (!user || !verifyPassword(parsed.data.password, user.password_hash)) {
      return c.json({ error: 'Email atau kata sandi tidak sesuai.' }, 401);
    }

    const ua = c.req.header('user-agent') ?? '';
    const ip = c.req.header('x-forwarded-for')?.split(',')[0]?.trim() ?? 'local';
    const { token, expires } = issueSession(db, user.id, ua, ip);

    setCookie(c, SESSION_COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: 'Lax',
      secure: process.env.NODE_ENV === 'production',
      path: '/',
      expires
    });

    return c.json({
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        monthlyIncome: user.monthly_income,
        currency: user.currency
      }
    });
  });

  app.post('/logout', async (c) => {
    const rawToken = getCookie(c, SESSION_COOKIE_NAME);
    if (rawToken) {
      db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(hashToken(rawToken));
    }
    deleteCookie(c, SESSION_COOKIE_NAME, { path: '/' });
    return c.json({ ok: true });
  });

  app.get('/me', requireAuth, (c) => {
    const u = c.get('user');
    return c.json({
      user: {
        id: u.id,
        name: u.name,
        email: u.email,
        monthlyIncome: u.monthlyIncome,
        currency: u.currency
      }
    });
  });

  app.patch('/profile', requireAuth, async (c) => {
    const u = c.get('user');
    const body = await c.req.json().catch(() => null);
    const parsed = profileSchema.safeParse(body);
    if (!parsed.success) {
      return c.json({ error: parsed.error.issues[0]?.message ?? 'Profil tidak valid.' }, 400);
    }

    db.prepare('UPDATE users SET name = ?, monthly_income = ? WHERE id = ?').run(
      parsed.data.name,
      parsed.data.monthlyIncome,
      u.id
    );

    return c.json({
      user: {
        id: u.id,
        name: parsed.data.name,
        email: u.email,
        monthlyIncome: parsed.data.monthlyIncome,
        currency: u.currency
      }
    });
  });

  app.post('/password', requireAuth, async (c) => {
    const u = c.get('user');
    const body = await c.req.json().catch(() => null);
    const parsed = passwordSchema.safeParse(body);
    if (!parsed.success) {
      return c.json({ error: parsed.error.issues[0]?.message ?? 'Input kata sandi tidak valid.' }, 400);
    }

    const row = db.prepare('SELECT password_hash FROM users WHERE id = ?').get(u.id) as
      | { password_hash: string }
      | undefined;

    if (!row || !verifyPassword(parsed.data.currentPassword, row.password_hash)) {
      return c.json({ error: 'Kata sandi saat ini tidak sesuai.' }, 400);
    }

    db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(
      hashPassword(parsed.data.newPassword),
      u.id
    );
    // Revoke other active sessions after password rotation.
    db.prepare('DELETE FROM sessions WHERE user_id = ? AND id != ?').run(u.id, u.sessionId);

    return c.json({ ok: true });
  });

  app.get('/sessions', requireAuth, (c) => {
    const u = c.get('user');
    const rows = db
      .prepare(
        `SELECT id, user_agent, ip_address, expires_at, created_at
         FROM sessions
         WHERE user_id = ? AND expires_at > ?
         ORDER BY created_at DESC`
      )
      .all(u.id, new Date().toISOString()) as Array<{
      id: string;
      user_agent: string;
      ip_address: string;
      expires_at: string;
      created_at: string;
    }>;

    return c.json({
      sessions: rows.map((r) => ({
        ...r,
        isCurrent: r.id === u.sessionId
      }))
    });
  });

  app.delete('/sessions/:id', requireAuth, (c) => {
    const u = c.get('user');
    const targetId = c.req.param('id');
    const result = db.prepare('DELETE FROM sessions WHERE id = ? AND user_id = ?').run(targetId, u.id);
    if (result.changes === 0) {
      return c.json({ error: 'Sesi tidak ditemukan.' }, 404);
    }
    return c.json({ ok: true });
  });

  return app;
}
