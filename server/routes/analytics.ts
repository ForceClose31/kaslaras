import { Hono } from 'hono';
import type { DatabaseSync } from 'node:sqlite';
import { createAuthMiddleware, type AuthUser } from '../middleware/auth.js';
import { computeAnalytics, computeOverview } from '../lib/financeEngine.js';

export function createAnalyticsRoutes(db: DatabaseSync) {
  const app = new Hono<{ Variables: { user: AuthUser } }>();
  app.use('*', createAuthMiddleware(db));

  app.get('/overview', (c) => {
    const user = c.get('user');
    const month = c.req.query('month');
    return c.json(computeOverview(db, user.id, month));
  });

  app.get('/analytics', (c) => {
    const user = c.get('user');
    const range = c.req.query('range') || '6m';
    const validRange = ['1m', '3m', '6m', '1y'].includes(range) ? range : '6m';
    return c.json(computeAnalytics(db, user.id, validRange));
  });

  return app;
}
