import { Request, Response } from 'express';
import { v4 as uuidv4 } from 'uuid';
import { z } from 'zod';
import { getCollection } from '../../database/mongo';
import { recordAuditLog } from '../audit/auditService';
import { getBusinessDate } from '../../../../shared/utils';

const createInterestSchema = z.object({
  memberId: z.string().min(1),
  interestAmountPaise: z.number().int().positive('Interest amount must be positive integer paise'),
  applicablePeriod: z.string().min(4).max(20), // e.g. "2026-Q1" or "2026-03"
  entryDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be YYYY-MM-DD').optional(),
  notes: z.string().max(250).optional(),
});

export async function createInterestEntry(req: Request, res: Response): Promise<void> {
  const parseResult = createInterestSchema.safeParse(req.body);
  if (!parseResult.success) {
    res.status(400).json({ success: false, message: 'Validation failed', errors: parseResult.error.errors });
    return;
  }

  const { memberId, interestAmountPaise, applicablePeriod, notes } = parseResult.data;
  const user = req.user!;
  const members = getCollection('members');
  const transactions = getCollection('transactions');
  const interestEntries = getCollection('interest_entries');

  const member = await members.findOne({ _id: memberId as any });
  if (!member) {
    res.status(404).json({ success: false, message: 'Member not found' });
    return;
  }

  const now = new Date().toISOString();
  const todayBusinessDate = getBusinessDate();
  const entryDate = parseResult.data.entryDate || todayBusinessDate;
  const txId = uuidv4();
  const interestEntryId = uuidv4();

  // 1. Create transaction in ledger
  const txRecord = {
    _id: txId as any,
    memberId,
    type: 'interest',
    amountPaise: interestAmountPaise,
    transactionDate: now,
    businessDate: todayBusinessDate,
    status: 'posted',
    description: `Interest credit for ${applicablePeriod}${notes ? ': ' + notes : ''}`,
    createdBy: user.id,
    createdByName: user.fullName,
    createdAt: now,
    updatedAt: now,
  };
  await transactions.insertOne(txRecord);

  // 2. Create interest entry record
  const interestRecord = {
    _id: interestEntryId as any,
    memberId,
    interestAmountPaise,
    applicablePeriod,
    entryDate,
    notes,
    relatedTransactionId: txId,
    enteredBy: user.id,
    enteredByName: user.fullName,
    createdAt: now,
  };
  await interestEntries.insertOne(interestRecord);

  // 3. Atomically update member balance
  await members.updateOne(
    { _id: memberId as any },
    {
      $inc: {
        currentBalancePaise: interestAmountPaise,
        totalInterestPaise: interestAmountPaise,
        version: 1,
      },
      $set: { updatedAt: now },
    }
  );

  await recordAuditLog({
    userId: user.id,
    userRole: user.role,
    action: 'CREATE_INTEREST',
    entityType: 'INTEREST_ENTRY',
    entityId: interestEntryId,
    newValues: interestRecord,
    ipAddress: req.ip,
  });

  res.status(201).json({
    success: true,
    data: {
      ...interestRecord,
      id: interestEntryId,
    },
  });
}

export async function getInterestEntries(req: Request, res: Response): Promise<void> {
  const { memberId } = req.query;
  const filter: any = {};
  if (memberId) filter.memberId = memberId;

  const entries = getCollection('interest_entries');
  const list = await entries.find(filter).sort({ entryDate: -1, createdAt: -1 }).toArray();

  const formatted = list.map((item) => ({
    id: item._id.toString(),
    memberId: item.memberId,
    interestAmountPaise: item.interestAmountPaise,
    applicablePeriod: item.applicablePeriod,
    entryDate: item.entryDate,
    notes: item.notes,
    relatedTransactionId: item.relatedTransactionId,
    enteredBy: item.enteredBy,
    enteredByName: item.enteredByName,
    createdAt: item.createdAt,
  }));

  res.json({ success: true, data: formatted });
}
