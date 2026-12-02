import React, { useMemo, useState } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Stack } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/api/supabase';
import { EmptyState, LoadingState } from '@/components/States';
import { formatNaira } from '@/utils/money';
import { colors, radius, spacing, typography } from '@/theme';

// Web parity: views/admin/smes/PerformanceMonitoringPage.tsx +
// hooks/admin/useSmePerformance — metric formulas copied verbatim (revenue
// growth, customer retention, order increase, financial health, risk, trend).
type Perf = {
  id: string;
  businessName: string;
  industry: string;
  revenueGrowth: number;
  customerRetention: number;
  orderIncrease: number;
  financialHealth: string;
  riskScore: string;
  trending: string;
  totalOrders: number;
  totalRevenue: number;
  avgOrderValue: number;
};

const quarterChoices = () => {
  const now = new Date();
  const choices: string[] = [];
  let y = now.getFullYear();
  let q = Math.floor(now.getMonth() / 3) + 1;
  for (let i = 0; i < 4; i++) {
    choices.push(`${y}-Q${q}`);
    q -= 1;
    if (q === 0) { q = 4; y -= 1; }
  }
  return choices;
};

function useSmePerformance(timeframe: string) {
  return useQuery({
    queryKey: ['sme-performance', timeframe],
    staleTime: 5 * 60 * 1000,
    queryFn: async (): Promise<Perf[]> => {
      const [year, quarter] = timeframe.split('-Q').map(Number);
      const startDate = new Date(year, (quarter - 1) * 3, 1);
      const endDate = new Date(year, (quarter - 1) * 3 + 3, 0);
      const prevStart = new Date(startDate); prevStart.setMonth(prevStart.getMonth() - 3);
      const prevEnd = new Date(endDate); prevEnd.setMonth(prevEnd.getMonth() - 3);

      const { data: smeProfiles, error: smeError } = await supabase
        .from('sme_profiles')
        .select('id, user_id, business_name, industry, created_at');
      if (smeError) throw smeError;
      if (!smeProfiles?.length) return [];

      const [cur, prev, all] = await Promise.all([
        supabase.from('orders').select('sme_id, total_amount, created_at, status')
          .gte('created_at', startDate.toISOString()).lte('created_at', endDate.toISOString()),
        supabase.from('orders').select('sme_id, total_amount, created_at, status')
          .gte('created_at', prevStart.toISOString()).lte('created_at', prevEnd.toISOString()),
        supabase.from('orders').select('sme_id, created_at, status'),
      ]);

      return smeProfiles.map((sme) => {
        const curOrders = (cur.data ?? []).filter((o) => o.sme_id === sme.user_id);
        const prevOrders = (prev.data ?? []).filter((o) => o.sme_id === sme.user_id);
        const allOrders = (all.data ?? []).filter((o) => o.sme_id === sme.user_id);

        const totalOrders = curOrders.length;
        const totalRevenue = curOrders.reduce((s, o) => s + Number(o.total_amount || 0), 0);
        const avgOrderValue = totalOrders > 0 ? totalRevenue / totalOrders : 0;

        const previousRevenue = prevOrders.reduce((s, o) => s + Number(o.total_amount || 0), 0);
        const revenueGrowth = previousRevenue > 0
          ? ((totalRevenue - previousRevenue) / previousRevenue) * 100
          : totalRevenue > 0 ? 100 : 0;

        const previousOrderCount = prevOrders.length;
        const orderIncrease = previousOrderCount > 0
          ? ((totalOrders - previousOrderCount) / previousOrderCount) * 100
          : totalOrders > 0 ? 100 : 0;

        const repeatCustomers = curOrders.filter((order) =>
          allOrders.some((o) => o.sme_id === order.sme_id && new Date(o.created_at) < new Date(order.created_at)),
        ).length;
        const customerRetention = totalOrders > 0 ? (repeatCustomers / totalOrders) * 100 : 0;

        let financialHealth = 'Poor';
        let riskScore = 'High';
        if (revenueGrowth >= 10 && customerRetention >= 80) { financialHealth = 'Excellent'; riskScore = 'Low'; }
        else if (revenueGrowth >= 5 && customerRetention >= 70) { financialHealth = 'Good'; riskScore = 'Low'; }
        else if (revenueGrowth >= 0 && customerRetention >= 60) { financialHealth = 'Fair'; riskScore = 'Medium'; }

        let trending = 'Stable';
        if (revenueGrowth > 5 && orderIncrease > 5) trending = 'Up';
        else if (revenueGrowth < -5 || orderIncrease < -5) trending = 'Down';

        return {
          id: sme.id,
          businessName: sme.business_name,
          industry: sme.industry || 'Unknown',
          revenueGrowth: Number(revenueGrowth.toFixed(1)),
          customerRetention: Number(customerRetention.toFixed(1)),
          orderIncrease: Number(orderIncrease.toFixed(1)),
          financialHealth, riskScore, trending,
          totalOrders, totalRevenue, avgOrderValue,
        };
      }).filter((s) => s.totalOrders > 0 || s.totalRevenue > 0);
    },
  });
}

