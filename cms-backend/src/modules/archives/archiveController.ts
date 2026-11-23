import { Request, Response } from 'express';
import crypto from 'crypto';
import { v4 as uuidv4 } from 'uuid';
import { getCollection } from '../../database/mongo';
import { recordAuditLog } from '../audit/auditService';
import { saveArchivePayload, readArchivePayload } from '../../services/storageService';

export async function createMonthlyArchive(req: Request, res: Response): Promise<void> {
  const { month } = req.body; // format: "YYYY-MM"
  if (!month || !/^\d{4}-\d{2}$/.test(month)) {
    res.status(400).json({ success: false, message: 'Valid month in format YYYY-MM is required' });
    return;
  }

  const transactionsCol = getCollection('transactions');
  const archiveCol = getCollection('archive_metadata');

  // Check if archive already exists for this period
  const existing = await archiveCol.findOne({ period: month });
  if (existing && existing.status === 'archived') {
    res.status(400).json({ success: false, message: `Month ${month} is already archived` });
    return;
  }

  const regex = new RegExp(`^${month}-\\d{2}`);
  const records = await transactionsCol.find({ businessDate: { $regex: regex } }).toArray();

  if (records.length === 0) {
    res.status(404).json({ success: false, message: `No transactions found for ${month}` });
    return;
  }

  // Generate archive payload
  const jsonPayload = JSON.stringify(records);
  const hash = crypto.createHash('sha256').update(jsonPayload).digest('hex');
  const archiveId = uuidv4();
  const now = new Date().toISOString();

  // Save the full archive payload outside MongoDB (cold storage)
  const storageResult = await saveArchivePayload(month, hash, jsonPayload);

  const metadata = {
    _id: archiveId as any,
    period: month,
    recordCount: records.length,
    checksumSha256: hash,
    status: 'pending_approval',
    storageFileId: storageResult.fileId,
    storageType: storageResult.storageType,
    googleDriveFileId: `cms_archive_${month}_${hash.substring(0, 8)}`,
    createdBy: req.user!.id,
    createdAt: now,
  };

  await archiveCol.insertOne(metadata);

  await recordAuditLog({
    userId: req.user!.id,
    userRole: req.user!.role,
    action: 'CREATE_ARCHIVE_BATCH',
    entityType: 'ARCHIVE',
    entityId: archiveId,
    newValues: { period: month, recordCount: records.length, checksum: hash },
    ipAddress: req.ip,
  });

  res.status(201).json({
    success: true,
    data: {
      id: archiveId,
      period: month,
      recordCount: records.length,
      checksumSha256: hash,
      status: 'pending_approval',
    },
  });
}

export async function approveArchive(req: Request, res: Response): Promise<void> {
  const { id } = req.params;
  const archiveCol = getCollection('archive_metadata');
  const transactionsCol = getCollection('transactions');

  const archive = await archiveCol.findOne({ _id: id as any });
  if (!archive) {
    res.status(404).json({ success: false, message: 'Archive batch not found' });
    return;
  }

  if (archive.status === 'archived') {
    res.status(400).json({ success: false, message: 'Archive batch is already approved and completed' });
    return;
  }

  // Integrity Check: Re-verify checksum of stored payload
  let rawPayload = archive.payload;
  if (!rawPayload && archive.storageFileId) {
    rawPayload = await readArchivePayload(archive.storageFileId);
  }

  if (!rawPayload) {
    res.status(404).json({ success: false, message: 'Archive storage file could not be retrieved' });
    return;
  }

  const currentHash = crypto.createHash('sha256').update(rawPayload).digest('hex');
  if (currentHash !== archive.checksumSha256) {
    res.status(500).json({ success: false, message: 'Integrity check failed: Checksum mismatch' });
    return;
  }

  // Admin approved: Safely remove from active transactions collection
  const regex = new RegExp(`^${archive.period}-\\d{2}`);
  const deleteResult = await transactionsCol.deleteMany({ businessDate: { $regex: regex } });

  const now = new Date().toISOString();
  await archiveCol.updateOne(
    { _id: id as any },
    {
      $set: {
        status: 'archived',
        approvedBy: req.user!.id,
        approvedByName: req.user!.fullName,
        archivedAt: now,
      },
    }
  );

  await recordAuditLog({
    userId: req.user!.id,
    userRole: req.user!.role,
    action: 'APPROVE_ARCHIVE_REMOVAL',
    entityType: 'ARCHIVE',
    entityId: id,
    newValues: { period: archive.period, removedCount: deleteResult.deletedCount },
    ipAddress: req.ip,
  });

  res.json({
    success: true,
    message: `Archive for ${archive.period} successfully approved. ${deleteResult.deletedCount} transactions archived to long-term storage.`,
  });
}

export async function getArchiveList(req: Request, res: Response): Promise<void> {
  const archiveCol = getCollection('archive_metadata');
  const list = await archiveCol.find({}).sort({ period: -1 }).toArray();

  const formatted = list.map((a) => ({
    id: a._id.toString(),
    period: a.period,
    recordCount: a.recordCount,
    checksumSha256: a.checksumSha256,
    googleDriveFileId: a.googleDriveFileId,
    status: a.status,
    approvedByName: a.approvedByName,
    archivedAt: a.archivedAt,
    createdAt: a.createdAt,
  }));

  res.json({ success: true, data: formatted });
}

export async function getArchivedTransactions(req: Request, res: Response): Promise<void> {
  const { month } = req.params;
  const archiveCol = getCollection('archive_metadata');

  const archive = await archiveCol.findOne({ period: month });
  if (!archive) {
    res.status(404).json({ success: false, message: `Archived transactions not found for month ${month}` });
    return;
  }

  let rawPayload = archive.payload;
  if (!rawPayload && archive.storageFileId) {
    rawPayload = await readArchivePayload(archive.storageFileId);
  }

  if (!rawPayload) {
    res.status(404).json({ success: false, message: `Archived transactions file not found for month ${month}` });
    return;
  }

  const transactions = JSON.parse(rawPayload);
  res.json({
    success: true,
    data: {
      period: month,
      recordCount: archive.recordCount,
      checksumSha256: archive.checksumSha256,
      transactions,
    },
  });
}
