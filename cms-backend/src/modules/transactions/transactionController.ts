import { Request, Response } from 'express';
import { v4 as uuidv4 } from 'uuid';
import { z } from 'zod';
import { getCollection, getDatabase } from '../../database/mongo';
import { recordAuditLog } from '../audit/auditService';
import { getBusinessDate, isTodayBusinessDate } from '../../../../shared/utils';

const depositSchema = z.object({
  id: z.string().uuid().optional(),
  memberId: z.string().min(1),
  amountPaise: z.number().int().positive('Amount must be positive integer paise'),
  transactionDate: z.string().optional(),
  description: z.string().max(250).optional(),
  status: z.enum(['draft', 'posted']).default('posted'),
  deviceId: z.string().optional(),
  idempotencyKey: z.string().optional(),
});

const updateDepositSchema = z.object({
  amountPaise: z.number().int().positive('Amount must be positive integer paise'),
  description: z.string().max(250).optional(),
  editReason: z.string().min(3).max(500).optional(), // required for past deposits
});

const withdrawalSchema = z.object({
  id: z.string().uuid().optional(),
  memberId: z.string().min(1),
  amountPaise: z.number().int().positive('Amount must be positive integer paise'),
  transactionDate: z.string().optional(),
  description: z.string().max(250).optional(),
  deviceId: z.string().optional(),
  idempotencyKey: z.string().optional(),
});

export async function createDeposit(req: Request, res: Response): Promise<void> {
  const parseResult = depositSchema.safeParse(req.body);
  if (!parseResult.success) {
    res.status(400).json({ success: false, message: 'Validation failed', errors: parseResult.error.errors });
    return;
  }

  const { memberId, amountPaise, description, status, deviceId, idempotencyKey } = parseResult.data;
  const user = req.user!;
  const todayBusinessDate = getBusinessDate();

  // Business Rule: Agent can only create deposits for current business date
  if (user.role === 'agent') {
    if (parseResult.data.transactionDate && !isTodayBusinessDate(parseResult.data.transactionDate)) {
      res.status(403).json({
        success: false,
        message: 'Agents are restricted to recording deposits for today only',
      });
      return;
    }
  }

  const transactions = getCollection('transactions');
  const members = getCollection('members');

  // Idempotency check
  if (idempotencyKey) {
    const existing = await transactions.findOne({ idempotencyKey });
    if (existing) {
      res.json({
        success: true,
        message: 'Deposit already processed (idempotent)',
        data: existing,
      });
      return;
    }
  }

  const member = await members.findOne({ _id: memberId as any });
  if (!member) {
    res.status(404).json({ success: false, message: 'Member not found' });
    return;
  }

  if (member.status !== 'active') {
    res.status(400).json({ success: false, message: 'Cannot deposit into inactive member account' });
    return;
  }

  const txId = parseResult.data.id || uuidv4();
  const now = new Date().toISOString();
  const txDate = parseResult.data.transactionDate || now;

  const transactionRecord = {
    _id: txId as any,
    memberId,
    type: 'deposit',
    amountPaise,
    transactionDate: txDate,
    businessDate: todayBusinessDate,
    status: status || 'posted',
    description: description || 'Daily collection deposit',
    createdBy: user.id,
    createdByName: user.fullName,
    deviceId,
    idempotencyKey: idempotencyKey || txId,
    createdAt: now,
    updatedAt: now,
  };

  await transactions.insertOne(transactionRecord);

  // If posted, update member balance atomically
  if (status === 'posted') {
    await members.updateOne(
      { _id: memberId as any },
      {
        $inc: {
          currentBalancePaise: amountPaise,
          totalDepositsPaise: amountPaise,
          version: 1,
        },
        $set: { updatedAt: now },
      }
    );
  }

  await recordAuditLog({
    userId: user.id,
    userRole: user.role,
    action: status === 'draft' ? 'CREATE_DEPOSIT_DRAFT' : 'CREATE_DEPOSIT_POSTED',
    entityType: 'TRANSACTION',
    entityId: txId,
    newValues: transactionRecord,
    deviceId,
    ipAddress: req.ip,
  });

  res.status(201).json({
    success: true,
    data: {
      ...transactionRecord,
      id: txId,
    },
  });
}

