import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { Pool } from 'pg';
import type express from 'express';

export type StorageMode = 'postgresql' | 'local-sqlite' | 'ephemeral-warning';

export interface PersistenceStatus {
  ok: boolean;
  storageMode: StorageMode;
  persistent: boolean;
  databaseConfigured: boolean;
  version: number;
  dbSizeBytes: number;
  lastSyncedAt: string | null;
  lastError: string | null;
  backupCount: number;
}

const DATA_DIR = path.resolve(process.cwd(), 'data');
const DB_PATH = path.join(DATA_DIR, 'shridevi_agency.db');
const SEED_DB_PATH = path.resolve(process.cwd(), 'server', 'seed-data', 'shridevi_agency.db');

let pool: Pool | null = null;
let initialized = false;
let checkpointHook: (() => void) | null = null;
let lastSyncedChecksum = '';
let currentVersion = 0;
let lastSyncedAt: string | null = null;
let lastError: string | null = null;
let backupCount = 0;
let syncQueue: Promise<void> = Promise.resolve();

function isRenderEnvironment(): boolean {
  return Boolean(process.env.RENDER || process.env.RENDER_SERVICE_ID || process.env.RENDER_EXTERNAL_URL);
}

function getDatabaseUrl(): string {
  return (process.env.DATABASE_URL || '').trim();
}

function createPgPool(connectionString: string): Pool {
  const isLocal =
    connectionString.includes('localhost') ||
    connectionString.includes('127.0.0.1') ||
    connectionString.includes('sslmode=disable');

  return new Pool({
    connectionString,
    max: 4,
    idleTimeoutMillis: 30000,
    connectionTimeoutMillis: 15000,
    ssl: isLocal ? false : { rejectUnauthorized: false },
  });
}

function sha256(buf: Buffer): string {
  return crypto.createHash('sha256').update(buf).digest('hex');
}

function removeWalFiles(): void {
  for (const suffix of ['-wal', '-shm']) {
    const p = `${DB_PATH}${suffix}`;
    if (fs.existsSync(p)) {
      try {
        fs.unlinkSync(p);
      } catch {
        // ignore
      }
    }
  }
}

export function registerSqliteCheckpointHook(fn: () => void): void {
  checkpointHook = fn;
}

/**
 * Runs BEFORE server/db.ts opens SQLite.
 * If DATABASE_URL is configured, restores the latest durable SQLite database from PostgreSQL.
 * If PostgreSQL is empty (very first boot), uploads the existing local or bundled seed DB into PostgreSQL.
 */
