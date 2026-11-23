# Collection Management System (CMS) - Project Status

## 1. Overview & Identity
- **Full Name**: Collection Management System
- **Short Name**: CMS
- **Workspace**: `C:\Workspace\Mobile-Project\Collection Diary (Online)`
- **Mobile Project**: `collection-management-system/`
- **Backend Project**: `cms-backend/`
- **Shared Code**: `shared/`
- **Local Database**: `cms.db` (SQLite via `expo-sqlite`)
- **Central Database**: MongoDB Atlas (`cms`)
- **Archival / Backups**: Google Drive API integration via Express backend
- **User Documentation**: `User_Manual_Collection_Diary.pdf`
- **Current Status**: **Production Ready** (All modules implemented, 29/29 E2E tests passing, clean TypeScript builds)

---

## 2. Completed Modules & Implementation

### A. Shared Architecture (`shared/`)
- `types.ts`: Strictly typed contracts for Users, Roles, Members, Transactions (including `editReason`), Ledgers, Sync Queue, and Archives.
- `constants.ts`: Timezone (`Asia/Kolkata`), transaction types (`deposit`, `withdrawal`, `interest`), roles (`admin`, `agent`), retention cutoff (12 months).
- `utils.ts`: Floating-point free integer paise conversions (`rupeesToPaise`, `paiseToRupees`), standard Indian currency formatter (`formatCurrency`), and business timezone calculations.

### B. Backend Services (`cms-backend/`)
- **Authentication & RBAC (`src/modules/auth/`)**:
  - Secure bcrypt password hashing with salt factor 10.
  - JWT Access tokens (15m expiry) and Refresh tokens (30d expiry) with rotation.
  - Device session tracking and revocation in MongoDB `device_sessions`.
  - Automatic seeding of default Admin (`admin` / `Admin@123`) and Agent (`agent1` / `Agent@123`).
  - Strict RBAC middleware (`requireRole(['admin'])`).
- **Members Management (`src/modules/members/`)**:
  - Full CRUD for Admins.
  - Agents have read-only access to member directory and ledger profiles.
  - Soft deactivation/reactivation preserving full historical ledger records.
  - Dedicated reconciliation endpoint (`POST /api/members/reconcile-balances`) to recompute member balances from the ledger.
- **Financial Ledger & Transactions (`src/modules/transactions/`)**:
  - Integer paise ledger arithmetic preventing IEEE-754 floating-point rounding errors.
  - Business date restrictions: Agents can only record deposits for the current business date in `Asia/Kolkata`.
  - Idempotency checks preventing duplicate transactions on network retries (`idempotencyKey` index).
  - Balance-checked withdrawals (Admin only): Available balance validation prevents overdrafts.
  - **Direct Past Deposit Edits by Admin**: Replaced legacy reversal workflows with direct past deposit editing. Admins can edit any deposit within the 12-month active window by providing a mandatory `editReason`. Atomically updates ledger amounts, recalculates member balances, logs audit details, and records the change history.
  - **Agent Same-Day Correction**: Agents can edit on-the-spot mistakes on their own deposits created today; past dates remain locked.
- **Manual Interest Management (`src/modules/interest/`)**:
  - Admin-only manual interest entry. Atomically creates ledger transaction and credits member balance.
- **Collections & Dashboards (`src/modules/collections/`)**:
  - Daily collection summaries with agent performance breakdown and net cash flow for Admins.
  - **Monthly Collection Register Matrix**: Transposed ledger view (Member rows $\times$ Day columns).
  - **Self-Healing Background Reconciliation**: Whenever the register is fetched online (`getMonthlyRegister`), the system automatically recalculates and synchronizes each member's current balance and deposit totals directly from the `transactions` ledger collection, self-healing any drift without requiring manual user intervention.
  - **Enhanced Register Excel Export**: Includes all calendar days, `Monthly Total (₹)`, `Total Avail Balance (₹)`, and `Comment` columns.
- **Offline Sync Engine (`src/modules/sync/`)**:
  - Bidirectional push/pull delta sync endpoints.
  - Validates permissions, business dates, and idempotency keys server-side.
- **Google Drive Archiving & Backups (`src/modules/archives/`, `src/modules/backups/`)**:
  - Monthly batch archival for transactions older than 12-month retention.
  - SHA-256 integrity checksumming and record count verification.
  - Two-step Admin approval required before active records are pruned.
  - Full encrypted system snapshots with one-click verified restoration.
- **Immutable Audit Logging (`src/modules/audit/`)**:
  - Records user ID, action, entity type, previous/new values, IP, device ID, and reason.
- **Automated Verification & Tooling**:
  - `e2eTest.js` (`npm test`): 29 automated end-to-end integration tests covering authentication, member management, today collections, idempotency, agent past date restrictions, admin past edits with reason, balance recalculation, withdrawals, interest, register matrix, self-healing reconciliation, export generators, and audit trails.
  - `resetBalances.js` (`npm run reset-balances`): Standalone database utility script to audit and reconcile all member balances from the central transaction ledger.

