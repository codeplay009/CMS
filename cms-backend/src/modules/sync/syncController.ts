import { Request, Response } from 'express';
import { getCollection } from '../../database/mongo';
import { isTodayBusinessDate, getBusinessDate } from '../../../../shared/utils';
import { recordAuditLog } from '../audit/auditService';

export async function pushSync(req: Request, res: Response): Promise<void> {
  const user = req.user!;
  const { deviceId, transactions } = req.body;

  if (!Array.isArray(transactions)) {
    res.status(400).json({ success: false, message: 'Invalid payload: transactions array required' });
    return;
  }

  const transactionsCol = getCollection('transactions');
  const membersCol = getCollection('members');

  const acceptedIds: string[] = [];
  const rejectedIds: { id: string; reason: string }[] = [];

  const todayBusinessDate = getBusinessDate();
  const now = new Date().toISOString();

  for (const tx of transactions) {
    try {
      const txId = tx.id;
      if (!txId) {
        rejectedIds.push({ id: 'unknown', reason: 'Missing transaction ID' });
        continue;
      }

      // Check if already processed (Idempotency)
      const existing = await transactionsCol.findOne({
        $or: [{ _id: txId as any }, { idempotencyKey: tx.idempotencyKey || txId }],
      });
      if (existing) {
        acceptedIds.push(txId);
        continue;
      }

      // Role permission validations
      if (user.role === 'agent') {
        if (tx.type !== 'deposit') {
          rejectedIds.push({ id: txId, reason: 'Agents cannot create non-deposit transactions' });
          continue;
        }
        // Date restriction: deposits must be for current business date
        const txDate = tx.transactionDate || now;
        if (!isTodayBusinessDate(txDate)) {
          rejectedIds.push({ id: txId, reason: 'Agents cannot sync historical or backdated deposits' });
          continue;
        }
      }

      if (tx.type === 'withdrawal' && user.role !== 'admin') {
        rejectedIds.push({ id: txId, reason: 'Only Admin can perform withdrawals' });
        continue;
      }

      // Member validation
      const member = await membersCol.findOne({ _id: tx.memberId as any });
      if (!member) {
        rejectedIds.push({ id: txId, reason: 'Member does not exist' });
        continue;
      }
      if (member.status !== 'active') {
        rejectedIds.push({ id: txId, reason: 'Member account is inactive' });
        continue;
      }

      // For withdrawals, balance check
      if (tx.type === 'withdrawal') {
        const available = member.currentBalancePaise || 0;
        if (available < tx.amountPaise) {
          rejectedIds.push({ id: txId, reason: 'Insufficient funds for withdrawal' });
          continue;
        }
      }

      // Insert transaction
      const record = {
        _id: txId as any,
        memberId: tx.memberId,
        type: tx.type,
        amountPaise: Math.round(tx.amountPaise),
        transactionDate: tx.transactionDate || now,
        businessDate: tx.businessDate || todayBusinessDate,
        status: tx.status || 'posted',
        description: tx.description || 'Offline sync entry',
        referenceTransactionId: tx.referenceTransactionId,
        createdBy: user.id,
        createdByName: user.fullName,
        deviceId: deviceId || tx.deviceId,
        idempotencyKey: tx.idempotencyKey || txId,
        createdAt: tx.createdAt || now,
        updatedAt: now,
      };

      await transactionsCol.insertOne(record);

      // Update member balance atomically if posted
      if (record.status === 'posted') {
        let balInc = 0;
        let depInc = 0;
        let withInc = 0;

        if (record.type === 'deposit') {
          balInc = record.amountPaise;
          depInc = record.amountPaise;
        } else if (record.type === 'withdrawal') {
          balInc = -record.amountPaise;
          withInc = record.amountPaise;
        }

        await membersCol.updateOne(
          { _id: tx.memberId as any },
          {
            $inc: {
              currentBalancePaise: balInc,
              totalDepositsPaise: depInc,
              totalWithdrawalsPaise: withInc,
              version: 1,
            },
            $set: { updatedAt: now },
          }
        );
      }

      acceptedIds.push(txId);
    } catch (err: any) {
      rejectedIds.push({ id: tx.id || 'unknown', reason: err.message || 'Internal processing error' });
    }
  }

  await recordAuditLog({
    userId: user.id,
    userRole: user.role,
    action: 'SYNC_PUSH',
    entityType: 'SYNC_QUEUE',
    entityId: deviceId || 'unknown',
    newValues: { acceptedCount: acceptedIds.length, rejectedCount: rejectedIds.length },
    deviceId,
    ipAddress: req.ip,
  });

  res.json({
    success: true,
    data: {
      acceptedIds,
      rejectedIds,
      serverTimestamp: now,
    },
  });
}

export async function pullSync(req: Request, res: Response): Promise<void> {
  const since = (req.query.since as string) || '1970-01-01T00:00:00.000Z';
  const membersCol = getCollection('members');
  const transactionsCol = getCollection('transactions');

  // Incremental fetch of members updated since client's cursor
  const updatedMembers = await membersCol
    .find({ updatedAt: { $gte: since } })
    .sort({ updatedAt: 1 })
    .limit(500)
    .toArray();

  // Incremental fetch of transactions created or updated since client's cursor
  const updatedTransactions = await transactionsCol
    .find({
      $or: [{ createdAt: { $gte: since } }, { updatedAt: { $gte: since } }],
    })
    .sort({ updatedAt: 1 })
    .limit(1000)
    .toArray();

  const formattedMembers = updatedMembers.map((m) => ({
    id: m._id.toString(),
    memberCode: m.memberCode,
    fullName: m.fullName,
    phoneNumber: m.phoneNumber,
    address: m.address,
    joiningDate: m.joiningDate,
    status: m.status,
    currentBalancePaise: m.currentBalancePaise || 0,
    totalDepositsPaise: m.totalDepositsPaise || 0,
    totalWithdrawalsPaise: m.totalWithdrawalsPaise || 0,
    totalInterestPaise: m.totalInterestPaise || 0,
    version: m.version || 1,
    createdAt: m.createdAt,
    updatedAt: m.updatedAt,
  }));

  const formattedTransactions = updatedTransactions.map((t) => ({
    id: t._id.toString(),
    memberId: t.memberId,
    type: t.type,
    amountPaise: t.amountPaise,
    transactionDate: t.transactionDate,
    businessDate: t.businessDate,
    status: t.status,
    description: t.description,
    referenceTransactionId: t.referenceTransactionId,
    createdBy: t.createdBy,
    createdByName: t.createdByName,
    createdAt: t.createdAt,
    updatedAt: t.updatedAt,
  }));

  res.json({
    success: true,
    data: {
      serverTimestamp: new Date().toISOString(),
      members: formattedMembers,
      transactions: formattedTransactions,
      hasMore: updatedMembers.length === 500 || updatedTransactions.length === 1000,
    },
  });
}
