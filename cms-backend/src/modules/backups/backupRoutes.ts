import { Router } from 'express';
import { createBackup, getBackupsList, restoreBackup } from './backupController';
import { authenticateToken, requireRole } from '../../middleware/auth';

const router = Router();

// Strict Admin Only
router.get('/', authenticateToken, requireRole(['admin']), getBackupsList);
router.post('/', authenticateToken, requireRole(['admin']), createBackup);
router.post('/:id/restore', authenticateToken, requireRole(['admin']), restoreBackup);

export default router;
