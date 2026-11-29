import React, { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Stack, router } from 'expo-router';
import {
  AdminErrorBox, ChipRow, PaymentStatCard, formatDateTime,
} from '@/features/admin/payments';
import { PaginationFooter } from '@/features/admin/Pagination';
import { MiniBars } from '@/features/admin/charts';
import { useBotOpsOverview, useBotOpsUsers, type OverviewRange } from '@/features/admin/botops';
import { LoadingState } from '@/components/States';
import { colors, spacing, typography } from '@/theme';

// Web parity: views/admin/botOps/Overview.tsx — KPI cards, daily event chart,
// error category share, conversation KPIs, and the paginated bot-users table.

const RANGE_OPTIONS = [
  { value: '24h', label: '24h' },
  { value: '7days', label: '7 days' },
  { value: '30days', label: '30 days' },
] as const;

const PAGE_SIZE = 20;

export default function BotOpsOverviewScreen() {
  const [range, setRange] = useState<OverviewRange>('7days');
  const [page, setPage] = useState(0);

  const { kpis, dailyCounts, categoryCounts, conversationKpis, from, to } = useBotOpsOverview(range);
  const users = useBotOpsUsers(from, to, page, PAGE_SIZE);

  if (kpis.isLoading) return <LoadingState label="Loading bot operations…" />;

  const k = kpis.data;
  const ck = conversationKpis.data;
  const totalErrors = (categoryCounts.data ?? []).reduce((s, c) => s + c.count, 0);

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <Stack.Screen options={{ title: 'Bot Operations' }} />
      <Text style={styles.title}>Bot Operations</Text>
      <Text style={styles.subtitle}>WhatsApp bot health, users, and conversations</Text>

      <ChipRow
        options={RANGE_OPTIONS as any}
        value={range}
        onChange={(v) => { setRange(v); setPage(0); }}
      />

      <AdminErrorBox error={kpis.error ?? dailyCounts.error} onRetry={() => { kpis.refetch(); dailyCounts.refetch(); }} />

      <View style={styles.statsRow}>
        <PaymentStatCard label="Total events" value={k?.totalEvents ?? '…'} />
        <PaymentStatCard label="Logins" value={k?.logins ?? '…'} />
      </View>
      <View style={styles.statsRow}>
        <PaymentStatCard label="Identity conflicts" value={k?.identityConflicts ?? '…'} tone="#B45309" />
        <PaymentStatCard label="Platform faults" value={k?.platformFaults ?? '…'} tone="#DC2626" />
      </View>
      <View style={styles.statsRow}>
        <PaymentStatCard label="OTP failures" value={k?.otpFailed ?? '…'} tone="#B45309" />
        <PaymentStatCard label="Conversations" value={ck?.conversationVolume ?? '…'} />
      </View>

      <Text style={styles.sectionTitle}>Conversation KPIs</Text>
      <View style={styles.statsRow}>
        <PaymentStatCard label="Intent success" value={ck ? `${ck.intentSuccessRate.toFixed(0)}%` : '…'} />
        <PaymentStatCard label="Avg confidence" value={ck ? `${ck.avgConfidence.toFixed(0)}%` : '…'} />
      </View>
      <View style={styles.statsRow}>
        <PaymentStatCard label="Escalation rate" value={ck ? `${ck.escalationRate.toFixed(0)}%` : '…'} tone="#B45309" />
        <View style={{ flex: 1 }} />
      </View>

      <Text style={styles.sectionTitle}>Events per day</Text>
      <View style={styles.card}>
        {(dailyCounts.data ?? []).length === 0 ? (
          <Text style={styles.empty}>No events in this window.</Text>
        ) : (
          <MiniBars
            data={(dailyCounts.data ?? []).map((d) => ({ label: d.day.slice(5), value: d.eventCount }))}
          />
        )}
      </View>

      <Text style={styles.sectionTitle}>Errors by category</Text>
      <View style={styles.card}>
        {(categoryCounts.data ?? []).length === 0 ? (
          <Text style={styles.empty}>No error fingerprints recorded.</Text>
        ) : (
          (categoryCounts.data ?? []).map((c) => (
            <View key={c.category} style={styles.catRow}>
              <Text style={styles.catName}>{c.category}</Text>
              <Text style={styles.catCount}>
                {c.count} ({totalErrors > 0 ? ((c.count / totalErrors) * 100).toFixed(0) : 0}%)
              </Text>
            </View>
          ))
        )}
      </View>

      <View style={styles.navRow}>
        <Pressable style={styles.navBtn} onPress={() => router.push('/admin/bot-ops/conversations' as never)}>
          <Text style={styles.navBtnText}>Conversations →</Text>
        </Pressable>
        <Pressable style={styles.navBtn} onPress={() => router.push('/admin/bot-ops/errors' as never)}>
          <Text style={styles.navBtnText}>Errors & issues →</Text>
        </Pressable>
        <Pressable style={styles.navBtn} onPress={() => router.push('/admin/bot-ops/intents' as never)}>
          <Text style={styles.navBtnText}>Intents →</Text>
        </Pressable>
      </View>

      <Text style={styles.sectionTitle}>Bot users</Text>
      {users.isLoading ? (
        <Text style={styles.empty}>Loading users…</Text>
      ) : (users.data?.rows ?? []).length === 0 ? (
        <Text style={styles.empty}>No bot users in this window.</Text>
      ) : (
        (users.data?.rows ?? []).map((u) => (
          <View key={u.phoneNumber} style={styles.userRow}>
            <View style={{ flex: 1 }}>
              <Text style={styles.userPhone}>{u.phoneNumber}</Text>
              <Text style={styles.meta}>
                {u.totalEvents} events · {u.loginCount} logins
                {u.linkedUserId ? ' · linked' : ' · unlinked'}
              </Text>
            </View>
            <Text style={styles.meta}>Last seen {formatDateTime(u.lastSeen)}</Text>
          </View>
        ))
      )}
      {users.data ? (
        <PaginationFooter
          page={page}
          pageCount={users.data.pageCount}
          totalCount={users.data.totalCount}
          onPage={setPage}
        />
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { padding: spacing.md, paddingBottom: spacing.xl },
  title: { ...typography.h2, fontWeight: '700', color: colors.text },
  subtitle: { ...typography.caption, color: colors.textMuted, marginBottom: spacing.md },
  statsRow: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.sm },
  sectionTitle: { ...typography.body, fontWeight: '700', color: colors.text, marginTop: spacing.lg, marginBottom: spacing.sm },
  card: {
    backgroundColor: colors.surface, borderRadius: 10, borderWidth: 1,
    borderColor: colors.border, padding: spacing.md,
  },
  empty: { color: colors.textMuted, ...typography.caption },
  catRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: spacing.xs },
  catName: { ...typography.caption, color: colors.text },
  catCount: { ...typography.caption, color: colors.textMuted },
  navRow: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.lg, flexWrap: 'wrap' },
  navBtn: {
    borderWidth: 1, borderColor: colors.primary, borderRadius: 8,
    paddingHorizontal: spacing.md, paddingVertical: spacing.sm,
  },
  navBtnText: { color: colors.primary, fontWeight: '600', ...typography.caption },
  userRow: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.sm,
    paddingVertical: spacing.sm, borderBottomWidth: 1, borderBottomColor: colors.border,
  },
  userPhone: { ...typography.caption, fontWeight: '600', color: colors.text },
  meta: { ...typography.micro, color: colors.textMuted },
});
