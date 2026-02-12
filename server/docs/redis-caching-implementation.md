# Redis Caching Layer Implementation

## Overview

This document describes the Redis caching layer implementation for the Blood Donation Platform, completed as part of Task 12.1. The implementation provides session storage, API caching, cache invalidation strategies, and performance monitoring.

## Components

### 1. Redis Client Configuration (`src/config/redis.ts`)

Manages Redis connection with automatic reconnection and graceful error handling.

**Features:**
- Singleton pattern for connection management
- Exponential backoff reconnection strategy
- Connection health monitoring
- Graceful shutdown handling

**Usage:**
```typescript
import { redis } from './config/redis';

// Connect to Redis
await redis.connect();

// Get client
const client = redis.getClient();

// Check connection status
const isConnected = redis.getConnectionStatus();

// Ping Redis
const isHealthy = await redis.ping();
```

### 2. Session Store (`src/config/session.ts`)

Express session middleware configured with Redis store for persistent session management.

**Features:**
- Redis-backed session storage
- Secure cookie configuration
- 24-hour session TTL
- Automatic fallback to memory store if Redis unavailable

**Configuration:**
```typescript
import session from 'express-session';
import { createSessionMiddleware } from './config/session';

app.use(session(createSessionMiddleware()));
```

### 3. Cache Service (`src/services/cacheService.ts`)

Comprehensive caching service with performance monitoring and invalidation strategies.

**Key Methods:**

#### Basic Operations
```typescript
// Get from cache
const data = await cacheService.get<T>('key', { prefix: 'namespace' });

// Set in cache
await cacheService.set('key', data, { ttl: 300, prefix: 'namespace' });

// Delete from cache
await cacheService.delete('key', { prefix: 'namespace' });

// Delete by pattern
await cacheService.deletePattern('namespace:*');
```

#### Advanced Patterns
```typescript
// Get or set pattern (fetch if not cached)
const data = await cacheService.getOrSet('key', async () => {
  return await expensiveOperation();
}, { ttl: 600 });

// Check existence
const exists = await cacheService.exists('key');

// Get TTL
const ttl = await cacheService.getTTL('key');

// Increment counter
const count = await cacheService.increment('counter', { ttl: 3600 });
```

#### Cache Invalidation
```typescript
// Invalidate donor cache
await cacheService.invalidateDonorCache(donorId);

// Invalidate request cache
await cacheService.invalidateRequestCache(requestId);

// Invalidate all matching caches
await cacheService.invalidateMatchingCache();
```

#### Performance Monitoring
```typescript
// Get overall statistics
const stats = await cacheService.getStats();
// Returns: { hits, misses, hitRate, totalRequests }

// Get namespace-specific statistics
const matchesStats = await cacheService.getStats('matches');

// Reset statistics
await cacheService.resetStats();
```

### 4. AI Matching Service Integration

The AI Matching Service now uses Redis caching instead of in-memory caching.

**Changes:**
- Replaced `Map<string, MatchResult>` with Redis-backed cache
- Automatic cache expiration (5 minutes TTL)
- Cache invalidation on donor/request updates
- Improved cache key generation

**Cache Keys:**
- Format: `matches:ai_match_<base64-encoded-criteria>`
- Includes: blood group, location, urgency, units needed, max distance, excluded donors

### 5. Donor Profile Service Integration

Donor profile updates now automatically invalidate related caches.

**Invalidation Triggers:**
- Profile updates (`updateDonorProfile`)
- Availability changes (`setDonorAvailability`)
- Donation records (`recordDonation`)
- Location updates (`updateDonorLocation`)

### 6. Cache Monitoring API (`src/routes/cache.ts`)

RESTful API endpoints for cache monitoring and management.

**Endpoints:**

#### GET `/api/cache/stats`
Get cache statistics and performance metrics.

**Response:**
```json
{
  "success": true,
  "data": {
    "overall": {
      "hits": 150,
      "misses": 50,
      "hitRate": 75.0,
      "totalRequests": 200
    },
    "byNamespace": {
      "matches": { "hits": 80, "misses": 20, "hitRate": 80.0, "totalRequests": 100 },
      "donor": { "hits": 45, "misses": 15, "hitRate": 75.0, "totalRequests": 60 }
    },
    "redis": {
      "connected": true,
      "healthy": true
    }
  }
}
```

#### DELETE `/api/cache/clear` (Admin only)
Clear cache entries matching a pattern.

**Request:**
```json
{
  "pattern": "matches:*"
}
```

**Response:**
```json
{
  "success": true,
  "message": "Cleared 25 cache entries matching pattern: matches:*",
  "deletedCount": 25
}
```

#### POST `/api/cache/stats/reset` (Admin only)
Reset cache statistics.

