# Collection Management System (CMS)

A production-minded, offline-first mobile and cloud application designed for daily collection management, financial member ledgers, automated reconciliation, and long-term cloud archival.

---

## 🌟 Key Features

- **Offline-First Mobile Client**:
  - Built with React Native & Expo.
  - Local database: `cms.db` via `expo-sqlite` with WAL mode and foreign key integrity.
  - Full offline session restoration: Open and operate the app without internet connectivity.
  - Automatic bidirectional sync with push queue, delta pull, and duplicate prevention.
- **Financial Ledger & Accurate Arithmetic**:
  - Integer-paise calculations (₹1.00 = 100 paise) preventing floating-point rounding errors.
  - Central ledger (`transactions` collection) serves as the immutable single source of truth.
  - Business timezone enforced at `Asia/Kolkata` (UTC+05:30).
- **Direct Past Deposit Edits with Audit Reason**:
  - Administrators can directly edit past deposits within the 12-month active window by providing a mandatory `editReason`.
  - Recalculates member balances atomically, marks transactions with an "EDITED" badge, and logs full before-and-after audit trails.
  - Agents are restricted to on-the-spot corrections of their own deposits recorded today; past dates are strictly locked.
- **Automated Self-Healing Balance Reconciliation**:
  - Background self-healing runs automatically whenever the Monthly Register is fetched online (`getMonthlyRegister`).
  - Audits and synchronizes member current balances and deposit totals against the transaction ledger, eliminating balance drift.
  - Includes dedicated admin reconciliation endpoint (`POST /api/members/reconcile-balances`) and CLI tool (`npm run reset-balances`).
- **Monthly Collection Register & Exports**:
  - Transposed monthly grid view (Member rows $\times$ Day columns) with member totals and daily totals.
  - Enhanced Excel (.xlsx) export including `Monthly Total (₹)`, `Total Avail Balance (₹)`, and `Comment` columns.
  - Universal date-range filter screen supporting CSV, Excel, and cross-platform PDF statement exports (native mobile sharing and browser web print).
- **Security & Cloud Archival**:
  - Role-Based Access Control (RBAC) separating **Agent** and **Admin** privileges.
  - Rolling 12-month data retention in MongoDB Atlas.
  - Automated compressed batch archival to Google Drive with SHA-256 checksums and two-step Admin verification.
  - Full system backup snapshots and disaster recovery restoration.

---

## 📁 Repository Structure

```
Collection Diary (Online)/
├── docs/                                  # Specifications & documentation
│   ├── SRS.md                             # Software Requirements Specification
│   ├── PROJECT_STATUS.md                  # Detailed implementation & module status
│   └── manual/                            # User Manual & PDF compiler
│       ├── User_Manual_Collection_Diary.pdf
│       ├── User_Manual_CMS.html
│       └── build_manual_pdf.py
├── shared/                                # Shared TypeScript types & helper utilities
├── cms-backend/                           # Express.js REST API & MongoDB Atlas backend
│   ├── e2eTest.js                         # 29-test automated E2E test suite
│   ├── scripts/resetBalances.js           # Standalone ledger balance reconciliation script
│   ├── tests/                             # Unit & financial arithmetic tests
│   └── src/                               # Backend modules (auth, members, tx, sync, etc.)
└── collection-management-system/          # React Native / Expo mobile application
    └── src/                               # Mobile UI screens, SQLite database & services
```

---

## 🔐 Default Credentials

| Role | Username | Password | Notes |
| :--- | :--- | :--- | :--- |
| **Administrator** | `admin` | `Admin@123` | Full access: member CRUD, withdrawals, interest, past edits, exports, archives |
| **Field Agent** | `agent1` | `Agent@123` | Restricted access: member lookup, today collections, same-day corrections |

---

## 🚀 Quick Start

### Prerequisites
- Node.js (v18.x to v22.x LTS)
- npm or pnpm
- MongoDB Atlas cluster URI configured in `cms-backend/.env`

### 1. Backend Setup
```bash
cd cms-backend
npm install
npm run dev
```
*Backend runs by default on port `5000` (or `PORT` specified in `.env`).*

### 2. Run Comprehensive E2E Tests
```bash
cd cms-backend
npm test
```
*Runs all 29 automated end-to-end integration tests on an isolated test port (`5055`), validating 100% of workflows without affecting production data.*

### 3. Reconcile Member Balances (CLI)
```bash
cd cms-backend
npm run reset-balances
```
*Scans the central `transactions` collection, recalculates every member's balance and deposit totals, and fixes any balance discrepancies.*

### 4. Mobile App Setup
```bash
cd collection-management-system
npm install
npx expo start
```
*Press `w` to open in web browser, or scan the QR code with Expo Go on Android/iOS.*

---

## 📖 User Documentation

- **End-User Manual**: See [User_Manual_Collection_Diary.pdf](file:///c:/Workspace/Mobile-Project/Collection%20Diary%20(Online)/User_Manual_Collection_Diary.pdf) for a step-by-step, non-technical guide covering daily workflows for both Field Agents and Admins.
- **Requirements Specification**: See [SRS.md](file:///c:/Workspace/Mobile-Project/Collection%20Diary%20(Online)/SRS.md) for complete technical, database, and security specifications.
- **Project Status & Verification**: See [PROJECT_STATUS.md](file:///c:/Workspace/Mobile-Project/Collection%20Diary%20(Online)/PROJECT_STATUS.md).