### C. Mobile Application (`collection-management-system/`)
- **SQLite Engine (`src/database/sqlite.ts`, repositories)**:
  - Local database `cms.db` with WAL mode and foreign key enforcement.
  - Tables: `members`, `transactions` (with `edit_reason`), `sync_queue`, `sync_metadata`, `cached_session`.
  - Atomic local transaction persistence alongside sync queue entries.
- **API & Offline Session (`src/services/api/`, `src/hooks/useAuth.tsx`)**:
  - SecureStore token storage for sensitive JWT tokens.
  - Offline session restoration: Allows previously authenticated users to open app without internet and continue permitted operations.
  - Auto-refresh mechanism on 401/403.
- **Exporting & Sharing (`src/services/exports/exportService.ts`)**:
  - Safe CSV generator with formula injection protection (`=`, `+`, `-`, `@` escaped).
  - Excel (.xlsx) generator using `xlsx` with styled header blocks and auto-fitted columns.
  - **Cross-Platform PDF Generator**: Reliable PDF generation with web window print preview/save-as-PDF support and native mobile sharing fallback via `Print.printAsync({ html })`.
  - Native mobile sharing dialog via `expo-sharing`.
- **Role-Based UI Screens**:
  - Branded Login screen with configurable backend server URL switcher.
  - Daily Dashboard with live sync counter badge.
  - Member directory and rich profile ledger viewer with transaction statement.
  - Today-only deposit entry with instant local balance updates.
  - Withdrawal screen with available balance validation (Admin only).
  - Manual interest entry screen (Admin only).
  - Monthly collection register matrix (horizontal columns, vertical rows) with pull-to-refresh and automatic background reconciliation.
  - Universal date-range filter screen with multi-month selection, admin past deposit edit modal with mandatory reason, edited transaction badges, and CSV/Excel/PDF export options.
  - Archive and Backup managers (Admin only).

---

## 3. Directory Layout & Key Files

```
Collection Diary (Online)/
├── PROJECT_STATUS.md                      # Overall project tracking & status
├── README.md                              # Quick start & architecture documentation
├── SRS.md                                 # Software Requirements Specification
├── User_Manual_Collection_Diary.pdf       # Non-technical end-user manual (Agents & Admins)
├── User_Manual_CMS.html                   # HTML source for User Manual
├── build_manual_pdf.py                    # ReportLab script compiling the PDF manual
├── shared/
│   ├── types.ts                           # Shared TypeScript interfaces
│   ├── constants.ts                       # App constants (roles, limits, timezone)
│   └── utils.ts                           # Currency & date helper utilities
├── cms-backend/
│   ├── e2eTest.js                         # 29-test comprehensive automated E2E test suite
│   ├── resetBalances.js                   # CLI utility to reconcile member balances
│   ├── package.json                       # Scripts: dev, build, test, reset-balances
│   └── src/
│       ├── config/index.ts                # Environment configuration
│       ├── database/mongo.ts              # MongoDB Atlas connection & indexing
│       ├── middleware/auth.ts             # JWT auth & RBAC middleware
│       ├── middleware/errorHandler.ts     # Global centralized error handler
│       └── modules/
│           ├── auth/                      # Login, token refresh, sessions
│           ├── members/                   # Member CRUD & balance reconciliation
│           ├── transactions/              # Ledger, deposits, past edits, withdrawals
│           ├── interest/                  # Manual interest credit
│           ├── collections/               # Daily dashboard & monthly register
│           ├── sync/                      # Bidirectional offline sync
│           ├── archives/                  # 12-month Google Drive archival
│           ├── backups/                   # Encrypted snapshots & restoration
│           └── audit/                     # Immutable audit logging
└── collection-management-system/
    ├── src/
    │   ├── database/                      # SQLite engine, schema & repositories
    │   ├── services/                      # API client, sync engine, export service
    │   ├── hooks/                         # useAuth, useTransactionRefresh
    │   ├── navigation/                    # Role-based React Navigation stacks
    │   ├── components/                    # UI cards, badges, date pickers, modals
    │   └── modules/
    │       ├── auth/LoginScreen.tsx
    │       ├── dashboard/DailyDashboardScreen.tsx
    │       ├── members/                   # Directory, profile, add/edit member
    │       ├── transactions/              # Deposit, withdrawal, universal filter & edit
    │       ├── interest/ManualInterestScreen.tsx
    │       ├── reports/MonthlyRegisterScreen.tsx
    │       └── admin/                     # Archive & backup screens
    ├── App.tsx
    ├── package.json
    └── app.json
```

---

## 4. Verification & Quality Gates

| Verification Gate | Command | Status | Notes |
| :--- | :--- | :---: | :--- |
| **Backend TypeScript Build** | `cd cms-backend && npx tsc --noEmit` | ✅ Pass | 0 errors |
| **Mobile TypeScript Build** | `cd collection-management-system && npx tsc --noEmit` | ✅ Pass | 0 errors |
| **Backend E2E Test Suite** | `cd cms-backend && npm test` | ✅ Pass | 29/29 tests passed (100%) |
| **Database Self-Healing** | `cd cms-backend && npm run reset-balances` | ✅ Pass | Ledger re-aggregation validated |
| **User Manual PDF** | `python build_manual_pdf.py` | ✅ Pass | Formatted PDF generated |
