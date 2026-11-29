import { useMemo } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/api/supabase';
import { usePaginatedQuery } from './paginated';

export type OverviewRange = '24h' | '7days' | '30days' | 'custom';

// Web parity: hooks/admin/useBotOpsOverview.ts
export interface BotOpsKpis {
  totalEvents: number;
  identityConflicts: number;
  platformFaults: number;
  logins: number;
  otpFailed: number;
}

export interface DailyCount {
  day: string;
  eventCount: number;
}

export interface CategoryCount {
  category: string;
  count: number;
}

export interface ConversationKpis {
  conversationVolume: number;
  intentSuccessRate: number;
  avgConfidence: number;
  escalationRate: number;
}

function rangeToDates(range: OverviewRange, customFrom?: string, customTo?: string): { from: Date; to: Date } {
  const now = new Date();
  switch (range) {
    case '24h':
      return { from: new Date(now.getTime() - 24 * 3600 * 1000), to: now };
    case '30days':
      return { from: new Date(now.getTime() - 30 * 24 * 3600 * 1000), to: now };
    case 'custom':
      return {
        from: customFrom ? new Date(customFrom) : new Date(now.getTime() - 7 * 24 * 3600 * 1000),
        to: customTo ? new Date(customTo) : now,
      };
    case '7days':
    default:
      return { from: new Date(now.getTime() - 7 * 24 * 3600 * 1000), to: now };
  }
}

export const useBotOpsOverview = (range: OverviewRange, customFrom?: string, customTo?: string) => {
  // Memoized so from/to (and query keys derived from them) stay stable —
  // same fix as web, where unmemoized dates restarted every fetch.
  const { from, to } = useMemo(
    () => rangeToDates(range, customFrom, customTo),
    [range, customFrom, customTo],
  );

  const kpis = useQuery({
    queryKey: ['botOpsKpis', range, from.toISOString(), to.toISOString()],
    queryFn: async (): Promise<BotOpsKpis> => {
      const { data, error } = await supabase.rpc('bot_ops_kpi_counts', {
        from_ts: from.toISOString(),
        to_ts: to.toISOString(),
      });
      if (error) throw error;
      const row = Array.isArray(data) ? data[0] : data;
      return {
        totalEvents: Number(row?.total_events ?? 0),
        identityConflicts: Number(row?.identity_conflicts ?? 0),
        platformFaults: Number(row?.platform_faults ?? 0),
        logins: Number(row?.logins ?? 0),
        otpFailed: Number(row?.otp_failed ?? 0),
      };
    },
    staleTime: 30 * 1000,
  });

  const dailyCounts = useQuery({
    queryKey: ['botOpsDailyCounts', range, from.toISOString(), to.toISOString()],
    queryFn: async (): Promise<DailyCount[]> => {
      const { data, error } = await supabase.rpc('bot_ops_daily_event_counts', {
        from_ts: from.toISOString(),
        to_ts: to.toISOString(),
      });
      if (error) throw error;
      return (data ?? []).map((r: any) => ({ day: r.day, eventCount: Number(r.event_count) }));
    },
    staleTime: 30 * 1000,
  });

  const categoryCounts = useQuery({
    queryKey: ['botOpsCategoryCounts'],
    queryFn: async (): Promise<CategoryCount[]> => {
      const { data, error } = await supabase
        .from('bot_error_fingerprints')
        .select('inferred_category, occurrence_count');
      if (error) throw error;
      const totals = new Map<string, number>();
      for (const row of (data ?? []) as any[]) {
        totals.set(row.inferred_category, (totals.get(row.inferred_category) ?? 0) + row.occurrence_count);
      }
      return Array.from(totals.entries()).map(([category, count]) => ({ category, count }));
    },
    staleTime: 60 * 1000,
  });

  const conversationKpis = useQuery({
    queryKey: ['botOpsConversationKpis', range, from.toISOString(), to.toISOString()],
    queryFn: async (): Promise<ConversationKpis> => {
      const { data, error } = await supabase.rpc('bot_ops_conversation_kpis', {
        from_ts: from.toISOString(),
        to_ts: to.toISOString(),
      });
      if (error) throw error;
      const row = Array.isArray(data) ? data[0] : data;
      return {
        conversationVolume: Number(row?.conversation_volume ?? 0),
        intentSuccessRate: Number(row?.intent_success_rate ?? 0),
        avgConfidence: Number(row?.avg_confidence ?? 0),
        escalationRate: Number(row?.escalation_rate ?? 0),
      };
    },
    staleTime: 30 * 1000,
  });

  return { kpis, dailyCounts, categoryCounts, conversationKpis, from, to };
};

