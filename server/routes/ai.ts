import { Hono } from 'hono';
import crypto from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import { z } from 'zod';
import { createAuthMiddleware, type AuthUser } from '../middleware/auth.js';
import { createRateLimiter } from '../middleware/security.js';
import { decryptSecret, encryptSecret } from '../lib/crypto.js';
import {
  answerLocalFinanceQuery,
  buildLocalCfoMemo,
  computeOverview
} from '../lib/financeEngine.js';

const chatSchema = z.object({
  message: z.string().trim().min(1, 'Pertanyaan tidak boleh kosong').max(2000)
});

const settingsSchema = z.object({
  providerLabel: z.string().trim().max(60).optional().default('OpenAI-Compatible'),
  baseUrl: z.string().trim().max(240).optional().default(''),
  model: z.string().trim().max(80).optional().default(''),
  apiKey: z.string().trim().max(300).optional(),
  clearApiKey: z.boolean().optional(),
  shareSnapshot: z.boolean().optional().default(true)
});

export function createAiRoutes(db: DatabaseSync) {
  const app = new Hono<{ Variables: { user: AuthUser } }>();
  app.use('*', createAuthMiddleware(db));
  const aiLimiter = createRateLimiter({ windowMs: 60 * 1000, max: 20, keyPrefix: 'ai' });

  app.get('/memo', (c) => {
    const user = c.get('user');
    return c.json({ memo: buildLocalCfoMemo(db, user.id) });
  });

  app.get('/messages', (c) => {
    const user = c.get('user');
    const messages = db
      .prepare('SELECT id, role, content, mode, created_at FROM ai_messages WHERE user_id = ? ORDER BY created_at ASC')
      .all(user.id);
    return c.json({ messages });
  });

  app.delete('/messages', (c) => {
    const user = c.get('user');
    db.prepare('DELETE FROM ai_messages WHERE user_id = ?').run(user.id);
    return c.json({ ok: true });
  });

  app.get('/settings', (c) => {
    const user = c.get('user');
    const row = db
      .prepare('SELECT provider_label, base_url, model, encrypted_api_key, share_snapshot FROM ai_settings WHERE user_id = ?')
      .get(user.id) as
      | {
          provider_label: string;
          base_url: string;
          model: string;
          encrypted_api_key: string;
          share_snapshot: number;
        }
      | undefined;

    return c.json({
      settings: {
        providerLabel: row?.provider_label ?? 'OpenAI-Compatible',
        baseUrl: row?.base_url ?? '',
        model: row?.model ?? '',
        hasApiKey: Boolean(row?.encrypted_api_key),
        shareSnapshot: row ? Boolean(row.share_snapshot) : true
      }
    });
  });

  app.put('/settings', async (c) => {
    const user = c.get('user');
    const body = await c.req.json().catch(() => null);
    const parsed = settingsSchema.safeParse(body);
    if (!parsed.success) {
      return c.json({ error: 'Pengaturan AI tidak valid.' }, 400);
    }

    const d = parsed.data;
    if (d.baseUrl && !/^https?:\/\//i.test(d.baseUrl)) {
      return c.json({ error: 'Base URL harus dimulai dengan http:// atau https://' }, 400);
    }

    const existing = db
      .prepare('SELECT encrypted_api_key FROM ai_settings WHERE user_id = ?')
      .get(user.id) as { encrypted_api_key: string } | undefined;

    let encryptedKey = existing?.encrypted_api_key ?? '';
    if (d.clearApiKey) encryptedKey = '';
    else if (d.apiKey) encryptedKey = encryptSecret(d.apiKey);

    const now = new Date().toISOString();
    db.prepare(
      `INSERT INTO ai_settings (user_id, provider_label, base_url, model, encrypted_api_key, share_snapshot, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(user_id) DO UPDATE SET
         provider_label = excluded.provider_label,
         base_url = excluded.base_url,
         model = excluded.model,
         encrypted_api_key = excluded.encrypted_api_key,
         share_snapshot = excluded.share_snapshot,
         updated_at = excluded.updated_at`
    ).run(user.id, d.providerLabel, d.baseUrl, d.model, encryptedKey, d.shareSnapshot ? 1 : 0, now);

    return c.json({ ok: true, hasApiKey: Boolean(encryptedKey) });
  });

  app.post('/chat', aiLimiter, async (c) => {
    const user = c.get('user');
    const body = await c.req.json().catch(() => null);
    const parsed = chatSchema.safeParse(body);
    if (!parsed.success) {
      return c.json({ error: parsed.error.issues[0]?.message ?? 'Pesan tidak valid.' }, 400);
    }

    const question = parsed.data.message;
    const nowUser = new Date().toISOString();
    const userMsgId = crypto.randomUUID();
    db.prepare(
      `INSERT INTO ai_messages (id, user_id, role, content, mode, created_at) VALUES (?, ?, 'user', ?, 'local', ?)`
    ).run(userMsgId, user.id, question, nowUser);

    const cfg = db
      .prepare('SELECT base_url, model, encrypted_api_key, share_snapshot FROM ai_settings WHERE user_id = ?')
      .get(user.id) as
      | { base_url: string; model: string; encrypted_api_key: string; share_snapshot: number }
      | undefined;

    let replyText = '';
    let mode: 'local' | 'external' = 'local';

    if (cfg?.base_url && cfg.model && cfg.encrypted_api_key) {
      try {
        const apiKey = decryptSecret(cfg.encrypted_api_key);
        const ov = cfg.share_snapshot ? computeOverview(db, user.id) : null;
        const contextPrompt = ov
          ? `Ringkasan data aktual pengguna (IDR): Kekayaan Bersih=${ov.netWorth}, Pemasukan Bulan Ini=${ov.monthlyIncome}, Pengeluaran Bulan Ini=${ov.monthlyExpense}, Utang Aktif=${ov.totalLiabilities}, Dana Darurat=${ov.emergencyRunwayMonths} bulan, Skor Kesehatan=${ov.healthScore}/100.`
          : 'Pengguna memilih tidak membagikan ringkasan saldo.';

        const endpoint = `${cfg.base_url.replace(/\/+$/, '')}/chat/completions`;
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 15000);

        const res = await fetch(endpoint, {
          method: 'POST',
          signal: controller.signal,
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${apiKey}`
          },
          body: JSON.stringify({
            model: cfg.model,
            temperature: 0.3,
            messages: [
              {
                role: 'system',
                content: `Anda adalah penasihat keuangan pribadi berbahasa Indonesia yang ringkas, objektif, dan berbasis angka. Jangan gunakan em dash. ${contextPrompt}`
              },
              { role: 'user', content: question }
            ]
          })
        });
        clearTimeout(timer);

        if (res.ok) {
          const data = (await res.json()) as { choices?: Array<{ message?: { content?: string } }> };
          const content = data.choices?.[0]?.message?.content?.trim();
          if (content) {
            replyText = content;
            mode = 'external';
          }
        }
      } catch {
        // Fall back to deterministic local financial engine on external timeout/error.
      }
    }

    if (!replyText) {
      replyText = answerLocalFinanceQuery(db, user.id, question);
      mode = 'local';
    }

    const replyId = crypto.randomUUID();
    const nowBot = new Date().toISOString();
    db.prepare(
      `INSERT INTO ai_messages (id, user_id, role, content, mode, created_at) VALUES (?, ?, 'assistant', ?, ?, ?)`
    ).run(replyId, user.id, replyText, mode, nowBot);

    return c.json({
      reply: {
        id: replyId,
        role: 'assistant',
        content: replyText,
        mode,
        created_at: nowBot
      }
    });
  });

  return app;
}
