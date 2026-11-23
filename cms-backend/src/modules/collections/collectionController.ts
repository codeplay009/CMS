import { Request, Response } from 'express';
import { getCollection } from '../../database/mongo';
import { getBusinessDate } from '../../../../shared/utils';

export async function getDailyDashboard(req: Request, res: Response): Promise<void> {
  const user = req.user!;
  const targetDate = (req.query.date as string) || getBusinessDate();

  const transactions = getCollection('transactions');
  const members = getCollection('members');

  // Fetch transactions for target business date
  const txList = await transactions.find({ businessDate: targetDate, status: 'posted' }).toArray();

  let totalDepositsPaise = 0;
  let depositCount = 0;
  let totalWithdrawalsPaise = 0;
  let withdrawalCount = 0;

  const agentMap: Record<string, { agentId: string; agentName: string; totalPaise: number; count: number }> = {};
  const memberMap: Record<string, { memberId: string; totalPaise: number; count: number }> = {};

  for (const tx of txList) {
    if (tx.type === 'deposit') {
      totalDepositsPaise += tx.amountPaise;
      depositCount++;

      // Agent breakdown
      const agentId = tx.createdBy || 'unknown';
      const agentName = tx.createdByName || 'Unknown';
      if (!agentMap[agentId]) {
        agentMap[agentId] = { agentId, agentName, totalPaise: 0, count: 0 };
      }
      agentMap[agentId].totalPaise += tx.amountPaise;
      agentMap[agentId].count++;

      // Member breakdown
      if (!memberMap[tx.memberId]) {
        memberMap[tx.memberId] = { memberId: tx.memberId, totalPaise: 0, count: 0 };
      }
      memberMap[tx.memberId].totalPaise += tx.amountPaise;
      memberMap[tx.memberId].count++;
    } else if (tx.type === 'withdrawal' && user.role === 'admin') {
      totalWithdrawalsPaise += tx.amountPaise;
      withdrawalCount++;
    }
  }

  // Enrich member names
  const memberIds = Object.keys(memberMap);
  const memberDocs = await members.find({ _id: { $in: memberIds as any } }).toArray();
  const memberNameLookup: Record<string, { memberCode: string; fullName: string }> = {};
  for (const m of memberDocs) {
    memberNameLookup[m._id.toString()] = { memberCode: m.memberCode, fullName: m.fullName };
  }

  const memberCollections = Object.values(memberMap).map((m) => ({
    memberId: m.memberId,
    memberCode: memberNameLookup[m.memberId]?.memberCode || 'N/A',
    memberName: memberNameLookup[m.memberId]?.fullName || 'Unknown Member',
    totalPaise: m.totalPaise,
    count: m.count,
  }));

  const responseData: any = {
    date: targetDate,
    totalCollectionPaise: totalDepositsPaise,
    depositCount,
    agentCollections: Object.values(agentMap),
    memberCollections,
  };

  // Only Admin sees withdrawals
  if (user.role === 'admin') {
    responseData.totalWithdrawalsPaise = totalWithdrawalsPaise;
    responseData.withdrawalCount = withdrawalCount;
    responseData.netCashPaise = totalDepositsPaise - totalWithdrawalsPaise;
  }

  res.json({ success: true, data: responseData });
}

