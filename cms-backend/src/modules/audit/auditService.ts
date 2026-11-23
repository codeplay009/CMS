import { getCollection } from '../../database/mongo';
import { v4 as uuidv4 } from 'uuid';

export interface AuditLogEntry {
  userId: string;
  userRole: string;
  action: string;
  entityType: string;
  entityId: string;
  previousValues?: any;
  newValues?: any;
  deviceId?: string;
  ipAddress?: string;
}

export async function recordAuditLog(entry: AuditLogEntry): Promise<void> {
  try {
    const logs = getCollection('audit_logs');
    await logs.insertOne({
      _id: uuidv4() as any,
      ...entry,
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    console.error('[Audit Log] Failed to record audit log:', error);
  }
}
