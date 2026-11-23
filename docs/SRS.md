# SOFTWARE REQUIREMENTS SPECIFICATION (SRS)
## Collection Management System (CMS)

**Document Version:** 1.1.0  
**Status:** Approved / Current Implementation Baseline  
**Target Environment:** Mobile (Expo Go / React Native) & Cloud Backend (Node.js / Express / MongoDB Atlas)  
**Business Timezone:** `Asia/Kolkata` (UTC+05:30)  
**Primary Currency Unit:** Indian Rupee (Stored internally as integer Paise: ₹1.00 = 100 paise)  

---

## 1. INTRODUCTION

### 1.1 Purpose
This Software Requirements Specification (SRS) document provides a complete and definitive description of the functional, non-functional, architectural, and security requirements for the **Collection Management System (CMS)**. It serves as the primary technical specification for developers, architects, testers, and operational stakeholders.

### 1.2 Scope of the System
**CMS** is an offline-first, mobile-centric financial collection management and member ledger system. It replaces paper diaries and manual spreadsheet registers with an immutable ledger, offline-capable collection recording, automated synchronization, date-range reporting, automated self-healing balance reconciliation, and 12-month rolling cloud archival.

Key operational goals:
- Accommodate 100 to 500+ active field members and daily collection routes.
- Enable field collection agents to operate seamlessly in areas with intermittent or zero internet connectivity.
- Enforce strict server-side Role-Based Access Control (RBAC) separating Field Agents from System Administrators.
- Guarantee financial data integrity with integer-paise calculations, audited past deposit corrections with mandatory reasons, and immutable audit logs.
- Provide self-healing balance reconciliation where the central transaction ledger remains the single source of truth.
- Archive records older than 12 months to Google Drive to keep the central operational database lean, fast, and cost-effective.

### 1.3 Definitions, Acronyms, and Abbreviations
- **CMS**: Collection Management System.
- **Agent**: Field personnel authorized to collect daily deposits and view assigned member profiles.
- **Admin**: System Administrator with full operational, financial, reporting, and archival privileges.
- **Paise**: Integer monetary unit (1 Rupee = 100 paise). Prevents IEEE-754 floating-point rounding errors.
- **Offline-First**: Architectural design where client data is written locally to SQLite first, guaranteeing immediate responsiveness and background network sync.
- **Idempotency Key**: Unique identifier ensuring that retried API requests do not generate duplicate financial entries.
- **Direct Past Edit with Audit Reason**: An audited modification to a past deposit entry (restricted to Admins within the 12-month active window with a mandatory non-empty explanation) that atomically recalculates account balances without deleting ledger history. Same-day deposit corrections are permitted for Agents on their own entries.
- **Self-Healing Reconciliation**: Automated background verification and synchronization of member balances against the transaction ledger during register fetches, ensuring zero balance drift.
- **RBAC**: Role-Based Access Control.
- **WAL**: Write-Ahead Logging (SQLite journaling mode for crash tolerance).

---

## 2. OVERALL DESCRIPTION

### 2.1 Product Perspective & High-Level Architecture
CMS operates across three architectural tiers:

```
┌────────────────────────────────────────────────────────┐
│               MOBILE CLIENT (EXPO GO)                  │
│       React Native, TypeScript, Expo SQLite            │
│       Local Storage: cms.db (WAL Mode)                 │
└───────────────────────────┬────────────────────────────┘
                            │
               HTTPS / REST │ JWT Bearer Tokens
                            ▼
┌────────────────────────────────────────────────────────┐
│             BACKEND API (cms-backend)                  │
│       Node.js, Express.js, TypeScript, Zod             │
│       RBAC Engine, Audit Logger, Sync Coordinator      │
└─────────────┬────────────────────────────┬─────────────┘
              │                            │
   Active Data│(<= 12 Months)              │Archives (> 12 Months) & Backups
              ▼                            ▼
┌───────────────────────────┐    ┌───────────────────────────────┐
│       MONGODB ATLAS       │    │       GOOGLE DRIVE API        │
│       Database: cms       │    │     Folder: CMS/Archives      │
└───────────────────────────┘    └───────────────────────────────┘
```

