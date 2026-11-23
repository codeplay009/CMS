export type UserRole = 'admin' | 'agent';

export interface User {
  id: string;
  username: string;
  fullName: string;
  role: UserRole;
  status: 'active' | 'inactive';
  createdAt: string;
}

export interface AuthTokens {
  accessToken: string;
  refreshToken: string;
  user: User;
}

export type MemberStatus = 'active' | 'inactive';

export interface Member {
  id: string;
  memberCode: string;
  fullName: string;
  phoneNumber: string;
  address: string;
  joiningDate: string; // YYYY-MM-DD
  status: MemberStatus;
  currentBalancePaise: number;
  totalDepositsPaise: number;
  totalWithdrawalsPaise: number;
  totalInterestPaise: number;
  version: number;
  createdAt: string;
  updatedAt: string;
}

export type TransactionType = 'deposit' | 'withdrawal' | 'interest' | 'reversal' | 'adjustment';
export type TransactionStatus = 'draft' | 'posted' | 'reversed';

export interface Transaction {
  id: string; // UUID
  memberId: string;
  type: TransactionType;
  amountPaise: number; // Always integer paise
  transactionDate: string; // ISO string
  businessDate: string; // YYYY-MM-DD in Asia/Kolkata
  status: TransactionStatus;
  description?: string;
  editReason?: string; // Admin edit reason for past deposits
  referenceTransactionId?: string; // For reversals and adjustments
  createdBy: string; // User ID
  createdByName?: string;
  deviceId?: string;
  idempotencyKey?: string;
  createdAt: string;
  updatedAt: string;
}

export interface InterestEntry {
  id: string;
  memberId: string;
  interestAmountPaise: number;
  applicablePeriod: string; // e.g. "2026-Q1" or "2026-03"
  entryDate: string; // YYYY-MM-DD
  notes?: string;
  relatedTransactionId: string;
  enteredBy: string;
  enteredByName?: string;
  createdAt: string;
}

export interface DailyCollectionSummary {
  date: string;
  totalCollectionPaise: number;
  depositCount: number;
  totalWithdrawalsPaise: number;
  withdrawalCount: number;
  agentCollections: {
    agentId: string;
    agentName: string;
    totalPaise: number;
    count: number;
  }[];
}

export interface SyncPushRequest {
  deviceId: string;
  transactions: Transaction[];
}

export interface SyncPushResult {
  acceptedIds: string[];
  rejectedIds: { id: string; reason: string }[];
  serverTimestamp: string;
}

export interface SyncPullResponse {
  serverTimestamp: string;
  members: Member[];
  transactions: Transaction[];
  hasMore: boolean;
  nextCursor?: string;
}

export interface ArchiveMetadata {
  id: string;
  period: string; // YYYY-MM
  googleDriveFileId?: string;
  recordCount: number;
  checksumSha256?: string;
  status: 'pending_approval' | 'archived' | 'failed';
  approvedBy?: string;
  archivedAt?: string;
  createdAt: string;
}