export async function bootstrapPersistentDatabase(): Promise<void> {
  if (initialized) return;
  initialized = true;

  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }

  const databaseUrl = getDatabaseUrl();
  if (!databaseUrl) {
    if (isRenderEnvironment()) {
      console.error(
        '[PERSISTENCE WARNING] DATABASE_URL is NOT set on Render! Local SQLite on Render Free is EPHEMERAL and will reset on restart. Attach a Render PostgreSQL database (DATABASE_URL) immediately.'
      );
    } else {
      console.log('[Persistence] Running in local SQLite mode (no DATABASE_URL set).');
    }
    if (!fs.existsSync(DB_PATH) && fs.existsSync(SEED_DB_PATH)) {
      fs.copyFileSync(SEED_DB_PATH, DB_PATH);
    }
    return;
  }

  pool = createPgPool(databaseUrl);

  const client = await pool.connect();
  try {
    await client.query(`
      CREATE TABLE IF NOT EXISTS sda_persistent_db (
        id INTEGER PRIMARY KEY CHECK (id = 1),
        db_bytes BYTEA NOT NULL,
        checksum TEXT NOT NULL,
        version BIGINT NOT NULL DEFAULT 1,
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
    `);

    await client.query(`
      CREATE TABLE IF NOT EXISTS sda_persistent_db_backups (
        version BIGINT PRIMARY KEY,
        db_bytes BYTEA NOT NULL,
        checksum TEXT NOT NULL,
        reason TEXT NOT NULL DEFAULT 'auto',
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
    `);

    const res = await client.query<{
      db_bytes: Buffer;
      checksum: string;
      version: string;
      updated_at: Date;
    }>('SELECT db_bytes, checksum, version, updated_at FROM sda_persistent_db WHERE id = 1');

    if (res.rows.length > 0 && res.rows[0].db_bytes && res.rows[0].db_bytes.length > 0) {
      const row = res.rows[0];
      removeWalFiles();
      const tmpPath = `${DB_PATH}.restore.tmp`;
      fs.writeFileSync(tmpPath, row.db_bytes);
      fs.renameSync(tmpPath, DB_PATH);

      lastSyncedChecksum = row.checksum || sha256(row.db_bytes);
      currentVersion = Number(row.version) || 1;
      lastSyncedAt =
        row.updated_at instanceof Date ? row.updated_at.toISOString() : String(row.updated_at);
      console.log(
        `[Persistence] Restored durable database v${currentVersion} (${row.db_bytes.length} bytes) from PostgreSQL.`
      );
    } else {
      // First-time initialization of PostgreSQL store: seed from existing local DB or bundled snapshot
      if (!fs.existsSync(DB_PATH) && fs.existsSync(SEED_DB_PATH)) {
        fs.copyFileSync(SEED_DB_PATH, DB_PATH);
      }
      if (fs.existsSync(DB_PATH)) {
        const buf = fs.readFileSync(DB_PATH);
        const sum = sha256(buf);
        const ins = await client.query<{ version: string; updated_at: Date }>(
          `INSERT INTO sda_persistent_db (id, db_bytes, checksum, version, updated_at)
           VALUES (1, $1, $2, 1, NOW())
           ON CONFLICT (id) DO NOTHING
           RETURNING version, updated_at`,
          [buf, sum]
        );
        if (ins.rows.length > 0) {
          await client.query(
            `INSERT INTO sda_persistent_db_backups (version, db_bytes, checksum, reason)
             VALUES (1, $1, $2, 'initial-migration')
             ON CONFLICT (version) DO NOTHING`,
            [buf, sum]
          );
          lastSyncedChecksum = sum;
          currentVersion = Number(ins.rows[0].version) || 1;
          lastSyncedAt =
            ins.rows[0].updated_at instanceof Date
              ? ins.rows[0].updated_at.toISOString()
              : String(ins.rows[0].updated_at);
          console.log(
            `[Persistence] Initialized PostgreSQL durable store with v${currentVersion} (${buf.length} bytes).`
          );
        }
      }
    }

    const cntRes = await client.query<{ c: string }>(
      'SELECT COUNT(*)::text AS c FROM sda_persistent_db_backups'
    );
    backupCount = Number(cntRes.rows[0]?.c || 0);
    lastError = null;
  } finally {
    client.release();
  }
}

