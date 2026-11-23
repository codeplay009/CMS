import { Request, Response } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { v4 as uuidv4 } from 'uuid';
import { z } from 'zod';
import { getCollection } from '../../database/mongo';
import { config } from '../../config';
import { recordAuditLog } from '../audit/auditService';

const loginSchema = z.object({
  username: z.string().min(3),
  password: z.string().min(4),
  deviceId: z.string().optional(),
});

const createUserSchema = z.object({
  username: z.string().min(3).max(30),
  password: z.string().min(6).max(100),
  fullName: z.string().min(2).max(100),
  role: z.enum(['admin', 'agent']).default('agent'),
});

export async function login(req: Request, res: Response): Promise<void> {
  const parseResult = loginSchema.safeParse(req.body);
  if (!parseResult.success) {
    res.status(400).json({ success: false, message: 'Invalid credentials format', errors: parseResult.error.errors });
    return;
  }

  const { username, password, deviceId } = parseResult.data;
  const users = getCollection('users');
  const user = await users.findOne({ username: username.toLowerCase().trim() });

  if (!user) {
    res.status(401).json({ success: false, message: 'Invalid username or password' });
    return;
  }

  if (user.status !== 'active') {
    res.status(403).json({ success: false, message: 'Account is deactivated' });
    return;
  }

  const isPasswordValid = await bcrypt.compare(password, user.passwordHash);
  if (!isPasswordValid) {
    res.status(401).json({ success: false, message: 'Invalid username or password' });
    return;
  }

  const payload = {
    id: user._id.toString(),
    username: user.username,
    role: user.role,
    fullName: user.fullName,
  };

  const accessToken = jwt.sign(payload, config.jwtSecret, { expiresIn: '15m' });
  const refreshToken = jwt.sign(payload, config.jwtRefreshSecret, { expiresIn: '30d' });

  // Store hashed refresh token in device_sessions
  const sessions = getCollection('device_sessions');
  const hashedRefreshToken = await bcrypt.hash(refreshToken, 10);
  
  await sessions.updateOne(
    { userId: user._id.toString(), deviceId: deviceId || 'default' },
    {
      $set: {
        refreshTokenHash: hashedRefreshToken,
        lastActiveAt: new Date().toISOString(),
        isRevoked: false,
      },
    },
    { upsert: true }
  );

  await recordAuditLog({
    userId: user._id.toString(),
    userRole: user.role,
    action: 'LOGIN',
    entityType: 'USER',
    entityId: user._id.toString(),
    deviceId,
    ipAddress: req.ip,
  });

  res.json({
    success: true,
    data: {
      accessToken,
      refreshToken,
      user: {
        id: user._id.toString(),
        username: user.username,
        fullName: user.fullName,
        role: user.role,
        status: user.status,
      },
    },
  });
}

export async function refreshToken(req: Request, res: Response): Promise<void> {
  const { refreshToken, deviceId } = req.body;
  if (!refreshToken) {
    res.status(400).json({ success: false, message: 'Refresh token required' });
    return;
  }

  try {
    const decoded = jwt.verify(refreshToken, config.jwtRefreshSecret) as any;
    const sessions = getCollection('device_sessions');
    let session = await sessions.findOne({
      userId: decoded.id,
      ...(deviceId ? { deviceId } : {}),
      isRevoked: false,
    });

    if (!session && deviceId) {
      session = await sessions.findOne({
        userId: decoded.id,
        isRevoked: false,
      });
    }

    if (!session) {
      res.status(401).json({ success: false, message: 'Session revoked or invalid' });
      return;
    }

    const isValidToken = await bcrypt.compare(refreshToken, session.refreshTokenHash);
    if (!isValidToken) {
      res.status(401).json({ success: false, message: 'Invalid refresh token' });
      return;
    }

    const payload = {
      id: decoded.id,
      username: decoded.username,
      role: decoded.role,
      fullName: decoded.fullName,
    };

    const newAccessToken = jwt.sign(payload, config.jwtSecret, { expiresIn: '15m' });
    res.json({
      success: true,
      data: {
        accessToken: newAccessToken,
      },
    });
  } catch (err) {
    res.status(401).json({ success: false, message: 'Expired or invalid refresh token' });
  }
}

export async function logout(req: Request, res: Response): Promise<void> {
  const { deviceId } = req.body;
  const userId = req.user?.id;

  if (userId) {
    const sessions = getCollection('device_sessions');
    await sessions.updateOne(
      { userId, deviceId: deviceId || 'default' },
      { $set: { isRevoked: true } }
    );

    await recordAuditLog({
      userId,
      userRole: req.user?.role || 'user',
      action: 'LOGOUT',
      entityType: 'USER',
      entityId: userId,
      deviceId,
      ipAddress: req.ip,
    });
  }

  res.json({ success: true, message: 'Logged out successfully' });
}

// ==========================================
// ADMIN USER & SESSION MANAGEMENT (FR-1.7)
// ==========================================