const pct = (n: number, signed = true) => `${signed && n >= 0 ? '+' : ''}${n.toFixed(1)}%`;
const HEALTH_TINT: Record<string, string> = { Excellent: colors.successSoft, Good: '#DBEAFE', Fair: '#FEF3C7', Poor: '#FEE2E2' };

export default function SmePerformanceScreen() {
  const choices = useMemo(() => quarterChoices(), []);
  const [timeframe, setTimeframe] = useState(choices[0]);
  const [tab, setTab] = useState<'charts' | 'table'>('charts');
  const [search, setSearch] = useState('');
  const [industry, setIndustry] = useState('all');
  const [health, setHealth] = useState('all');
  const [selected, setSelected] = useState<Perf | null>(null);

  const perf = useSmePerformance(timeframe);
  const data = useMemo(() => perf.data ?? [], [perf.data]);

  const industries = useMemo(() => [...new Set(data.map((d) => d.industry))], [data]);
  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return data.filter((d) =>
      (!q || d.businessName.toLowerCase().includes(q)) &&
      (industry === 'all' || d.industry === industry) &&
      (health === 'all' || d.financialHealth === health),
    );
  }, [data, search, industry, health]);

  const avgGrowth = data.length ? data.reduce((s, d) => s + d.revenueGrowth, 0) / data.length : 0;
  const avgRetention = data.length ? data.reduce((s, d) => s + d.customerRetention, 0) / data.length : 0;
  const lowCount = data.filter((d) => d.financialHealth === 'Poor').length;

  const metricRows = (metric: keyof Pick<Perf, 'revenueGrowth' | 'customerRetention' | 'orderIncrease'>, title: string) => {
    const top = [...filtered].sort((a, b) => b[metric] - a[metric]).slice(0, 8);
    const max = Math.max(...top.map((d) => Math.abs(d[metric])), 1);
    return (
      <View style={styles.chartCard}>
        <Text style={styles.chartTitle}>{title}</Text>
        {top.map((d) => (
          <View key={d.id} style={styles.barRow}>
            <Text style={styles.barName} numberOfLines={1}>{d.businessName}</Text>
            <View style={styles.barTrack}>
              <View style={[styles.barFill, { width: `${Math.max(4, (Math.abs(d[metric]) / max) * 100)}%` }]} />
            </View>
            <Text style={styles.barValue}>{pct(d[metric], false)}</Text>
          </View>
        ))}
        {top.length === 0 && <Text style={styles.chartEmpty}>No data for this period.</Text>}
      </View>
    );
  };

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <Stack.Screen options={{ title: 'Performance Monitoring' }} />
      <Text style={styles.title}>Performance Monitoring</Text>
      <Text style={styles.subtitle}>Track SME growth, financial health, and engagement metrics.</Text>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.chips}>
        {choices.map((c) => (
          <Pressable key={c} style={[styles.chip, timeframe === c && styles.chipOn]} onPress={() => setTimeframe(c)}>
            <Text style={[styles.chipText, timeframe === c && styles.chipTextOn]}>{c}</Text>
          </Pressable>
        ))}
      </ScrollView>

      <View style={styles.statsRow}>
        <View style={styles.statCard}>
          <Text style={styles.statLabel}>Avg. Revenue Growth</Text>
          <Text style={[styles.statValue, { color: colors.success }]}>{pct(avgGrowth)}</Text>
          <Text style={styles.statMeta}>{timeframe}</Text>
        </View>
        <View style={styles.statCard}>
          <Text style={styles.statLabel}>Avg. Customer Retention</Text>
          <Text style={styles.statValue}>{avgRetention.toFixed(1)}%</Text>
          <Text style={styles.statMeta}>{timeframe}</Text>
        </View>
        <View style={styles.statCard}>
          <Text style={styles.statLabel}>Low Performers</Text>
          <View style={styles.statRow}>
            <Text style={styles.statValue}>{lowCount}</Text>
            <View style={styles.riskBadge}><Text style={styles.riskText}>At Risk</Text></View>
          </View>
          <Text style={styles.statMeta}>Require Intervention</Text>
        </View>
        <View style={styles.statCard}>
          <Text style={styles.statLabel}>Active SMEs</Text>
          <Text style={styles.statValue}>{data.length}</Text>
          <Text style={styles.statMeta}>Being Tracked</Text>
        </View>
      </View>

      <View style={styles.tabRow}>
        {(['charts', 'table'] as const).map((t) => (
          <Pressable key={t} style={[styles.tabBtn, tab === t && styles.tabBtnOn]} onPress={() => setTab(t)}>
            <Text style={[styles.tabText, tab === t && styles.tabTextOn]}>
              {t === 'charts' ? 'Performance Charts' : 'Detailed Table'}
            </Text>
          </Pressable>
        ))}
      </View>

      {perf.isLoading ? (
        <LoadingState label="Loading performance data…" />
      ) : tab === 'charts' ? (
        <>
          {lowCount > 0 && (
            <View style={styles.alertBox}>
              <Ionicons name="warning-outline" size={20} color="#D97706" />
              <View style={{ flex: 1 }}>
                <Text style={styles.alertTitle}>Attention Required</Text>
                <Text style={styles.alertText}>
                  {lowCount} SME{lowCount > 1 ? 's are' : ' is'} showing poor performance metrics and may require intervention.
                </Text>
              </View>
            </View>
          )}
          {metricRows('revenueGrowth', 'Revenue Growth (%)')}
          {metricRows('customerRetention', 'Customer Retention (%)')}
          {metricRows('orderIncrease', 'Order Volume Change (%)')}
        </>
      ) : (
        <>
          <View style={styles.searchWrap}>
            <Ionicons name="search-outline" size={16} color={colors.textMuted} />
            <TextInput
              style={styles.searchInput}
              placeholder="Search SMEs…"
              placeholderTextColor={colors.textMuted}
              value={search}
              onChangeText={setSearch}
            />
          </View>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.chips}>
            <Pressable style={[styles.chip, industry === 'all' && styles.chipOn]} onPress={() => setIndustry('all')}>
              <Text style={[styles.chipText, industry === 'all' && styles.chipTextOn]}>All industries</Text>
            </Pressable>
            {industries.map((i) => (
              <Pressable key={i} style={[styles.chip, industry === i && styles.chipOn]} onPress={() => setIndustry(i)}>
                <Text style={[styles.chipText, industry === i && styles.chipTextOn]}>{i}</Text>
              </Pressable>
            ))}
          </ScrollView>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.chips}>
            {['all', 'Excellent', 'Good', 'Fair', 'Poor'].map((h) => (
              <Pressable key={h} style={[styles.chip, health === h && styles.chipOn]} onPress={() => setHealth(h)}>
                <Text style={[styles.chipText, health === h && styles.chipTextOn]}>{h === 'all' ? 'All health' : h}</Text>
              </Pressable>
            ))}
          </ScrollView>
          {filtered.length === 0 ? (
            <EmptyState title="No SMEs" hint="No performance records match the filters." />
          ) : (
            filtered.map((d) => (
              <Pressable key={d.id} style={styles.row} onPress={() => setSelected(d)}>
                <View style={{ flex: 1 }}>
                  <View style={styles.rowTop}>
                    <Text style={styles.rowName} numberOfLines={1}>{d.businessName}</Text>
                    <View style={[styles.badge, { backgroundColor: HEALTH_TINT[d.financialHealth] ?? colors.background }]}>
                      <Text style={styles.badgeText}>{d.financialHealth}</Text>
                    </View>
                  </View>
                  <Text style={styles.rowSub}>{d.industry} · trend {d.trending}</Text>
                  <Text style={styles.rowMeta}>
                    Revenue {pct(d.revenueGrowth)} · Retention {d.customerRetention.toFixed(0)}% · Orders {pct(d.orderIncrease)} · Risk {d.riskScore}
                  </Text>
                </View>
                <Ionicons name="chevron-forward" size={16} color={colors.textMuted} />
              </Pressable>
            ))
          )}
        </>
      )}

      {/* Details sheet — web PerformanceDetailsModal */}
      <Modal visible={!!selected} transparent animationType="slide" onRequestClose={() => setSelected(null)}>
        <View style={styles.backdrop}>
          <View style={styles.sheet}>
            <View style={styles.sheetHeader}>
              <Text style={styles.sheetTitle} numberOfLines={1}>{selected?.businessName}</Text>
              <Pressable onPress={() => setSelected(null)} hitSlop={8}>
                <Ionicons name="close" size={22} color={colors.text} />
              </Pressable>
            </View>
            {selected && (
              <>
                {([
                  ['Industry', selected.industry],
                  ['Timeframe', timeframe],
                  ['Revenue Growth', pct(selected.revenueGrowth)],
                  ['Customer Retention', `${selected.customerRetention.toFixed(1)}%`],
                  ['Order Volume Change', pct(selected.orderIncrease)],
                  ['Financial Health', selected.financialHealth],
                  ['Risk Level', selected.riskScore],
                  ['Trending', selected.trending],
                  ['Total Orders', `${selected.totalOrders}`],
                  ['Total Revenue', formatNaira(selected.totalRevenue)],
                  ['Avg Order Value', formatNaira(selected.avgOrderValue)],
                ] as [string, string][]).map(([k, v]) => (
                  <View key={k} style={styles.sheetRow}>
                    <Text style={styles.sheetLabel}>{k}</Text>
                    <Text style={styles.sheetValue}>{v}</Text>
                  </View>
                ))}
              </>
            )}
          </View>
        </View>
      </Modal>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { padding: spacing.md, paddingBottom: spacing.xl },
  title: { ...typography.h2, color: colors.text },
  subtitle: { ...typography.body, color: colors.textMuted, marginTop: 2 },
  chips: { flexGrow: 0, marginTop: spacing.sm },
  chip: {
    borderWidth: 1, borderColor: colors.border, borderRadius: radius.pill,
    paddingHorizontal: spacing.sm, paddingVertical: 6, marginRight: 6, backgroundColor: colors.surface,
  },
  chipOn: { backgroundColor: colors.primary, borderColor: colors.primary },
  chipText: { ...typography.caption, color: colors.textMuted },
  chipTextOn: { color: colors.textOnPrimary, fontWeight: '600' },
  statsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginTop: spacing.md },
  statCard: {
    flexGrow: 1, minWidth: '45%', backgroundColor: colors.surface,
    borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, padding: spacing.sm,
  },
  statLabel: { ...typography.caption, color: colors.textMuted },
  statValue: { ...typography.h3, color: colors.text, marginTop: 2 },
  statMeta: { ...typography.caption, fontSize: 11, color: colors.textMuted },
  statRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  riskBadge: { backgroundColor: '#FEE2E2', borderRadius: radius.sm, paddingHorizontal: 6, paddingVertical: 2 },
  riskText: { ...typography.caption, fontSize: 11, color: '#B91C1C', fontWeight: '600' },
  tabRow: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.md, marginBottom: spacing.sm },
  tabBtn: {
    flex: 1, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border,
    paddingVertical: 8, alignItems: 'center', backgroundColor: colors.surface,
  },
  tabBtnOn: { backgroundColor: colors.primary, borderColor: colors.primary },
  tabText: { ...typography.caption, color: colors.textMuted, fontWeight: '600' },
  tabTextOn: { color: colors.textOnPrimary },
  alertBox: {
    flexDirection: 'row', gap: spacing.sm, alignItems: 'center',
    borderWidth: 1, borderColor: '#FCD34D', backgroundColor: '#FFFBEB',
    borderRadius: radius.md, padding: spacing.sm, marginBottom: spacing.sm,
  },
  alertTitle: { ...typography.bodyStrong, color: colors.text, fontSize: 13 },
  alertText: { ...typography.caption, color: colors.text },
  chartCard: {
    backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border,
    borderRadius: radius.md, padding: spacing.sm, marginBottom: spacing.sm,
  },
  chartTitle: { ...typography.bodyStrong, color: colors.text, marginBottom: spacing.sm },
  barRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginBottom: 6 },
  barName: { ...typography.caption, color: colors.text, width: 90 },
  barTrack: { flex: 1, height: 8, borderRadius: 4, backgroundColor: colors.background, overflow: 'hidden' },
  barFill: { height: '100%', backgroundColor: colors.primary, borderRadius: 4 },
  barValue: { ...typography.caption, color: colors.textMuted, width: 52, textAlign: 'right' },
  chartEmpty: { ...typography.caption, color: colors.textMuted },
  searchWrap: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.sm,
    backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border,
    borderRadius: radius.md, paddingHorizontal: spacing.sm,
  },
  searchInput: { flex: 1, paddingVertical: 10, color: colors.text },
  row: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.sm,
    backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border,
    borderRadius: radius.md, padding: spacing.sm, marginTop: spacing.sm,
  },
  rowTop: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  rowName: { ...typography.bodyStrong, color: colors.text, flex: 1 },
  rowSub: { ...typography.caption, color: colors.textMuted },
  rowMeta: { ...typography.caption, fontSize: 11, color: colors.textMuted, marginTop: 3 },
  badge: { borderRadius: radius.sm, paddingHorizontal: 6, paddingVertical: 2 },
  badgeText: { ...typography.caption, fontSize: 11, fontWeight: '600', color: colors.text },
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' },
  sheet: {
    backgroundColor: colors.surface, borderTopLeftRadius: radius.lg, borderTopRightRadius: radius.lg,
    padding: spacing.md, maxHeight: '80%',
  },
  sheetHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: spacing.sm },
  sheetTitle: { ...typography.h3, color: colors.text, flex: 1 },
  sheetRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 7, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
  sheetLabel: { ...typography.caption, color: colors.textMuted },
  sheetValue: { ...typography.bodyStrong, color: colors.text, fontSize: 13 },
});