export async function createWithdrawal(req: Request, res: Response): Promise<void> {
  const parseResult = withdrawalSchema.safeParse(req.body);
  if (!parseResult.success) {
    res.status(400).json({ success: false, message: 'Validation failed', errors: parseResult.error.errors });
    return;
  }

  const { memberId, amountPaise, description, deviceId, idempotencyKey } = parseResult.data;
  const user = req.user!;
  const todayBusinessDate = getBusinessDate();

  const transactions = getCollection('transactions');
  const members = getCollection('members');

  if (idempotencyKey) {
    const existing = await transactions.findOne({ idempotencyKey });
    if (existing) {
      res.json({
        success: true,
        message: 'Withdrawal already processed (idempotent)',
        data: existing,
      });
      return;
    }
  }

  const member = await members.findOne({ _id: memberId as any });
  if (!member) {
    res.status(404).json({ success: false, message: 'Member not found' });
    return;
  }

  if (member.status !== 'active') {
    res.status(400).json({ success: false, message: 'Cannot process withdrawal for inactive member' });
    return;
  }

  // Check balance: available balance must be >= amountPaise
  const currentBalance = member.currentBalancePaise || 0;
  if (currentBalance < amountPaise) {
    res.status(400).json({
      success: false,
      message: `Insufficient funds. Available: ₹${(currentBalance / 100).toFixed(2)}, Requested: ₹${(amountPaise / 100).toFixed(2)}`,
    });
    return;
  }

  const txId = parseResult.data.id || uuidv4();
  const now = new Date().toISOString();
  const txDate = parseResult.data.transactionDate || now;

  const transactionRecord = {
    _id: txId as any,
    memberId,
    type: 'withdrawal',
    amountPaise,
    transactionDate: txDate,
    businessDate: todayBusinessDate,
    status: 'posted',
    description: description || 'Member withdrawal',
    createdBy: user.id,
    createdByName: user.fullName,
    deviceId,
    idempotencyKey: idempotencyKey || txId,
    createdAt: now,
    updatedAt: now,
  };

  await transactions.insertOne(transactionRecord);

  // Update member balance atomically
  await members.updateOne(
    { _id: memberId as any },
    {
      $inc: {
        currentBalancePaise: -amountPaise,
        totalWithdrawalsPaise: amountPaise,
        version: 1,
      },
      $set: { updatedAt: now },
    }
  );

  await recordAuditLog({
    userId: user.id,
    userRole: user.role,
    action: 'CREATE_WITHDRAWAL',
    entityType: 'TRANSACTION',
    entityId: txId,
    newValues: transactionRecord,
    deviceId,
    ipAddress: req.ip,
  });

  res.status(201).json({
    success: true,
    data: {
      ...transactionRecord,
      id: txId,
    },
  });
}

