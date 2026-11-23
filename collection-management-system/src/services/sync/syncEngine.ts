import { apiRequest } from '../api/client';
import {
  getPendingSyncItems,
  markSyncQueueProcessed,
  markSyncQueueFailed,
  upsertTransactions,
} from '../../database/repositories/transactionRepo';
import { upsertMembers } from '../../database/repositories/memberRepo';
import { getDatabase } from '../../database/sqlite';
import { SyncPushResult, SyncPullResponse } from '../../shared/types';

export interface SyncStatus {
  isSyncing: boolean;
  lastSyncTime: string | null;
  pendingCount: number;
  lastError: string | null;
}

export async function runFullSync(): Promise<{ success: boolean; pushed: number; pulled: number; error?: string }> {
  try {
    // 1. Push Phase
    const pendingItems = await getPendingSyncItems();
    let pushedCount = 0;

    if (pendingItems.length > 0) {
      const transactionsToPush = pendingItems
        .filter((item) => item.action === 'CREATE_TRANSACTION')
        .map((item) => item.payload);

      const pushRes = await apiRequest<SyncPushResult>('/api/sync/push', {
        method: 'POST',
        body: JSON.stringify({
          deviceId: 'mobile-app',
          transactions: transactionsToPush,
        }),
      });

      if (pushRes.success && pushRes.data) {
        const accepted = new Set(pushRes.data.acceptedIds);
        const rejected = new Map(pushRes.data.rejectedIds.map((r) => [r.id, r.reason]));

        for (const item of pendingItems) {
          const txId = item.payload.id;
          if (accepted.has(txId)) {
            await markSyncQueueProcessed(item.id);
            pushedCount++;
          } else if (rejected.has(txId)) {
            await markSyncQueueFailed(item.id, rejected.get(txId) || 'Rejected by server');
          }
        }
      } else {
        return { success: false, pushed: 0, pulled: 0, error: pushRes.message || 'Push sync failed' };
      }
    }

    // 2. Pull Phase
    const db = await getDatabase();
    const cursorRow = await db.getFirstAsync<{ value: string }>(
      "SELECT value FROM sync_metadata WHERE key = 'last_pull_timestamp'"
    );
    const sinceTimestamp = cursorRow?.value || '1970-01-01T00:00:00.000Z';

    const pullRes = await apiRequest<SyncPullResponse>(`/api/sync/pull?since=${encodeURIComponent(sinceTimestamp)}`);

    let pulledCount = 0;
    if (pullRes.success && pullRes.data) {
      const { members, transactions, serverTimestamp } = pullRes.data;

      if (members && members.length > 0) {
        await upsertMembers(members);
      }

      if (transactions && transactions.length > 0) {
        await upsertTransactions(transactions);
        pulledCount = transactions.length;
      }

      // Update cursor
      await db.runAsync(
        "INSERT INTO sync_metadata (key, value) VALUES ('last_pull_timestamp', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value",
        [serverTimestamp]
      );
    }

    return { success: true, pushed: pushedCount, pulled: pulledCount };
  } catch (error: any) {
    return { success: false, pushed: 0, pulled: 0, error: error.message || 'Sync failed' };
  }
}
