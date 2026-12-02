import type { PaginatedResult, PaginationQuery } from '@romeo/shared';

export function buildPagination(query: PaginationQuery): {
  skip: number;
  take: number;
  page: number;
  limit: number;
} {
  const skip = (query.page - 1) * query.limit;
  return {
    skip,
    take: query.limit,
    page: query.page,
    limit: query.limit,
  };
}

export function formatPaginatedResult<T>(
  data: T[],
  total: number,
  page: number,
  limit: number
): PaginatedResult<T> {
  return {
    data,
    meta: {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
  };
}
