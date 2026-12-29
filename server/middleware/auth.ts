import type { MiddlewareHandler } from 'hono';
import { getCookie } from 'hono/cookie';
import type { DatabaseSync } from 'node:sqlite';
import { hashToken } from '../lib/crypto.js';

export const SESSION_COOKIE_NAME = 'kaslaras_session';

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  monthlyIncome: number;
  currency: string;
  sessionId: string;
}

export function createAuthMiddleware(db: DatabaseSync): MiddlewareHandler<{
  Variables: { user: AuthUser };
}> {
  return async (c, next) => {
    const rawToken = getCookie(c, SESSION_COOKIE_NAME);
    if (!rawToken) {
      return c.json({ error: 'Sesi tidak ditemukan. Silakan masuk terlebih dahulu.' }, 401);
    }

    const tokenHash = hashToken(rawToken);
    const nowIso = new Date().toISOString();

    const row = db
      .prepare(
        `SELECT s.id AS session_id, s.expires_at, u.id, u.name, u.email, u.monthly_income, u.currency
         FROM sessions s
         JOIN users u ON u.id = s.user_id
         WHERE s.token_hash = ?`
      )
      .get(tokenHash) as
      | {
          session_id: string;
          expires_at: string;
          id: string;
          name: string;
          email: string;
          monthly_income: number;
          currency: string;
        }
      | undefined;

    if (!row || row.expires_at <= nowIso) {
      if (row) {
        db.prepare('DELETE FROM sessions WHERE id = ?').run(row.session_id);
      }
      return c.json({ error: 'Sesi telah berakhir. Silakan masuk kembali.' }, 401);
    }

    c.set('user', {
      id: row.id,
      name: row.name,
      email: row.email,
      monthlyIncome: row.monthly_income,
      currency: row.currency,
      sessionId: row.session_id
    });

    return next();
  };
}
