import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Stack } from 'expo-router';
import {
  AdminErrorBox, ChipRow, Detail, SearchInput, SheetModal, StatusPill, formatDateTime,
} from '@/features/admin/payments';
import { PaginationFooter } from '@/features/admin/Pagination';
import {
  OUTCOME_OPTIONS, useBotConversationIntentOptions, useBotConversations,
  useBotConversationTranscript, type BotConversationSummaryRow,
} from '@/features/admin/botops';
import { LoadingState } from '@/components/States';
import { colors, spacing, typography } from '@/theme';

// Web parity: views/admin/botOps/Conversations.tsx — conversation summary
// table (phone, volume, last intent/outcome) with a transcript sheet.

const PAGE_SIZE = 20;

const RANGE_OPTIONS = [
  { value: 'all', label: 'All time' },
  { value: '24h', label: '24h' },
  { value: '7days', label: '7 days' },
  { value: '30days', label: '30 days' },
] as const;

const OUTCOME_COLORS: Record<string, string> = {
  SUCCESS: '#16A34A',
  ESCALATED: '#B45309',
  CANCELLED: colors.textMuted,
};

function rangeFrom(range: string): string | undefined {
  const now = Date.now();
  if (range === '24h') return new Date(now - 24 * 3600 * 1000).toISOString();
  if (range === '7days') return new Date(now - 7 * 24 * 3600 * 1000).toISOString();
  if (range === '30days') return new Date(now - 30 * 24 * 3600 * 1000).toISOString();
  return undefined;
}

const outcomeColor = (o: string | null) => OUTCOME_COLORS[o ?? ''] ?? '#DC2626';