1. **Mobile Client (`collection-management-system`)**: Single universal application deployed via Expo Go. Hosts private device storage (`cms.db`).
2. **Backend Server (`cms-backend`)**: Node.js/Express REST API enforcing business rules, atomic MongoDB ledger transactions, and audit logging.
3. **Primary Storage**: MongoDB Atlas Free Tier storing active members, device sessions, and rolling 12 months of live transactions.
4. **Archival & Disaster Recovery**: Google Drive API accessed strictly through backend proxies for monthly encrypted archive batches and database snapshots.

### 2.2 User Classes & Permissions Matrix

CMS defines two distinct operational user roles using one common mobile application and login screen:

| Operational Feature / Permission | Field Agent | Administrator |
| :--- | :---: | :---: |
| Single Screen Authentication & Persistent Login | ✅ | ✅ |
| Offline Session Restoration | ✅ | ✅ |
| View Member Directory & Profile Details | ✅ | ✅ |
| Create New Members | ❌ *(Denied)* | ✅ |
| Edit Member Profile Information | ❌ *(Denied)* | ✅ |
| Deactivate / Reactivate Members | ❌ *(Denied)* | ✅ |
| Record Deposits for Current Business Date (`Today`) | ✅ | ✅ |
| Record Backdated or Historical Deposits | ❌ *(Denied)* | ✅ |
| Edit Same-Day Deposits (Created Today by Self) | ✅ | ✅ |
| Edit Past Deposits (<= 12 Months with Reason) | ❌ *(Denied)* | ✅ |
| Hard Delete Posted Transactions | ❌ *(Denied)* | ❌ *(Prohibited)* |
| Process Member Withdrawals (Payouts) | ❌ *(Denied)* | ✅ |
| Credit Manual Interest to Accounts | ❌ *(Denied)* | ✅ |
| View Daily Collection Dashboard (Deposits) | ✅ | ✅ |
| View Daily Withdrawals & Net Cash Summary | ❌ *(Denied)* | ✅ |
| View Monthly Collection Matrix Register | ✅ *(View Only)* | ✅ *(View & Export)* |
| Universal Date-Range Transaction Filter | ✅ | ✅ |
| Export Filtered Data to CSV, Excel, PDF | ❌ *(Denied by default)* | ✅ |
| Reconcile Member Balances from Central Ledger | ❌ *(Denied)* | ✅ *(Auto & On-Demand API)* |
| Manage Monthly Google Drive Archives | ❌ *(Denied)* | ✅ |
| Retrieve Historical Archived Records | ❌ *(Denied)* | ✅ |
| Create & Restore System Backups | ❌ *(Denied)* | ✅ |
| Inspect Immutable Audit Logs | ❌ *(Denied)* | ✅ |

### 2.3 Operating Environment
- **Client Devices**: Android 8.0+ and iOS 14.0+ smartphones running the Expo Go client.
- **Backend Hosting**: Node.js runtime (v18.x to v22.x LTS) on Linux / Windows.
- **Database**: MongoDB Atlas 6.0+ (M0/M2 clusters).
- **Network**: Operates online, intermittent, or fully offline.

---

## 3. FUNCTIONAL REQUIREMENTS

### Module 1: Authentication & Session Management
- **FR-1.1**: The system must provide a unified login screen for both Agents and Admins.
- **FR-1.2**: Passwords must be hashed using `bcrypt` / `bcryptjs` with a work factor of 10. Plain-text passwords must never be logged or stored.
- **FR-1.3**: On successful login, the server must issue a short-lived JWT Access Token (15-minute expiration) and a long-lived Refresh Token (30-day expiration).
- **FR-1.4**: Mobile devices must store authentication tokens inside `expo-secure-store` (backed by iOS Keychain / Android Keystore).
- **FR-1.5**: **Offline Session Restoration**: When a user opens the app without an internet connection, CMS must restore the local session from SQLite `cached_session` and permit offline operations.
- **FR-1.6**: When online connectivity resumes, the client must automatically validate the session, execute token refresh rotation, and re-verify account status.
- **FR-1.7**: Admins must have the capability to revoke specific device sessions remotely.

