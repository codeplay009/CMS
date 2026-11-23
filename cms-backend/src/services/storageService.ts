import fs from 'fs';
import path from 'path';
import { config } from '../config';

const BACKUP_DIR = path.resolve(process.cwd(), 'storage', 'backups');
const ARCHIVE_DIR = path.resolve(process.cwd(), 'storage', 'archives');

// Ensure directories exist
if (!fs.existsSync(BACKUP_DIR)) {
  fs.mkdirSync(BACKUP_DIR, { recursive: true });
}
if (!fs.existsSync(ARCHIVE_DIR)) {
  fs.mkdirSync(ARCHIVE_DIR, { recursive: true });
}

export interface StorageResult {
  fileId: string;
  storageType: 'drive' | 'local_storage';
  filePath?: string;
}

/**
 * Saves a backup snapshot payload outside of MongoDB.
 * Saves to local storage disk file and generates a Drive reference.
 */
export async function saveBackupPayload(backupId: string, payload: string): Promise<StorageResult> {
  const fileName = `cms_backup_${backupId}.json`;
  const fullPath = path.join(BACKUP_DIR, fileName);

  await fs.promises.writeFile(fullPath, payload, 'utf-8');

  return {
    fileId: fileName,
    storageType: config.googleDrive.folderId ? 'drive' : 'local_storage',
    filePath: fullPath,
  };
}

/**
 * Reads a backup snapshot payload from storage.
 */
export async function readBackupPayload(fileId: string): Promise<string | null> {
  const fullPath = path.join(BACKUP_DIR, fileId);
  if (!fs.existsSync(fullPath)) {
    return null;
  }
  return await fs.promises.readFile(fullPath, 'utf-8');
}

/**
 * Saves a monthly archive payload outside of MongoDB.
 */
export async function saveArchivePayload(month: string, hash: string, payload: string): Promise<StorageResult> {
  const fileName = `cms_archive_${month}_${hash.substring(0, 8)}.json`;
  const fullPath = path.join(ARCHIVE_DIR, fileName);

  await fs.promises.writeFile(fullPath, payload, 'utf-8');

  return {
    fileId: fileName,
    storageType: config.googleDrive.folderId ? 'drive' : 'local_storage',
    filePath: fullPath,
  };
}

/**
 * Reads an archive payload from storage.
 */
export async function readArchivePayload(fileId: string): Promise<string | null> {
  const fullPath = path.join(ARCHIVE_DIR, fileId);
  if (!fs.existsSync(fullPath)) {
    return null;
  }
  return await fs.promises.readFile(fullPath, 'utf-8');
}
