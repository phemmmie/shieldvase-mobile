import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/api/supabase';
import { IDENTITY_CONFLICT_EVENTS, PLATFORM_FAULT_EVENT } from './activityEvents';
import { usePaginatedQuery, type PaginatedResult } from './paginated';

// Web parity: hooks/admin/useActivityLogs.ts
export interface ActivityLogRow {
  id: string;
  created_at: string;
  timestamp: string;
  user_id: string | null;
  user_email: string;
  user_type: string;
  action: string;
  resource_type: string | null;
  resource_id: string | null;
  category: string | null;
  activity_type: string | null;
  severity: 'low' | 'medium' | 'high' | 'critical';
  channel: 'bot' | 'web' | 'admin' | 'system';
  ip: string;
  location: string;
  details: any;
  detailsText: string;
  user_agent: string | null;
  session_id: string | null;
  metadata: any;
  raw: any;
}

export interface ActivityLogFilters {
  searchQuery?: string;
  userType?: string;
  category?: string;
  severity?: string;
  activityType?: string;
  channel?: string;
  event?: string;
  resourceType?: string;
  dateRange?: string;
  customFrom?: string;
  customTo?: string;
  limit?: number;
}

function rangeFrom(r?: string, customFrom?: string): Date | null {
  const now = Date.now();
  switch (r) {
    case '24h': return new Date(now - 24 * 3600 * 1000);
    case '7days': return new Date(now - 7 * 24 * 3600 * 1000);
    case '30days': return new Date(now - 30 * 24 * 3600 * 1000);
    case '90days': return new Date(now - 90 * 24 * 3600 * 1000);
    case 'custom': return customFrom ? new Date(customFrom) : null;
    default: return null;
  }
}

function formatLocation(loc: any): string {
  if (!loc || typeof loc !== 'object') return 'Unknown';
  const parts = [loc.city, loc.region, loc.country].filter(Boolean);
  return parts.length ? parts.join(', ') : 'Unknown';
}

function extractDetailsText(log: any): string {
  if (typeof log.details === 'string') return log.details;
  if (log.details?.message) return String(log.details.message);
  if (log.details?.description) return String(log.details.description);
  return log.action || 'Activity logged';
}

export const useActivityLogs = (filters: ActivityLogFilters = {}) => {
  return useQuery({
    queryKey: ['activityLogs', filters],
    queryFn: async (): Promise<ActivityLogRow[]> => {
      let query = supabase
        .from('activity_logs')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(filters.limit ?? 500);

      const from = rangeFrom(filters.dateRange, filters.customFrom);
      if (from) query = query.gte('created_at', from.toISOString());
      if (filters.dateRange === 'custom' && filters.customTo) {
        query = query.lte('created_at', filters.customTo);
      }
      if (filters.severity && filters.severity !== 'all') query = query.eq('severity_level', filters.severity);
      if (filters.category && filters.category !== 'all') query = query.eq('category', filters.category);
      if (filters.userType && filters.userType !== 'all') query = query.eq('user_type', filters.userType);
      if (filters.activityType && filters.activityType !== 'all') query = query.eq('activity_type', filters.activityType);
      if (filters.channel && filters.channel !== 'all') query = query.eq('channel', filters.channel);
      if (filters.event && filters.event !== 'all') query = query.eq('action', filters.event);
      if (filters.resourceType) query = query.eq('resource_type', filters.resourceType);

      const { data: logs, error } = await query;
      if (error) throw error;
      if (!logs?.length) return [];

      const userIds = [...new Set(logs.map((l) => l.user_id).filter(Boolean))] as string[];
      const emailMap = new Map<string, string>();
      if (userIds.length) {
        const { data: profiles } = await supabase
          .from('profiles').select('user_id, email').in('user_id', userIds);
        profiles?.forEach((p) => p.email && emailMap.set(p.user_id, p.email));
      }

      const search = filters.searchQuery?.toLowerCase().trim();

      return logs
        .map((log: any): ActivityLogRow => {
          const ip = log.ip_address ||
            (log.metadata && typeof log.metadata === 'object' ? log.metadata.ip_address || log.metadata.ip : null) ||
            'Unknown';
          return {
            id: log.id,
            created_at: log.created_at,
            timestamp: new Date(log.created_at).toISOString().slice(0, 19).replace('T', ' '),
            user_id: log.user_id,
            user_email: log.user_id
              ? (emailMap.get(log.user_id) || log.user_email || 'Unknown User')
              : 'System',
            user_type: log.user_type || 'system',
            action: log.action,
            resource_type: log.resource_type,
            resource_id: log.resource_id,
            category: log.category,
            activity_type: log.activity_type,
            severity: log.severity_level || 'low',
            channel: log.channel || 'web',
            ip: typeof ip === 'string' ? ip : String(ip),
            location: formatLocation(log.location),
            details: log.details,
            detailsText: extractDetailsText(log),
            user_agent: log.user_agent ?? null,
            session_id: log.session_id ?? null,
            metadata: log.metadata,
            raw: log,
          };
        })
        .filter((row) => {
          if (!search) return true;
          const hay = `${row.user_email} ${row.user_id ?? ''} ${row.resource_id ?? ''} ${row.ip} ${row.action} ${row.detailsText} ${JSON.stringify(row.details ?? {})} ${row.location} ${row.user_type} ${row.category ?? ''} ${row.channel}`.toLowerCase();
          return hay.includes(search);
        });
    },
    staleTime: 30 * 1000,
  });
};

