import React, { useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Stack } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/api/supabase';
import { EmptyState, LoadingState } from '@/components/States';
import { useToast } from '@/components/Toast';
import { colors, radius, spacing, typography } from '@/theme';

// Web parity: views/admin/settings/SecurityPage.tsx — 4 metric cards
// (useSecurityMetrics formulas verbatim) + 5 tabs: Live Logs / Blocked IPs /
// Alerts / Flagged / Archived, with the same unblock & resolve mutations.

type SecLog = {
  id: string;
  created_at: string;
  user: string;
  event: string;
  ip: string;
  location: string;
  details: string;
  severity: string;
  category: string | null;
  flagged: boolean;
};

const DATE_RANGES = ['24h', '7days', '30days', '90days'] as const;
const SEVERITIES = ['all', 'low', 'medium', 'high', 'critical'] as const;
const TABS = ['logs', 'blocked', 'alerts', 'flagged', 'archived'] as const;

const rangeFrom = (dr: string) => {
  const now = Date.now();
  if (dr === '24h') return new Date(now - 24 * 3600e3);
  if (dr === '30days') return new Date(now - 30 * 24 * 3600e3);
  if (dr === '90days') return new Date(now - 90 * 24 * 3600e3);
  return new Date(now - 7 * 24 * 3600e3);
};

const formatLoc = (loc: any) => {
  if (!loc || typeof loc !== 'object') return 'Unknown';
  const parts = [loc.city, loc.region, loc.country].filter(Boolean);
  return parts.length ? parts.join(', ') : 'Unknown';
};

function useSecurityMetrics() {
  return useQuery({
    queryKey: ['security-metrics'],
    staleTime: 60 * 1000,
    queryFn: async () => {
      const now = new Date();
      const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
      const yesterday = new Date(today); yesterday.setDate(yesterday.getDate() - 1);
      const last7 = new Date(today); last7.setDate(last7.getDate() - 7);
      const prev7 = new Date(today); prev7.setDate(prev7.getDate() - 14);

      const { data: failedLogins } = await supabase
        .from('activity_logs').select('created_at')
        .ilike('action', '%login%').eq('activity_type', 'error')
        .gte('created_at', last7.toISOString());
      const todayFailed = failedLogins?.filter((l) => new Date(l.created_at) >= today).length ?? 0;
      const yesterdayFailed = failedLogins?.filter((l) => {
        const d = new Date(l.created_at);
        return d >= yesterday && d < today;
      }).length ?? 0;
      const failedTrend = yesterdayFailed > 0 ? Math.round(((todayFailed - yesterdayFailed) / yesterdayFailed) * 100) : 0;

      const { count: blockedIPs } = await supabase.from('blocked_ips').select('*', { count: 'exact', head: true }).eq('is_active', true);
      const { count: blockedRecent } = await supabase.from('blocked_ips').select('*', { count: 'exact', head: true }).gte('blocked_at', last7.toISOString());
      const { count: blockedPrev } = await supabase.from('blocked_ips').select('*', { count: 'exact', head: true }).gte('blocked_at', prev7.toISOString()).lt('blocked_at', last7.toISOString());
      const blockedTrend = (blockedPrev ?? 0) > 0 ? Math.round((((blockedRecent ?? 0) - (blockedPrev ?? 0)) / (blockedPrev ?? 1)) * 100) : 0;

      const { count: criticalAlerts } = await supabase.from('security_alerts').select('*', { count: 'exact', head: true }).eq('status', 'open').in('severity', ['high', 'critical']);

      const { data: todayLogs } = await supabase.from('activity_logs').select('activity_type').gte('created_at', today.toISOString()).limit(1000);
      const total = todayLogs?.length ?? 0;
      const errors = todayLogs?.filter((l) => l.activity_type === 'error').length ?? 0;
      const systemHealth = total === 0 ? 100 : Math.round(((total - errors) / total) * 1000) / 10;

      return {
        failedLoginAttempts: failedLogins?.length ?? 0,
        failedLoginTrend: failedTrend,
        todayFailedAttempts: todayFailed,
        blockedIPs: blockedIPs ?? 0,
        blockedIPsTrend: blockedTrend,
        criticalAlerts: criticalAlerts ?? 0,
        systemHealth,
      };
    },
  });
}

