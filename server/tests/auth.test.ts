import test from 'node:test';
import assert from 'node:assert/strict';
import { createDatabase } from '../db/database.js';
import { createApp } from '../app.js';

function extractCookie(setCookieHeader: string | null): string {
  assert.ok(setCookieHeader, 'Expected Set-Cookie header');
  const pair = setCookieHeader.split(';')[0];
  assert.ok(pair, 'Expected cookie pair');
  return pair;
}

test('auth lifecycle: register, me, csrf guard, wrong password, password rotation', async () => {
  const db = createDatabase(':memory:');
  const app = createApp(db);

  // 1. Register user
  const regRes = await app.request('/api/auth/register', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name: 'Raka Pratama',
      email: 'raka@example.com',
      password: 'sandi-kuat-123',
      monthlyIncome: 15000000
    })
  });
  assert.equal(regRes.status, 201);
  const regJson = (await regRes.json()) as { user: { email: string; monthlyIncome: number } };
  assert.equal(regJson.user.email, 'raka@example.com');
  assert.equal(regJson.user.monthlyIncome, 15000000);
  const cookie = extractCookie(regRes.headers.get('set-cookie'));

  // 2. Fetch /me with session cookie
  const meRes = await app.request('/api/auth/me', {
    headers: { Cookie: cookie }
  });
  assert.equal(meRes.status, 200);
  const meJson = (await meRes.json()) as { user: { name: string } };
  assert.equal(meJson.user.name, 'Raka Pratama');

  // 3. CSRF guard rejects mutating request without JSON content-type or X-Requested-With
  const csrfRes = await app.request('/api/auth/logout', {
    method: 'POST',
    headers: { Cookie: cookie }
  });
  assert.equal(csrfRes.status, 403);

  // 4. Wrong password rejected
  const badLogin = await app.request('/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'raka@example.com', password: 'salah-password' })
  });
  assert.equal(badLogin.status, 401);

  // 5. Second login creates second session, then password change revokes other sessions
  const login2 = await app.request('/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'raka@example.com', password: 'sandi-kuat-123' })
  });
  assert.equal(login2.status, 200);
  const cookie2 = extractCookie(login2.headers.get('set-cookie'));

  const pwRes = await app.request('/api/auth/password', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: cookie2 },
    body: JSON.stringify({
      currentPassword: 'sandi-kuat-123',
      newPassword: 'sandi-baru-456'
    })
  });
  assert.equal(pwRes.status, 200);

  // Original session should now be revoked
  const oldMe = await app.request('/api/auth/me', {
    headers: { Cookie: cookie }
  });
  assert.equal(oldMe.status, 401);

  // Current session still works
  const curMe = await app.request('/api/auth/me', {
    headers: { Cookie: cookie2 }
  });
  assert.equal(curMe.status, 200);

  db.close();
});
