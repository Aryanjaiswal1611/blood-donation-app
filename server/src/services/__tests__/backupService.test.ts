/**
 * Backup Service Tests
 * Unit tests for backup and restoration functionality
 */

import { BackupService } from '../backupService';
import * as fs from 'fs/promises';
import { exec } from 'child_process';
import { promisify } from 'util';

const execAsync = promisify(exec);

// Mock dependencies
jest.mock('fs/promises');
jest.mock('child_process');
jest.mock('../../config/environment');
jest.mock('mongoose', () => ({
  connection: {
    db: {
      listCollections: jest.fn().mockReturnValue({
        toArray: jest.fn().mockResolvedValue([
          { name: 'users' },
          { name: 'donorprofiles' },
          { name: 'bloodrequests' },
        ]),
      }),
    },
  },
}));

describe('BackupService', () => {
  let service: BackupService;

  beforeEach(() => {
    jest.clearAllMocks();
    service = new BackupService();
    
    // Mock fs operations
    (fs.mkdir as jest.Mock).mockResolvedValue(undefined);
    (fs.readdir as jest.Mock).mockResolvedValue([]);
    (fs.writeFile as jest.Mock).mockResolvedValue(undefined);
    (fs.readFile as jest.Mock).mockResolvedValue('{}');
    (fs.stat as jest.Mock).mockResolvedValue({ size: 1024 });
    (fs.access as jest.Mock).mockResolvedValue(undefined);
    (fs.rm as jest.Mock).mockResolvedValue(undefined);
  });

  describe('initialize', () => {
    it('should create backup directory', async () => {
      await service.initialize();

      expect(fs.mkdir).toHaveBeenCalledWith(
        expect.stringContaining('backups'),
        { recursive: true }
      );
    });

    it('should load existing backup history', async () => {
      const mockBackups = [
        {
          isDirectory: () => true,
          name: 'backup_123',
        },
      ];

      (fs.readdir as jest.Mock).mockResolvedValue(mockBackups);
      (fs.readFile as jest.Mock).mockResolvedValue(JSON.stringify({
        id: 'backup_123',
        timestamp: new Date(),
        status: 'completed',
        collections: ['users'],
        size: 1024,
        location: '/backups/backup_123',
        type: 'full',
      }));

      await service.initialize();

      const backups = await service.listBackups();
      expect(backups).toHaveLength(1);
    });
  });

  describe('createBackup', () => {
    beforeEach(async () => {
      await service.initialize();
      (execAsync as unknown as jest.Mock).mockResolvedValue({ stdout: '', stderr: '' });
    });

    it('should create a full backup', async () => {
      const backup = await service.createBackup({ type: 'full' });

      expect(backup.status).toBe('completed');
      expect(backup.type).toBe('full');
      expect(backup.id).toMatch(/^backup_\d+$/);
      expect(backup.collections).toEqual(['users', 'donorprofiles', 'bloodrequests']);
    });

    it('should create backup with specific collections', async () => {
      const collections = ['users', 'donorprofiles'];
      const backup = await service.createBackup({ collections });

      expect(backup.collections).toEqual(collections);
      expect(execAsync).toHaveBeenCalledTimes(collections.length);
    });

    it('should prevent concurrent backups', async () => {
      const promise1 = service.createBackup({ type: 'full' });
      const promise2 = service.createBackup({ type: 'full' });

      await expect(promise1).resolves.toBeDefined();
      await expect(promise2).rejects.toThrow('Backup already in progress');
    });

    it('should handle backup failures', async () => {
      (execAsync as unknown as jest.Mock).mockRejectedValue(new Error('Backup failed'));

      await expect(service.createBackup({ type: 'full' })).rejects.toThrow('Backup failed');
    });

    it('should save backup metadata', async () => {
      await service.createBackup({ type: 'full' });

      expect(fs.writeFile).toHaveBeenCalledWith(
        expect.stringContaining('metadata.json'),
        expect.any(String)
      );
    });
  });

  describe('restoreBackup', () => {
    beforeEach(async () => {
      await service.initialize();
      (execAsync as unknown as jest.Mock).mockResolvedValue({ stdout: '', stderr: '' });
      
      // Create a mock backup first
      const backup = await service.createBackup({ type: 'full' });
      (fs.readFile as jest.Mock).mockResolvedValue(JSON.stringify(backup));
    });

    it('should restore from backup', async () => {
      const backups = await service.listBackups();
      const backupId = backups[0].id;

      await service.restoreBackup({ backupId });

      expect(execAsync).toHaveBeenCalledWith(
        expect.stringContaining('mongorestore')
      );
    });

    it('should restore with dropExisting option', async () => {
      const backups = await service.listBackups();
      const backupId = backups[0].id;

      await service.restoreBackup({ backupId, dropExisting: true });

      expect(execAsync).toHaveBeenCalledWith(
        expect.stringContaining('--drop')
      );
    });

    it('should restore specific collections', async () => {
      const backups = await service.listBackups();
      const backupId = backups[0].id;
      const collections = ['users'];

      await service.restoreBackup({ backupId, collections });

      expect(execAsync).toHaveBeenCalledWith(
        expect.stringContaining('--collection="users"')
      );
    });

    it('should reject restore from non-existent backup', async () => {
      await expect(
        service.restoreBackup({ backupId: 'invalid_backup' })
      ).rejects.toThrow('Backup not found');
    });

    it('should reject restore from incomplete backup', async () => {
      const incompleteBackup = {
        id: 'backup_incomplete',
        timestamp: new Date(),
        status: 'in_progress' as const,
        collections: [],
        size: 0,
        location: '/backups/backup_incomplete',
        type: 'full' as const,
      };

      (fs.readFile as jest.Mock).mockResolvedValue(JSON.stringify(incompleteBackup));

      await expect(
        service.restoreBackup({ backupId: 'backup_incomplete' })
      ).rejects.toThrow('Cannot restore from incomplete backup');
    });
  });

  describe('listBackups', () => {
    it('should return empty list when no backups exist', async () => {
      await service.initialize();
      const backups = await service.listBackups();

      expect(backups).toEqual([]);
    });

    it('should return sorted backups by timestamp', async () => {
      await service.initialize();
      (execAsync as unknown as jest.Mock).mockResolvedValue({ stdout: '', stderr: '' });

      // Create multiple backups
      await service.createBackup({ type: 'full' });
      await new Promise(resolve => setTimeout(resolve, 10));
      await service.createBackup({ type: 'full' });

      const backups = await service.listBackups();

      expect(backups).toHaveLength(2);
      expect(backups[0].timestamp.getTime()).toBeGreaterThanOrEqual(
        backups[1].timestamp.getTime()
      );
    });
  });

  describe('getBackupMetadata', () => {
    it('should return backup metadata', async () => {
      await service.initialize();
      (execAsync as unknown as jest.Mock).mockResolvedValue({ stdout: '', stderr: '' });

      const backup = await service.createBackup({ type: 'full' });
      const metadata = await service.getBackupMetadata(backup.id);

      expect(metadata).toBeDefined();
      expect(metadata?.id).toBe(backup.id);
    });

    it('should return null for non-existent backup', async () => {
      await service.initialize();
      const metadata = await service.getBackupMetadata('invalid_backup');

      expect(metadata).toBeNull();
    });
  });

  describe('deleteBackup', () => {
    it('should delete backup', async () => {
      await service.initialize();
      (execAsync as unknown as jest.Mock).mockResolvedValue({ stdout: '', stderr: '' });

      const backup = await service.createBackup({ type: 'full' });
      await service.deleteBackup(backup.id);

      expect(fs.rm).toHaveBeenCalledWith(
        backup.location,
        { recursive: true, force: true }
      );
    });

    it('should throw error for non-existent backup', async () => {
      await service.initialize();

      await expect(
        service.deleteBackup('invalid_backup')
      ).rejects.toThrow('Backup not found');
    });
  });

  describe('verifyBackup', () => {
    it('should verify valid backup', async () => {
      await service.initialize();
      (execAsync as unknown as jest.Mock).mockResolvedValue({ stdout: '', stderr: '' });

      const backup = await service.createBackup({ type: 'full' });
      const isValid = await service.verifyBackup(backup.id);

      expect(isValid).toBe(true);
    });

    it('should return false for invalid backup', async () => {
      await service.initialize();
      (fs.access as jest.Mock).mockRejectedValue(new Error('File not found'));

      const isValid = await service.verifyBackup('invalid_backup');

      expect(isValid).toBe(false);
    });
  });

  describe('getBackupStatistics', () => {
    it('should return backup statistics', async () => {
      await service.initialize();
      (execAsync as unknown as jest.Mock).mockResolvedValue({ stdout: '', stderr: '' });

      await service.createBackup({ type: 'full' });
      await service.createBackup({ type: 'full' });

      const stats = service.getBackupStatistics();

      expect(stats.total).toBe(2);
      expect(stats.completed).toBe(2);
      expect(stats.failed).toBe(0);
      expect(stats.totalSize).toBeGreaterThan(0);
    });

    it('should handle empty backup history', async () => {
      await service.initialize();
      const stats = service.getBackupStatistics();

      expect(stats.total).toBe(0);
      expect(stats.completed).toBe(0);
      expect(stats.totalSize).toBe(0);
      expect(stats.averageSize).toBe(0);
    });
  });

  describe('scheduleAutomatedBackups', () => {
    it('should schedule automated backups', () => {
      const interval = service.scheduleAutomatedBackups(1);

      expect(interval).toBeDefined();
      clearInterval(interval);
    });
  });
});
