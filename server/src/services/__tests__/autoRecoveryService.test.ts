/**
 * Auto Recovery Service Tests
 * Tests for automatic service restart and recovery
 */

import { AutoRecoveryService } from '../autoRecoveryService';
import { database } from '../../config/database';
import { redis } from '../../config/redis';

jest.mock('../../config/database');
jest.mock('../../config/redis');

describe('AutoRecoveryService', () => {
  let autoRecoveryService: AutoRecoveryService;

  beforeEach(() => {
    autoRecoveryService = new AutoRecoveryService({
      maxRetries: 3,
      retryDelay: 100, // Short delay for tests
      healthCheckInterval: 1000,
    });
    jest.clearAllMocks();
  });

  afterEach(() => {
    autoRecoveryService.stopMonitoring();
  });

  describe('startMonitoring and stopMonitoring', () => {
    it('should start monitoring', () => {
      autoRecoveryService.startMonitoring();
      expect(autoRecoveryService['isMonitoring']).toBe(true);
    });

    it('should stop monitoring', () => {
      autoRecoveryService.startMonitoring();
      autoRecoveryService.stopMonitoring();
      expect(autoRecoveryService['isMonitoring']).toBe(false);
    });

    it('should not start monitoring twice', () => {
      const consoleSpy = jest.spyOn(console, 'log').mockImplementation();
      
      autoRecoveryService.startMonitoring();
      autoRecoveryService.startMonitoring();
      
      expect(consoleSpy).toHaveBeenCalledWith('Auto-recovery monitoring already running');
      consoleSpy.mockRestore();
    });
  });

  describe('recoverService - Database', () => {
    it('should successfully recover database connection', async () => {
      (database.getConnectionStatus as jest.Mock).mockReturnValue(false);
      (database.disconnect as jest.Mock).mockResolvedValue(undefined);
      (database.connect as jest.Mock).mockResolvedValue(undefined);

      const action = await autoRecoveryService.recoverService('database');

      expect(action.serviceName).toBe('database');
      expect(action.action).toBe('reconnect');
      expect(action.success).toBe(true);
      expect(database.connect).toHaveBeenCalled();
    });

    it('should fail to recover database after error', async () => {
      (database.getConnectionStatus as jest.Mock).mockReturnValue(false);
      (database.disconnect as jest.Mock).mockResolvedValue(undefined);
      (database.connect as jest.Mock).mockRejectedValue(new Error('Connection failed'));

      const action = await autoRecoveryService.recoverService('database');

      expect(action.success).toBe(false);
      expect(action.message).toBe('Connection failed');
    });

    it('should stop retrying after max attempts', async () => {
      (database.getConnectionStatus as jest.Mock).mockReturnValue(false);
      (database.connect as jest.Mock).mockRejectedValue(new Error('Connection failed'));

      // Attempt recovery 3 times
      await autoRecoveryService.recoverService('database');
      await autoRecoveryService.recoverService('database');
      await autoRecoveryService.recoverService('database');

      // Fourth attempt should fail immediately
      const action = await autoRecoveryService.recoverService('database');

      expect(action.success).toBe(false);
      expect(action.message).toContain('Max recovery attempts');
    });
  });

  describe('recoverService - Redis', () => {
    it('should successfully recover Redis connection', async () => {
      (redis.getConnectionStatus as jest.Mock).mockReturnValue(false);
      (redis.disconnect as jest.Mock).mockResolvedValue(undefined);
      (redis.connect as jest.Mock).mockResolvedValue(undefined);

      const action = await autoRecoveryService.recoverService('redis');

      expect(action.serviceName).toBe('redis');
      expect(action.action).toBe('reconnect');
      expect(action.success).toBe(true);
      expect(redis.connect).toHaveBeenCalled();
    });

    it('should fail to recover Redis after error', async () => {
      (redis.getConnectionStatus as jest.Mock).mockReturnValue(false);
      (redis.disconnect as jest.Mock).mockResolvedValue(undefined);
      (redis.connect as jest.Mock).mockRejectedValue(new Error('Connection failed'));

      const action = await autoRecoveryService.recoverService('redis');

      expect(action.success).toBe(false);
      expect(action.message).toBe('Connection failed');
    });
  });

  describe('recoverService - Unknown service', () => {
    it('should return failure for unknown service', async () => {
      const action = await autoRecoveryService.recoverService('unknown-service');

      expect(action.success).toBe(false);
      expect(action.message).toBe('Unknown service');
    });
  });

  describe('getRecoveryHistory', () => {
    it('should return recovery history', async () => {
      (database.getConnectionStatus as jest.Mock).mockReturnValue(false);
      (database.connect as jest.Mock).mockResolvedValue(undefined);

      await autoRecoveryService.recoverService('database');

      const history = autoRecoveryService.getRecoveryHistory();
      expect(history.length).toBe(1);
      expect(history[0].serviceName).toBe('database');
    });

    it('should limit recovery history', async () => {
      (database.getConnectionStatus as jest.Mock).mockReturnValue(false);
      (database.connect as jest.Mock).mockResolvedValue(undefined);

      // Create multiple recovery actions
      for (let i = 0; i < 60; i++) {
        await autoRecoveryService.recoverService('database');
        autoRecoveryService['recoveryAttempts'].set('database', 0); // Reset to allow more attempts
      }

      const history = autoRecoveryService.getRecoveryHistory(10);
      expect(history.length).toBe(10);
    });
  });

  describe('getRecoveryAttempts', () => {
    it('should return recovery attempts for a service', async () => {
      (database.getConnectionStatus as jest.Mock).mockReturnValue(false);
      (database.connect as jest.Mock).mockRejectedValue(new Error('Failed'));

      await autoRecoveryService.recoverService('database');
      await autoRecoveryService.recoverService('database');

      const attempts = autoRecoveryService.getRecoveryAttempts('database');
      expect(attempts).toBe(2);
    });

    it('should return 0 for service with no attempts', () => {
      const attempts = autoRecoveryService.getRecoveryAttempts('unknown');
      expect(attempts).toBe(0);
    });
  });

  describe('clearRecoveryHistory', () => {
    it('should clear recovery history and attempts', async () => {
      (database.getConnectionStatus as jest.Mock).mockReturnValue(false);
      (database.connect as jest.Mock).mockResolvedValue(undefined);

      await autoRecoveryService.recoverService('database');

      autoRecoveryService.clearRecoveryHistory();

      const history = autoRecoveryService.getRecoveryHistory();
      const attempts = autoRecoveryService.getRecoveryAttempts('database');

      expect(history.length).toBe(0);
      expect(attempts).toBe(0);
    });
  });

  describe('triggerManualRecovery', () => {
    it('should trigger manual recovery', async () => {
      (database.getConnectionStatus as jest.Mock).mockReturnValue(false);
      (database.connect as jest.Mock).mockResolvedValue(undefined);

      const action = await autoRecoveryService.triggerManualRecovery('database');

      expect(action.serviceName).toBe('database');
      expect(action.success).toBe(true);
    });
  });
});
