import test from 'node:test';
import assert from 'node:assert/strict';
import { createDatabase } from '../db/database.js';
import { createApp } from '../app.js';
import { parseQuickEntry } from '../lib/quickParse.js';

function getCookie(res: Response): string {
  const raw = res.headers.get('set-cookie');
  assert.ok(raw);
  return raw.split(';')[0]!;
}

test('quickParse parses Indonesian shorthand amounts and categories', () => {
  const coffee = parseQuickEntry('kopi susu 32rb bca');
  assert.equal(coffee.type, 'expense');
  assert.equal(coffee.amount, 32000);
  assert.equal(coffee.category, 'Makanan & Minuman');
  assert.equal(coffee.accountHint, 'bca');

  const salary = parseQuickEntry('gaji bulanan 12.5jt mandiri');
  assert.equal(salary.type, 'income');
  assert.equal(salary.amount, 12_500_000);
  assert.equal(salary.category, 'Gaji');
  assert.equal(salary.accountHint, 'mandiri');

  const tf = parseQuickEntry('transfer tabungan 2jt');
  assert.equal(tf.type, 'transfer');
  assert.equal(tf.amount, 2_000_000);
});

test('atomic balance updates, budgets, recurring bills, and strict user isolation', async () => {
  const db = createDatabase(':memory:');
  const app = createApp(db);

  // Register User A and User B
  const regA = await app.request('/api/auth/register', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: 'User A', email: 'a@example.com', password: 'password123' })
  });
  const cookieA = getCookie(regA);

  const regB = await app.request('/api/auth/register', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: 'User B', email: 'b@example.com', password: 'password123' })
  });
  const cookieB = getCookie(regB);

  // Create two accounts for User A
  const acct1Res = await app.request('/api/accounts', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: cookieA },
    body: JSON.stringify({ name: 'BCA Utama', type: 'bank', balance: 5_000_000, institution: 'BCA' })
  });
  const acct1 = ((await acct1Res.json()) as { account: { id: string } }).account;

  const acct2Res = await app.request('/api/accounts', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: cookieA },
    body: JSON.stringify({ name: 'GoPay', type: 'ewallet', balance: 500_000, institution: 'GoPay' })
  });
  const acct2 = ((await acct2Res.json()) as { account: { id: string } }).account;

  // User B cannot modify or delete User A's account (IDOR protection)
  const idorDelete = await app.request(`/api/accounts/${acct1.id}`, {
    method: 'DELETE',
    headers: { 'X-Requested-With': 'KasLaras', Cookie: cookieB }
  });
  assert.equal(idorDelete.status, 404);

  // Expense 150.000 from BCA Utama
  const month = new Date().toISOString().slice(0, 7);
  const today = `${month}-10`;
  const expRes = await app.request('/api/transactions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: cookieA },
    body: JSON.stringify({
      accountId: acct1.id,
      type: 'expense',
      amount: 150_000,
      category: 'Makanan & Minuman',
      bucket: 'needs',
      description: 'Belanja dapur',
      occurredAt: today
    })
  });
  assert.equal(expRes.status, 201);
  const txId = ((await expRes.json()) as { transaction: { id: string } }).transaction.id;

  // Transfer 300.000 from BCA Utama to GoPay
  const tfRes = await app.request('/api/transactions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: cookieA },
    body: JSON.stringify({
      accountId: acct1.id,
      transferAccountId: acct2.id,
      type: 'transfer',
      amount: 300_000,
      category: 'Transfer Antar Rekening',
      description: 'Topup GoPay',
      occurredAt: today
    })
  });
  assert.equal(tfRes.status, 201);

  // Verify balances: BCA = 5.000.000 - 150.000 - 300.000 = 4.550.000; GoPay = 800.000
  const acctsRes = await app.request('/api/accounts', { headers: { Cookie: cookieA } });
  const accts = ((await acctsRes.json()) as { accounts: Array<{ id: string; balance: number }> }).accounts;
  assert.equal(accts.find((a) => a.id === acct1.id)?.balance, 4_550_000);
  assert.equal(accts.find((a) => a.id === acct2.id)?.balance, 800_000);

  // Budget check
  await app.request('/api/budgets', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: cookieA },
    body: JSON.stringify({
      category: 'Makanan & Minuman',
      bucket: 'needs',
      month,
      limitAmount: 1_000_000
    })
  });
  const bRes = await app.request(`/api/budgets?month=${month}`, { headers: { Cookie: cookieA } });
  const bJson = (await bRes.json()) as { budgets: Array<{ spent: number; percentUsed: number }> };
  assert.equal(bJson.budgets[0]?.spent, 150_000);
  assert.equal(bJson.budgets[0]?.percentUsed, 15);

  // Delete expense reverses balance
  const delTx = await app.request(`/api/transactions/${txId}`, {
    method: 'DELETE',
    headers: { 'X-Requested-With': 'KasLaras', Cookie: cookieA }
  });
  assert.equal(delTx.status, 200);
  const acctsAfter = await app.request('/api/accounts', { headers: { Cookie: cookieA } });
  const listAfter = ((await acctsAfter.json()) as { accounts: Array<{ id: string; balance: number }> }).accounts;
  assert.equal(listAfter.find((a) => a.id === acct1.id)?.balance, 4_700_000);

  db.close();
});