export async function updateTodayDeposit(req: Request, res: Response): Promise<void> {
  const { id } = req.params;
  const parseResult = updateDepositSchema.safeParse(req.body);
  if (!parseResult.success) {
    res.status(400).json({ success: false, message: 'Validation failed', errors: parseResult.error.errors });
    return;
  }

  const { amountPaise: newAmountPaise, description, editReason } = parseResult.data;
  const user = req.user!;
  const todayBusinessDate = getBusinessDate();

  const transactions = getCollection('transactions');
  const members = getCollection('members');

  const originalTx = await transactions.findOne({ _id: id as any });
  if (!originalTx) {
    res.status(404).json({ success: false, message: 'Transaction not found' });
    return;
  }

  if (originalTx.type !== 'deposit') {
    res.status(400).json({ success: false, message: 'Only deposit transactions can be edited' });
    return;
  }

  if (originalTx.status === 'reversed') {
    res.status(400).json({ success: false, message: 'Cannot edit a reversed transaction' });
    return;
  }

  const txBusinessDate = originalTx.businessDate || originalTx.transactionDate?.substring(0, 10);
  const isPastDeposit = txBusinessDate !== todayBusinessDate;

  if (isPastDeposit) {
    // Only Admin can edit past deposits
    if (user.role !== 'admin') {
      res.status(403).json({
        success: false,
        message: "Past deposits can only be edited by Admin. Today's deposits can be corrected on the spot.",
      });
      return;
    }
    // 12-month window check: active DB data is within 12 months; older records are archival
    const cutoffDate = new Date();
    cutoffDate.setMonth(cutoffDate.getMonth() - 12);
    const cutoffStr = cutoffDate.toISOString().substring(0, 10);
    if (txBusinessDate < cutoffStr) {
      res.status(400).json({
        success: false,
        message: 'Transactions older than 12 months are archival and cannot be edited.',
      });
      return;
    }
    // Admin must provide an edit reason for past deposits
    if (!editReason || editReason.trim().length < 3) {
      res.status(400).json({
        success: false,
        message: 'A reason is required when editing past deposits.',
      });
      return;
    }
  } else {
    // Today's deposit: agents can only edit their own
    if (user.role === 'agent' && originalTx.createdBy !== user.id) {
      res.status(403).json({
        success: false,
        message: 'Agents can only edit deposits they recorded themselves',
      });
      return;
    }
  }

  const oldAmountPaise = originalTx.amountPaise;
  const differencePaise = newAmountPaise - oldAmountPaise;
  const now = new Date().toISOString();

  // Update transaction record
  await transactions.updateOne(
    { _id: id as any },
    {
      $set: {
        amountPaise: newAmountPaise,
        description: description !== undefined ? description : originalTx.description,
        updatedAt: now,
        lastEditedBy: user.id,
        lastEditedByName: user.fullName,
        ...(editReason ? { editReason: editReason.trim() } : {}),
      },
    }
  );

  // Adjust member currentBalance and totalDeposits by difference
  if (originalTx.status === 'posted' && differencePaise !== 0) {
    await members.updateOne(
      { _id: originalTx.memberId as any },
      {
        $inc: {
          currentBalancePaise: differencePaise,
          totalDepositsPaise: differencePaise,
          version: 1,
        },
        $set: { updatedAt: now },
      }
    );
  }

  await recordAuditLog({
    userId: user.id,
    userRole: user.role,
    action: isPastDeposit ? 'ADMIN_EDIT_PAST_DEPOSIT' : 'EDIT_TODAY_DEPOSIT',
    entityType: 'TRANSACTION',
    entityId: id,
    previousValues: { amountPaise: oldAmountPaise, description: originalTx.description },
    newValues: { amountPaise: newAmountPaise, description, editReason },
    ipAddress: req.ip,
  });

  res.json({
    success: true,
    message: isPastDeposit ? 'Past deposit updated by Admin' : 'Deposit updated successfully',
    data: {
      id,
      amountPaise: newAmountPaise,
      description,
      differencePaise,
    },
  });
}

export async function getTransactions(req: Request, res: Response): Promise<void> {
  const { memberId, type, startDate, endDate, businessDate, status, limit, skip } = req.query;
  const user = req.user!;
  const filter: any = {};

  if (memberId) filter.memberId = memberId;
  if (type) filter.type = type;
  if (status) filter.status = status;
  if (businessDate) filter.businessDate = String(businessDate);

  if (startDate || endDate) {
    if (startDate && endDate && startDate === endDate) {
      // Single date query: match either businessDate or transactionDate
      filter.$or = [
        { businessDate: String(startDate) },
        {
          transactionDate: {
            $gte: String(startDate),
            $lte: `${endDate}T23:59:59.999Z`,
          },
        },
      ];
    } else {
      filter.transactionDate = {};
      if (startDate) filter.transactionDate.$gte = String(startDate);
      if (endDate) {
        // If date only (YYYY-MM-DD), include through end of day
        const endStr = String(endDate).length === 10 ? `${endDate}T23:59:59.999Z` : String(endDate);
        filter.transactionDate.$lte = endStr;
      }
    }
  }

  const transactions = getCollection('transactions');
  const pageLimit = Math.min(parseInt(String(limit || '50'), 10), 500);
  const pageSkip = parseInt(String(skip || '0'), 10);

  const [list, total] = await Promise.all([
    transactions.find(filter).sort({ transactionDate: -1 }).skip(pageSkip).limit(pageLimit).toArray(),
    transactions.countDocuments(filter),
  ]);

  const formatted = list.map((t) => ({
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
    deviceId: t.deviceId,
    idempotencyKey: t.idempotencyKey,
    createdAt: t.createdAt,
    updatedAt: t.updatedAt,
  }));

  res.json({
    success: true,
    data: formatted,
    pagination: {
      total,
      limit: pageLimit,
      skip: pageSkip,
    },
  });
}