export async function getAllUsers(req: Request, res: Response): Promise<void> {
  const usersCol = getCollection('users');
  const sessionsCol = getCollection('device_sessions');

  const users = await usersCol
    .find({}, { projection: { passwordHash: 0 } })
    .sort({ createdAt: -1 })
    .toArray();

  const userIds = users.map((u) => u._id.toString());
  const sessions = await sessionsCol.find({ userId: { $in: userIds } }).toArray();

  const formatted = users.map((u) => {
    const uId = u._id.toString();
    const userSessions = sessions.filter((s) => s.userId === uId);
    const activeSessions = userSessions.filter((s) => !s.isRevoked);
    const latestActive = userSessions.sort(
      (a, b) => new Date(b.lastActiveAt).getTime() - new Date(a.lastActiveAt).getTime()
    )[0];

    return {
      id: uId,
      username: u.username,
      fullName: u.fullName,
      role: u.role,
      status: u.status,
      createdAt: u.createdAt,
      activeSessionCount: activeSessions.length,
      lastActiveAt: latestActive?.lastActiveAt || u.createdAt,
    };
  });

  res.json({ success: true, data: formatted });
}

export async function createUser(req: Request, res: Response): Promise<void> {
  const parseResult = createUserSchema.safeParse(req.body);
  if (!parseResult.success) {
    res.status(400).json({ success: false, message: 'Validation failed', errors: parseResult.error.errors });
    return;
  }

  const { username, password, fullName, role } = parseResult.data;
  const usersCol = getCollection('users');

  const existing = await usersCol.findOne({ username: username.toLowerCase().trim() });
  if (existing) {
    res.status(409).json({ success: false, message: 'Username is already taken' });
    return;
  }

  const hash = await bcrypt.hash(password, 10);
  const newId = uuidv4();
  const now = new Date().toISOString();

  const newUser = {
    _id: newId as any,
    username: username.toLowerCase().trim(),
    passwordHash: hash,
    fullName: fullName.trim(),
    role: role || 'agent',
    status: 'active',
    createdAt: now,
  };

  await usersCol.insertOne(newUser);

  await recordAuditLog({
    userId: req.user!.id,
    userRole: req.user!.role,
    action: 'CREATE_USER',
    entityType: 'USER',
    entityId: newId,
    newValues: { username, fullName, role },
    ipAddress: req.ip,
  });

  res.status(201).json({
    success: true,
    data: {
      id: newId,
      username: newUser.username,
      fullName: newUser.fullName,
      role: newUser.role,
      status: newUser.status,
      createdAt: newUser.createdAt,
    },
  });
}

export async function revokeUserSessions(req: Request, res: Response): Promise<void> {
  const { id } = req.params;
  const sessionsCol = getCollection('device_sessions');
  const usersCol = getCollection('users');

  const targetUser = await usersCol.findOne({ _id: id as any });
  if (!targetUser) {
    res.status(404).json({ success: false, message: 'User not found' });
    return;
  }

  // Revoke all active sessions for this user ID
  const updateResult = await sessionsCol.updateMany(
    { userId: id },
    { $set: { isRevoked: true, revokedAt: new Date().toISOString() } }
  );

  await recordAuditLog({
    userId: req.user!.id,
    userRole: req.user!.role,
    action: 'REVOKE_DEVICE_SESSIONS',
    entityType: 'USER',
    entityId: id,
    newValues: { targetUsername: targetUser.username, revokedCount: updateResult.modifiedCount },
    ipAddress: req.ip,
  });

  res.json({
    success: true,
    message: `All device sessions for user ${targetUser.username} have been revoked. Device will be logged out on next network call.`,
  });
}

export async function setUserStatus(req: Request, res: Response): Promise<void> {
  const { id } = req.params;
  const { status } = req.body;

  if (status !== 'active' && status !== 'inactive') {
    res.status(400).json({ success: false, message: 'Invalid status value' });
    return;
  }

  const usersCol = getCollection('users');
  const sessionsCol = getCollection('device_sessions');

  const user = await usersCol.findOne({ _id: id as any });
  if (!user) {
    res.status(404).json({ success: false, message: 'User not found' });
    return;
  }

  // If setting to inactive, immediately revoke all active device sessions as well
  if (status === 'inactive') {
    await sessionsCol.updateMany({ userId: id }, { $set: { isRevoked: true } });
  }

  await usersCol.updateOne({ _id: id as any }, { $set: { status } });

  await recordAuditLog({
    userId: req.user!.id,
    userRole: req.user!.role,
    action: status === 'active' ? 'REACTIVATE_USER' : 'DEACTIVATE_USER',
    entityType: 'USER',
    entityId: id,
    previousValues: { status: user.status },
    newValues: { status },
    ipAddress: req.ip,
  });

  res.json({
    success: true,
    message: `User ${user.username} has been ${status === 'active' ? 'reactivated' : 'deactivated and all device sessions revoked'}.`,
  });
}