// Web parity: hooks/admin/useBotOpsUsers.ts
export interface BotOpsUserRow {
  phoneNumber: string;
  totalEvents: number;
  loginCount: number;
  firstSeen: string;
  lastSeen: string;
  linkedUserId: string | null;
}

export interface BotOpsUsersPage {
  rows: BotOpsUserRow[];
  totalCount: number;
  pageCount: number;
}

export const useBotOpsUsers = (from: Date, to: Date, page: number, pageSize = 20) => {
  return useQuery({
    queryKey: ['botOpsUsers', from.toISOString(), to.toISOString(), page, pageSize],
    queryFn: async (): Promise<BotOpsUsersPage> => {
      const { data, error } = await (supabase as any).rpc('bot_ops_users_page', {
        from_ts: from.toISOString(),
        to_ts: to.toISOString(),
        page_offset: page * pageSize,
        page_size: pageSize,
      });
      if (error) throw error;

      const rows = (data ?? []).map((r: any) => ({
        phoneNumber: r.phone_number,
        totalEvents: Number(r.total_events ?? 0),
        loginCount: Number(r.login_count ?? 0),
        firstSeen: r.first_seen,
        lastSeen: r.last_seen,
        linkedUserId: r.linked_user_id ?? null,
      }));
      const totalCount = Number((data as any)?.[0]?.total_count ?? 0);

      return { rows, totalCount, pageCount: Math.max(1, Math.ceil(totalCount / pageSize)) };
    },
    staleTime: 30 * 1000,
  });
};

// Web parity: hooks/admin/useBotConversations.ts
export const OUTCOME_OPTIONS = [
  'SUCCESS',
  'LOW_CONFIDENCE',
  'AMBIGUOUS',
  'UNSUPPORTED_INTENT',
  'CONTEXT_FAILURE',
  'TOOL_FAILURE',
  'API_FAILURE',
  'SYSTEM_ERROR',
  'ESCALATED',
  'CANCELLED',
] as const;

export interface BotConversationSummaryRow {
  id: string;
  bot_conversation_id: string;
  phone_number: string;
  user_id: string | null;
  started_at: string;
  last_message_at: string;
  message_count: number;
  last_intent: string | null;
  last_outcome: string | null;
}

export interface BotMessageRow {
  id: string;
  conversation_id: string;
  bot_message_id: string;
  direction: 'user' | 'bot';
  text: string | null;
  detected_intent: string | null;
  confidence: number | null;
  entities: Record<string, unknown> | null;
  action_taken: string | null;
  outcome: string | null;
  tool_calls: unknown[] | null;
  error: { code?: string; message?: string } | null;
  fallback_triggered: boolean;
  escalation_triggered: boolean;
  occurred_at: string;
}

export interface BotConversationFilters {
  search: string;
  intent: string;
  outcome: string;
  fromTs?: string;
  toTs?: string;
}

export function useBotConversations(
  page: number,
  pageSize: number,
  filters: BotConversationFilters,
) {
  return usePaginatedQuery<BotConversationSummaryRow>(
    ['botConversations', filters],
    'bot_conversation_summaries',
    page,
    pageSize,
    (q) => {
      let query = q.order('last_message_at', { ascending: false });
      const search = filters.search.trim();
      if (search) {
        query = query.or(
          `phone_number.ilike.%${search}%,bot_conversation_id.ilike.%${search}%`,
        );
      }
      if (filters.intent !== 'all') query = query.eq('last_intent', filters.intent);
      if (filters.outcome !== 'all') query = query.eq('last_outcome', filters.outcome);
      if (filters.fromTs) query = query.gte('last_message_at', filters.fromTs);
      if (filters.toTs) query = query.lte('last_message_at', filters.toTs);
      return query;
    },
  );
}

export function useBotConversationIntentOptions() {
  return useQuery({
    queryKey: ['botConversationIntentOptions'],
    queryFn: async (): Promise<string[]> => {
      const { data, error } = await supabase
        .from('bot_conversation_summaries')
        .select('last_intent')
        .not('last_intent', 'is', null)
        .limit(500);
      if (error) throw error;
      const set = new Set((data ?? []).map((r) => r.last_intent as string));
      return Array.from(set).sort();
    },
    staleTime: 60 * 1000,
  });
}

export function useBotConversationTranscript(conversationId: string | null) {
  return useQuery({
    queryKey: ['botConversationTranscript', conversationId],
    enabled: !!conversationId,
    queryFn: async (): Promise<BotMessageRow[]> => {
      const { data, error } = await supabase
        .from('bot_messages')
        .select('*')
        .eq('conversation_id', conversationId as string)
        .order('occurred_at', { ascending: true })
        .order('direction', { ascending: false });
      if (error) throw error;
      return (data ?? []) as unknown as BotMessageRow[];
    },
  });
}

