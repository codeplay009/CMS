import { Router } from 'express';
import {
  login,
  refreshToken,
  logout,
  getAllUsers,
  createUser,
  revokeUserSessions,
  setUserStatus,
} from './authController';
import { authenticateToken, requireRole } from '../../middleware/auth';

const router = Router();

// Public auth endpoints
router.post('/login', login);
router.post('/refresh', refreshToken);
router.post('/logout', authenticateToken, logout);

// Admin User & Session Management endpoints (FR-1.7)
router.get('/users', authenticateToken, requireRole(['admin']), getAllUsers);
router.post('/users', authenticateToken, requireRole(['admin']), createUser);
router.post('/users/:id/revoke-sessions', authenticateToken, requireRole(['admin']), revokeUserSessions);
router.patch('/users/:id/status', authenticateToken, requireRole(['admin']), setUserStatus);

export default router;