function useSecurityLogs(search: string, dateRange: string, severity: string) {
  return useQuery({
    queryKey: ['security-logs', { search, dateRange, severity }],
    staleTime: 30 * 1000,
    queryFn: async (): Promise<SecLog[]> => {
      const from = rangeFrom(dateRange);
      let q = supabase.from('activity_logs').select('*').order('created_at', { ascending: false }).gte('created_at', from.toISOString()).limit(300);
      if (severity !== 'all') q = q.eq('severity_level', severity);
      const { data: logs, error } = await q;
      if (error) throw error;

      const userIds = [...new Set((logs ?? []).map((l) => l.user_id).filter(Boolean))] as string[];
      const { data: profiles } = userIds.length
        ? await supabase.from('profiles').select('user_id, email').in('user_id', userIds)
        : { data: [] as any[] };
      const emailOf = new Map((profiles ?? []).map((p) => [p.user_id, p.email]));

      const { data: flaggedRows } = await supabase.from('flagged_activity_logs').select('log_id');
      const flaggedSet = new Set((flaggedRows ?? []).map((f) => f.log_id));

      const needle = search.toLowerCase();
      return (logs ?? [])
        .map((log) => {
          const ip = (log.metadata && typeof log.metadata === 'object' ? log.metadata.ip_address || log.metadata.ip : null) || log.ip_address || '';
          return {
            id: log.id,
            created_at: log.created_at,
            user: (log.user_id && emailOf.get(log.user_id)) || 'System',
            event: log.action,
            ip: typeof ip === 'string' ? ip : String(ip),
            location: formatLoc(log.location),
            details: typeof log.details === 'string' ? log.details : JSON.stringify(log.details ?? ''),
            severity: log.severity_level || 'low',
            category: log.category,
            flagged: flaggedSet.has(log.id),
          } as SecLog;
        })
        .filter((row) => {
          if (!needle) return true;
          return `${row.user} ${row.ip} ${row.event} ${row.details} ${row.location}`.toLowerCase().includes(needle);
        });
    },
  });
}

const SEV_TINT: Record<string, string> = { low: colors.successSoft, medium: '#FEF3C7', high: '#FEE2E2', critical: '#7F1D1D' };
const SEV_TEXT: Record<string, string> = { low: colors.success, medium: '#B45309', high: '#B91C1C', critical: '#FFFFFF' };