// Web parity: hooks/admin/useBotErrorIssues.ts
export type IssueStatus = 'new' | 'acknowledged' | 'investigating' | 'resolved';
export type IssueSeverity = 'info' | 'low' | 'medium' | 'high' | 'critical';
export type IssueCategory = 'AUTHENTICATION' | 'WHATSAPP' | 'API' | 'VALIDATION' | 'OTHER';

export interface BotErrorIssueRow {
  fingerprint: string;
  action: string;
  code: string | null;
  category: IssueCategory;
  severity: IssueSeverity;
  status: IssueStatus;
  occurrenceCount: number;
  firstSeen: string;
  lastSeen: string;
  affectedUsers: number;
  affectedPhones: number;
  assignedTo: string | null;
  assignedToName: string | null;
  issueId: string | null;
}

function mapSeverity(level: string | null): IssueSeverity {
  if (level === 'low' || level === 'medium' || level === 'high' || level === 'critical') return level;
  return 'medium';
}

export const useBotErrorIssues = () => {
  return useQuery({
    queryKey: ['botErrorIssues'],
    queryFn: async (): Promise<BotErrorIssueRow[]> => {
      const [fpRes, issuesRes, adminsRes] = await Promise.all([
        supabase.from('bot_error_fingerprints').select('*'),
        supabase.from('bot_error_issues').select('*'),
        supabase.from('admin_profiles').select('user_id, full_name'),
      ]);
      if (fpRes.error) throw fpRes.error;
      if (issuesRes.error) throw issuesRes.error;

      const issueMap = new Map((issuesRes.data ?? []).map((i: any) => [i.fingerprint as string, i]));
      const adminNameMap = new Map((adminsRes.data ?? []).map((a: any) => [a.user_id as string, a.full_name as string]));

      return (fpRes.data ?? [])
        .map((fp: any): BotErrorIssueRow => {
          const issue = issueMap.get(fp.fingerprint);
          return {
            fingerprint: fp.fingerprint,
            action: fp.action,
            code: fp.code,
            category: (issue?.category ?? fp.inferred_category ?? 'OTHER') as IssueCategory,
            severity: issue?.severity ?? mapSeverity(fp.max_severity_level),
            status: (issue?.status ?? 'new') as IssueStatus,
            occurrenceCount: fp.occurrence_count,
            firstSeen: fp.first_seen,
            lastSeen: fp.last_seen,
            affectedUsers: fp.affected_users_count,
            affectedPhones: fp.affected_phones_count,
            assignedTo: issue?.assigned_to ?? null,
            assignedToName: issue?.assigned_to
              ? (adminNameMap.get(issue.assigned_to) ?? 'Unknown admin')
              : null,
            issueId: issue?.id ?? null,
          };
        })
        .sort((a, b) => new Date(b.lastSeen).getTime() - new Date(a.lastSeen).getTime());
    },
    staleTime: 30 * 1000,
  });
};

export const useAssignableAdmins = () => {
  return useQuery({
    queryKey: ['assignableAdmins'],
    queryFn: async (): Promise<{ userId: string; name: string }[]> => {
      const { data, error } = await supabase
        .from('admin_profiles')
        .select('user_id, full_name')
        .order('full_name');
      if (error) throw error;
      return (data ?? [])
        .filter((a: any) => !!a.user_id)
        .map((a: any) => ({ userId: a.user_id as string, name: (a.full_name as string) || 'Unnamed admin' }));
    },
    staleTime: 60 * 1000,
  });
};

export const useBotErrorIssueNotes = (fingerprint: string | null) => {
  return useQuery({
    queryKey: ['botErrorIssueNotes', fingerprint],
    enabled: !!fingerprint,
    queryFn: async () => {
      const { data: issue } = await supabase
        .from('bot_error_issues')
        .select('id')
        .eq('fingerprint', fingerprint as string)
        .maybeSingle();
      if (!issue) return [];
      const { data, error } = await supabase
        .from('bot_error_issue_notes')
        .select('*')
        .eq('issue_id', issue.id)
        .order('created_at', { ascending: false });
      if (error) throw error;
      return data ?? [];
    },
    staleTime: 15 * 1000,
  });
};

