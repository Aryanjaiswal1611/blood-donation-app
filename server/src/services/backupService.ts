/**
 * Backup Service
 * Provides automated database backup and restoration capabilities
 * Requirements: 15.4 (Backup and disaster recovery procedures)
 */

import { exec } from 'child_process';
import { promisify } from 'util';
import * as fs from 'fs/promises';
import * as path from 'path';
import { config } from '../config/environment';
import mongoose from 'mongoose';

const execAsync = promisify(exec);

export interface BackupMetadata {
  id: string;
  timestamp: Date;
  size: number;
  collections: string[];
  status: 'in_progress' | 'completed' | 'failed';
  location: string;
  type: 'full' | 'incremental';
  error?: string;
}

export interface RestoreOptions {
  backupId: string;
  collections?: string[];
  dropExisting?: boolean;
}

export interface BackupOptions {
  type?: 'full' | 'incremental';
  collections?: string[];
  compress?: boolean;
}

export class BackupService {
  private backupDir: string;
  private backupHistory: BackupMetadata[] = [];
  private maxBackupRetention = 30; // days
  private isBackupInProgress = false;

  constructor() {
    this.backupDir = process.env.BACKUP_DIR || path.join(process.cwd(), 'backups');
  }

  /**
   * Initialize backup directory
   */
  async initialize(): Promise<void> {
    try {
      await fs.mkdir(this.backupDir, { recursive: true });
      await this.loadBackupHistory();
    } catch (error: any) {
      console.error('Failed to initialize backup service:', error);
      throw error;
    }
  }

  /**
   * Create a database backup
   */
  async createBackup(options: BackupOptions = {}): Promise<BackupMetadata> {
    if (this.isBackupInProgress) {
      throw new Error('Backup already in progress');
    }

    this.isBackupInProgress = true;
    const backupId = `backup_${Date.now()}`;
    const timestamp = new Date();
    const backupPath = path.join(this.backupDir, backupId);

    const metadata: BackupMetadata = {
      id: backupId,
      timestamp,
      size: 0,
      collections: options.collections || [],
      status: 'in_progress',
      location: backupPath,
      type: options.type || 'full',
    };

    try {
      // Create backup directory
      await fs.mkdir(backupPath, { recursive: true });

      // Parse MongoDB URI
      const mongoUri = config.MONGODB_URI;

      // Build mongodump command
      let command = `mongodump --uri="${mongoUri}" --out="${backupPath}"`;

      // Add collection filter if specified
      if (options.collections && options.collections.length > 0) {
        metadata.collections = options.collections;
        // Note: mongodump doesn't support multiple --collection flags in one command
        // We'll need to run separate commands for each collection
        for (const collection of options.collections) {
          const collectionCommand = `mongodump --uri="${mongoUri}" --collection="${collection}" --out="${backupPath}"`;
          await execAsync(collectionCommand);
        }
      } else {
        // Full database backup
        await execAsync(command);
        // Get all collections
        if (mongoose.connection.db) {
          const collections = await mongoose.connection.db.listCollections().toArray();
          metadata.collections = collections.map(c => c.name);
        }
      }

      // Compress backup if requested
      if (options.compress) {
        await this.compressBackup(backupPath);
      }

      // Calculate backup size
      const stats = await this.getDirectorySize(backupPath);
      metadata.size = stats;
      metadata.status = 'completed';

      // Save metadata
      await this.saveBackupMetadata(metadata);
      this.backupHistory.push(metadata);

      // Clean up old backups
      await this.cleanupOldBackups();

      return metadata;
    } catch (error: any) {
      metadata.status = 'failed';
      metadata.error = error.message;
      await this.saveBackupMetadata(metadata);
      throw error;
    } finally {
      this.isBackupInProgress = false;
    }
  }

  /**
   * Restore database from backup
   */
  async restoreBackup(options: RestoreOptions): Promise<void> {
    const metadata = await this.getBackupMetadata(options.backupId);
    
    if (!metadata) {
      throw new Error(`Backup not found: ${options.backupId}`);
    }

    if (metadata.status !== 'completed') {
      throw new Error(`Cannot restore from incomplete backup: ${options.backupId}`);
    }

    try {
      const mongoUri = config.MONGODB_URI;
      const backupPath = metadata.location;

      // Build mongorestore command
      let command = `mongorestore --uri="${mongoUri}"`;

      if (options.dropExisting) {
        command += ' --drop';
      }

      // Add collection filter if specified
      if (options.collections && options.collections.length > 0) {
        for (const collection of options.collections) {
          const collectionPath = path.join(backupPath, this.extractDatabaseName(mongoUri), `${collection}.bson`);
          const collectionCommand = `${command} --collection="${collection}" "${collectionPath}"`;
          await execAsync(collectionCommand);
        }
      } else {
        // Restore entire backup
        command += ` "${backupPath}"`;
        await execAsync(command);
      }

      console.log(`Successfully restored backup: ${options.backupId}`);
    } catch (error: any) {
      console.error('Restore failed:', error);
      throw error;
    }
  }

  /**
   * List all available backups
   */
  async listBackups(): Promise<BackupMetadata[]> {
    return this.backupHistory.sort((a, b) => b.timestamp.getTime() - a.timestamp.getTime());
  }

  /**
   * Get specific backup metadata
   */
  async getBackupMetadata(backupId: string): Promise<BackupMetadata | null> {
    const metadata = this.backupHistory.find(b => b.id === backupId);
    if (metadata) {
      return metadata;
    }

    // Try loading from file
    try {
      const metadataPath = path.join(this.backupDir, backupId, 'metadata.json');
      const data = await fs.readFile(metadataPath, 'utf-8');
      return JSON.parse(data);
    } catch {
      return null;
    }
  }

