import { MongoClient, Db, Collection } from 'mongodb';
import { config } from '../config';

let client: MongoClient | null = null;
let db: Db | null = null;

export async function connectToDatabase(): Promise<Db> {
  if (db) return db;

  client = new MongoClient(config.mongoUri);
  await client.connect();
  db = client.db();

  console.log(`[Database] Connected to MongoDB database: ${db.databaseName}`);
  await setupIndexes(db);
  return db;
}

export function getDatabase(): Db {
  if (!db) {
    throw new Error('Database not initialized. Call connectToDatabase() first.');
  }
  return db;
}

export function getCollection<T extends import('mongodb').Document = import('mongodb').Document>(name: string): Collection<T> {
  return getDatabase().collection<T>(name);
}

async function setupIndexes(database: Db): Promise<void> {
  // users
  await database.collection('users').createIndex({ username: 1 }, { unique: true });

  // members
  await database.collection('members').createIndex({ memberCode: 1 }, { unique: true });
  await database.collection('members').createIndex({ status: 1 });
  await database.collection('members').createIndex({ updatedAt: -1 });

  // transactions
  await database.collection('transactions').createIndex({ idempotencyKey: 1 }, { unique: true, sparse: true });
  await database.collection('transactions').createIndex({ memberId: 1, transactionDate: -1 });
  await database.collection('transactions').createIndex({ businessDate: 1, type: 1 });
  await database.collection('transactions').createIndex({ status: 1 });
  await database.collection('transactions').createIndex({ createdAt: -1 });

  // interest_entries
  await database.collection('interest_entries').createIndex({ memberId: 1, entryDate: -1 });

  // audit_logs
  await database.collection('audit_logs').createIndex({ timestamp: -1 });
  await database.collection('audit_logs').createIndex({ entityType: 1, entityId: 1 });

  // device_sessions
  await database.collection('device_sessions').createIndex({ userId: 1, deviceId: 1 });
  await database.collection('device_sessions').createIndex({ refreshTokenHash: 1 });
}
