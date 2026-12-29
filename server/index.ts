import { serve } from '@hono/node-server';
import { getDb } from './db/database.js';
import { createApp } from './app.js';

const port = Number(process.env.PORT ?? 3000);
const db = getDb();
const app = createApp(db);

serve(
  {
    fetch: app.fetch,
    port
  },
  (info) => {
    console.log(`KasLaras listening on http://localhost:${info.port}`);
  }
);