### Module 2: Member Management
- **FR-2.1**: Each member record must contain: Unique UUID, Member Code (unique alphanumeric identifier), Full Name, Phone Number, Address, Joining Date (`YYYY-MM-DD`), and Status (`active` / `inactive`).
- **FR-2.2**: Only Admins can register new members or modify existing profile details.
- **FR-2.3**: **Soft Deactivation**: Inactive members cannot receive deposits or process withdrawals. Deactivation must never delete a member's historical ledger transactions.
- **FR-2.4**: Member profile views must dynamically calculate and display:
  - Current Account Balance
  - Total Lifetime Deposits
  - Total Lifetime Withdrawals
  - Total Lifetime Interest Credited
  - Chronological transaction statement.
- **FR-2.5 (Member Balance Reconciliation)**: The system provides `POST /api/members/reconcile-balances` (Admin only) to recompute and synchronize all member balances from ledger records.

### Module 3: Financial Ledger & Transaction Processing
- **FR-3.1 (Monetary Representation)**: All financial amounts must be processed and stored as integer paise. Conversion formulas:
  $$\text{Amount (Paise)} = \text{round}(\text{Rupees} \times 100)$$
- **FR-3.2 (Ledger Invariant)**: The current balance of any member must strictly satisfy:
  $$\text{Current Balance} = \text{Deposits} - \text{Withdrawals} + \text{Interest}$$
- **FR-3.3 (Agent Date Restriction)**: Agents can only record deposits for the current business date determined by server timezone `Asia/Kolkata`. Backdated submissions must be rejected by the backend API.
- **FR-3.4 (Direct Past Deposit Edits with Mandatory Reason)**:
  - Posted transactions cannot be deleted.
  - Admins can directly edit the deposit amount of any transaction within the 12-month active window by providing a non-empty `editReason`. The backend adjusts member balances atomically, stamps `editReason` and updated timestamp, marks the record as edited, and logs an entry in `audit_logs`.
  - Field Agents can edit deposit amounts only for their own transactions created on the current business date (same-day corrections). Historical transactions are locked for Agents.
- **FR-3.5 (Withdrawal Validation)**: The backend must reject any withdrawal attempt where:
  $$\text{Withdrawal Amount} > \text{Member Available Balance}$$
- **FR-3.6 (Manual Interest Entry)**: Admins can manually credit interest by specifying Member ID, Amount (in ₹), Applicable Period (e.g. `2026-Q1`), and Notes. The system must atomically credit the account balance and record an `interest` transaction.
- **FR-3.7 (Idempotency)**: All transactions must carry a client-generated UUID / idempotency key to guarantee that network retries never result in duplicate financial postings.

### Module 4: Offline-First Synchronization Engine
- **FR-4.1**: When offline, creating a transaction must atomically:
  1. Insert the record into the local SQLite `transactions` table.
  2. Insert a queued task into the `sync_queue` table.
  3. Update the member's cached balance in `members`.
- **FR-4.2**: The mobile application must maintain a live badge showing the count of pending sync items.
- **FR-4.3**: When network connectivity is detected (or when the user taps "Sync"), the client must:
  1. **Push Phase**: Send pending transactions to `/api/sync/push`.
  2. **Acknowledgement Phase**: Process accepted transaction IDs, mark queue entries `synced`, and log any rejected IDs with reasons.
  3. **Pull Phase**: Query `/api/sync/pull?since={timestamp}` to incrementally fetch updated server records and update SQLite.
- **FR-4.4**: Two offline devices recording collections for different members must merge cleanly on the server without race conditions or overwriting.

### Module 5: Daily Collection Dashboard & Monthly Register
- **FR-5.1 (Daily Dashboard)**: Displays today's total deposit collection amount, total collection count, and member-wise breakdown. For Admins, it additionally displays daily withdrawals and net cash flow.
- **FR-5.2 (Monthly Register Matrix & Self-Healing Reconciliation)**:
  - Provides a transposed ledger grid for any selected month/year:
    - **Rows**: Members (scrolling vertically through member directory: Member Code & Name).
    - **Columns**: Days of the month (Day 1 through Day 28/29/30/31 scrolling horizontally).
    - **Cells**: Daily collection deposit amount recorded for that member on that specific day.
    - **Aggregates**: Row-wise Member Total (at the end of each member row), Column-wise Daily Total (at the bottom of each day column), and Monthly Grand Total.
  - **Self-Healing Reconciliation**: Whenever `getMonthlyRegister` is invoked online, the system automatically audits and recalculates every member's balance and total deposits from the `transactions` ledger, resolving any balance drift without manual intervention.
  - **Enhanced Register Excel Export**: Includes Member Code, Full Name, all calendar days (1-31), `Monthly Total (₹)`, `Total Avail Balance (₹)`, and `Comment` columns.

