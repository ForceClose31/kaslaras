import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import { SCHEMA_SQL } from './schema.js';

export function createDatabase(dbPath?: string): DatabaseSync {
  const target = dbPath ?? process.env.DB_PATH ?? './.data/kaslaras.db';
  if (target !== ':memory:') {
    const dir = path.dirname(target);
    fs.mkdirSync(dir, { recursive: true });
  }

  const db = new DatabaseSync(target);
  db.exec('PRAGMA journal_mode = WAL;');
  db.exec('PRAGMA foreign_keys = ON;');
  db.exec('PRAGMA busy_timeout = 5000;');
  db.exec(SCHEMA_SQL);
  return db;
}

let sharedDb: DatabaseSync | null = null;

export function getDb(): DatabaseSync {
  if (!sharedDb) {
    sharedDb = createDatabase();
  }
  return sharedDb;
}
