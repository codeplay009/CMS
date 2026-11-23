import * as SQLite from 'expo-sqlite';

let dbInstance: SQLite.SQLiteDatabase | null = null;

export async function getDatabase(): Promise<SQLite.SQLiteDatabase> {
  if (dbInstance) return dbInstance;

  dbInstance = await SQLite.openDatabaseAsync('cms.db');

  // Enable foreign keys and WAL mode for high reliability
  await dbInstance.execAsync('PRAGMA foreign_keys = ON;');
  await dbInstance.execAsync('PRAGMA journal_mode = WAL;');

  await initSchema(dbInstance);
  return dbInstance;
}

async function initSchema(db: SQLite.SQLiteDatabase): Promise<void> {
  await db.execAsync(`
    CREATE TABLE IF NOT EXISTS cached_session (
      user_id TEXT PRIMARY KEY,
      username TEXT NOT NULL,
      full_name TEXT NOT NULL,
      role TEXT NOT NULL,
      status TEXT NOT NULL,
      last_active_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS members (
      id TEXT PRIMARY KEY,
      member_code TEXT NOT NULL UNIQUE,
      full_name TEXT NOT NULL,
      phone_number TEXT NOT NULL,
      address TEXT NOT NULL,
      joining_date TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'active',
      current_balance_paise INTEGER NOT NULL DEFAULT 0,
      total_deposits_paise INTEGER NOT NULL DEFAULT 0,
      total_withdrawals_paise INTEGER NOT NULL DEFAULT 0,
      total_interest_paise INTEGER NOT NULL DEFAULT 0,
      version INTEGER NOT NULL DEFAULT 1,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS transactions (
      id TEXT PRIMARY KEY,
      member_id TEXT NOT NULL,
      type TEXT NOT NULL,
      amount_paise INTEGER NOT NULL,
      transaction_date TEXT NOT NULL,
      business_date TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'posted',
      description TEXT,
      reference_transaction_id TEXT,
      created_by TEXT NOT NULL,
      created_by_name TEXT,
      device_id TEXT,
      idempotency_key TEXT UNIQUE,
      created_at TEXT NOT NULL,
      updated_at TEXT,
      FOREIGN KEY (member_id) REFERENCES members(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS sync_queue (
      id TEXT PRIMARY KEY,
      action TEXT NOT NULL,
      payload TEXT NOT NULL,
      retry_count INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'pending',
      last_error TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS sync_metadata (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_members_code ON members(member_code);
    CREATE INDEX IF NOT EXISTS idx_members_status ON members(status);
    CREATE INDEX IF NOT EXISTS idx_tx_member ON transactions(member_id);
    CREATE INDEX IF NOT EXISTS idx_tx_business_date ON transactions(business_date);
    CREATE INDEX IF NOT EXISTS idx_tx_type ON transactions(type);
    CREATE INDEX IF NOT EXISTS idx_sync_queue_status ON sync_queue(status);
  `);

  try {
    await db.execAsync('ALTER TABLE transactions ADD COLUMN updated_at TEXT;');
    // Column to store admin edit reason for past deposits
    try {
      await db.execAsync('ALTER TABLE transactions ADD COLUMN edit_reason TEXT;');
    } catch {
      // Column may already exist
    }
  } catch {
    // Column already exists
  }
}
