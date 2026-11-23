process.env.NODE_ENV = 'test';
require('dotenv').config();
const { MongoClient } = require('mongodb');
const { connectToDatabase } = require('./dist/cms-backend/src/database/mongo');

// Import the express app from compiled dist
const appModule = require('./dist/cms-backend/src/index');
const app = appModule.default || appModule;

const PORT = 5055;
let server;
let adminToken = '';
let agentToken = '';
let testMemberId = '';
let testDepositId = '';
let testAgentId = '';
let passedTests = 0;
let totalTests = 0;

function logResult(name, success, detail = '') {
  totalTests++;
  if (success) {
    passedTests++;
    console.log(`  ✅ [PASS] ${name} ${detail ? '(' + detail + ')' : ''}`);
  } else {
    console.error(`  ❌ [FAIL] ${name} ${detail ? '--> ' + detail : ''}`);
  }
}

async function api(path, options = {}) {
  const url = `http://127.0.0.1:${PORT}${path}`;
  const headers = {
    'Content-Type': 'application/json',
    ...(options.token ? { Authorization: `Bearer ${options.token}` } : {}),
    ...(options.headers || {}),
  };

  const res = await fetch(url, {
    method: options.method || 'GET',
    headers,
    body: options.body ? JSON.stringify(options.body) : undefined,
  });

  let data = null;
  try {
    data = await res.json();
  } catch (e) {
    data = null;
  }
  return { status: res.status, ok: res.ok, data };
}

