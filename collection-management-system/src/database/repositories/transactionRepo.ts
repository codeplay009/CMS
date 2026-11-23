import { getDatabase } from '../sqlite';
import { Transaction } from '../../shared/types';
import { generateUUID } from '../../utils/uuid';

export async function saveLocalTransaction(tx: Transaction): Promise<void> {
  const db = await getDatabase();

  await db.withTransactionAsync(async () => {
    // 1. Insert into transactions table
    await db.runAsync(
      `INSERT INTO transactions (
        id, member_id, type, amount_paise, transaction_date, business_date,
        status, description, reference_transaction_id, created_by,
        created_by_name, device_id, idempotency_key, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        status = excluded.status,
        description = excluded.description;`,
      [
        tx.id,
        tx.memberId,
        tx.type,
        tx.amountPaise,
        tx.transactionDate,
        tx.businessDate,
        tx.status,
        tx.description || null,
        tx.referenceTransactionId || null,
        tx.createdBy,
        tx.createdByName || null,
        tx.deviceId || null,
        tx.idempotencyKey || tx.id,
        tx.createdAt,
      ]
    );

    // 2. Add to sync_queue
    const syncQueueId = generateUUID();
    await db.runAsync(
      `INSERT INTO sync_queue (id, action, payload, retry_count, status, created_at)
       VALUES (?, ?, ?, 0, 'pending', ?)`,
      [syncQueueId, 'CREATE_TRANSACTION', JSON.stringify(tx), new Date().toISOString()]
    );

    // 3. Atomically update local member's balance if posted
    if (tx.status === 'posted') {
      let balanceDelta = 0;
      let depositDelta = 0;
      let withdrawalDelta = 0;

      if (tx.type === 'deposit') {
        balanceDelta = tx.amountPaise;
        depositDelta = tx.amountPaise;
      } else if (tx.type === 'withdrawal') {
        balanceDelta = -tx.amountPaise;
        withdrawalDelta = tx.amountPaise;
      }

      await db.runAsync(
        `UPDATE members
         SET current_balance_paise = current_balance_paise + ?,
             total_deposits_paise = total_deposits_paise + ?,
             total_withdrawals_paise = total_withdrawals_paise + ?,
             updated_at = ?
         WHERE id = ?`,
        [balanceDelta, depositDelta, withdrawalDelta, new Date().toISOString(), tx.memberId]
      );
    }
  });
}

export async function upsertTransactions(txList: Transaction[]): Promise<void> {
  if (!txList || txList.length === 0) return;
  const db = await getDatabase();

  await db.withTransactionAsync(async () => {
    for (const tx of txList) {
      const now = new Date().toISOString();
      await db.runAsync(
        `INSERT INTO transactions (
          id, member_id, type, amount_paise, transaction_date, business_date,
          status, description, reference_transaction_id, created_by,
          created_by_name, device_id, idempotency_key, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET
          status = excluded.status,
          amount_paise = excluded.amount_paise,
          description = excluded.description,
          updated_at = excluded.updated_at;`,
        [
          tx.id,
          tx.memberId,
          tx.type,
          tx.amountPaise,
          tx.transactionDate || now,
          tx.businessDate || tx.transactionDate?.substring(0, 10) || now.substring(0, 10),
          tx.status || 'posted',
          tx.description || null,
          tx.referenceTransactionId || null,
          tx.createdBy || 'system',
          tx.createdByName || null,
          tx.deviceId || null,
          tx.idempotencyKey || tx.id,
          tx.createdAt || tx.transactionDate || now,
          tx.updatedAt || now,
        ]
      );
    }
  });
}

export async function getTransactionsWithFilter(params: {
  memberId?: string;
  type?: string;
  businessDate?: string;
  startDate?: string;
  endDate?: string;
}): Promise<Transaction[]> {
  const db = await getDatabase();
  const conditions: string[] = [];
  const args: any[] = [];

  if (params.memberId) {
    conditions.push('member_id = ?');
    args.push(params.memberId);
  }
  if (params.type) {
    conditions.push('type = ?');
    args.push(params.type);
  }
  if (params.businessDate) {
    conditions.push('(business_date = ? OR transaction_date LIKE ?)');
    args.push(params.businessDate, `${params.businessDate}%`);
  } else {
    if (params.startDate) {
      conditions.push('(business_date >= ? OR transaction_date >= ?)');
      args.push(params.startDate, params.startDate);
    }
    if (params.endDate) {
      const endStr = params.endDate.length === 10 ? `${params.endDate}T23:59:59.999Z` : params.endDate;
      conditions.push('(business_date <= ? OR transaction_date <= ?)');
      args.push(params.endDate, endStr);
    }
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  const rows = await db.getAllAsync<any>(
    `SELECT * FROM transactions ${whereClause} ORDER BY transaction_date DESC LIMIT 500`,
    args
  );

  return rows.map((r) => ({
    id: r.id,
    memberId: r.member_id,
    type: r.type,
    amountPaise: r.amount_paise,
    transactionDate: r.transaction_date,
    businessDate: r.business_date,
    status: r.status,
    description: r.description,
    referenceTransactionId: r.reference_transaction_id,
    createdBy: r.created_by,
    createdByName: r.created_by_name,
    deviceId: r.device_id,
    idempotencyKey: r.idempotency_key,
    createdAt: r.created_at,
    updatedAt: r.updated_at || r.created_at,
  }));
}

export async function getPendingSyncItems(): Promise<{ id: string; action: string; payload: any }[]> {
  const db = await getDatabase();
  const rows = await db.getAllAsync<any>(
    "SELECT * FROM sync_queue WHERE status = 'pending' ORDER BY created_at ASC"
  );

  return rows.map((r) => ({
    id: r.id,
    action: r.action,
    payload: JSON.parse(r.payload),
  }));
}

export async function markSyncQueueProcessed(queueId: string): Promise<void> {
  const db = await getDatabase();
  await db.runAsync("UPDATE sync_queue SET status = 'synced' WHERE id = ?", [queueId]);
}

export async function markSyncQueueFailed(queueId: string, error: string): Promise<void> {
  const db = await getDatabase();
  await db.runAsync(
    "UPDATE sync_queue SET status = 'failed', retry_count = retry_count + 1, last_error = ? WHERE id = ?",
    [error, queueId]
  );
}

export async function getPendingCount(): Promise<number> {
  const db = await getDatabase();
  const res = await db.getFirstAsync<{ count: number }>(
    "SELECT count(*) as count FROM sync_queue WHERE status = 'pending'"
  );
  return res?.count || 0;
}
