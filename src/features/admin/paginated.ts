import { useQuery, type UseQueryResult } from '@tanstack/react-query';
import { supabase } from '@/api/supabase';

export interface PaginatedResult<T> {
  rows: T[];
  totalCount: number;
  pageCount: number;
}

// Deliberately `any` in and out: this hook is generic across tables with
// unrelated row shapes and filter chains (same escape hatch the web uses).
type QueryBuilder = (query: any) => any;

// Web parity: hooks/admin/usePaginatedQuery.ts — real server-side
// pagination via .range() + count:'exact'.
export function usePaginatedQuery<T>(
  queryKey: unknown[],
  table: string,
  page: number,
  pageSize: number,
  buildQuery: QueryBuilder,
  enabled = true,
): UseQueryResult<PaginatedResult<T>> {
  return useQuery({
    queryKey: [...queryKey, page, pageSize],
    enabled,
    queryFn: async (): Promise<PaginatedResult<T>> => {
      const from = page * pageSize;
      const to = from + pageSize - 1;
      const base = (supabase.from as any)(table).select('*', { count: 'exact' });
      const filtered = buildQuery(base);
      const { data, error, count } = await filtered.range(from, to);
      if (error) throw error;
      return {
        rows: (data ?? []) as T[],
        totalCount: count ?? 0,
        pageCount: Math.max(1, Math.ceil((count ?? 0) / pageSize)),
      };
    },
    staleTime: 15 * 1000,
  });
}
