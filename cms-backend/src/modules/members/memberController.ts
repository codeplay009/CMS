import { Request, Response } from 'express';
import { v4 as uuidv4 } from 'uuid';
import { z } from 'zod';
import { getCollection } from '../../database/mongo';
import { recordAuditLog } from '../audit/auditService';

const createMemberSchema = z.object({
  memberCode: z.string().min(1).max(30),
  fullName: z.string().min(2).max(100),
  phoneNumber: z.string().min(10).max(15),
  address: z.string().min(2).max(250),
  joiningDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be YYYY-MM-DD'),
});

const updateMemberSchema = z.object({
  fullName: z.string().min(2).max(100).optional(),
  phoneNumber: z.string().min(10).max(15).optional(),
  address: z.string().min(2).max(250).optional(),
});

export async function getAllMembers(req: Request, res: Response): Promise<void> {
  const members = getCollection('members');
  const allMembers = await members.find({}).sort({ memberCode: 1 }).toArray();

  const formatted = allMembers.map((m) => ({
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

  res.json({ success: true, data: formatted });
}

export async function getMemberById(req: Request, res: Response): Promise<void> {
  const { id } = req.params;
  const members = getCollection('members');
  const member = await members.findOne({ _id: id as any });

  if (!member) {
    res.status(404).json({ success: false, message: 'Member not found' });
    return;
  }

  // Also fetch recent transactions for this member
  const transactions = getCollection('transactions');
  const recentTx = await transactions
    .find({ memberId: id })
    .sort({ transactionDate: -1 })
    .limit(50)
    .toArray();

  res.json({
    success: true,
    data: {
      id: member._id.toString(),
      memberCode: member.memberCode,
      fullName: member.fullName,
      phoneNumber: member.phoneNumber,
      address: member.address,
      joiningDate: member.joiningDate,
      status: member.status,
      currentBalancePaise: member.currentBalancePaise || 0,
      totalDepositsPaise: member.totalDepositsPaise || 0,
      totalWithdrawalsPaise: member.totalWithdrawalsPaise || 0,
      totalInterestPaise: member.totalInterestPaise || 0,
      version: member.version || 1,
      createdAt: member.createdAt,
      updatedAt: member.updatedAt,
      recentTransactions: recentTx.map((t) => ({
        id: t._id.toString(),
        memberId: t.memberId,
        type: t.type,
        amountPaise: t.amountPaise,
        transactionDate: t.transactionDate,
        businessDate: t.businessDate,
        status: t.status,
        description: t.description,
        createdByName: t.createdByName,
      })),
    },
  });
}

export async function createMember(req: Request, res: Response): Promise<void> {
  const parseResult = createMemberSchema.safeParse(req.body);
  if (!parseResult.success) {
    res.status(400).json({ success: false, message: 'Validation failed', errors: parseResult.error.errors });
    return;
  }

  const { memberCode, fullName, phoneNumber, address, joiningDate } = parseResult.data;
  const members = getCollection('members');

  const existing = await members.findOne({ memberCode: memberCode.trim().toUpperCase() });
  if (existing) {
    res.status(409).json({ success: false, message: 'Member code already exists' });
    return;
  }

  const newId = uuidv4();
  const now = new Date().toISOString();

  const newMember = {
    _id: newId as any,
    memberCode: memberCode.trim().toUpperCase(),
    fullName: fullName.trim(),
    phoneNumber: phoneNumber.trim(),
    address: address.trim(),
    joiningDate,
    status: 'active',
    currentBalancePaise: 0,
    totalDepositsPaise: 0,
    totalWithdrawalsPaise: 0,
    totalInterestPaise: 0,
    version: 1,
    createdAt: now,
    updatedAt: now,
  };

  await members.insertOne(newMember);

  await recordAuditLog({
    userId: req.user!.id,
    userRole: req.user!.role,
    action: 'CREATE_MEMBER',
    entityType: 'MEMBER',
    entityId: newId,
    newValues: newMember,
    ipAddress: req.ip,
  });

  res.status(201).json({
    success: true,
    data: {
      ...newMember,
      id: newId,
    },
  });
}

export async function updateMember(req: Request, res: Response): Promise<void> {
  const { id } = req.params;
  const parseResult = updateMemberSchema.safeParse(req.body);
  if (!parseResult.success) {
    res.status(400).json({ success: false, message: 'Validation failed', errors: parseResult.error.errors });
    return;
  }

  const members = getCollection('members');
  const existing = await members.findOne({ _id: id as any });
  if (!existing) {
    res.status(404).json({ success: false, message: 'Member not found' });
    return;
  }

  const now = new Date().toISOString();
  const updates: any = {
    ...parseResult.data,
    updatedAt: now,
    $inc: { version: 1 },
  };

  await members.updateOne({ _id: id as any }, { $set: parseResult.data, $inc: { version: 1 } });

  await recordAuditLog({
    userId: req.user!.id,
    userRole: req.user!.role,
    action: 'UPDATE_MEMBER',
    entityType: 'MEMBER',
    entityId: id,
    previousValues: existing,
    newValues: parseResult.data,
    ipAddress: req.ip,
  });

  res.json({ success: true, message: 'Member updated successfully' });
}

export async function setMemberStatus(req: Request, res: Response): Promise<void> {
  const { id } = req.params;
  const { status } = req.body;

  if (status !== 'active' && status !== 'inactive') {
    res.status(400).json({ success: false, message: 'Invalid status value' });
    return;
  }

  const members = getCollection('members');
  const existing = await members.findOne({ _id: id as any });
  if (!existing) {
    res.status(404).json({ success: false, message: 'Member not found' });
    return;
  }

  const now = new Date().toISOString();
  await members.updateOne(
    { _id: id as any },
    { $set: { status, updatedAt: now }, $inc: { version: 1 } }
  );

  await recordAuditLog({
    userId: req.user!.id,
    userRole: req.user!.role,
    action: status === 'active' ? 'REACTIVATE_MEMBER' : 'DEACTIVATE_MEMBER',
    entityType: 'MEMBER',
    entityId: id,
    previousValues: { status: existing.status },
    newValues: { status },
    ipAddress: req.ip,
  });

  res.json({ success: true, message: `Member status updated to ${status}` });
}

/**
 * ADMIN ONLY — Reconcile all member balances from actual posted transactions.
 * Corrects currentBalancePaise, totalDepositsPaise, totalWithdrawalsPaise, totalInterestPaise
 * to exactly match the sum of posted transactions. Fixes any drift caused by editing, sync issues, etc.
 */
export async function reconcileMemberBalances(req: Request, res: Response): Promise<void> {
  const members = getCollection('members');
  const transactions = getCollection('transactions');

  // Sum all posted transactions per member per type
  const allPostedTx = await transactions
    .find({ status: 'posted', type: { $in: ['deposit', 'withdrawal', 'interest'] } })
    .toArray();

  const balMap: Record<string, {
    currentBalancePaise: number;
    totalDepositsPaise: number;
    totalWithdrawalsPaise: number;
    totalInterestPaise: number;
  }> = {};

  for (const tx of allPostedTx) {
    const mId = tx.memberId;
    if (!balMap[mId]) {
      balMap[mId] = {
        currentBalancePaise: 0,
        totalDepositsPaise: 0,
        totalWithdrawalsPaise: 0,
        totalInterestPaise: 0,
      };
    }
    if (tx.type === 'deposit') {
      balMap[mId].currentBalancePaise += tx.amountPaise;
      balMap[mId].totalDepositsPaise += tx.amountPaise;
    } else if (tx.type === 'withdrawal') {
      balMap[mId].currentBalancePaise -= tx.amountPaise;
      balMap[mId].totalWithdrawalsPaise += tx.amountPaise;
    } else if (tx.type === 'interest') {
      balMap[mId].currentBalancePaise += tx.amountPaise;
      balMap[mId].totalInterestPaise += tx.amountPaise;
    }
  }

  const now = new Date().toISOString();
  let reconciledCount = 0;
  const driftReport: { memberId: string; memberCode: string; oldBalance: number; newBalance: number }[] = [];

  const allMembers = await members.find({}).toArray();

  for (const member of allMembers) {
    const mId = member._id.toString();
    const computed = balMap[mId] ?? {
      currentBalancePaise: 0,
      totalDepositsPaise: 0,
      totalWithdrawalsPaise: 0,
      totalInterestPaise: 0,
    };

    const oldBalance = member.currentBalancePaise || 0;
    const newBalance = computed.currentBalancePaise;

    if (oldBalance !== newBalance ||
        (member.totalDepositsPaise || 0) !== computed.totalDepositsPaise ||
        (member.totalWithdrawalsPaise || 0) !== computed.totalWithdrawalsPaise ||
        (member.totalInterestPaise || 0) !== computed.totalInterestPaise) {

      await members.updateOne(
        { _id: member._id },
        {
          $set: {
            currentBalancePaise: newBalance,
            totalDepositsPaise: computed.totalDepositsPaise,
            totalWithdrawalsPaise: computed.totalWithdrawalsPaise,
            totalInterestPaise: computed.totalInterestPaise,
            updatedAt: now,
          },
          $inc: { version: 1 },
        }
      );

      driftReport.push({
        memberId: mId,
        memberCode: member.memberCode,
        oldBalance,
        newBalance,
      });
      reconciledCount++;
    }
  }

  await recordAuditLog({
    userId: req.user!.id,
    userRole: req.user!.role,
    action: 'RECONCILE_MEMBER_BALANCES',
    entityType: 'MEMBER',
    entityId: 'ALL',
    newValues: { reconciledCount, driftReport },
    ipAddress: req.ip,
  });

  res.json({
    success: true,
    message: `Reconciliation complete. ${reconciledCount} member(s) corrected.`,
    data: { reconciledCount, driftReport },
  });
}
