import { Hono } from 'hono';
import { serveStatic } from '@hono/node-server/serve-static';
import fs from 'node:fs';
import path from 'node:path';
import type { DatabaseSync } from 'node:sqlite';
import { csrfProtection, securityHeaders } from './middleware/security.js';
import { createAuthRoutes } from './routes/auth.js';
import { createAccountRoutes } from './routes/accounts.js';
import { createTransactionRoutes } from './routes/transactions.js';
import { createBudgetRoutes } from './routes/budgets.js';
import { createAnalyticsRoutes } from './routes/analytics.js';
import { createGoalRoutes } from './routes/goals.js';
import { createDebtRoutes } from './routes/debts.js';
import { createNoteRoutes } from './routes/notes.js';
import { createAiRoutes } from './routes/ai.js';
import { createSandboxRoutes } from './routes/sandbox.js';

export function createApp(db: DatabaseSync) {
  const app = new Hono();

  app.use('*', securityHeaders);
  app.use('/api/*', csrfProtection);

  app.get('/api/health', (c) => {
    return c.json({ status: 'ok', timestamp: new Date().toISOString() });
  });

  app.route('/api/auth', createAuthRoutes(db));
  app.route('/api/accounts', createAccountRoutes(db));
  app.route('/api/transactions', createTransactionRoutes(db));
  app.route('/api', createBudgetRoutes(db));
  app.route('/api', createAnalyticsRoutes(db));
  app.route('/api/goals', createGoalRoutes(db));
  app.route('/api/debts', createDebtRoutes(db));
  app.route('/api/notes', createNoteRoutes(db));
  app.route('/api/ai', createAiRoutes(db));
  app.route('/api', createSandboxRoutes(db));

  // Serve built client assets when running in production.
  const clientDir = path.resolve(process.cwd(), 'dist/client');
  if (fs.existsSync(clientDir)) {
    app.use('/assets/*', serveStatic({ root: './dist/client' }));
    app.use('/favicon.svg', serveStatic({ root: './dist/client' }));
    app.get('*', async (c, next) => {
      if (c.req.path.startsWith('/api/')) {
        return next();
      }
      const indexHtml = fs.readFileSync(path.join(clientDir, 'index.html'), 'utf8');
      return c.html(indexHtml);
    });
  }

  return app;
}
