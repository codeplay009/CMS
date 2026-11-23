import express from 'express';
import cors from 'cors';
import bcrypt from 'bcryptjs';
import { v4 as uuidv4 } from 'uuid';
import { config } from './config';
import { connectToDatabase, getCollection } from './database/mongo';
import { errorHandler } from './middleware/errorHandler';

// Route imports
import authRoutes from './modules/auth/authRoutes';
import memberRoutes from './modules/members/memberRoutes';
import transactionRoutes from './modules/transactions/transactionRoutes';
import interestRoutes from './modules/interest/interestRoutes';
import collectionRoutes from './modules/collections/collectionRoutes';
import syncRoutes from './modules/sync/syncRoutes';
import archiveRoutes from './modules/archives/archiveRoutes';
import backupRoutes from './modules/backups/backupRoutes';
import auditRoutes from './modules/audit/auditRoutes';

const app = express();

app.use(cors());
app.use(express.json({ limit: '10mb' }));

// Health check
app.get('/health', (req, res) => {
  res.json({
    status: 'ok',
    app: 'Collection Management System API (CMS)',
    timestamp: new Date().toISOString(),
  });
});

// Mount module routes
app.use('/api/auth', authRoutes);
app.use('/api/members', memberRoutes);
app.use('/api/transactions', transactionRoutes);
app.use('/api/interest', interestRoutes);
app.use('/api/collections', collectionRoutes);
app.use('/api/sync', syncRoutes);
app.use('/api/archives', archiveRoutes);
app.use('/api/backups', backupRoutes);
app.use('/api/audit', auditRoutes);

app.use(errorHandler);

async function seedDefaultUsers() {
  const usersCol = getCollection('users');

  // Check Admin
  const adminExists = await usersCol.findOne({ username: 'admin' });
  if (!adminExists) {
    const adminHash = await bcrypt.hash('Admin@123', 10);
    await usersCol.insertOne({
      _id: uuidv4() as any,
      username: 'admin',
      passwordHash: adminHash,
      fullName: 'System Administrator',
      role: 'admin',
      status: 'active',
      createdAt: new Date().toISOString(),
    });
    console.log('[Seed] Default admin created (username: admin, pass: Admin@123)');
  }

  // Agents are created by admin through the app — no default agent seeded
}

async function startServer() {
  try {
    await connectToDatabase();
    await seedDefaultUsers();

    app.listen(config.port, () => {
      console.log(`[CMS Backend] Server running on port ${config.port}`);
      console.log(`[CMS Backend] Business Timezone: ${config.businessTimezone}`);
    });
  } catch (err) {
    console.error('[CMS Backend] Startup failed:', err);
    process.exit(1);
  }
}

if (process.env.NODE_ENV !== 'test') {
  startServer();
}

export default app;
