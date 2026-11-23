import { Router } from 'express';
import { pushSync, pullSync } from './syncController';
import { authenticateToken } from '../../middleware/auth';

const router = Router();

router.post('/push', authenticateToken, pushSync);
router.get('/pull', authenticateToken, pullSync);

export default router;
