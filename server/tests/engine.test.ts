import test from 'node:test';
import assert from 'node:assert/strict';
import { createDatabase } from '../db/database.js';
import { createApp } from '../app.js';
import {
  answerLocalFinanceQuery,
  computeOverview,
  projectGoalMonths,
  simulateDebtPayoff
} from '../lib/financeEngine.js';

function getCookie(res: Response): string {
  const raw = res.headers.get('set-cookie');
  assert.ok(raw);
  return raw.split(';')[0]!;
}

test('simulateDebtPayoff computes Avalanche interest <= Snowball interest', () => {
  const debts = [
    {
      id: 'd1',
      name: 'Kartu Kredit',
      remaining_amount: 10_000_000,
      annual_interest_pct: 24,
      min_monthly_payment: 500_000
    },
    {
      id: 'd2',
      name: 'Pinjaman Teman',
      remaining_amount: 4_000_000,
      annual_interest_pct: 0,
      min_monthly_payment: 400_000
    }
  ];

  const sim = simulateDebtPayoff(debts, 600_000);
  assert.ok(sim.avalanche.months > 0);
  assert.ok(sim.avalanche.totalInterestPaid <= sim.snowball.totalInterestPaid);
  assert.ok(sim.interestSavedByAvalanche > 0);
  assert.equal(sim.recommendedStrategy, 'avalanche');
});

test('projectGoalMonths projects compounding growth accurately', () => {
  const proj = projectGoalMonths({
    target_amount: 20_000_000,
    current_amount: 10_000_000,
    monthly_contribution: 1_000_000,
    annual_yield_pct: 6
  });
  assert.ok(proj.months !== null && proj.months > 0 && proj.months <= 10);
  assert.ok(proj.projectedMonth !== null);
});

test('overview health score, sandbox seed, and local CFO advisor', async () => {
  const db = createDatabase(':memory:');
  const app = createApp(db);

  const reg = await app.request('/api/auth/register', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: 'Bima', email: 'bima@example.com', password: 'password123' })
  });
  const cookie = getCookie(reg);
  const userId = ((await reg.json()) as { user: { id: string } }).user.id;

  // Empty state first
  const emptyOv = computeOverview(db, userId);
  assert.equal(emptyOv.hasData, false);
  assert.equal(emptyOv.healthScore, 0);

  // Seed simulation data
  const seedRes = await app.request('/api/sandbox/seed', {
    method: 'POST',
    headers: { 'X-Requested-With': 'KasLaras', Cookie: cookie }
  });
  assert.equal(seedRes.status, 200);

  const seededOv = computeOverview(db, userId);
  assert.equal(seededOv.hasData, true);
  assert.ok(seededOv.healthScore > 0 && seededOv.healthScore <= 100);
  assert.equal(seededOv.pillars.length, 5);

  const reply = answerLocalFinanceQuery(db, userId, 'Bagaimana strategi lunas utang saya?');
  assert.ok(reply.includes('Avalanche'));
  assert.ok(reply.includes('Snowball'));

  db.close();
});