/** Fixed-window counter used by the activity page's identity-conflict /
 * platform-fault cards (web §7d counters). */
export function useActivityCountSince(hoursAgo: number, events: string[], key: string) {
  return useQuery({
    queryKey: [key],
    queryFn: async (): Promise<number> => {
      const since = new Date(Date.now() - hoursAgo * 3600 * 1000).toISOString();
      const { count } = await supabase
        .from('activity_logs')
        .select('id', { count: 'exact', head: true })
        .eq('channel', 'bot')
        .in('action', events)
        .gte('created_at', since);
      return count ?? 0;
    },
    staleTime: 60 * 1000,
  });
}

// ─── Phone lookup (web parity: hooks/admin/usePhoneActivityLookup.ts) ───

export interface PhoneActivityRow {
  id: string;
  created_at: string;
  timestamp: string;
  channel: string;
  event: string;
  metadata: Record<string, unknown> | null;
  reference: string | null;
  raw: any;
}

/** +2348012345678 -> "8012345678", or null if not a recognizable NG number. */
function subscriberNumber(e164: string): string | null {
  const digits = e164.replace(/\D/g, '');
  if (digits.startsWith('234') && digits.length === 13) return digits.slice(3);
  return null;
}

function toRow(log: any): PhoneActivityRow {
  return {
    id: log.id,
    created_at: log.created_at,
    timestamp: new Date(log.created_at).toISOString().slice(0, 19).replace('T', ' '),
    channel: log.channel ?? 'web',
    event: log.action,
    metadata: log.metadata ?? null,
    reference: log.metadata?.reference ?? null,
    raw: log,
  };
}

type MatchTier = 'exact' | 'fallback' | 'none';

const useMatchTier = (phone: string | null) => {
  return useQuery({
    queryKey: ['phoneActivityMatchTier', phone],
    enabled: !!phone,
    queryFn: async (): Promise<{ tier: MatchTier; subscriber: string | null }> => {
      const exactCount = await supabase
        .from('activity_logs')
        .select('id', { count: 'exact', head: true })
        .eq('metadata->>phone_number', phone as string);
      if (exactCount.error) throw exactCount.error;
      if ((exactCount.count ?? 0) > 0) return { tier: 'exact', subscriber: null };

      const subscriber = subscriberNumber(phone as string);
      if (!subscriber) return { tier: 'none', subscriber: null };

      const fallbackCount = await supabase
        .from('activity_logs')
        .select('id', { count: 'exact', head: true })
        .ilike('metadata->>phone_number', `%${subscriber}%`);
      if (fallbackCount.error) throw fallbackCount.error;
      return { tier: (fallbackCount.count ?? 0) > 0 ? 'fallback' : 'none', subscriber };
    },
    staleTime: 30 * 1000,
  });
};

function applyPhoneFilter(query: any, phone: string, tier: MatchTier, subscriber: string | null) {
  if (tier === 'exact') return query.eq('metadata->>phone_number', phone);
  if (tier === 'fallback' && subscriber) return query.ilike('metadata->>phone_number', `%${subscriber}%`);
  return query.eq('id', '00000000-0000-0000-0000-000000000000');
}

export const usePhoneActivityEvents = (phone: string | null, page: number, pageSize = 20) => {
  const tierQuery = useMatchTier(phone);
  const tier = tierQuery.data?.tier;
  const subscriber = tierQuery.data?.subscriber ?? null;

  const result = usePaginatedQuery<any>(
    ['phoneActivityEvents', phone, tier],
    'activity_logs',
    page,
    pageSize,
    (q) => applyPhoneFilter(q.order('created_at', { ascending: false }), phone as string, tier ?? 'none', subscriber),
    !!phone && !tierQuery.isLoading,
  );

  return {
    ...result,
    isLoading: result.isLoading || tierQuery.isLoading,
    data: result.data
      ? ({ ...result.data, rows: result.data.rows.map(toRow) } as PaginatedResult<PhoneActivityRow>)
      : undefined,
  };
};

