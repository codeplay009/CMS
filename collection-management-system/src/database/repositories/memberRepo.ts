import { getDatabase } from '../sqlite';
import { Member } from '../../shared/types';

export async function getAllLocalMembers(): Promise<Member[]> {
  const db = await getDatabase();
  const rows = await db.getAllAsync<any>(
    'SELECT * FROM members ORDER BY member_code ASC'
  );

  return rows.map((r) => ({
    id: r.id,
    memberCode: r.member_code,
    fullName: r.full_name,
    phoneNumber: r.phone_number,
    address: r.address,
    joiningDate: r.joining_date,
    status: r.status,
    currentBalancePaise: r.current_balance_paise,
    totalDepositsPaise: r.total_deposits_paise,
    totalWithdrawalsPaise: r.total_withdrawals_paise,
    totalInterestPaise: r.total_interest_paise,
    version: r.version,
    createdAt: r.updated_at,
    updatedAt: r.updated_at,
  }));
}

export async function getMemberById(id: string): Promise<Member | null> {
  const db = await getDatabase();
  const r = await db.getFirstAsync<any>(
    'SELECT * FROM members WHERE id = ?',
    [id]
  );
  if (!r) return null;

  return {
    id: r.id,
    memberCode: r.member_code,
    fullName: r.full_name,
    phoneNumber: r.phone_number,
    address: r.address,
    joiningDate: r.joining_date,
    status: r.status,
    currentBalancePaise: r.current_balance_paise,
    totalDepositsPaise: r.total_deposits_paise,
    totalWithdrawalsPaise: r.total_withdrawals_paise,
    totalInterestPaise: r.total_interest_paise,
    version: r.version,
    createdAt: r.updated_at,
    updatedAt: r.updated_at,
  };
}

export async function upsertMembers(members: Member[]): Promise<void> {
  if (!members || members.length === 0) return;
  const db = await getDatabase();

  await db.withTransactionAsync(async () => {
    for (const m of members) {
      await db.runAsync(
        `INSERT INTO members (
          id, member_code, full_name, phone_number, address, joining_date,
          status, current_balance_paise, total_deposits_paise, total_withdrawals_paise,
          total_interest_paise, version, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET
          member_code = excluded.member_code,
          full_name = excluded.full_name,
          phone_number = excluded.phone_number,
          address = excluded.address,
          joining_date = excluded.joining_date,
          status = excluded.status,
          current_balance_paise = excluded.current_balance_paise,
          total_deposits_paise = excluded.total_deposits_paise,
          total_withdrawals_paise = excluded.total_withdrawals_paise,
          total_interest_paise = excluded.total_interest_paise,
          version = excluded.version,
          updated_at = excluded.updated_at;`,
        [
          m.id,
          m.memberCode,
          m.fullName,
          m.phoneNumber,
          m.address,
          m.joiningDate,
          m.status,
          m.currentBalancePaise,
          m.totalDepositsPaise,
          m.totalWithdrawalsPaise,
          m.totalInterestPaise,
          m.version,
          m.updatedAt || new Date().toISOString(),
        ]
      );
    }
  });
}
