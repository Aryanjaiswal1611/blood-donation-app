/**
 * Backup Management Routes
 * API endpoints for backup and restore operations
 * Requirements: 15.4 (Backup and disaster recovery procedures)
 */

import express, { Request, Response } from 'express';
import { backupService } from '../services/backupService';
import { disasterRecoveryService } from '../services/disasterRecoveryService';
import { authenticate, requireAdmin } from '../middleware/auth';

const router = express.Router();

// All backup routes require admin authentication
router.use(authenticate);
router.use(requireAdmin);

/**
 * Create a new backup
 * POST /api/backup/create
 */
router.post('/create', async (req: Request, res: Response) => {
  try {
    const { type, collections, compress } = req.body;

    const backup = await backupService.createBackup({
      type: type || 'full',
      collections,
      compress: compress !== false,
    });

    res.status(201).json({
      success: true,
      message: 'Backup created successfully',
      backup,
    });
  } catch (error: any) {
    console.error('Backup creation error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to create backup',
      error: error.message,
    });
  }
});

/**
 * List all backups
 * GET /api/backup/list
 */
router.get('/list', async (req: Request, res: Response) => {
  try {
    const backups = await backupService.listBackups();

    res.json({
      success: true,
      backups,
      count: backups.length,
    });
  } catch (error: any) {
    console.error('List backups error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to list backups',
      error: error.message,
    });
  }
});

/**
 * Get backup details
 * GET /api/backup/:backupId
 */
router.get('/:backupId', async (req: Request, res: Response) => {
  try {
    const { backupId } = req.params;
    const backup = await backupService.getBackupMetadata(backupId);

    if (!backup) {
      return res.status(404).json({
        success: false,
        message: 'Backup not found',
      });
    }

    res.json({
      success: true,
      backup,
    });
  } catch (error: any) {
    console.error('Get backup error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to get backup details',
      error: error.message,
    });
  }
});

/**
 * Restore from backup
 * POST /api/backup/restore
 */
router.post('/restore', async (req: Request, res: Response) => {
  try {
    const { backupId, collections, dropExisting } = req.body;

    if (!backupId) {
      return res.status(400).json({
        success: false,
        message: 'Backup ID is required',
      });
    }

    await backupService.restoreBackup({
      backupId,
      collections,
      dropExisting: dropExisting === true,
    });

    res.json({
      success: true,
      message: 'Backup restored successfully',
    });
  } catch (error: any) {
    console.error('Restore backup error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to restore backup',
      error: error.message,
    });
  }
});

/**
 * Delete a backup
 * DELETE /api/backup/:backupId
 */
router.delete('/:backupId', async (req: Request, res: Response) => {
  try {
    const { backupId } = req.params;
    await backupService.deleteBackup(backupId);

    res.json({
      success: true,
      message: 'Backup deleted successfully',
    });
  } catch (error: any) {
    console.error('Delete backup error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to delete backup',
      error: error.message,
    });
  }
});

/**
 * Verify backup integrity
 * GET /api/backup/:backupId/verify
 */
router.get('/:backupId/verify', async (req: Request, res: Response) => {
  try {
    const { backupId } = req.params;
    const isValid = await backupService.verifyBackup(backupId);

    res.json({
      success: true,
      backupId,
      isValid,
      message: isValid ? 'Backup is valid' : 'Backup verification failed',
    });
  } catch (error: any) {
    console.error('Verify backup error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to verify backup',
      error: error.message,
    });
  }
});

/**
 * Get backup statistics
 * GET /api/backup/stats
 */
router.get('/stats/summary', async (req: Request, res: Response) => {
  try {
    const stats = backupService.getBackupStatistics();

    res.json({
      success: true,
      statistics: stats,
    });
  } catch (error: any) {
    console.error('Get backup stats error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to get backup statistics',
      error: error.message,
    });
  }
});

/**
 * Get disaster recovery status
 * GET /api/backup/disaster-recovery/status
 */
router.get('/disaster-recovery/status', async (req: Request, res: Response) => {
  try {
    const status = await disasterRecoveryService.getStatus();

    res.json({
      success: true,
      status,
    });
  } catch (error: any) {
    console.error('Get DR status error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to get disaster recovery status',
      error: error.message,
    });
  }
});

/**
 * Test disaster recovery procedures
 * POST /api/backup/disaster-recovery/test
 */
router.post('/disaster-recovery/test', async (req: Request, res: Response) => {
  try {
    const result = await disasterRecoveryService.testDisasterRecovery();

    res.json({
      success: result.success,
      message: result.success ? 'Disaster recovery test passed' : 'Disaster recovery test failed',
      result,
    });
  } catch (error: any) {
    console.error('DR test error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to test disaster recovery',
      error: error.message,
    });
  }
});

/**
 * Initiate manual failover
 * POST /api/backup/disaster-recovery/failover
 */
router.post('/disaster-recovery/failover', async (req: Request, res: Response) => {
  try {
    await disasterRecoveryService.initiateFailover();

    res.json({
      success: true,
      message: 'Failover initiated successfully',
    });
  } catch (error: any) {
    console.error('Failover error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to initiate failover',
      error: error.message,
    });
  }
});

/**
 * Create recovery point
 * POST /api/backup/disaster-recovery/recovery-point
 */
router.post('/disaster-recovery/recovery-point', async (req: Request, res: Response) => {
  try {
    const recoveryPoint = await disasterRecoveryService.createRecoveryPoint();

    res.status(201).json({
      success: true,
      message: 'Recovery point created successfully',
      recoveryPoint,
    });
  } catch (error: any) {
    console.error('Create recovery point error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to create recovery point',
      error: error.message,
    });
  }
});

/**
 * Restore to recovery point
 * POST /api/backup/disaster-recovery/restore
 */
router.post('/disaster-recovery/restore', async (req: Request, res: Response) => {
  try {
    const { backupId, dropExisting } = req.body;

    if (!backupId) {
      return res.status(400).json({
        success: false,
        message: 'Backup ID is required',
      });
    }

    await disasterRecoveryService.restoreToRecoveryPoint(backupId, dropExisting);

    res.json({
      success: true,
      message: 'Restored to recovery point successfully',
    });
  } catch (error: any) {
    console.error('Restore to recovery point error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to restore to recovery point',
      error: error.message,
    });
  }
});

export default router;
