import { Router } from 'express';
import {
  createMonthlyArchive,
  approveArchive,
  getArchiveList,
  getArchivedTransactions,
} from './archiveController';
import { authenticateToken, requireRole } from '../../middleware/auth';

const router = Router();

// Strict Admin Only
router.get('/', authenticateToken, requireRole(['admin']), getArchiveList);
router.get('/:month', authenticateToken, requireRole(['admin']), getArchivedTransactions);
router.post('/', authenticateToken, requireRole(['admin']), createMonthlyArchive);
router.post('/:id/approve', authenticateToken, requireRole(['admin']), approveArchive);

export default router;