export interface PhoneUserSummary {
  found: boolean;
  userId: string | null;
  email: string | null;
  fullName: string | null;
  roles: string[];
  firstActivity: string | null;
  lastActivity: string | null;
  totalEvents: number;
  conflictEvents: number;
  faultEvents: number;
}

export const usePhoneUserSummary = (phone: string | null) => {
  const tierQuery = useMatchTier(phone);
  const tier = tierQuery.data?.tier;
  const subscriber = tierQuery.data?.subscriber ?? null;

  return useQuery({
    queryKey: ['phoneUserSummary', phone, tier],
    enabled: !!phone && !tierQuery.isLoading,
    queryFn: async (): Promise<PhoneUserSummary> => {
      const { data: identity } = await supabase
        .from('whatsapp_identities')
        .select('user_id')
        .eq('phone_number', phone as string)
        .maybeSingle();

      let email: string | null = null;
      let fullName: string | null = null;
      let roles: string[] = [];
      const userId = identity?.user_id ?? null;

      if (userId) {
        const [{ data: profile }, { data: roleRows }] = await Promise.all([
          supabase.from('profiles').select('email, full_name').eq('user_id', userId).maybeSingle(),
          supabase.from('user_roles').select('role').eq('user_id', userId),
        ]);
        email = profile?.email ?? null;
        fullName = profile?.full_name ?? null;
        roles = (roleRows ?? []).map((r: any) => r.role);
      }

      const base = () =>
        applyPhoneFilter(
          supabase.from('activity_logs').select('*', { count: 'exact', head: true }),
          phone as string,
          tier ?? 'none',
          subscriber,
        );

      const [totalRes, conflictRes, faultRes, firstRes, lastRes] = await Promise.all([
        base(),
        base().in('action', IDENTITY_CONFLICT_EVENTS),
        base().eq('action', PLATFORM_FAULT_EVENT),
        applyPhoneFilter(supabase.from('activity_logs').select('created_at'), phone as string, tier ?? 'none', subscriber)
          .order('created_at', { ascending: true }).limit(1).maybeSingle(),
        applyPhoneFilter(supabase.from('activity_logs').select('created_at'), phone as string, tier ?? 'none', subscriber)
          .order('created_at', { ascending: false }).limit(1).maybeSingle(),
      ]);

      return {
        found: !!userId,
        userId,
        email,
        fullName,
        roles,
        firstActivity: (firstRes.data as any)?.created_at ?? null,
        lastActivity: (lastRes.data as any)?.created_at ?? null,
        totalEvents: totalRes.count ?? 0,
        conflictEvents: conflictRes.count ?? 0,
        faultEvents: faultRes.count ?? 0,
      };
    },
    staleTime: 30 * 1000,
  });
};

export interface PhoneIssueRow {
  fingerprint: string;
  action: string;
  code: string | null;
  status: string;
  severity: string;
}

export const usePhoneIssues = (phone: string | null) => {
  const tierQuery = useMatchTier(phone);
  const tier = tierQuery.data?.tier;
  const subscriber = tierQuery.data?.subscriber ?? null;

  return useQuery({
    queryKey: ['phoneIssues', phone, tier],
    enabled: !!phone && !tierQuery.isLoading && tier !== 'none',
    queryFn: async (): Promise<PhoneIssueRow[]> => {
      const query = applyPhoneFilter(
        supabase.from('activity_logs').select('action, metadata').eq('channel', 'bot').eq('activity_type', 'error'),
        phone as string,
        tier ?? 'none',
        subscriber,
      );
      const { data, error } = await query;
      if (error) throw error;

      const fingerprints: string[] = Array.from(
        new Set<string>((data ?? []).map((r: any) => `${r.action}:${r.metadata?.code ?? ''}`)),
      );
      if (fingerprints.length === 0) return [];

      const { data: issues } = await supabase.from('bot_error_issues').select('*').in('fingerprint', fingerprints);
      const issueMap = new Map((issues ?? []).map((i: any) => [i.fingerprint as string, i]));

      return fingerprints.map((fp) => {
        const [action, code] = fp.split(':');
        const issue = issueMap.get(fp);
        return {
          fingerprint: fp,
          action,
          code: code || null,
          status: issue?.status ?? 'new',
          severity: issue?.severity ?? 'medium',
        };
      });
    },
    staleTime: 30 * 1000,
  });
};

export const useReferenceLookup = (code: string | null) => {
  return useQuery({
    queryKey: ['activityReferenceLookup', code],
    enabled: !!code,
    queryFn: async (): Promise<PhoneActivityRow | null> => {
      const { data, error } = await supabase
        .from('activity_logs')
        .select('*')
        .eq('metadata->>reference', code as string)
        .maybeSingle();
      if (error) throw error;
      return data ? toRow(data) : null;
    },
    staleTime: 15 * 1000,
  });
};