async function performSyncNow(reason: string): Promise<void> {
  if (!pool) return;

  if (checkpointHook) {
    checkpointHook();
  }

  if (!fs.existsSync(DB_PATH)) return;
  const buf = fs.readFileSync(DB_PATH);
  if (buf.length === 0) return;

  const sum = sha256(buf);
  if (sum === lastSyncedChecksum) {
    return;
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const up = await client.query<{ version: string; updated_at: Date }>(
      `INSERT INTO sda_persistent_db (id, db_bytes, checksum, version, updated_at)
       VALUES (1, $1, $2, 1, NOW())
       ON CONFLICT (id) DO UPDATE SET
         db_bytes = EXCLUDED.db_bytes,
         checksum = EXCLUDED.checksum,
         version = sda_persistent_db.version + 1,
         updated_at = NOW()
       RETURNING version, updated_at`,
      [buf, sum]
    );
    const nextVersion = Number(up.rows[0]?.version || currentVersion + 1);
    const updatedAtIso =
      up.rows[0]?.updated_at instanceof Date
        ? up.rows[0].updated_at.toISOString()
        : new Date().toISOString();

    // Rolling point-in-time backup every 10 writes or on explicit backup/restore/shutdown
    const shouldBackup =
      nextVersion <= 3 ||
      nextVersion % 10 === 0 ||
      reason.includes('backup') ||
      reason.includes('shutdown');

    if (shouldBackup) {
      await client.query(
        `INSERT INTO sda_persistent_db_backups (version, db_bytes, checksum, reason)
         VALUES ($1, $2, $3, $4)
         ON CONFLICT (version) DO NOTHING`,
        [nextVersion, buf, sum, reason.slice(0, 120)]
      );
      await client.query(
        `DELETE FROM sda_persistent_db_backups
         WHERE version NOT IN (
           SELECT version FROM sda_persistent_db_backups ORDER BY version DESC LIMIT 15
         )`
      );
      const cntRes = await client.query<{ c: string }>(
        'SELECT COUNT(*)::text AS c FROM sda_persistent_db_backups'
      );
      backupCount = Number(cntRes.rows[0]?.c || 0);
    }

    await client.query('COMMIT');
    lastSyncedChecksum = sum;
    currentVersion = nextVersion;
    lastSyncedAt = updatedAtIso;
    lastError = null;
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    lastError = err instanceof Error ? err.message : String(err);
    console.error('[Persistence] Sync to PostgreSQL failed:', lastError);
    throw err;
  } finally {
    client.release();
  }
}

/**
 * Serialized durable flush of SQLite -> PostgreSQL.
 * Safe under concurrent API requests.
 */
export function syncDatabaseToPostgres(reason = 'mutation'): Promise<void> {
  if (!pool) return Promise.resolve();
  const next = syncQueue.then(() => performSyncNow(reason));
  // Keep queue alive even if a single sync fails
  syncQueue = next.catch(() => {});
  return next;
}

/**
 * Express middleware that intercepts all mutating /api/* requests and awaits
 * durable PostgreSQL persistence BEFORE sending the JSON response to the browser.
 */
export function createWriteThroughPersistenceMiddleware(): express.RequestHandler {
  return (req, res, next) => {
    const method = req.method.toUpperCase();
    const isMutation =
      method === 'POST' || method === 'PUT' || method === 'PATCH' || method === 'DELETE';

    if (!pool || !isMutation || !req.path.startsWith('/api/')) {
      return next();
    }

    const origJson = res.json.bind(res);
    let synced = false;

    res.json = ((body: unknown) => {
      if (synced || res.statusCode >= 400) {
        return origJson(body);
      }
      synced = true;
      syncDatabaseToPostgres(`${method} ${req.path}`)
        .then(() => {
          origJson(body);
        })
        .catch(() => {
          if (!res.headersSent) {
            res.status(503);
            origJson({
              error: 'Failed to persist changes to PostgreSQL database. Please try again.',
            });
          }
        });
      return res;
    }) as typeof res.json;

    next();
  };
}

export function getPersistenceStatus(): PersistenceStatus {
  const databaseConfigured = Boolean(getDatabaseUrl());
  const storageMode: StorageMode = databaseConfigured
    ? 'postgresql'
    : isRenderEnvironment()
    ? 'ephemeral-warning'
    : 'local-sqlite';

  let dbSizeBytes = 0;
  try {
    if (fs.existsSync(DB_PATH)) {
      dbSizeBytes = fs.statSync(DB_PATH).size;
    }
  } catch {
    // ignore
  }

  return {
    ok: storageMode !== 'ephemeral-warning' && !lastError,
    storageMode,
    persistent: storageMode === 'postgresql' || storageMode === 'local-sqlite',
    databaseConfigured,
    version: currentVersion,
    dbSizeBytes,
    lastSyncedAt,
    lastError,
    backupCount,
  };
}

export async function shutdownPersistentStorage(): Promise<void> {
  if (!pool) return;
  try {
    await syncDatabaseToPostgres('shutdown');
  } catch {
    // already logged
  }
  await pool.end().catch(() => {});
  pool = null;
}
