import { Router } from 'express';
import { createInterestEntry, getInterestEntries } from './interestController';
import { authenticateToken, requireRole } from '../../middleware/auth';

const router = Router();

// Admin only access
router.post('/', authenticateToken, requireRole(['admin']), createInterestEntry);
router.get('/', authenticateToken, requireRole(['admin']), getInterestEntries);

export default router;
