import { Router } from 'express';
import {
  getAllMembers,
  getMemberById,
  createMember,
  updateMember,
  setMemberStatus,
  reconcileMemberBalances,
} from './memberController';
import { authenticateToken, requireRole } from '../../middleware/auth';

const router = Router();

// Both Agent and Admin can view members
router.get('/', authenticateToken, getAllMembers);
router.get('/:id', authenticateToken, getMemberById);

// Admin only actions
router.post('/', authenticateToken, requireRole(['admin']), createMember);
router.put('/:id', authenticateToken, requireRole(['admin']), updateMember);
router.patch('/:id/status', authenticateToken, requireRole(['admin']), setMemberStatus);

// Admin only — reconcile all member balances from actual transactions (fixes drift)
router.post('/reconcile-balances', authenticateToken, requireRole(['admin']), reconcileMemberBalances);

export default router;
