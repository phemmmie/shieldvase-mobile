import React, { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { Stack } from 'expo-router';
import { AdminErrorBox, ChipRow, PaymentStatCard } from '@/features/admin/payments';
import { useBotIntents, type OverviewRange } from '@/features/admin/botops';
import { LoadingState } from '@/components/States';
import { colors, spacing, typography } from '@/theme';

// Web parity: views/admin/botOps/Intents.tsx — per-intent volume, success,
// confidence, low-confidence / fallback / error-rate stats.

const RANGE_OPTIONS = [
  { value: '24h', label: '24h' },
  { value: '7days', label: '7 days' },
  { value: '30days', label: '30 days' },
] as const;

export default function BotIntentsScreen() {
  const [range, setRange] = useState<OverviewRange>('7days');
  const intents = useBotIntents(range);

  if (intents.isLoading) return <LoadingState label="Loading intent stats…" />;

  const rows = intents.data ?? [];
  const totalVolume = rows.reduce((s, r) => s + r.volume, 0);
  const avgSuccess = rows.length ? rows.reduce((s, r) => s + r.successRate, 0) / rows.length : 0;

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <Stack.Screen options={{ title: 'Bot Intents' }} />
      <Text style={styles.title}>Intent Performance</Text>
      <Text style={styles.subtitle}>Detection volume, success, and confidence per intent</Text>

      <ChipRow options={RANGE_OPTIONS as any} value={range} onChange={setRange} />

      <AdminErrorBox error={intents.error} onRetry={() => intents.refetch()} />

      <View style={styles.statsRow}>
        <PaymentStatCard label="Intents" value={rows.length} />
        <PaymentStatCard label="Total detections" value={totalVolume} />
      </View>
      <View style={styles.statsRow}>
        <PaymentStatCard label="Avg success" value={`${avgSuccess.toFixed(0)}%`} />
        <View style={{ flex: 1 }} />
      </View>

      {rows.length === 0 ? (
        <Text style={styles.empty}>No intent activity in this window.</Text>
      ) : (
        rows.map((r) => (
          <View key={r.detectedIntent} style={styles.card}>
            <View style={styles.cardHeader}>
              <Text style={styles.intentName}>{r.detectedIntent}</Text>
              <Text style={styles.volume}>{r.volume}</Text>
            </View>
            <View style={styles.grid}>
              <Text style={styles.metric}>Success: {r.successRate.toFixed(0)}%</Text>
              <Text style={styles.metric}>Confidence: {r.avgConfidence.toFixed(0)}%</Text>
              <Text style={styles.metric}>Low-conf: {r.lowConfidenceCount}</Text>
              <Text style={styles.metric}>Fallbacks: {r.fallbackCount}</Text>
              <Text style={[styles.metric, r.errorRate > 0 && { color: '#DC2626' }]}>
                Error rate: {r.errorRate.toFixed(0)}%
              </Text>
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
  title: { ...typography.h2, fontWeight: '700', color: colors.text },
  subtitle: { ...typography.caption, color: colors.textMuted, marginBottom: spacing.md },
  statsRow: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.sm },
  empty: { color: colors.textMuted, ...typography.caption, marginTop: spacing.md },
  card: {
    backgroundColor: colors.surface, borderRadius: 10, borderWidth: 1,
    borderColor: colors.border, padding: spacing.md, marginTop: spacing.sm,
  },
  cardHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  intentName: { ...typography.caption, fontWeight: '700', color: colors.text, flex: 1 },
  volume: { ...typography.body, fontWeight: '700', color: colors.primary },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginTop: spacing.sm },
  metric: { ...typography.micro, color: colors.textMuted, minWidth: '30%' },
});
