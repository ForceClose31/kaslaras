import type { MiddlewareHandler } from 'hono';

const MUTATING_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

export const securityHeaders: MiddlewareHandler = async (c, next) => {
  await next();
  c.header('X-Content-Type-Options', 'nosniff');
  c.header('X-Frame-Options', 'DENY');
  c.header('Referrer-Policy', 'strict-origin-when-cross-origin');
  c.header('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  c.header(
    'Content-Security-Policy',
    [
      "default-src 'self'",
      "script-src 'self' 'unsafe-inline'",
      "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
      "font-src 'self' https://fonts.gstatic.com data:",
      "img-src 'self' data: blob:",
      "connect-src 'self'",
      "frame-ancestors 'none'",
      "base-uri 'self'",
      "form-action 'self'"
    ].join('; ')
  );
};

export const csrfProtection: MiddlewareHandler = async (c, next) => {
  if (!MUTATING_METHODS.has(c.req.method)) {
    return next();
  }

  const origin = c.req.header('origin');
  const host = c.req.header('host');
  if (origin && host) {
    try {
      const originHost = new URL(origin).host;
      if (originHost !== host) {
        return c.json({ error: 'Permintaan lintas origin ditolak.' }, 403);
      }
    } catch {
      return c.json({ error: 'Header origin tidak valid.' }, 403);
    }
  }

  const contentType = c.req.header('content-type') ?? '';
  const customHeader = c.req.header('x-requested-with');
  const isJson = contentType.includes('application/json');
  const isMultipart = contentType.includes('multipart/form-data');
  if (!isJson && !isMultipart && customHeader !== 'KasLaras') {
    return c.json({ error: 'Header keamanan permintaan tidak valid.' }, 403);
  }

  return next();
};

interface RateBucket {
  timestamps: number[];
}

export function createRateLimiter(options: { windowMs: number; max: number; keyPrefix: string }): MiddlewareHandler {
  const store = new Map<string, RateBucket>();

  return async (c, next) => {
    const forwarded = c.req.header('x-forwarded-for')?.split(',')[0]?.trim();
    const ip = forwarded || c.req.header('x-real-ip') || 'local';
    const key = `${options.keyPrefix}:${ip}`;
    const now = Date.now();
    const cutoff = now - options.windowMs;

    const entry = store.get(key) ?? { timestamps: [] };
    entry.timestamps = entry.timestamps.filter((t) => t > cutoff);

    if (entry.timestamps.length >= options.max) {
      return c.json(
        { error: 'Terlalu banyak percobaan. Silakan tunggu beberapa saat.' },
        429
      );
    }

    entry.timestamps.push(now);
    store.set(key, entry);

    if (store.size > 2000) {
      for (const [k, v] of store.entries()) {
        if (v.timestamps.every((t) => t <= cutoff)) store.delete(k);
      }
    }

    return next();
  };
}
