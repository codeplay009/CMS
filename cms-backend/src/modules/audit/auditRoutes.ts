import { Router, Request, Response } from 'express';
import { getCollection } from '../../database/mongo';
import { authenticateToken, requireRole } from '../../middleware/auth';

const router = Router();

router.get('/', authenticateToken, requireRole(['admin']), async (req: Request, res: Response) => {
  const { limit, skip, entityType } = req.query;
  const filter: any = {};
  if (entityType) filter.entityType = entityType;

  const logsCol = getCollection('audit_logs');
  const pageLimit = Math.min(parseInt(String(limit || '100'), 10), 500);
  const pageSkip = parseInt(String(skip || '0'), 10);

  const [logs, total] = await Promise.all([
    logsCol.find(filter).sort({ timestamp: -1 }).skip(pageSkip).limit(pageLimit).toArray(),
    logsCol.countDocuments(filter),
  ]);

  res.json({
    success: true,
    data: logs,
    pagination: { total, limit: pageLimit, skip: pageSkip },
  });
});

export default router;