### Module 6: Universal Filtering & Export Engine
- **FR-6.1**: The universal transaction filter must support:
  - Multi-month date ranges (e.g., `2026-01` through `2026-03`).
  - Specific Member filtering.
  - Transaction Type filtering (`deposit`, `withdrawal`, `interest`).
  - Inspection of edit reasons and edit badges for modified transactions.
- **FR-6.2 (Formula Injection Protection)**: In all CSV exports, fields beginning with `=`, `+`, `-`, or `@` must be prepended with a single quote (`'`) to neutralize executable formula injection in Microsoft Excel and Google Sheets.
- **FR-6.3 (Cross-Platform Export Formats)**: Admins must be able to export filtered records as:
  - **CSV** (Comma-Separated Values).
  - **Excel** (`.xlsx` spreadsheet workbook with header styling and auto-fit columns).
  - **PDF** (Formatted financial statement with print dialog for web browsers and native mobile sharing fallback via `Print.printAsync`).
- **FR-6.4**: Exports must integrate with native OS mobile share sheets (`expo-sharing`) allowing sharing via WhatsApp, Email, or device storage.

### Module 7: Google Drive Archival (12-Month Retention)
- **FR-7.1**: The active MongoDB database retains transactions for a rolling window of 12 calendar months.
- **FR-7.2**: Transactions older than 12 months are batched monthly (e.g., `2025-01`).
- **FR-7.3**: The backend compresses and encrypts the batch, computes an SHA-256 checksum, and uploads the archive file to Google Drive (`CMS/Archives/YYYY/`).
- **FR-7.4 (Two-Step Admin Approval)**: Archived transactions are **never deleted from MongoDB automatically**. The Admin must inspect the record count and checksum verification status, then explicitly confirm removal from the active database.
- **FR-7.5**: Historical archives remain searchable and retrievable by Admins through authenticated Express APIs.

### Module 8: Disaster Recovery, Backups & Audit Logs
- **FR-8.1**: Admins can generate full system backup snapshots containing users, members, transactions, interest entries, and archive metadata.
- **FR-8.2**: Backups must be checksummed with SHA-256. Restorations must re-verify the checksum before applying changes to MongoDB.
- **FR-8.3**: All critical business actions (login/logout, member creation, status toggles, deposits, withdrawals, past deposit edits with reason, interest credits, archive approvals, backup restores) must generate immutable records in the `audit_logs` collection.

---

## 4. DATABASE SCHEMAS

### 4.1 Central MongoDB Atlas Collections (`cms`)

#### Collection: `users`
```json
{
  "_id": "UUID string",
  "username": "string (unique index, lowercase)",
  "passwordHash": "bcrypt string",
  "fullName": "string",
  "role": "enum ('admin', 'agent')",
  "status": "enum ('active', 'inactive')",
  "createdAt": "ISO 8601 Date String"
}
```

#### Collection: `members`
```json
{
  "_id": "UUID string",
  "memberCode": "string (unique index)",
  "fullName": "string",
  "phoneNumber": "string",
  "address": "string",
  "joiningDate": "YYYY-MM-DD",
  "status": "enum ('active', 'inactive')",
  "currentBalancePaise": "integer",
  "totalDepositsPaise": "integer",
  "totalWithdrawalsPaise": "integer",
  "totalInterestPaise": "integer",
  "version": "integer (optimistic locking)",
  "createdAt": "ISO 8601 Date String",
  "updatedAt": "ISO 8601 Date String"
}
```