  /**
   * Delete a backup
   */
  async deleteBackup(backupId: string): Promise<void> {
    const metadata = await this.getBackupMetadata(backupId);
    
    if (!metadata) {
      throw new Error(`Backup not found: ${backupId}`);
    }

    try {
      // Delete backup directory
      await fs.rm(metadata.location, { recursive: true, force: true });

      // Remove from history
      this.backupHistory = this.backupHistory.filter(b => b.id !== backupId);

      console.log(`Deleted backup: ${backupId}`);
    } catch (error: any) {
      console.error('Failed to delete backup:', error);
      throw error;
    }
  }

  /**
   * Verify backup integrity
   */
  async verifyBackup(backupId: string): Promise<boolean> {
    const metadata = await this.getBackupMetadata(backupId);
    
    if (!metadata) {
      return false;
    }

    try {
      // Check if backup directory exists
      await fs.access(metadata.location);

      // Check if metadata file exists
      const metadataPath = path.join(metadata.location, 'metadata.json');
      await fs.access(metadataPath);

      // Verify collections exist
      const dbName = this.extractDatabaseName(config.MONGODB_URI);
      const dbPath = path.join(metadata.location, dbName);
      
      for (const collection of metadata.collections) {
        const collectionPath = path.join(dbPath, `${collection}.bson`);
        await fs.access(collectionPath);
      }

      return true;
    } catch {
      return false;
    }
  }

  /**
   * Schedule automated backups
   */
  scheduleAutomatedBackups(intervalHours: number = 24): NodeJS.Timeout {
    const intervalMs = intervalHours * 60 * 60 * 1000;
    
    return setInterval(async () => {
      try {
        console.log('Starting scheduled backup...');
        await this.createBackup({ type: 'full', compress: true });
        console.log('Scheduled backup completed successfully');
      } catch (error) {
        console.error('Scheduled backup failed:', error);
      }
    }, intervalMs);
  }

  /**
   * Export backup to external storage (S3, etc.)
   */
  async exportBackup(backupId: string, destination: string): Promise<void> {
    const metadata = await this.getBackupMetadata(backupId);
    
    if (!metadata) {
      throw new Error(`Backup not found: ${backupId}`);
    }

    // This is a placeholder for external storage integration
    // In production, implement S3, Azure Blob, or other cloud storage
    console.log(`Exporting backup ${backupId} to ${destination}`);
    throw new Error('External storage export not yet implemented');
  }

  /**
   * Private helper methods
   */

  private async compressBackup(backupPath: string): Promise<void> {
    const tarPath = `${backupPath}.tar.gz`;
    await execAsync(`tar -czf "${tarPath}" -C "${path.dirname(backupPath)}" "${path.basename(backupPath)}"`);
    await fs.rm(backupPath, { recursive: true });
  }

  private async getDirectorySize(dirPath: string): Promise<number> {
    let totalSize = 0;

    try {
      const files = await fs.readdir(dirPath, { withFileTypes: true });

      for (const file of files) {
        const filePath = path.join(dirPath, file.name);
        
        if (file.isDirectory()) {
          totalSize += await this.getDirectorySize(filePath);
        } else {
          const stats = await fs.stat(filePath);
          totalSize += stats.size;
        }
      }
    } catch (error) {
      console.error('Error calculating directory size:', error);
    }

    return totalSize;
  }

  private async saveBackupMetadata(metadata: BackupMetadata): Promise<void> {
    const metadataPath = path.join(metadata.location, 'metadata.json');
    await fs.writeFile(metadataPath, JSON.stringify(metadata, null, 2));
  }

  private async loadBackupHistory(): Promise<void> {
    try {
      const entries = await fs.readdir(this.backupDir, { withFileTypes: true });
      
      for (const entry of entries) {
        if (entry.isDirectory()) {
          const metadataPath = path.join(this.backupDir, entry.name, 'metadata.json');
          try {
            const data = await fs.readFile(metadataPath, 'utf-8');
            const metadata = JSON.parse(data);
            this.backupHistory.push(metadata);
          } catch {
            // Skip invalid backups
          }
        }
      }
    } catch (error) {
      // Backup directory doesn't exist yet
    }
  }

  private async cleanupOldBackups(): Promise<void> {
    const cutoffDate = new Date();
    cutoffDate.setDate(cutoffDate.getDate() - this.maxBackupRetention);

    const oldBackups = this.backupHistory.filter(
      b => b.timestamp < cutoffDate && b.status === 'completed'
    );

    for (const backup of oldBackups) {
      try {
        await this.deleteBackup(backup.id);
        console.log(`Cleaned up old backup: ${backup.id}`);
      } catch (error) {
        console.error(`Failed to cleanup backup ${backup.id}:`, error);
      }
    }
  }

  private extractDatabaseName(mongoUri: string): string {
    const match = mongoUri.match(/\/([^/?]+)(\?|$)/);
    return match ? match[1] : 'blood_donation';
  }

  /**
   * Get backup statistics
   */
  getBackupStatistics() {
    const completed = this.backupHistory.filter(b => b.status === 'completed');
    const failed = this.backupHistory.filter(b => b.status === 'failed');
    const totalSize = completed.reduce((sum, b) => sum + b.size, 0);

    return {
      total: this.backupHistory.length,
      completed: completed.length,
      failed: failed.length,
      totalSize,
      averageSize: completed.length > 0 ? totalSize / completed.length : 0,
      oldestBackup: completed.length > 0 ? completed[completed.length - 1].timestamp : null,
      newestBackup: completed.length > 0 ? completed[0].timestamp : null,
    };
  }
}

export const backupService = new BackupService();
