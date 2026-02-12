# Task 12.3: Database Query and Indexing Optimization

## Overview
Implemented comprehensive database optimization features including compound indexes, query optimization utilities, pagination helpers, and performance monitoring for the Blood Donation Platform.

## Requirements Addressed
- **Requirement 9.1**: Database optimization with appropriate indexes
- **Requirement 9.5**: Pagination for large data sets

## Implementation Summary

### 1. Compound Indexes (`server/src/config/indexes.ts`)

Created optimized compound indexes for all collections to improve query performance:

#### User Collection Indexes
- `email_unique`: Unique index for email lookups
- `location_2dsphere`: Geospatial index for location-based queries
- `role_active_verified`: Compound index for role-based active user queries
- `googleId_unique`: Sparse unique index for OAuth users
- `role_active_location`: Compound geospatial index for donor searches

#### DonorProfile Collection Indexes
- `matching_criteria`: Compound index for blood group, availability, and medical clearance
- `ranking_criteria`: Compound index for availability, trust score, and last donation date
- `emergency_matching`: Optimized index for emergency request matching
- `cooldown_check`: Index for donation cooldown period validation

#### BloodRequest Collection Indexes
- `active_requests`: Compound index for status, blood group, urgency, and creation date
- `geo_status_urgency`: Compound geospatial index for location-based matching
- `auto_expire`: TTL index for automatic request expiration
- `analytics_queries`: Index for analytics and reporting

#### ChatRoom Collection Indexes
- `room_unique`: Unique compound index for room identification
- `donor_rooms` / `seeker_rooms`: Indexes for user-specific chat room queries
- `archive_inactive`: Index for archiving inactive rooms

#### Message Collection Indexes
- `message_history`: Compound index for room-based message retrieval
- `unread_messages`: Index for unread message counts
- `delivery_tracking`: Index for message delivery status

### 2. Query Optimization Utilities (`server/src/utils/queryOptimization.ts`)

Created comprehensive query optimization helpers:

#### Pagination Functions
- `applyPagination()`: Apply page-based or offset-based pagination
- `executePaginatedQuery()`: Execute queries with pagination metadata
- `applyCursorPagination()`: Cursor-based pagination for real-time data
- `sanitizePaginationParams()`: Validate and sanitize pagination parameters

#### Query Optimization
- `optimizeQuery()`: Apply hints, projections, lean(), and timeouts
- `optimizeGeoQuery()`: Specialized optimization for geospatial queries
- `createGeoIndexHint()`: Generate compound geospatial index hints

#### Helper Functions
- `buildSortOptions()`: Predefined sort patterns (recent, urgency, trust, distance)
- `createProjection()`: Create projections with automatic sensitive field exclusion
- `batchProcess()`: Efficiently process large datasets in batches
- `createAggregationPipeline()`: Build MongoDB aggregation pipelines

### 3. Database Monitoring Service (`server/src/services/databaseMonitoringService.ts`)

Implemented comprehensive performance monitoring:

#### Features
- **Query Monitoring**: Track execution time and log slow queries (>500ms threshold)
- **Health Metrics**: Connection status, collection stats, index efficiency
- **Performance Recommendations**: Automated suggestions for optimization
- **Slow Query Logging**: Maintain history of slow queries for analysis
- **Index Analysis**: Calculate index efficiency and usage patterns

#### Key Methods
- `monitorQuery()`: Wrap queries with performance tracking
- `getDatabaseHealth()`: Get comprehensive health metrics
- `getPerformanceRecommendations()`: Get optimization suggestions
- `explainQuery()`: Analyze query execution plans
- `optimizeQuery()`: Apply query optimizations

### 4. Admin API Endpoints (`server/src/routes/admin.ts`)

Added database monitoring endpoints for administrators:

- `GET /api/admin/database/health`: Get database health metrics
- `GET /api/admin/database/recommendations`: Get performance recommendations
- `GET /api/admin/database/slow-queries`: Get recent slow query logs
- `POST /api/admin/database/indexes/create`: Create/recreate optimized indexes
- `GET /api/admin/database/indexes/stats`: Get index statistics

### 5. Automatic Index Creation (`server/src/app.ts`)

Integrated automatic index creation on application startup:
- Indexes are created when the server starts (except in test environment)
- Non-blocking: Server continues if index creation fails
- Logs success/failure statistics

## Performance Improvements

### Query Performance
- **Geospatial Queries**: Optimized with 2dsphere indexes and compound filters
- **Matching Queries**: Compound indexes reduce query time from O(n) to O(log n)
- **Pagination**: Efficient skip/limit with proper indexing
- **Search Operations**: Target <500ms response time per requirement 9.3