#### Collection: `transactions`
```json
{
  "_id": "UUID string",
  "memberId": "UUID string (index)",
  "type": "enum ('deposit', 'withdrawal', 'interest')",
  "amountPaise": "integer",
  "transactionDate": "ISO 8601 Date String",
  "businessDate": "YYYY-MM-DD (index)",
  "status": "enum ('posted', 'edited')",
  "description": "string",
  "editReason": "string (optional, populated when past deposit is edited)",
  "createdBy": "UUID string",
  "createdByName": "string",
  "deviceId": "string",
  "idempotencyKey": "string (unique sparse index)",
  "createdAt": "ISO 8601 Date String",
  "updatedAt": "ISO 8601 Date String"
}
```

#### Collection: `archive_metadata`
```json
{
  "_id": "UUID string",
  "period": "YYYY-MM (unique index)",
  "recordCount": "integer",
  "checksumSha256": "string",
  "status": "enum ('pending_approval', 'archived', 'failed')",
  "googleDriveFileId": "string",
  "approvedBy": "UUID string",
  "approvedByName": "string",
  "archivedAt": "ISO 8601 Date String",
  "createdAt": "ISO 8601 Date String"
}
```

#### Collection: `audit_logs`
```json
{
  "_id": "UUID string",
  "userId": "UUID string",
  "userRole": "string",
  "action": "string",
  "entityType": "string",
  "entityId": "string",
  "previousValues": "object (optional)",
  "newValues": "object (optional)",
  "deviceId": "string",
  "ipAddress": "string",
  "timestamp": "ISO 8601 Date String"
}
```

### 4.2 Local Mobile SQLite Database (`cms.db`)

- **`cached_session`**: Stores user ID, username, role, and offline auth token timestamps.
- **`members`**: Mirror of active members with local balances and version tags.
- **`transactions`**: Local transaction ledger with foreign key reference to `members`, including `edit_reason TEXT`.
- **`sync_queue`**: Pending sync tasks (`id`, `action`, `payload`, `retry_count`, `status`, `created_at`).
- **`sync_metadata`**: Delta sync cursor timestamps (`last_pull_timestamp`).

---

## 5. NON-FUNCTIONAL REQUIREMENTS

### 5.1 Performance
- Local transaction recording in SQLite must execute in `< 50ms`.
- Daily collection dashboard must load in `< 200ms` when reading from local database.
- Synchronization engine must batch sync up to 100 transactions per HTTP payload.

### 5.2 Security
- **Transport Security**: All API communication must occur over TLS/HTTPS.
- **Credential Storage**: No passwords or raw JWTs may be stored in standard `AsyncStorage`. `expo-secure-store` is mandatory.
- **Formula Injection Mitigation**: Neutralize formula injection in CSV exports before sharing.
- **No Third-Party Cloud Leaks**: Google Drive service account credentials must reside strictly on the Express backend; mobile devices never receive Drive credentials.

### 5.3 Reliability & Offline Tolerance
- SQLite must operate with `PRAGMA journal_mode = WAL` and `PRAGMA foreign_keys = ON` to prevent corruption during unexpected phone shutdowns.
- Network connection timeouts must fail gracefully without deleting pending queue items.

---

## 6. VERIFICATION & ACCEPTANCE CRITERIA

The system is considered production-ready when:
1. An Agent can record collections in airplane mode, close the app, restart the device, reopen the app, and see all pending collections preserved.
2. Connecting to Wi-Fi/cellular pushes the pending collections to MongoDB Atlas without duplicate entries or balance mismatches.
3. Agents are strictly blocked from creating members, recording withdrawals, crediting interest, submitting backdated collections, or editing past days' collections.
4. Admins can directly edit any past deposit within the 12-month active window by providing a mandatory `editReason`, automatically updating member balances and recording an audit trail.
5. Opening the Monthly Register automatically executes background self-healing reconciliation against the central transaction ledger.
6. Admins can filter collection data across date ranges and export verified CSV, Excel (.xlsx with Member Balance & Comment columns), and cross-platform PDF statements.
7. Monthly transactions older than 12 months can be archived, verified via SHA-256 checksum, approved by Admin, and safely retrieved.
8. Automated end-to-end regression tests (`npm test` in `cms-backend`) pass 100% across all 29 test scenarios.
