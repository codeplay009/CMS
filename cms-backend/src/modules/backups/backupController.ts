import { Request, Response } from 'express';
import crypto from 'crypto';
import { v4 as uuidv4 } from 'uuid';
import { getCollection } from '../../database/mongo';
import { recordAuditLog } from '../audit/auditService';
import { saveBackupPayload, readBackupPayload } from '../../services/storageService';

export async function createBackup(req: Request, res: Response): Promise<void> {
  const usersCol = getCollection('users');
  const membersCol = getCollection('members');
  const transactionsCol = getCollection('transactions');
  const interestCol = getCollection('interest_entries');
  const archiveCol = getCollection('archive_metadata');

  const [users, members, transactions, interest, archives] = await Promise.all([
    usersCol.find({}, { projection: { passwordHash: 0 } }).toArray(),
    membersCol.find({}).toArray(),
    transactionsCol.find({}).toArray(),
    interestCol.find({}).toArray(),
    archiveCol.find({}, { projection: { payload: 0 } }).toArray(),
  ]);

  const backupData = {
    version: '1.0',
    timestamp: new Date().toISOString(),
    counts: {
      users: users.length,
      members: members.length,
      transactions: transactions.length,
      interestEntries: interest.length,
      archives: archives.length,
    },
    data: {
      users,
      members,
      transactions,
      interest,
      archives,
    },
  };

  const payloadStr = JSON.stringify(backupData);
  const hash = crypto.createHash('sha256').update(payloadStr).digest('hex');
  const backupId = uuidv4();

  // Save the full snapshot outside MongoDB (cold storage)
  const storageResult = await saveBackupPayload(backupId, payloadStr);

  // MongoDB stores ONLY a tiny metadata receipt (~1 KB)
  const backupsCol = getCollection('backups');
  await backupsCol.insertOne({
    _id: backupId as any,
    counts: backupData.counts,
    checksumSha256: hash,
    storageFileId: storageResult.fileId,
    storageType: storageResult.storageType,
    createdBy: req.user!.id,
    createdAt: backupData.timestamp,
  });

  await recordAuditLog({
    userId: req.user!.id,
    userRole: req.user!.role,
    action: 'CREATE_BACKUP',
    entityType: 'BACKUP',
    entityId: backupId,
    newValues: { counts: backupData.counts, checksum: hash, storageFileId: storageResult.fileId },
    ipAddress: req.ip,
  });

  res.status(201).json({
    success: true,
    data: {
      id: backupId,
      timestamp: backupData.timestamp,
      counts: backupData.counts,
      checksumSha256: hash,
      storageFileId: storageResult.fileId,
    },
  });
}

export async function getBackupsList(req: Request, res: Response): Promise<void> {
  const backupsCol = getCollection('backups');
  const list = await backupsCol
    .find({})
    .sort({ createdAt: -1 })
    .toArray();

  const formatted = list.map((b) => ({
    id: b._id.toString(),
    counts: b.counts,
    checksumSha256: b.checksumSha256,
    storageFileId: b.storageFileId,
    storageType: b.storageType,
    createdBy: b.createdBy,
    createdAt: b.createdAt,
  }));

  res.json({ success: true, data: formatted });
}

export async function restoreBackup(req: Request, res: Response): Promise<void> {
  const { id } = req.params;
  const backupsCol = getCollection('backups');
  const backup = await backupsCol.findOne({ _id: id as any });

  if (!backup) {
    res.status(404).json({ success: false, message: 'Backup not found' });
    return;
  }

  // Retrieve payload from cold storage (or legacy MongoDB fallback if migrating)
  let rawPayload = backup.payload;
  if (!rawPayload && backup.storageFileId) {
    rawPayload = await readBackupPayload(backup.storageFileId);
  }

  if (!rawPayload) {
    res.status(404).json({ success: false, message: 'Backup storage file could not be retrieved' });
    return;
  }

  // Integrity Check
  const currentHash = crypto.createHash('sha256').update(rawPayload).digest('hex');
  if (currentHash !== backup.checksumSha256) {
    res.status(500).json({ success: false, message: 'Backup integrity check failed: Checksum mismatch' });
    return;
  }

  const parsed = JSON.parse(rawPayload);

  const membersCol = getCollection('members');
  const transactionsCol = getCollection('transactions');
  const interestCol = getCollection('interest_entries');

  // Restore members
  if (Array.isArray(parsed.data?.members)) {
    for (const m of parsed.data.members) {
      await membersCol.replaceOne({ _id: m._id }, m, { upsert: true });
    }
  }

  // Restore transactions
  if (Array.isArray(parsed.data?.transactions)) {
    for (const t of parsed.data.transactions) {
      await transactionsCol.replaceOne({ _id: t._id }, t, { upsert: true });
    }
  }

  // Restore interest
  if (Array.isArray(parsed.data?.interest)) {
    for (const i of parsed.data.interest) {
      await interestCol.replaceOne({ _id: i._id }, i, { upsert: true });
    }
  }

  await recordAuditLog({
    userId: req.user!.id,
    userRole: req.user!.role,
    action: 'RESTORE_BACKUP',
    entityType: 'BACKUP',
    entityId: id,
    newValues: { restoredCounts: parsed.counts },
    ipAddress: req.ip,
  });

  res.json({
    success: true,
    message: 'Backup restored successfully',
    data: { counts: parsed.counts },
  });
}