### Index Strategy
- **Compound Indexes**: Reduce index count while covering multiple query patterns
- **Selective Indexing**: Only index frequently queried fields
- **Sparse Indexes**: For optional fields (e.g., googleId)
- **TTL Indexes**: Automatic document expiration for blood requests

### Memory Optimization
- **Lean Queries**: Return plain JavaScript objects (faster, less memory)
- **Projections**: Reduce data transfer by selecting only needed fields
- **Batch Processing**: Process large datasets without loading all into memory
- **Cursor Pagination**: More efficient for large datasets than offset pagination

## Testing

### Unit Tests
- `databaseMonitoringService.test.ts`: 15+ test cases for monitoring service
- `queryOptimization.test.ts`: 20+ test cases for optimization utilities

### Integration Tests
- `databaseOptimization.integration.test.ts`: End-to-end tests for:
  - Index creation and statistics
  - Database health monitoring
  - Query optimization utilities
  - Slow query logging

## Usage Examples

### Using Pagination
```typescript
import { executePaginatedQuery, sanitizePaginationParams } from '../utils/queryOptimization';

const params = sanitizePaginationParams(req.query);
const result = await executePaginatedQuery(
  User.find({ role: 'donor' }),
  User.countDocuments({ role: 'donor' }),
  params
);
// Returns: { data: [...], pagination: { total, page, limit, pages, hasNext, hasPrev } }
```

### Optimizing Geospatial Queries
```typescript
import { optimizeGeoQuery } from '../utils/queryOptimization';

const query = BloodRequest.find({
  'location.coordinates': {
    $near: {
      $geometry: { type: 'Point', coordinates: [lng, lat] },
      $maxDistance: 25000
    }
  },
  status: 'active'
});

const optimized = optimizeGeoQuery(query, {
  additionalFilters: ['status', 'urgencyLevel'],
  projection: { seekerId: 1, bloodGroup: 1, urgencyLevel: 1 }
});
```

### Monitoring Query Performance
```typescript
import { databaseMonitoring } from '../services/databaseMonitoringService';

const donors = await databaseMonitoring.monitorQuery(
  'donorprofiles',
  'findAvailableDonors',
  async () => {
    return await DonorProfile.find({ isAvailable: true }).limit(100).exec();
  }
);
// Automatically logs if query takes >500ms
```

### Getting Database Health
```typescript
const health = await databaseMonitoring.getDatabaseHealth();
console.log(`Database status: ${health.overallHealth}`);
console.log(`Slow queries: ${health.slowQueries.length}`);
console.log(`Collections: ${health.collections.length}`);
```

## Monitoring and Maintenance

### Slow Query Threshold
Default: 500ms (per requirement 9.3)
Adjustable via: `databaseMonitoring.setSlowQueryThreshold(ms)`

### Index Maintenance
- Indexes are created automatically on startup
- Admins can recreate indexes via API endpoint
- Index statistics available for monitoring

### Performance Recommendations
The system automatically generates recommendations for:
- Missing indexes on large collections
- Oversized indexes
- Slow query patterns
- Connection issues

## Files Created/Modified

### New Files
- `server/src/config/indexes.ts` - Index configuration and creation
- `server/src/services/databaseMonitoringService.ts` - Performance monitoring
- `server/src/utils/queryOptimization.ts` - Query optimization utilities
- `server/src/services/__tests__/databaseMonitoringService.test.ts` - Unit tests
- `server/src/utils/__tests__/queryOptimization.test.ts` - Unit tests
- `server/src/__tests__/databaseOptimization.integration.test.ts` - Integration tests
- `server/docs/task-12.3-database-optimization-implementation.md` - This document

### Modified Files
- `server/src/app.ts` - Added automatic index creation on startup
- `server/src/routes/admin.ts` - Added database monitoring endpoints

## Next Steps

1. **Task 12.4**: Write property test for search performance requirements
2. **Task 12.5**: Implement API performance monitoring
3. Monitor slow query logs in production
4. Adjust index strategy based on actual query patterns
5. Consider adding query result caching for frequently accessed data

## Notes

- All indexes are created with descriptive names for easy identification
- Geospatial indexes use 2dsphere for accurate distance calculations
- Compound indexes are ordered by selectivity (most selective fields first)
- TTL indexes automatically clean up expired blood requests
- Pagination supports both offset-based and cursor-based approaches
- Database monitoring is non-intrusive and has minimal performance impact
