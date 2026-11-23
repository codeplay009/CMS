import { Router } from 'express';
import { getDailyDashboard, getMonthlyRegister } from './collectionController';
import { authenticateToken } from '../../middleware/auth';

const router = Router();

router.get('/daily', authenticateToken, getDailyDashboard);
router.get('/monthly-register', authenticateToken, getMonthlyRegister);

export default router;