export default function BotConversationsScreen() {
  const [page, setPage] = useState(0);
  const [search, setSearch] = useState('');
  const [intent, setIntent] = useState('all');
  const [outcome, setOutcome] = useState('all');
  const [range, setRange] = useState('all');
  const [selected, setSelected] = useState<BotConversationSummaryRow | null>(null);

  const intentOptions = useBotConversationIntentOptions();
  const conversations = useBotConversations(page, PAGE_SIZE, {
    search,
    intent,
    outcome,
    fromTs: rangeFrom(range),
  });
  const transcript = useBotConversationTranscript(selected?.bot_conversation_id ?? null);

  const intentChips = useMemo(
    () => [
      { value: 'all', label: 'All intents' },
      ...(intentOptions.data ?? []).map((i) => ({ value: i, label: i })),
    ],
    [intentOptions.data],
  );
  const outcomeChips = useMemo(
    () => [
      { value: 'all', label: 'All outcomes' },
      ...OUTCOME_OPTIONS.map((o) => ({ value: o as string, label: o.replace(/_/g, ' ') })),
    ],
    [],
  );

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <Stack.Screen options={{ title: 'Bot Conversations' }} />
      <Text style={styles.title}>Bot Conversations</Text>
      <Text style={styles.subtitle}>Conversation summaries and message transcripts</Text>

      <SearchInput value={search} onChange={(v) => { setSearch(v); setPage(0); }} placeholder="Search phone or conversation id…" />
      <ChipRow options={intentChips} value={intent} onChange={(v) => { setIntent(v); setPage(0); }} />
      <ChipRow options={outcomeChips} value={outcome} onChange={(v) => { setOutcome(v); setPage(0); }} />
      <ChipRow options={RANGE_OPTIONS as any} value={range} onChange={(v) => { setRange(v); setPage(0); }} />

      {conversations.isLoading ? (
        <LoadingState label="Loading conversations…" />
      ) : (
        <>
          <AdminErrorBox error={conversations.error} onRetry={() => conversations.refetch()} />
          {(conversations.data?.rows ?? []).length === 0 ? (
            <Text style={styles.empty}>No conversations match the filters.</Text>
          ) : (
            (conversations.data?.rows ?? []).map((c) => (
              <Pressable key={c.id} style={styles.card} onPress={() => setSelected(c)}>
                <View style={styles.cardHeader}>
                  <Text style={styles.phone}>{c.phone_number}</Text>
                  {c.last_outcome ? (
                    <StatusPill label={c.last_outcome.replace(/_/g, ' ')} color={outcomeColor(c.last_outcome)} />
                  ) : null}
                </View>
                <Text style={styles.meta}>
                  {c.message_count} messages · last {formatDateTime(c.last_message_at)}
                </Text>
                <Text style={styles.meta}>
                  Intent: {c.last_intent || '—'} · started {formatDateTime(c.started_at)}
                </Text>
              </Pressable>
            ))
          )}
          {conversations.data ? (
            <PaginationFooter
              page={page}
              pageCount={conversations.data.pageCount}
              totalCount={conversations.data.totalCount}
              onPage={setPage}
            />
          ) : null}
        </>
      )}

      <SheetModal
        visible={!!selected}
        onClose={() => setSelected(null)}
        title={selected ? `Conversation · ${selected.phone_number}` : ''}
      >
        {selected ? (
          <View>
            <Detail label="Conversation" value={selected.bot_conversation_id} mono />
            <Detail label="Messages" value={`${selected.message_count}`} />
            <Detail label="Started" value={formatDateTime(selected.started_at)} />
            <Detail label="Last message" value={formatDateTime(selected.last_message_at)} />
            <Detail label="Last intent" value={selected.last_intent || '—'} />
            <Text style={styles.transcriptTitle}>Transcript</Text>
            {transcript.isLoading ? (
              <Text style={styles.empty}>Loading transcript…</Text>
            ) : (transcript.data ?? []).length === 0 ? (
              <Text style={styles.empty}>No messages recorded.</Text>
            ) : (
              (transcript.data ?? []).map((m) => (
                <View
                  key={m.id}
                  style={[styles.bubble, m.direction === 'user' ? styles.bubbleUser : styles.bubbleBot]}
                >
                  <Text style={styles.bubbleRole}>{m.direction === 'user' ? 'User' : 'Bot'}</Text>
                  <Text style={styles.bubbleText}>{m.text || '—'}</Text>
                  <Text style={styles.bubbleMeta}>
                    {formatDateTime(m.occurred_at)}
                    {m.detected_intent ? ` · ${m.detected_intent}` : ''}
                    {m.confidence != null ? ` (${Math.round(m.confidence * 100)}%)` : ''}
                    {m.outcome ? ` · ${m.outcome}` : ''}
                    {m.fallback_triggered ? ' · fallback' : ''}
                    {m.escalation_triggered ? ' · escalated' : ''}
                  </Text>
                  {m.error ? (
                    <Text style={styles.bubbleError}>
                      {m.error.code ? `${m.error.code}: ` : ''}{m.error.message || 'Error'}
                    </Text>
                  ) : null}
                </View>
              ))
            )}
          </View>
        ) : null}
      </SheetModal>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { padding: spacing.md, paddingBottom: spacing.xl },
  title: { ...typography.h2, fontWeight: '700', color: colors.text },
  subtitle: { ...typography.caption, color: colors.textMuted, marginBottom: spacing.md },
  empty: { color: colors.textMuted, ...typography.caption, marginTop: spacing.sm },
  card: {
    backgroundColor: colors.surface, borderRadius: 10, borderWidth: 1,
    borderColor: colors.border, padding: spacing.md, marginTop: spacing.sm,
  },
  cardHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: spacing.sm },
  phone: { ...typography.caption, fontWeight: '700', color: colors.text },
  meta: { ...typography.micro, color: colors.textMuted, marginTop: 4 },
  transcriptTitle: { ...typography.caption, fontWeight: '700', color: colors.text, marginTop: spacing.md, marginBottom: spacing.sm },
  bubble: { borderRadius: 10, padding: spacing.sm, marginBottom: spacing.sm, maxWidth: '90%' },
  bubbleUser: { backgroundColor: colors.primary + '14', alignSelf: 'flex-end' },
  bubbleBot: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, alignSelf: 'flex-start' },
  bubbleRole: { ...typography.micro, fontWeight: '700', color: colors.textMuted, marginBottom: 2 },
  bubbleText: { ...typography.caption, color: colors.text },
  bubbleMeta: { ...typography.micro, color: colors.textFaint, marginTop: 4 },
  bubbleError: { ...typography.micro, color: colors.destructive, marginTop: 4 },
});