export default function SecurityScreen() {
  const queryClient = useQueryClient();
  const { show } = useToast();
  const [tab, setTab] = useState<(typeof TABS)[number]>('logs');
  const [search, setSearch] = useState('');
  const [dateRange, setDateRange] = useState<(typeof DATE_RANGES)[number]>('7days');
  const [severity, setSeverity] = useState<(typeof SEVERITIES)[number]>('all');

  const metrics = useSecurityMetrics();
  const logs = useSecurityLogs(search, dateRange, severity);
  const blocked = useQuery({
    queryKey: ['blocked-ips'],
    queryFn: async () => {
      const { data, error } = await supabase.from('blocked_ips').select('*').order('blocked_at', { ascending: false });
      if (error) throw error;
      return data ?? [];
    },
  });
  const alerts = useQuery({
    queryKey: ['security-alerts'],
    queryFn: async () => {
      const { data, error } = await supabase.from('security_alerts').select('*').order('created_at', { ascending: false });
      if (error) throw error;
      return data ?? [];
    },
  });
  const flagged = useQuery({
    queryKey: ['flagged-logs'],
    queryFn: async () => {
      const { data, error } = await supabase.from('flagged_activity_logs').select('*').is('cleared_at', null).order('flagged_at', { ascending: false });
      if (error) throw error;
      return data ?? [];
    },
  });
  const archived = useQuery({
    queryKey: ['archived-logs'],
    queryFn: async () => {
      const { data, error } = await supabase.from('archived_activity_logs').select('*').order('archived_at', { ascending: false }).limit(200);
      if (error) throw error;
      return data ?? [];
    },
  });

  const unblock = useMutation({
    mutationFn: async (ip: string) => {
      const { error } = await supabase.from('blocked_ips').update({ is_active: false }).eq('ip_address', ip);
      if (error) throw error;
    },
    onSuccess: (_, ip) => {
      queryClient.invalidateQueries({ queryKey: ['blocked-ips'] });
      queryClient.invalidateQueries({ queryKey: ['security-metrics'] });
      show('success', `Unblocked ${ip}`);
    },
    onError: (e: Error) => show('error', e.message),
  });

  const resolve = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('security_alerts').update({ status: 'resolved', resolved_at: new Date().toISOString() }).eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['security-alerts'] });
      queryClient.invalidateQueries({ queryKey: ['security-metrics'] });
      show('success', 'Alert resolved');
    },
    onError: (e: Error) => show('error', e.message),
  });

  const m = metrics.data;

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <Stack.Screen options={{ title: 'Security Logs' }} />
      <Text style={styles.title}>Security Logs & Monitoring</Text>

      {metrics.isLoading ? (
        <LoadingState label="Loading metrics…" />
      ) : (
        <View style={styles.statsRow}>
          <View style={styles.statCard}>
            <Ionicons name="warning-outline" size={18} color="#F97316" />
            <Text style={styles.statLabel}>Failed Login Attempts</Text>
            <Text style={styles.statValue}>{m?.failedLoginAttempts ?? 0}</Text>
            <Text style={styles.statMeta}>Today: {m?.todayFailedAttempts ?? 0} attempts · {m?.failedLoginTrend ?? 0}%</Text>
          </View>
          <View style={styles.statCard}>
            <Ionicons name="ban-outline" size={18} color={colors.destructive} />
            <Text style={styles.statLabel}>Blocked IPs</Text>
            <Text style={styles.statValue}>{m?.blockedIPs ?? 0}</Text>
            <Text style={styles.statMeta}>Currently active · {m?.blockedIPsTrend ?? 0}%</Text>
          </View>
          <View style={styles.statCard}>
            <Ionicons name="alert-circle-outline" size={18} color={colors.destructive} />
            <Text style={styles.statLabel}>Critical Alerts</Text>
            <Text style={styles.statValue}>{m?.criticalAlerts ?? 0}</Text>
            <Text style={styles.statMeta}>Open & high+</Text>
          </View>
          <View style={styles.statCard}>
            <Ionicons name="pulse-outline" size={18} color={colors.success} />
            <Text style={styles.statLabel}>System Health</Text>
            <Text style={styles.statValue}>{m?.systemHealth ?? 100}%</Text>
            <Text style={styles.statMeta}>Today&apos;s success rate</Text>
          </View>
        </View>
      )}

      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.tabBar}>
        {TABS.map((t) => (
          <Pressable key={t} style={[styles.tabBtn, tab === t && styles.tabBtnOn]} onPress={() => setTab(t)}>
            <Text style={[styles.tabText, tab === t && styles.tabTextOn]}>
              {t === 'logs' ? 'Live Logs' : t === 'blocked' ? 'Blocked IPs' : t === 'alerts' ? 'Alerts' : t === 'flagged' ? 'Flagged' : 'Archived'}
            </Text>
          </Pressable>
        ))}
      </ScrollView>

      {tab === 'logs' && (
        <>
          <View style={styles.searchWrap}>
            <Ionicons name="search-outline" size={16} color={colors.textMuted} />
            <TextInput
              style={styles.searchInput}
              placeholder="Search user, IP, event, location…"
              placeholderTextColor={colors.textMuted}
              value={search}
              onChangeText={setSearch}
            />
          </View>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.chips}>
            {DATE_RANGES.map((r) => (
              <Pressable key={r} style={[styles.chip, dateRange === r && styles.chipOn]} onPress={() => setDateRange(r)}>
                <Text style={[styles.chipText, dateRange === r && styles.chipTextOn]}>{r === '24h' ? '24h' : r.replace('days', 'd')}</Text>
              </Pressable>
            ))}
          </ScrollView>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.chips}>
            {SEVERITIES.map((s) => (
              <Pressable key={s} style={[styles.chip, severity === s && styles.chipOn]} onPress={() => setSeverity(s)}>
                <Text style={[styles.chipText, severity === s && styles.chipTextOn]}>{s === 'all' ? 'All severities' : s}</Text>
              </Pressable>
            ))}
          </ScrollView>
          {logs.isLoading ? (
            <LoadingState label="Loading logs…" />
          ) : (logs.data ?? []).length === 0 ? (
            <EmptyState title="No logs" hint="No security events match the filters." />
          ) : (
            (logs.data ?? []).map((l) => (
              <View key={l.id} style={styles.row}>
                <View style={styles.rowTop}>
                  <Ionicons name={l.flagged ? 'flag' : 'pulse-outline'} size={14} color={l.flagged ? '#D97706' : colors.textMuted} />
                  <Text style={styles.rowEvent} numberOfLines={1}>{l.event}</Text>
                  <View style={[styles.sevBadge, { backgroundColor: SEV_TINT[l.severity] ?? colors.background }]}>
                    <Text style={[styles.sevText, { color: SEV_TEXT[l.severity] ?? colors.text }]}>{l.severity}</Text>
                  </View>
                </View>
                <Text style={styles.rowSub} numberOfLines={1}>{l.user}{l.ip ? ` · ${l.ip}` : ''} · {l.location}</Text>
                {!!l.details && l.details !== '{}' && <Text style={styles.rowDetails} numberOfLines={2}>{l.details}</Text>}
                <Text style={styles.rowMeta}>{new Date(l.created_at).toLocaleString()}{l.category ? ` · ${l.category}` : ''}</Text>
              </View>
            ))
          )}
        </>
      )}

      {tab === 'blocked' && (
        blocked.isLoading ? <LoadingState label="Loading blocked IPs…" /> :
        (blocked.data ?? []).length === 0 ? <EmptyState title="No blocked IPs" /> :
        (blocked.data ?? []).map((b) => (
          <View key={b.ip_address} style={styles.row}>
            <View style={{ flex: 1 }}>
              <Text style={styles.rowEvent}>{b.ip_address}</Text>
              <Text style={styles.rowSub}>{b.reason || 'No reason recorded'}</Text>
              <Text style={styles.rowMeta}>{new Date(b.blocked_at).toLocaleString()} · {b.is_active ? 'Active' : 'Inactive'}</Text>
            </View>
            {b.is_active && (
              <Pressable style={styles.actionBtn} onPress={() => unblock.mutate(b.ip_address)}>
                <Text style={styles.actionBtnText}>Unblock</Text>
              </Pressable>
            )}
          </View>
        ))
      )}

      {tab === 'alerts' && (
        alerts.isLoading ? <LoadingState label="Loading alerts…" /> :
        (alerts.data ?? []).length === 0 ? <EmptyState title="No alerts" /> :
        (alerts.data ?? []).map((a) => (
          <View key={a.id} style={styles.row}>
            <View style={{ flex: 1 }}>
              <View style={styles.rowTop}>
                <Text style={styles.rowEvent} numberOfLines={1}>{a.title}</Text>
                <View style={[styles.sevBadge, { backgroundColor: SEV_TINT[a.severity] ?? colors.background }]}>
                  <Text style={[styles.sevText, { color: SEV_TEXT[a.severity] ?? colors.text }]}>{a.severity}</Text>
                </View>
              </View>
              <Text style={styles.rowMeta}>{new Date(a.created_at).toLocaleString()} · {a.status}</Text>
            </View>
            {a.status === 'open' && (
              <Pressable style={styles.actionBtn} onPress={() => resolve.mutate(a.id)}>
                <Text style={styles.actionBtnText}>Resolve</Text>
              </Pressable>
            )}
          </View>
        ))
      )}

      {tab === 'flagged' && (
        flagged.isLoading ? <LoadingState label="Loading flagged logs…" /> :
        (flagged.data ?? []).length === 0 ? <EmptyState title="No flagged logs" /> :
        (flagged.data ?? []).map((f) => (
          <View key={f.id} style={styles.row}>
            <Ionicons name="flag" size={14} color="#D97706" />
            <View style={{ flex: 1 }}>
              <Text style={styles.rowSub}>{f.reason || 'Flagged for review'}</Text>
              <Text style={styles.rowMeta}>{new Date(f.flagged_at).toLocaleString()}{f.flagged_by ? ` · by ${f.flagged_by}` : ''}</Text>
            </View>
          </View>
        ))
      )}

      {tab === 'archived' && (
        archived.isLoading ? <LoadingState label="Loading archived logs…" /> :
        (archived.data ?? []).length === 0 ? <EmptyState title="No archived logs" /> :
        (archived.data ?? []).map((a) => (
          <View key={a.id} style={styles.row}>
            <View style={{ flex: 1 }}>
              <Text style={styles.rowSub} numberOfLines={2}>{a.action || a.event || 'Archived event'}</Text>
              <Text style={styles.rowMeta}>{new Date(a.archived_at).toLocaleString()}{a.reason ? ` · ${a.reason}` : ''}</Text>
            </View>
          </View>
        ))
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { padding: spacing.md, paddingBottom: spacing.xl },
  title: { ...typography.h2, fontSize: 20, color: colors.text, marginBottom: spacing.sm },
  statsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  statCard: {
    flexGrow: 1, minWidth: '45%', backgroundColor: colors.surface,
    borderWidth: 1, borderColor: colors.border, borderRadius: radius.md,
    padding: spacing.sm, gap: 2,
  },
  statLabel: { ...typography.caption, color: colors.textMuted },
  statValue: { ...typography.h3, color: colors.text },
  statMeta: { ...typography.caption, fontSize: 11, color: colors.textMuted },
  tabBar: { flexGrow: 0, marginTop: spacing.md, marginBottom: spacing.sm },
  tabBtn: {
    borderWidth: 1, borderColor: colors.border, borderRadius: radius.md,
    paddingHorizontal: spacing.md, paddingVertical: 8, marginRight: 6, backgroundColor: colors.surface,
  },
  tabBtnOn: { backgroundColor: colors.primary, borderColor: colors.primary },
  tabText: { ...typography.caption, color: colors.textMuted, fontWeight: '600' },
  tabTextOn: { color: colors.textOnPrimary },
  searchWrap: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.sm,
    backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border,
    borderRadius: radius.md, paddingHorizontal: spacing.sm,
  },
  searchInput: { flex: 1, paddingVertical: 10, color: colors.text },
  chips: { flexGrow: 0, marginTop: spacing.sm },
  chip: {
    borderWidth: 1, borderColor: colors.border, borderRadius: radius.pill,
    paddingHorizontal: spacing.sm, paddingVertical: 6, marginRight: 6, backgroundColor: colors.surface,
  },
  chipOn: { backgroundColor: colors.primary, borderColor: colors.primary },
  chipText: { ...typography.caption, color: colors.textMuted, textTransform: 'capitalize' },
  chipTextOn: { color: colors.textOnPrimary, fontWeight: '600' },
  row: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.sm,
    backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border,
    borderRadius: radius.md, padding: spacing.sm, marginTop: spacing.sm,
  },
  rowTop: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  rowEvent: { ...typography.bodyStrong, fontSize: 13, color: colors.text, flex: 1 },
  rowSub: { ...typography.caption, color: colors.textMuted, marginTop: 2 },
  rowDetails: { ...typography.caption, color: colors.text, marginTop: 2 },
  rowMeta: { ...typography.caption, fontSize: 11, color: colors.textMuted, marginTop: 3 },
  sevBadge: { borderRadius: radius.sm, paddingHorizontal: 6, paddingVertical: 2 },
  sevText: { ...typography.caption, fontSize: 10, fontWeight: '700', textTransform: 'capitalize' },
  actionBtn: {
    borderWidth: 1, borderColor: colors.primary, borderRadius: radius.md,
    paddingHorizontal: spacing.sm, paddingVertical: 6,
  },
  actionBtnText: { ...typography.caption, color: colors.primary, fontWeight: '700' },
});
