/**
 * Circuit Breaker Service Tests
 * Tests for circuit breaker pattern implementation
 */

import { CircuitBreaker, CircuitBreakerManager } from '../circuitBreakerService';

describe('CircuitBreaker', () => {
  let circuitBreaker: CircuitBreaker;

  beforeEach(() => {
    circuitBreaker = new CircuitBreaker('test-service', {
      failureThreshold: 3,
      successThreshold: 2,
      timeout: 1000,
      resetTimeout: 5000,
    });
  });

  describe('execute', () => {
    it('should execute function successfully when circuit is closed', async () => {
      const mockFn = jest.fn().mockResolvedValue('success');

      const result = await circuitBreaker.execute(mockFn);

      expect(result).toBe('success');
      expect(mockFn).toHaveBeenCalledTimes(1);
      expect(circuitBreaker.getState()).toBe('CLOSED');
    });

    it('should open circuit after failure threshold is reached', async () => {
      const mockFn = jest.fn().mockRejectedValue(new Error('Service error'));

      // Fail 3 times to reach threshold
      await expect(circuitBreaker.execute(mockFn)).rejects.toThrow('Service error');
      await expect(circuitBreaker.execute(mockFn)).rejects.toThrow('Service error');
      await expect(circuitBreaker.execute(mockFn)).rejects.toThrow('Service error');

      expect(circuitBreaker.getState()).toBe('OPEN');
    });

    it('should reject requests when circuit is open', async () => {
      const mockFn = jest.fn().mockRejectedValue(new Error('Service error'));

      // Open the circuit
      await expect(circuitBreaker.execute(mockFn)).rejects.toThrow();
      await expect(circuitBreaker.execute(mockFn)).rejects.toThrow();
      await expect(circuitBreaker.execute(mockFn)).rejects.toThrow();

      expect(circuitBreaker.getState()).toBe('OPEN');

      // Next request should be rejected immediately
      await expect(circuitBreaker.execute(mockFn)).rejects.toThrow(
        'Circuit breaker for test-service is OPEN'
      );
    });

    it('should enter half-open state after reset timeout', async () => {
      const mockFn = jest.fn().mockRejectedValue(new Error('Service error'));

      // Open the circuit
      await expect(circuitBreaker.execute(mockFn)).rejects.toThrow();
      await expect(circuitBreaker.execute(mockFn)).rejects.toThrow();
      await expect(circuitBreaker.execute(mockFn)).rejects.toThrow();

      expect(circuitBreaker.getState()).toBe('OPEN');

      // Wait for reset timeout
      await new Promise(resolve => setTimeout(resolve, 5100));

      // Mock successful response
      mockFn.mockResolvedValue('success');

      // Should enter half-open state and allow request
      const result = await circuitBreaker.execute(mockFn);
      expect(result).toBe('success');
    });

    it('should close circuit after success threshold in half-open state', async () => {
      const mockFn = jest.fn();

      // Open the circuit
      mockFn.mockRejectedValue(new Error('Service error'));
      await expect(circuitBreaker.execute(mockFn)).rejects.toThrow();
      await expect(circuitBreaker.execute(mockFn)).rejects.toThrow();
      await expect(circuitBreaker.execute(mockFn)).rejects.toThrow();

      expect(circuitBreaker.getState()).toBe('OPEN');

      // Wait for reset timeout
      await new Promise(resolve => setTimeout(resolve, 5100));

      // Mock successful responses
      mockFn.mockResolvedValue('success');

      // Execute successfully twice to reach success threshold
      await circuitBreaker.execute(mockFn);
      await circuitBreaker.execute(mockFn);

      expect(circuitBreaker.getState()).toBe('CLOSED');
    });

    it('should timeout long-running requests', async () => {
      const mockFn = jest.fn().mockImplementation(
        () => new Promise(resolve => setTimeout(() => resolve('success'), 2000))
      );

      await expect(circuitBreaker.execute(mockFn)).rejects.toThrow('Request timeout');
    });

    it('should track statistics correctly', async () => {
      const mockFn = jest.fn();

      // Execute 2 successful requests
      mockFn.mockResolvedValue('success');
      await circuitBreaker.execute(mockFn);
      await circuitBreaker.execute(mockFn);

      // Execute 1 failed request
      mockFn.mockRejectedValue(new Error('Error'));
      await expect(circuitBreaker.execute(mockFn)).rejects.toThrow();

      const stats = circuitBreaker.getStats();

      expect(stats.totalRequests).toBe(3);
      expect(stats.totalSuccesses).toBe(2);
      expect(stats.totalFailures).toBe(1);
      expect(stats.state).toBe('CLOSED');
    });
  });

  describe('reset', () => {
    it('should manually reset circuit breaker', async () => {
      const mockFn = jest.fn().mockRejectedValue(new Error('Service error'));

      // Open the circuit
      await expect(circuitBreaker.execute(mockFn)).rejects.toThrow();
      await expect(circuitBreaker.execute(mockFn)).rejects.toThrow();
      await expect(circuitBreaker.execute(mockFn)).rejects.toThrow();

      expect(circuitBreaker.getState()).toBe('OPEN');

      // Reset manually
      circuitBreaker.reset();

      expect(circuitBreaker.getState()).toBe('CLOSED');
      expect(circuitBreaker.getStats().failures).toBe(0);
    });
  });

  describe('getStats', () => {
    it('should return current statistics', () => {
      const stats = circuitBreaker.getStats();

      expect(stats).toHaveProperty('state');
      expect(stats).toHaveProperty('failures');
      expect(stats).toHaveProperty('successes');
      expect(stats).toHaveProperty('totalRequests');
      expect(stats).toHaveProperty('totalFailures');
      expect(stats).toHaveProperty('totalSuccesses');
    });
  });
});