#### GET `/api/cache/health`
Check Redis connection health.

**Response:**
```json
{
  "success": true,
  "data": {
    "connected": true,
    "responsive": true,
    "status": "healthy"
  }
}
```

## Cache Invalidation Strategies

### 1. Donor Cache Invalidation
Triggered when donor profiles are updated.

**Invalidates:**
- `donor:{donorId}:*` - All donor-specific caches
- `matches:*:{donorId}:*` - All matches involving this donor
- `donors:available` - List of available donors
- `donors:all` - All donors list

### 2. Request Cache Invalidation
Triggered when blood requests are updated.

**Invalidates:**
- `request:{requestId}:*` - All request-specific caches
- `matches:{requestId}:*` - All matches for this request

### 3. Matching Cache Invalidation
Triggered when matching algorithms need refresh.

**Invalidates:**
- `matches:*` - All matching results
- `donors:available` - Available donors list

## Performance Monitoring

### Cache Hit Rate Tracking

The cache service automatically tracks:
- **Hits**: Successful cache retrievals
- **Misses**: Cache misses requiring data fetch
- **Hit Rate**: Percentage of successful cache hits
- **Total Requests**: Total cache access attempts

### Namespace-Based Statistics

Statistics are tracked per namespace (e.g., `matches`, `donor`, `request`) for granular performance analysis.

### Persistent Statistics

Statistics are persisted to Redis with 24-hour TTL, surviving application restarts.

## Configuration

### Environment Variables

```env
# Redis Configuration
REDIS_URL=redis://localhost:6379

# In production, use Redis with authentication
REDIS_URL=redis://:password@redis-host:6379
```

### Cache TTL Defaults

- **Session Storage**: 24 hours
- **Match Results**: 5 minutes (300 seconds)
- **API Responses**: 5 minutes (configurable per endpoint)
- **Statistics**: 24 hours

## Testing

### Unit Tests
- `src/services/__tests__/cacheService.test.ts` - 22 tests covering all cache operations

### Integration Tests
- `src/services/__tests__/cacheIntegration.test.ts` - 11 tests covering real-world usage patterns

**Run tests:**
```bash
npm test -- cacheService.test.ts
npm test -- cacheIntegration.test.ts
```

## Production Considerations

### 1. Redis Deployment
- Use Redis Cluster for high availability
- Enable persistence (RDB + AOF)
- Configure maxmemory policy (e.g., `allkeys-lru`)
- Set up monitoring and alerting

### 2. Security
- Enable Redis authentication
- Use TLS for Redis connections in production
- Restrict Redis network access
- Implement rate limiting on cache endpoints

### 3. Performance Optimization
- Monitor cache hit rates (target: >80%)
- Adjust TTL values based on data volatility
- Use Redis pipelining for bulk operations
- Consider Redis Sentinel for automatic failover

### 4. Monitoring
- Track cache hit rates per namespace
- Monitor Redis memory usage
- Set up alerts for connection failures
- Log cache invalidation events

## Benefits

1. **Reduced Database Load**: Frequently accessed data cached in Redis
2. **Improved Response Times**: Sub-millisecond cache access
3. **Scalability**: Distributed caching across multiple app instances
4. **Session Persistence**: Sessions survive application restarts
5. **Performance Insights**: Detailed cache statistics and monitoring
6. **Automatic Invalidation**: Smart cache invalidation on data updates

## Future Enhancements

1. **Cache Warming**: Pre-populate cache with frequently accessed data
2. **Distributed Locking**: Prevent cache stampede with Redis locks
3. **Cache Compression**: Compress large cached objects
4. **Multi-Level Caching**: Add in-memory L1 cache with Redis L2 cache
5. **Cache Analytics**: Advanced analytics dashboard for cache performance

## Troubleshooting

### Redis Connection Issues
```typescript
// Check Redis connection
const isConnected = redis.getConnectionStatus();
const canPing = await redis.ping();

if (!isConnected || !canPing) {
  console.error('Redis connection issue');
  // Application continues with degraded performance
}
```

### Cache Miss Investigation
```typescript
// Check if key exists
const exists = await cacheService.exists('key');

// Check TTL
const ttl = await cacheService.getTTL('key');

// Review cache statistics
const stats = await cacheService.getStats('namespace');
console.log(`Hit rate: ${stats.hitRate}%`);
```

### Memory Issues
```bash
# Check Redis memory usage
redis-cli INFO memory

# Clear all cache (use with caution!)
redis-cli FLUSHALL
```

## Conclusion

The Redis caching layer provides a robust, scalable caching solution for the Blood Donation Platform. It significantly improves performance by reducing database load and response times while providing comprehensive monitoring and invalidation strategies.
