/**
 * Query Optimization Utilities
 * Provides helpers for pagination, query optimization, and performance
 * Requirements: 9.1 (Database optimization), 9.5 (Pagination)
 */

import { Query, Document } from 'mongoose';

export interface PaginationOptions {
  page?: number;
  limit?: number;
  offset?: number;
}

export interface PaginationResult<T> {
  data: T[];
  pagination: {
    total: number;
    page: number;
    limit: number;
    pages: number;
    hasNext: boolean;
    hasPrev: boolean;
  };
}

export interface QueryOptimizationOptions {
  hint?: string | object;
  projection?: string | object;
  lean?: boolean;
  maxTimeMS?: number;
}

/**
 * Apply pagination to a Mongoose query
 * Supports both page-based and offset-based pagination
 */
export function applyPagination<T extends Document>(
  query: Query<T[], T>,
  options: PaginationOptions = {}
): Query<T[], T> {
  const { page = 1, limit = 10, offset } = options;

  // Use offset if provided, otherwise calculate from page
  const skip = offset !== undefined ? offset : (page - 1) * limit;

  return query.skip(skip).limit(limit);
}

/**
 * Execute paginated query and return results with metadata
 */
export async function executePaginatedQuery<T extends Document>(
  query: Query<T[], T>,
  countQuery: Query<number, T>,
  options: PaginationOptions = {}
): Promise<PaginationResult<T>> {
  const { page = 1, limit = 10 } = options;

  // Execute query and count in parallel
  const [data, total] = await Promise.all([
    applyPagination(query, options).exec(),
    countQuery.exec(),
  ]);

  const pages = Math.ceil(total / limit);

  return {
    data,
    pagination: {
      total,
      page,
      limit,
      pages,
      hasNext: page < pages,
      hasPrev: page > 1,
    },
  };
}

/**
 * Optimize query with performance hints and projections
 */
export function optimizeQuery<T extends Document>(
  query: Query<T[], T>,
  options: QueryOptimizationOptions = {}
): Query<any, T> {
  let optimizedQuery: Query<any, T> = query;

  // Add index hint for query planner
  if (options.hint) {
    optimizedQuery = optimizedQuery.hint(options.hint);
  }

  // Add projection to reduce data transfer
  if (options.projection) {
    optimizedQuery = optimizedQuery.select(options.projection as any);
  }

  // Use lean() for read-only queries (returns plain JS objects, faster)
  if (options.lean !== false) {
    optimizedQuery = optimizedQuery.lean();
  }

  // Set maximum execution time
  if (options.maxTimeMS) {
    optimizedQuery = optimizedQuery.maxTimeMS(options.maxTimeMS);
  }

  return optimizedQuery;
}

/**
 * Create compound index hint for geospatial queries
 * Optimizes location-based searches with additional filters
 */
export function createGeoIndexHint(additionalFields: string[] = []): object {
  const hint: any = { 'location.coordinates': '2dsphere' };

  for (const field of additionalFields) {
    hint[field] = 1;
  }

  return hint;
}

/**
 * Optimize geospatial query with proper indexing
 */
export function optimizeGeoQuery<T extends Document>(
  query: Query<T[], T>,
  options: {
    maxDistance?: number;
    additionalFilters?: string[];
    projection?: object;
  } = {}
): Query<any, T> {
  let optimizedQuery: Query<any, T> = query;

  // Add geospatial index hint
  if (options.additionalFilters && options.additionalFilters.length > 0) {
    optimizedQuery = optimizedQuery.hint(
      createGeoIndexHint(options.additionalFilters)
    );
  }

  // Add projection
  if (options.projection) {
    optimizedQuery = optimizedQuery.select(options.projection as any);
  }

  // Use lean for better performance
  optimizedQuery = optimizedQuery.lean();

  // Set reasonable timeout for geo queries
  optimizedQuery = optimizedQuery.maxTimeMS(5000);

  return optimizedQuery;
}

/**
 * Build efficient sort options for common patterns
 */
export function buildSortOptions(
  sortBy: string,
  order: 'asc' | 'desc' = 'desc'
): object {
  const sortOrder = order === 'asc' ? 1 : -1;

  // Common sort patterns with compound sorting
  const sortPatterns: { [key: string]: object } = {
    recent: { createdAt: -1, _id: -1 },
    urgency: { urgencyLevel: 1, createdAt: -1 },
    trust: { trustScore: -1, donationCount: -1 },
    distance: { distance: 1, trustScore: -1 },
    activity: { lastActivity: -1, createdAt: -1 },
  };

  // Return predefined pattern or custom sort
  return sortPatterns[sortBy] || { [sortBy]: sortOrder };
}

