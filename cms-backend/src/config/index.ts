import dotenv from 'dotenv';
import path from 'path';
import fs from 'fs';

// Try loading .env from multiple potential locations (handles running from root or cms-backend folder)
const candidateEnvPaths = [
  path.resolve(process.cwd(), '.env'),
  path.resolve(process.cwd(), 'cms-backend', '.env'),
  path.resolve(__dirname, '../../.env'),
  path.resolve(__dirname, '../../../.env'),
];

let loadedEnvPath = '';
for (const envPath of candidateEnvPaths) {
  if (fs.existsSync(envPath)) {
    dotenv.config({ path: envPath });
    loadedEnvPath = envPath;
    break;
  }
}

export const config = {
  port: parseInt(process.env.PORT || '5000', 10),
  mongoUri: process.env.MONGODB_URI || 'mongodb://localhost:27017/cms',
  jwtSecret: process.env.JWT_SECRET || 'cms-default-jwt-secret-replace-in-production',
  jwtRefreshSecret: process.env.JWT_REFRESH_SECRET || 'cms-default-refresh-secret-replace-in-production',
  jwtExpiresIn: '15m',
  jwtRefreshExpiresIn: '30d',
  businessTimezone: process.env.BUSINESS_TIMEZONE || 'Asia/Kolkata',
  archiveCutoffMonths: 12,
  googleDrive: {
    folderId: process.env.GOOGLE_DRIVE_FOLDER_ID || '',
  },
  loadedEnvPath,
};