/** Creates the bot_error_issues row on first admin action if needed, then applies patch. */
async function ensureIssueAndPatch(
  fingerprint: string,
  category: string,
  severity: string,
  patch: Record<string, unknown>,
): Promise<string> {
  const { data: existing } = await supabase
    .from('bot_error_issues')
    .select('id')
    .eq('fingerprint', fingerprint)
    .maybeSingle();

  if (existing) {
    const { error } = await supabase
      .from('bot_error_issues')
      .update({ ...patch, updated_at: new Date().toISOString() })
      .eq('id', existing.id);
    if (error) throw error;
    return existing.id as string;
  }

  const { data: inserted, error } = await supabase
    .from('bot_error_issues')
    .insert({ fingerprint, category, severity, ...patch })
    .select('id')
    .single();
  if (error) throw error;
  return inserted.id as string;
}

interface MutationContext {
  fingerprint: string;
  category: string;
  severity: string;
  adminId: string;
  adminName: string;
}

const invalidateIssues = (queryClient: ReturnType<typeof useQueryClient>) => {
  queryClient.invalidateQueries({ queryKey: ['botErrorIssues'] });
  queryClient.invalidateQueries({ queryKey: ['botErrorIssueNotes'] });
};

export const useUpdateIssueStatus = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (vars: MutationContext & { status: IssueStatus }) => {
      const patch: Record<string, unknown> = { status: vars.status };
      if (vars.status === 'resolved') {
        patch.resolved_at = new Date().toISOString();
        patch.resolved_by = vars.adminId;
      }
      const issueId = await ensureIssueAndPatch(vars.fingerprint, vars.category, vars.severity, patch);
      await supabase.from('bot_error_issue_notes').insert({
        issue_id: issueId,
        admin_id: vars.adminId,
        note: `Status changed to "${vars.status}" by ${vars.adminName}`,
        is_system: true,
      });
      return issueId;
    },
    onSuccess: () => invalidateIssues(queryClient),
  });
};

export const useAssignIssue = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (vars: MutationContext & { assigneeId: string | null; assigneeName: string }) => {
      const issueId = await ensureIssueAndPatch(vars.fingerprint, vars.category, vars.severity, {
        assigned_to: vars.assigneeId,
      });
      await supabase.from('bot_error_issue_notes').insert({
        issue_id: issueId,
        admin_id: vars.adminId,
        note: vars.assigneeId
          ? `Assigned to ${vars.assigneeName} by ${vars.adminName}`
          : `Unassigned by ${vars.adminName}`,
        is_system: true,
      });
      return issueId;
    },
    onSuccess: () => invalidateIssues(queryClient),
  });
};

export const useSetIssueSeverity = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (vars: MutationContext & { newSeverity: IssueSeverity }) => {
      const issueId = await ensureIssueAndPatch(vars.fingerprint, vars.category, vars.severity, {
        severity: vars.newSeverity,
      });
      await supabase.from('bot_error_issue_notes').insert({
        issue_id: issueId,
        admin_id: vars.adminId,
        note: `Severity set to "${vars.newSeverity}" by ${vars.adminName}`,
        is_system: true,
      });
      return issueId;
    },
    onSuccess: () => invalidateIssues(queryClient),
  });
};

export const useAddIssueNote = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (vars: MutationContext & { note: string }) => {
      const issueId = await ensureIssueAndPatch(vars.fingerprint, vars.category, vars.severity, {});
      const { error } = await supabase.from('bot_error_issue_notes').insert({
        issue_id: issueId,
        admin_id: vars.adminId,
        note: vars.note,
        is_system: false,
      });
      if (error) throw error;
      return issueId;
    },
    onSuccess: () => invalidateIssues(queryClient),
  });
};

// Web parity: hooks/admin/useBotIntents.ts
export interface IntentStatsRow {
  detectedIntent: string;
  volume: number;
  successRate: number;
  avgConfidence: number;
  lowConfidenceCount: number;
  fallbackCount: number;
  errorRate: number;
}

export function useBotIntents(range: OverviewRange) {
  const { from, to } = useMemo(() => rangeToDates(range), [range]);

  return useQuery({
    queryKey: ['botIntents', range, from.toISOString(), to.toISOString()],
    queryFn: async (): Promise<IntentStatsRow[]> => {
      const { data, error } = await supabase.rpc('bot_ops_intent_stats', {
        from_ts: from.toISOString(),
        to_ts: to.toISOString(),
      });
      if (error) throw error;
      return (data ?? []).map((r: any) => ({
        detectedIntent: r.detected_intent,
        volume: Number(r.volume ?? 0),
        successRate: Number(r.success_rate ?? 0),
        avgConfidence: Number(r.avg_confidence ?? 0),
        lowConfidenceCount: Number(r.low_confidence_count ?? 0),
        fallbackCount: Number(r.fallback_count ?? 0),
        errorRate: Number(r.error_rate ?? 0),
      }));
    },
    staleTime: 30 * 1000,
  });
}
