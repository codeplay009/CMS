export const TIMEZONE = 'Asia/Kolkata';

export const TRANSACTION_TYPES = {
  DEPOSIT: 'deposit',
  WITHDRAWAL: 'withdrawal',
  INTEREST: 'interest',
  REVERSAL: 'reversal',
  ADJUSTMENT: 'adjustment',
} as const;

export const TRANSACTION_STATUS = {
  DRAFT: 'draft',
  POSTED: 'posted',
  REVERSED: 'reversed',
} as const;

export const USER_ROLES = {
  ADMIN: 'admin',
  AGENT: 'agent',
} as const;

export const MEMBER_STATUS = {
  ACTIVE: 'active',
  INACTIVE: 'inactive',
} as const;

export const APP_CONFIG = {
  NAME: 'Collection Management System',
  SHORT_NAME: 'CMS',
  LOCAL_DB_NAME: 'cms.db',
  DEFAULT_PAGE_SIZE: 50,
  ARCHIVE_CUTOFF_MONTHS: 12,
};