describe('CircuitBreakerManager', () => {
  let manager: CircuitBreakerManager;

  beforeEach(() => {
    manager = new CircuitBreakerManager();
  });

  describe('getBreaker', () => {
    it('should create and return a circuit breaker', () => {
      const breaker = manager.getBreaker('test-service');

      expect(breaker).toBeInstanceOf(CircuitBreaker);
      expect(breaker.getState()).toBe('CLOSED');
    });

    it('should return existing circuit breaker for same service', () => {
      const breaker1 = manager.getBreaker('test-service');
      const breaker2 = manager.getBreaker('test-service');

      expect(breaker1).toBe(breaker2);
    });

    it('should create circuit breaker with custom config', () => {
      const breaker = manager.getBreaker('test-service', {
        failureThreshold: 10,
      });

      expect(breaker).toBeInstanceOf(CircuitBreaker);
    });
  });

  describe('execute', () => {
    it('should execute function with circuit breaker protection', async () => {
      const mockFn = jest.fn().mockResolvedValue('success');

      const result = await manager.execute('test-service', mockFn);

      expect(result).toBe('success');
      expect(mockFn).toHaveBeenCalledTimes(1);
    });

    it('should handle failures and open circuit', async () => {
      const mockFn = jest.fn().mockRejectedValue(new Error('Service error'));

      // Fail 5 times (default threshold)
      for (let i = 0; i < 5; i++) {
        await expect(manager.execute('test-service', mockFn)).rejects.toThrow();
      }

      const stats = manager.getStats('test-service');
      expect(stats?.state).toBe('OPEN');
    });
  });

  describe('getAllStats', () => {
    it('should return stats for all circuit breakers', async () => {
      const mockFn = jest.fn().mockResolvedValue('success');

      await manager.execute('service1', mockFn);
      await manager.execute('service2', mockFn);

      const allStats = manager.getAllStats();

      expect(Object.keys(allStats)).toHaveLength(2);
      expect(allStats).toHaveProperty('service1');
      expect(allStats).toHaveProperty('service2');
    });

    it('should return empty object when no breakers exist', () => {
      const allStats = manager.getAllStats();
      expect(allStats).toEqual({});
    });
  });

  describe('getStats', () => {
    it('should return stats for specific service', async () => {
      const mockFn = jest.fn().mockResolvedValue('success');
      await manager.execute('test-service', mockFn);

      const stats = manager.getStats('test-service');

      expect(stats).toBeDefined();
      expect(stats?.totalRequests).toBe(1);
    });

    it('should return undefined for non-existent service', () => {
      const stats = manager.getStats('non-existent');
      expect(stats).toBeUndefined();
    });
  });

  describe('reset', () => {
    it('should reset specific circuit breaker', async () => {
      const mockFn = jest.fn().mockRejectedValue(new Error('Error'));

      // Open the circuit
      for (let i = 0; i < 5; i++) {
        await expect(manager.execute('test-service', mockFn)).rejects.toThrow();
      }

      expect(manager.getStats('test-service')?.state).toBe('OPEN');

      // Reset
      manager.reset('test-service');

      expect(manager.getStats('test-service')?.state).toBe('CLOSED');
    });

    it('should not throw error for non-existent service', () => {
      expect(() => manager.reset('non-existent')).not.toThrow();
    });
  });

  describe('resetAll', () => {
    it('should reset all circuit breakers', async () => {
      const mockFn = jest.fn().mockRejectedValue(new Error('Error'));

      // Open multiple circuits
      for (let i = 0; i < 5; i++) {
        await expect(manager.execute('service1', mockFn)).rejects.toThrow();
        await expect(manager.execute('service2', mockFn)).rejects.toThrow();
      }

      expect(manager.getStats('service1')?.state).toBe('OPEN');
      expect(manager.getStats('service2')?.state).toBe('OPEN');

      // Reset all
      manager.resetAll();

      expect(manager.getStats('service1')?.state).toBe('CLOSED');
      expect(manager.getStats('service2')?.state).toBe('CLOSED');
    });
  });

  describe('getServiceNames', () => {
    it('should return list of all service names', async () => {
      const mockFn = jest.fn().mockResolvedValue('success');

      await manager.execute('service1', mockFn);
      await manager.execute('service2', mockFn);
      await manager.execute('service3', mockFn);

      const serviceNames = manager.getServiceNames();

      expect(serviceNames).toHaveLength(3);
      expect(serviceNames).toContain('service1');
      expect(serviceNames).toContain('service2');
      expect(serviceNames).toContain('service3');
    });

    it('should return empty array when no breakers exist', () => {
      const serviceNames = manager.getServiceNames();
      expect(serviceNames).toEqual([]);
    });
  });
});