export async function getMonthlyRegister(req: Request, res: Response): Promise<void> {
  const yearMonth = (req.query.month as string) || getBusinessDate().substring(0, 7); // e.g. "2026-11"
  const [yearStr, monthStr] = yearMonth.split('-');
  const year = parseInt(yearStr, 10);
  const month = parseInt(monthStr, 10);

  const daysInMonth = new Date(year, month, 0).getDate();

  const membersCol = getCollection('members');
  const transactionsCol = getCollection('transactions');

  // Get all members
  const membersList = await membersCol.find({}).sort({ memberCode: 1 }).toArray();

  // Get all posted deposits for the given month
  const regex = new RegExp(`^${yearMonth}-\\d{2}`);
  const deposits = await transactionsCol
    .find({
      businessDate: { $regex: regex },
      type: 'deposit',
      status: 'posted',
    })
    .toArray();

  // Build matrix: row = day (1..daysInMonth), column = memberId
  const matrix: Record<number, Record<string, number>> = {};
  for (let day = 1; day <= daysInMonth; day++) {
    matrix[day] = {};
  }

  const memberTotals: Record<string, number> = {};
  const dailyTotals: Record<number, number> = {};
  let monthlyGrandTotal = 0;

  for (const dep of deposits) {
    const day = parseInt(dep.businessDate.split('-')[2], 10);
    const mId = dep.memberId;
    const amount = dep.amountPaise;

    matrix[day][mId] = (matrix[day][mId] || 0) + amount;
    memberTotals[mId] = (memberTotals[mId] || 0) + amount;
    dailyTotals[day] = (dailyTotals[day] || 0) + amount;
    monthlyGrandTotal += amount;
  }

  // Automatic Reconciliation: compute each member's true current balance & totals from all posted transactions
  const allPostedTx = await transactionsCol
    .find({ type: { $in: ['deposit', 'withdrawal', 'interest'] }, status: 'posted' })
    .toArray();

  const reconciledStats: Record<string, {
    currentBalancePaise: number;
    totalDepositsPaise: number;
    totalWithdrawalsPaise: number;
    totalInterestPaise: number;
  }> = {};

  for (const tx of allPostedTx) {
    const mId = tx.memberId;
    if (!reconciledStats[mId]) {
      reconciledStats[mId] = {
        currentBalancePaise: 0,
        totalDepositsPaise: 0,
        totalWithdrawalsPaise: 0,
        totalInterestPaise: 0,
      };
    }
    if (tx.type === 'deposit') {
      reconciledStats[mId].currentBalancePaise += tx.amountPaise;
      reconciledStats[mId].totalDepositsPaise += tx.amountPaise;
    } else if (tx.type === 'withdrawal') {
      reconciledStats[mId].currentBalancePaise -= tx.amountPaise;
      reconciledStats[mId].totalWithdrawalsPaise += tx.amountPaise;
    } else if (tx.type === 'interest') {
      reconciledStats[mId].currentBalancePaise += tx.amountPaise;
      reconciledStats[mId].totalInterestPaise += tx.amountPaise;
    }
  }

  // Auto-heal any drifted balances in MongoDB silently in the background
  const now = new Date().toISOString();
  const reconciledBalances: Record<string, number> = {};

  for (const m of membersList) {
    const mId = m._id.toString();
    const stats = reconciledStats[mId] || {
      currentBalancePaise: 0,
      totalDepositsPaise: 0,
      totalWithdrawalsPaise: 0,
      totalInterestPaise: 0,
    };
    reconciledBalances[mId] = stats.currentBalancePaise;

    const hasDrift =
      (m.currentBalancePaise || 0) !== stats.currentBalancePaise ||
      (m.totalDepositsPaise || 0) !== stats.totalDepositsPaise ||
      (m.totalWithdrawalsPaise || 0) !== stats.totalWithdrawalsPaise ||
      (m.totalInterestPaise || 0) !== stats.totalInterestPaise;

    if (hasDrift) {
      // Fire-and-forget background update to avoid delaying the register response
      membersCol.updateOne(
        { _id: m._id },
        {
          $set: {
            currentBalancePaise: stats.currentBalancePaise,
            totalDepositsPaise: stats.totalDepositsPaise,
            totalWithdrawalsPaise: stats.totalWithdrawalsPaise,
            totalInterestPaise: stats.totalInterestPaise,
            updatedAt: now,
          },
          $inc: { version: 1 },
        }
      ).catch((e) => console.error(`[Auto-Reconcile] Failed to heal member ${mId}:`, e));
    }
  }

  const columns = membersList.map((m) => ({
    memberId: m._id.toString(),
    memberCode: m.memberCode,
    fullName: m.fullName,
  }));

  const rows = [];
  for (let day = 1; day <= daysInMonth; day++) {
    const dayPadded = String(day).padStart(2, '0');
    const dateStr = `${yearMonth}-${dayPadded}`;
    const cells: Record<string, number> = {};
    for (const col of columns) {
      cells[col.memberId] = matrix[day][col.memberId] || 0;
    }
    rows.push({
      day,
      date: dateStr,
      cells,
      dailyTotalPaise: dailyTotals[day] || 0,
    });
  }

  res.json({
    success: true,
    data: {
      month: yearMonth,
      daysInMonth,
      columns,
      rows,
      memberTotals,
      dailyTotals,
      monthlyGrandTotalPaise: monthlyGrandTotal,
      // Reconciled current balances from actual transaction sums (consistent source of truth)
      memberCurrentBalances: reconciledBalances,
    },
  });
}
