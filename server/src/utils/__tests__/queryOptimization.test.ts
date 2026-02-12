/**
 * Unit tests for Query Optimization Utilities
 * Tests pagination, query optimization, and performance helpers
 */

import {
  applyPagination,
  executePaginatedQuery,
  optimizeQuery,
  createGeoIndexHint,
  optimizeGeoQuery,
  buildSortOptions,
  createProjection,
  sanitizePaginationParams,
  applyCursorPagination,
  createAggregationPipeline
} from '../queryOptimization';

describe('Query Optimization Utilities', () => {
  describe('applyPagination', () => {
    it('should apply page-based pagination', () => {
      const mockQuery = {
        skip: jest.fn().mockReturnThis(),
        limit: jest.fn().mockReturnThis()
      };

      applyPagination(mockQuery as any, { page: 2, limit: 10 });

      expect(mockQuery.skip).toHaveBeenCalledWith(10);
      expect(mockQuery.limit).toHaveBeenCalledWith(10);
    });

    it('should apply offset-based pagination', () => {
      const mockQuery = {
        skip: jest.fn().mockReturnThis(),
        limit: jest.fn().mockReturnThis()
      };

      applyPagination(mockQuery as any, { offset: 20, limit: 10 });

      expect(mockQuery.skip).toHaveBeenCalledWith(20);
      expect(mockQuery.limit).toHaveBeenCalledWith(10);
    });

    it('should use default values', () => {
      const mockQuery = {
        skip: jest.fn().mockReturnThis(),
        limit: jest.fn().mockReturnThis()
      };

      applyPagination(mockQuery as any);

      expect(mockQuery.skip).toHaveBeenCalledWith(0);
      expect(mockQuery.limit).toHaveBeenCalledWith(10);
    });
  });

  describe('executePaginatedQuery', () => {
    it('should execute query and return paginated results', async () => {
      const mockData = [{ id: 1 }, { id: 2 }];
      const mockQuery = {
        skip: jest.fn().mockReturnThis(),
        limit: jest.fn().mockReturnThis(),
        exec: jest.fn().mockResolvedValue(mockData)
      };
      const mockCountQuery = {
        exec: jest.fn().mockResolvedValue(25)
      };

      const result = await executePaginatedQuery(
        mockQuery as any,
        mockCountQuery as any,
        { page: 2, limit: 10 }
      );

      expect(result.data).toEqual(mockData);
      expect(result.pagination.total).toBe(25);
      expect(result.pagination.page).toBe(2);
      expect(result.pagination.limit).toBe(10);
      expect(result.pagination.pages).toBe(3);
      expect(result.pagination.hasNext).toBe(true);
      expect(result.pagination.hasPrev).toBe(true);
    });

    it('should handle first page correctly', async () => {
      const mockQuery = {
        skip: jest.fn().mockReturnThis(),
        limit: jest.fn().mockReturnThis(),
        exec: jest.fn().mockResolvedValue([])
      };
      const mockCountQuery = {
        exec: jest.fn().mockResolvedValue(10)
      };

      const result = await executePaginatedQuery(
        mockQuery as any,
        mockCountQuery as any,
        { page: 1, limit: 10 }
      );

      expect(result.pagination.hasPrev).toBe(false);
      expect(result.pagination.hasNext).toBe(false);
    });

    it('should handle last page correctly', async () => {
      const mockQuery = {
        skip: jest.fn().mockReturnThis(),
        limit: jest.fn().mockReturnThis(),
        exec: jest.fn().mockResolvedValue([])
      };
      const mockCountQuery = {
        exec: jest.fn().mockResolvedValue(25)
      };

      const result = await executePaginatedQuery(
        mockQuery as any,
        mockCountQuery as any,
        { page: 3, limit: 10 }
      );

      expect(result.pagination.hasNext).toBe(false);
      expect(result.pagination.hasPrev).toBe(true);
    });
  });

  describe('optimizeQuery', () => {
    it('should apply all optimization options', () => {
      const mockQuery = {
        hint: jest.fn().mockReturnThis(),
        select: jest.fn().mockReturnThis(),
        lean: jest.fn().mockReturnThis(),
        maxTimeMS: jest.fn().mockReturnThis()
      };

      optimizeQuery(mockQuery as any, {
        hint: 'test_index',
        projection: { field1: 1 },
        lean: true,
        maxTimeMS: 5000
      });

      expect(mockQuery.hint).toHaveBeenCalledWith('test_index');
      expect(mockQuery.select).toHaveBeenCalledWith({ field1: 1 });
      expect(mockQuery.lean).toHaveBeenCalled();
      expect(mockQuery.maxTimeMS).toHaveBeenCalledWith(5000);
    });

    it('should apply lean by default', () => {
      const mockQuery = {
        lean: jest.fn().mockReturnThis()
      };

      optimizeQuery(mockQuery as any);

      expect(mockQuery.lean).toHaveBeenCalled();
    });
  });

  describe('createGeoIndexHint', () => {
    it('should create geospatial index hint', () => {
      const hint = createGeoIndexHint();

      expect(hint).toEqual({ 'location.coordinates': '2dsphere' });
    });

    it('should include additional fields', () => {
      const hint = createGeoIndexHint(['status', 'urgencyLevel']);

      expect(hint).toEqual({
        'location.coordinates': '2dsphere',
        status: 1,
        urgencyLevel: 1
      });
    });
  });

  describe('optimizeGeoQuery', () => {
    it('should optimize geospatial query', () => {
      const mockQuery = {
        hint: jest.fn().mockReturnThis(),
        select: jest.fn().mockReturnThis(),
        lean: jest.fn().mockReturnThis(),
        maxTimeMS: jest.fn().mockReturnThis()
      };

      optimizeGeoQuery(mockQuery as any, {
        additionalFilters: ['status'],
        projection: { name: 1 }
      });

      expect(mockQuery.hint).toHaveBeenCalled();
      expect(mockQuery.select).toHaveBeenCalledWith({ name: 1 });
      expect(mockQuery.lean).toHaveBeenCalled();
      expect(mockQuery.maxTimeMS).toHaveBeenCalledWith(5000);
    });
  });

  describe('buildSortOptions', () => {
    it('should build predefined sort patterns', () => {
      expect(buildSortOptions('recent')).toEqual({ createdAt: -1, _id: -1 });
      expect(buildSortOptions('urgency')).toEqual({ urgencyLevel: 1, createdAt: -1 });
      expect(buildSortOptions('trust')).toEqual({ trustScore: -1, donationCount: -1 });
      expect(buildSortOptions('distance')).toEqual({ distance: 1, trustScore: -1 });
      expect(buildSortOptions('activity')).toEqual({ lastActivity: -1, createdAt: -1 });
    });

    it('should build custom sort options', () => {
      expect(buildSortOptions('customField', 'asc')).toEqual({ customField: 1 });
      expect(buildSortOptions('customField', 'desc')).toEqual({ customField: -1 });
    });
  });

  describe('createProjection', () => {
    it('should create projection with included fields', () => {
      const projection = createProjection(['name', 'email']);

      expect(projection).toHaveProperty('name', 1);
      expect(projection).toHaveProperty('email', 1);
      expect(projection).toHaveProperty('passwordHash', 0);
    });

    it('should exclude specified fields', () => {
      const projection = createProjection(['name'], ['email']);

      expect(projection).toHaveProperty('name', 1);
      expect(projection).toHaveProperty('email', 0);
    });

    it('should always exclude sensitive fields', () => {
      const projection = createProjection(['name']);

      expect(projection).toHaveProperty('passwordHash', 0);
      expect(projection).toHaveProperty('encryptionKey', 0);
      expect(projection).toHaveProperty('__v', 0);
    });
  });

  describe('sanitizePaginationParams', () => {
    it('should sanitize valid parameters', () => {
      const result = sanitizePaginationParams({ page: '2', limit: '20' });

      expect(result.page).toBe(2);
      expect(result.limit).toBe(20);
    });

    it('should enforce minimum page value', () => {
      const result = sanitizePaginationParams({ page: '0' });

      expect(result.page).toBe(1);
    });

    it('should enforce maximum limit value', () => {
      const result = sanitizePaginationParams({ limit: '200' });

      expect(result.limit).toBe(100);
    });

    it('should use default values for invalid input', () => {
      const result = sanitizePaginationParams({ page: 'invalid', limit: 'invalid' });

      expect(result.page).toBe(1);
      expect(result.limit).toBe(10);
    });

    it('should handle offset parameter', () => {
      const result = sanitizePaginationParams({ offset: '50' });

      expect(result.offset).toBe(50);
    });
  });

  describe('applyCursorPagination', () => {
    it('should apply cursor-based pagination', () => {
      const mockQuery = {
        where: jest.fn().mockReturnThis(),
        sort: jest.fn().mockReturnThis(),
        limit: jest.fn().mockReturnThis(),
        $lt: jest.fn().mockReturnThis()
      };

      applyCursorPagination(mockQuery as any, {
        cursor: 'abc123',
        limit: 20,
        sortField: 'createdAt',
        sortOrder: 'desc'
      });

      expect(mockQuery.where).toHaveBeenCalledWith('_id');
      expect(mockQuery.sort).toHaveBeenCalled();
      expect(mockQuery.limit).toHaveBeenCalledWith(20);
    });

    it('should work without cursor', () => {
      const mockQuery = {
        sort: jest.fn().mockReturnThis(),
        limit: jest.fn().mockReturnThis()
      };

      applyCursorPagination(mockQuery as any, { limit: 20 });

      expect(mockQuery.sort).toHaveBeenCalled();
      expect(mockQuery.limit).toHaveBeenCalledWith(20);
    });
  });

  describe('createAggregationPipeline', () => {
    it('should create complete aggregation pipeline', () => {
      const pipeline = createAggregationPipeline({
        match: { status: 'active' },
        lookup: [{ from: 'users', localField: 'userId', foreignField: '_id', as: 'user' }],
        project: { name: 1, email: 1 },
        sort: { createdAt: -1 },
        skip: 10,
        limit: 20
      });

      expect(pipeline).toHaveLength(6);
      expect(pipeline[0]).toHaveProperty('$match');
      expect(pipeline[1]).toHaveProperty('$lookup');
      expect(pipeline[2]).toHaveProperty('$project');
      expect(pipeline[3]).toHaveProperty('$sort');
      expect(pipeline[4]).toHaveProperty('$skip');
      expect(pipeline[5]).toHaveProperty('$limit');
    });

    it('should create minimal pipeline', () => {
      const pipeline = createAggregationPipeline({
        match: { status: 'active' }
      });

      expect(pipeline).toHaveLength(1);
      expect(pipeline[0]).toEqual({ $match: { status: 'active' } });
    });

    it('should handle multiple lookups', () => {
      const pipeline = createAggregationPipeline({
        lookup: [
          { from: 'users', localField: 'userId', foreignField: '_id', as: 'user' },
          { from: 'profiles', localField: 'profileId', foreignField: '_id', as: 'profile' }
        ]
      });

      expect(pipeline).toHaveLength(2);
      expect(pipeline[0]).toHaveProperty('$lookup');
      expect(pipeline[1]).toHaveProperty('$lookup');
    });
  });
});
