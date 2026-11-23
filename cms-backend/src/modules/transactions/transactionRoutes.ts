import { Router } from 'express';
import {
  createDeposit,
  updateTodayDeposit,
  createWithdrawal,
  getTransactions,
} from './transactionController';
import { authenticateToken, requireRole } from '../../middleware/auth';

const router = Router();

router.get('/', authenticateToken, getTransactions);
router.post('/deposit', authenticateToken, createDeposit);
// Agents: today's deposits only. Admin: any deposit (with reason for past)
router.put('/deposit/:id', authenticateToken, updateTodayDeposit);
router.post('/withdrawal', authenticateToken, requireRole(['admin']), createWithdrawal);

export default router;