async function runE2E() {
  console.log('===============================================================');
  console.log('🚀 STARTING COMPREHENSIVE E2E FEATURE VERIFICATION TEST SUITE');
  console.log('===============================================================\n');

  console.log('Connecting to database...');
  const db = await connectToDatabase();

  // Ensure default admin user is seeded for testing
  const usersCol = db.collection('users');
  const adminUser = await usersCol.findOne({ username: 'admin' });
  const bcrypt = require('bcryptjs');
  if (!adminUser) {
    const adminHash = await bcrypt.hash('Admin@123', 10);
    await usersCol.insertOne({
      _id: require('uuid').v4(),
      username: 'admin',
      passwordHash: adminHash,
      fullName: 'System Administrator',
      role: 'admin',
      status: 'active',
      createdAt: new Date().toISOString(),
    });
    console.log('[Seed] Admin user seeded.');
  } else {
    // Ensure admin password is reset to Admin@123 for test reproducibility
    const adminHash = await bcrypt.hash('Admin@123', 10);
    await usersCol.updateOne({ username: 'admin' }, { $set: { passwordHash: adminHash, status: 'active' } });
  }

  // Start Express Test Server
  await new Promise((resolve) => {
    server = app.listen(PORT, '127.0.0.1', () => {
      console.log(`[Test Harness] Server listening on http://127.0.0.1:${PORT}\n`);
      resolve();
    });
  });

  try {
    // -----------------------------------------------------------------
    // TEST 1: Health Check
    // -----------------------------------------------------------------
    console.log('👉 Module 0: System Health & Availability');
    const health = await api('/health');
    logResult('Backend API Health Check', health.status === 200 && health.data?.status === 'ok');

    // -----------------------------------------------------------------
    // TEST 2: Authentication (Admin & Agent)
    // -----------------------------------------------------------------
    console.log('\n👉 Module 1: Authentication & Role-Based Access Control');
    
    // 2.1 Invalid Login
    const badLogin = await api('/api/auth/login', {
      method: 'POST',
      body: { username: 'admin', password: 'WrongPassword999' },
    });
    logResult('Invalid password rejection', badLogin.status === 401);

    // 2.2 Admin Login
    const adminLogin = await api('/api/auth/login', {
      method: 'POST',
      body: { username: 'admin', password: 'Admin@123' },
    });
    adminToken = adminLogin.data?.data?.accessToken || '';
    logResult('Admin Login (admin / Admin@123)', adminLogin.status === 200 && !!adminToken, `Role: ${adminLogin.data?.data?.user?.role}`);

    // 2.3 Create Agent User (Admin Only)
    const agentUsername = `e2e_agent_${Date.now().toString().slice(-4)}`;
    const createAgentRes = await api('/api/auth/users', {
      method: 'POST',
      token: adminToken,
      body: {
        username: agentUsername,
        password: 'AgentPassword@123',
        fullName: 'Test Agent E2E',
        role: 'agent',
      },
    });
    testAgentId = createAgentRes.data?.data?.id || '';
    logResult('Admin creates Field Agent account', createAgentRes.status === 201, `Agent: ${agentUsername}`);

    // 2.4 Agent Login
    const agentLogin = await api('/api/auth/login', {
      method: 'POST',
      body: { username: agentUsername, password: 'AgentPassword@123' },
    });
    agentToken = agentLogin.data?.data?.accessToken || '';
    logResult('Agent Login verification', agentLogin.status === 200 && !!agentToken, `Role: ${agentLogin.data?.data?.user?.role}`);

    // -----------------------------------------------------------------
    // TEST 3: Member Management
    // -----------------------------------------------------------------
    console.log('\n👉 Module 2: Member Management & RBAC Enforcement');

    // 3.1 Agent blocked from creating member
    const agentCreateMember = await api('/api/members', {
      method: 'POST',
      token: agentToken,
      body: {
        memberCode: `M_BLOCKED_${Date.now()}`,
        fullName: 'Blocked Member',
        phoneNumber: '9876543210',
        address: 'Test Address',
        joiningDate: '2026-11-23',
      },
    });
    logResult('RBAC: Agent blocked from creating members', agentCreateMember.status === 403);

    // 3.2 Admin creates member
    const memberCode = `M_E2E_${Date.now().toString().slice(-4)}`;
    const createMemberRes = await api('/api/members', {
      method: 'POST',
      token: adminToken,
      body: {
        memberCode,
        fullName: 'Rudrapratap E2E Test',
        phoneNumber: '9876501234',
        address: 'Station Road, Ward 4',
        joiningDate: '2026-11-23',
      },
    });
    testMemberId = createMemberRes.data?.data?.id || '';
    logResult('Admin creates new active member', createMemberRes.status === 201, `Code: ${memberCode}`);

    // 3.3 List Members (Agent & Admin can view)
    const listMembersRes = await api('/api/members', { token: agentToken });
    const foundMember = listMembersRes.data?.data?.find((m) => m.id === testMemberId);
    logResult('Agent view member directory', listMembersRes.status === 200 && !!foundMember);

    // -----------------------------------------------------------------
    // TEST 4: Deposits & On-the-Spot Corrections
    // -----------------------------------------------------------------
    console.log('\n👉 Module 3: Daily Deposit Collection & Real-Time Balance');

    // 4.1 Agent records ₹500 deposit (50,000 paise)
    const depositRes = await api('/api/transactions/deposit', {
      method: 'POST',
      token: agentToken,
      body: {
        memberId: testMemberId,
        amountPaise: 50000,
        description: 'E2E Daily deposit at shop',
      },
    });
    testDepositId = depositRes.data?.data?.id || '';
    logResult("Agent records today's deposit (₹500.00)", depositRes.status === 201, `TxID: ${testDepositId?.substring(0, 8)}...`);

    // 4.2 Verify member balance updated to ₹500.00
    const memberCheck1 = await api(`/api/members/${testMemberId}`, { token: adminToken });
    const bal1 = memberCheck1.data?.data?.currentBalancePaise;
    logResult('Member balance reflects deposit: ₹500.00', bal1 === 50000, `Balance: ₹${bal1 / 100}`);

    // 4.3 Agent edits today's deposit from ₹500 to ₹600 (typo correction)
    const editDepositRes = await api(`/api/transactions/deposit/${testDepositId}`, {
      method: 'PUT',
      token: agentToken,
      body: {
        amountPaise: 60000,
        description: 'Corrected amount to 600',
      },
    });
    logResult("Agent edits today's deposit to ₹600.00", editDepositRes.status === 200);

    // 4.4 Verify balance updated to ₹600.00
    const memberCheck2 = await api(`/api/members/${testMemberId}`, { token: adminToken });
    const bal2 = memberCheck2.data?.data?.currentBalancePaise;
    logResult('Member balance automatically adjusted to ₹600.00', bal2 === 60000, `Balance: ₹${bal2 / 100}`);

    // -----------------------------------------------------------------
    // TEST 5: Role-Based Past Edit Security & Admin Reason Enforcement
    // -----------------------------------------------------------------
    console.log('\n👉 Module 4: Past Deposit Date Security & Audit Trail');

    // Directly backdate the transaction in Mongo to simulate yesterday's transaction
    await db.collection('transactions').updateOne(
      { _id: testDepositId },
      { $set: { businessDate: '2026-11-20', transactionDate: '2026-11-20T10:00:00.000Z' } }
    );

    // 5.1 Agent tries to edit past deposit -> BLOCKED
    const agentEditPast = await api(`/api/transactions/deposit/${testDepositId}`, {
      method: 'PUT',
      token: agentToken,
      body: { amountPaise: 70000, description: 'Agent trying past edit' },
    });
    logResult('Security Guard: Agent blocked from editing past deposit', agentEditPast.status === 403);

    // 5.2 Admin tries to edit past deposit without reason -> BLOCKED
    const adminEditNoReason = await api(`/api/transactions/deposit/${testDepositId}`, {
      method: 'PUT',
      token: adminToken,
      body: { amountPaise: 65000, description: 'No reason provided' },
    });
    logResult('Audit Guard: Admin past edit requires mandatory reason', adminEditNoReason.status === 400);

    // 5.3 Admin edits past deposit WITH reason -> SUCCESS
    const adminEditWithReason = await api(`/api/transactions/deposit/${testDepositId}`, {
      method: 'PUT',
      token: adminToken,
      body: {
        amountPaise: 65000,
        description: 'Verified from customer receipt',
        editReason: 'Typo corrected by Admin per physical voucher check',
      },
    });
    logResult('Admin successfully corrects past deposit with reason', adminEditWithReason.status === 200);

    // Verify balance adjusted by +50 (from 600 to 650)
    const memberCheck3 = await api(`/api/members/${testMemberId}`, { token: adminToken });
    const bal3 = memberCheck3.data?.data?.currentBalancePaise;
    logResult('Member balance adjusted by difference to ₹650.00', bal3 === 65000, `Balance: ₹${bal3 / 100}`);

    // -----------------------------------------------------------------
    // TEST 6: Withdrawals (Savings Payouts) & Overdraft Protection
    // -----------------------------------------------------------------
    console.log('\n👉 Module 5: Member Withdrawals (Payouts) & Overdraft Guard');

    // 6.1 Agent blocked from processing withdrawal
    const agentWithdraw = await api('/api/transactions/withdrawal', {
      method: 'POST',
      token: agentToken,
      body: { memberId: testMemberId, amountPaise: 10000 },
    });
    logResult('RBAC: Agent blocked from processing withdrawals', agentWithdraw.status === 403);

    // 6.2 Admin tries to withdraw ₹10,000 (Overdraft) -> BLOCKED
    const overdraftRes = await api('/api/transactions/withdrawal', {
      method: 'POST',
      token: adminToken,
      body: {
        memberId: testMemberId,
        amountPaise: 1000000, // ₹10,000 (Available is only ₹650)
        description: 'Overdraft test',
      },
    });
    logResult('Overdraft Protection: Blocks withdrawal exceeding balance', overdraftRes.status === 400);

    // 6.3 Admin processes valid payout of ₹150 (15,000 paise)
    const validWithdraw = await api('/api/transactions/withdrawal', {
      method: 'POST',
      token: adminToken,
      body: {
        memberId: testMemberId,
        amountPaise: 15000,
        description: 'Customer savings payout',
      },
    });
    logResult('Admin processes valid payout of ₹150.00', validWithdraw.status === 201);

    // Verify member balance: 650 - 150 = 500
    const memberCheck4 = await api(`/api/members/${testMemberId}`, { token: adminToken });
    const bal4 = memberCheck4.data?.data?.currentBalancePaise;
    logResult('Member balance reflects withdrawal: ₹500.00', bal4 === 50000, `Balance: ₹${bal4 / 100}`);

    // -----------------------------------------------------------------
    // TEST 7: Daily Dashboard & Collections
    // -----------------------------------------------------------------
    console.log('\n👉 Module 6: Daily Dashboard & Cash Summary');

    // Reset date of the deposit to today so it appears in today's dashboard
    await db.collection('transactions').updateOne(
      { _id: testDepositId },
      { $set: { businessDate: '2026-11-23', transactionDate: new Date().toISOString() } }
    );

    const dashboardRes = await api('/api/collections/daily', { token: adminToken });
    logResult('Daily collection summary calculation', dashboardRes.status === 200 && dashboardRes.data?.data?.totalCollectionPaise > 0);
    logResult('Admin dashboard includes net cash & withdrawal totals', dashboardRes.data?.data?.totalWithdrawalsPaise !== undefined);

    // -----------------------------------------------------------------
    // TEST 8: Monthly Collection Register & Consistency
    // -----------------------------------------------------------------
    console.log('\n👉 Module 7: Monthly Register Cross-Tab Matrix');

    const registerRes = await api('/api/collections/monthly-register?month=2026-11', { token: adminToken });
    const testMemberInReg = registerRes.data?.data?.columns?.find((c) => c.memberId === testMemberId);
    const regMemberTotal = registerRes.data?.data?.memberTotals?.[testMemberId];
    const regCurrentBal = registerRes.data?.data?.memberCurrentBalances?.[testMemberId];

    logResult('Monthly Register matrix built successfully', registerRes.status === 200 && !!testMemberInReg);
    logResult('Register Gross Deposits match: ₹650.00', regMemberTotal === 65000, `Deposits: ₹${regMemberTotal / 100}`);
    logResult('Register Available Balance matches: ₹500.00', regCurrentBal === 50000, `Avail Balance: ₹${regCurrentBal / 100}`);

    // -----------------------------------------------------------------
    // TEST 9: Self-Healing Balance Reconciliation
    // -----------------------------------------------------------------
    console.log('\n👉 Module 8: Balance Reconciliation & Self-Healing');

    // Artificially induce a drift in MongoDB (simulate corrupted counter of ₹999)
    await db.collection('members').updateOne(
      { _id: testMemberId },
      { $set: { currentBalancePaise: 99900 } }
    );

    // Call Reconcile Endpoint
    const reconcileRes = await api('/api/members/reconcile-balances', {
      method: 'POST',
      token: adminToken,
    });
    logResult('Reconcile Balances API call', reconcileRes.status === 200);

    // Verify self-healed back to true balance ₹500
    const healedMember = await api(`/api/members/${testMemberId}`, { token: adminToken });
    const healedBal = healedMember.data?.data?.currentBalancePaise;
    logResult('Self-Healing: Corrupted balance auto-healed back to ₹500.00', healedBal === 50000, `Healed Balance: ₹${healedBal / 100}`);

    // -----------------------------------------------------------------
    // TEST 10: Member Deactivation Guard
    // -----------------------------------------------------------------
    console.log('\n👉 Module 9: Member Status Lifecycle (Active/Inactive)');

    // Deactivate Member
    const deactRes = await api(`/api/members/${testMemberId}/status`, {
      method: 'PATCH',
      token: adminToken,
      body: { status: 'inactive' },
    });
    logResult('Admin deactivates member', deactRes.status === 200);

    // Try to deposit to inactive member -> BLOCKED
    const depositInactive = await api('/api/transactions/deposit', {
      method: 'POST',
      token: agentToken,
      body: { memberId: testMemberId, amountPaise: 10000 },
    });
    logResult('Deposit blocked for inactive member account', depositInactive.status === 400);

    // -----------------------------------------------------------------
    // CLEANUP
    // -----------------------------------------------------------------
    console.log('\n🧹 Cleaning up test artifacts from MongoDB...');
    await db.collection('members').deleteOne({ _id: testMemberId });
    await db.collection('transactions').deleteMany({ memberId: testMemberId });
    if (testAgentId) {
      await db.collection('users').deleteOne({ _id: testAgentId });
    }
    console.log('✅ Test member, transactions, and test agent removed.');

  } catch (err) {
    console.error('Unexpected error in test runner:', err);
  } finally {
    if (server) {
      server.close();
    }
    console.log('\n===============================================================');
    console.log(`🏁 E2E VERIFICATION COMPLETE: ${passedTests}/${totalTests} TESTS PASSED (${Math.round((passedTests/totalTests)*100)}%)`);
    console.log('===============================================================\n');
  }
}

runE2E();