/**
 * Create efficient projection for common use cases
 */
export function createProjection(
  fields: string[],
  exclude: string[] = []
): object {
  const projection: any = {};

  // Include specified fields
  for (const field of fields) {
    projection[field] = 1;
  }

  // Exclude specified fields
  for (const field of exclude) {
    projection[field] = 0;
  }

  // Always exclude sensitive fields by default
  const sensitiveFields = ['passwordHash', 'encryptionKey', '__v'];
  for (const field of sensitiveFields) {
    if (!fields.includes(field)) {
      projection[field] = 0;
    }
  }

  return projection;
}

/**
 * Validate and sanitize pagination parameters
 */
export function sanitizePaginationParams(
  params: any
): Required<PaginationOptions> {
  const page = Math.max(1, parseInt(params.page) || 1);
  const limit = Math.min(100, Math.max(1, parseInt(params.limit) || 10));
  const offset =
    params.offset !== undefined ? Math.max(0, parseInt(params.offset)) : 0;

  return { page, limit, offset };
}

/**
 * Create cursor-based pagination for real-time data
 * More efficient for large datasets and real-time updates
 */
export interface CursorPaginationOptions {
  cursor?: string; // Last document ID
  limit?: number;
  sortField?: string;
  sortOrder?: 'asc' | 'desc';
}

export function applyCursorPagination<T extends Document>(
  query: Query<T[], T>,
  options: CursorPaginationOptions = {}
): Query<T[], T> {
  const {
    cursor,
    limit = 20,
    sortField = 'createdAt',
    sortOrder = 'desc',
  } = options;

  let paginatedQuery = query;

  // Apply cursor filter
  if (cursor) {
    if (sortOrder === 'desc') {
      paginatedQuery = paginatedQuery.where('_id').lt(cursor as any) as Query<
        T[],
        T
      >;
    } else {
      paginatedQuery = paginatedQuery.where('_id').gt(cursor as any) as Query<
        T[],
        T
      >;
    }
  }

  // Apply sorting
  const sort = sortOrder === 'desc' ? -1 : 1;
  paginatedQuery = paginatedQuery.sort({ [sortField]: sort, _id: sort });

  // Apply limit
  paginatedQuery = paginatedQuery.limit(limit);

  return paginatedQuery;
}

/**
 * Batch process large datasets efficiently
 */
export async function batchProcess<T extends Document>(
  query: Query<T[], T>,
  batchSize: number,
  processor: (batch: any[]) => Promise<void>
): Promise<number> {
  let processed = 0;
  let skip = 0;
  let hasMore = true;

  while (hasMore) {
    const batch = await query.clone().skip(skip).limit(batchSize).lean().exec();

    if (batch.length === 0) {
      hasMore = false;
      break;
    }

    await processor(batch);
    processed += batch.length;
    skip += batchSize;

    // If we got fewer documents than batch size, we're done
    if (batch.length < batchSize) {
      hasMore = false;
    }
  }

  return processed;
}

/**
 * Create aggregation pipeline for complex queries
 */
export function createAggregationPipeline(options: {
  match?: object;
  lookup?: Array<{
    from: string;
    localField: string;
    foreignField: string;
    as: string;
  }>;
  project?: object;
  sort?: object;
  limit?: number;
  skip?: number;
}): any[] {
  const pipeline: any[] = [];

  // Match stage (filtering)
  if (options.match) {
    pipeline.push({ $match: options.match });
  }

  // Lookup stages (joins)
  if (options.lookup) {
    for (const lookup of options.lookup) {
      pipeline.push({ $lookup: lookup });
    }
  }

  // Project stage (field selection)
  if (options.project) {
    pipeline.push({ $project: options.project });
  }

  // Sort stage
  if (options.sort) {
    pipeline.push({ $sort: options.sort });
  }

  // Skip stage (pagination)
  if (options.skip) {
    pipeline.push({ $skip: options.skip });
  }

  // Limit stage (pagination)
  if (options.limit) {
    pipeline.push({ $limit: options.limit });
  }

  return pipeline;
}
