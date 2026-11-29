import React, { useState } from 'react';
import {
  Pressable, ScrollView, StyleSheet, Text, TextInput, View,
} from 'react-native';
import { Stack } from 'expo-router';
import {
  AdminErrorBox, PaymentStatCard, StatusPill, formatDateTime,
} from '@/features/admin/payments';
import { PaginationFooter } from '@/features/admin/Pagination';
import {
  usePhoneActivityEvents, usePhoneIssues,
  usePhoneUserSummary, useReferenceLookup,
} from '@/features/admin/activity';
import { eventDetail, eventPhrase, normalizeNigerianPhone } from '@/features/admin/activityEvents';
import { useToast } from '@/components/Toast';
import { colors, spacing, typography } from '@/theme';

// Web parity: views/admin/PhoneActivityLookup.tsx — look up a WhatsApp
// number, see the linked identity, open issues, and the paginated event feed.

const PAGE_SIZE = 20;

export default function PhoneLookupScreen() {
  const toast = useToast();
  const [input, setInput] = useState('');
  const [phone, setPhone] = useState<string | null>(null);
  const [refInput, setRefInput] = useState('');
  const [refCode, setRefCode] = useState<string | null>(null);
  const [page, setPage] = useState(0);

  const summary = usePhoneUserSummary(phone);
  const issues = usePhoneIssues(phone);
  const events = usePhoneActivityEvents(phone, page, PAGE_SIZE);
  const reference = useReferenceLookup(refCode);

  const lookup = () => {
    const normalized = normalizeNigerianPhone(input);
    if (!normalized) {
      toast.show('error', 'Enter a Nigerian number — e.g. 08012345678 or +2348012345678');
      return;
    }
    setPhone(normalized);
    setPage(0);
  };

  const s = summary.data;

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      <Stack.Screen options={{ title: 'Phone Lookup' }} />
      <Text style={styles.title}>Phone Activity Lookup</Text>
      <Text style={styles.subtitle}>{"Trace a WhatsApp number's identity and event history"}</Text>

      <View style={styles.lookupRow}>
        <TextInput
          style={styles.input}
          value={input}
          onChangeText={setInput}
          placeholder="08012345678 or +234…"
          placeholderTextColor={colors.textFaint}
          keyboardType="phone-pad"
          autoCapitalize="none"
        />
        <Pressable style={styles.lookupBtn} onPress={lookup}>
          <Text style={styles.lookupBtnText}>Look up</Text>
        </Pressable>
      </View>

      {phone ? (
        <>
          <AdminErrorBox error={summary.error} onRetry={() => summary.refetch()} />

          {summary.isLoading ? (
            <Text style={styles.empty}>Loading summary…</Text>
          ) : s ? (
            <>
              <View style={styles.card}>
                <View style={styles.cardHeader}>
                  <Text style={styles.cardTitle}>{phone}</Text>
                  <StatusPill label={s.found ? 'linked' : 'unlinked'} color={s.found ? '#16A34A' : '#B45309'} />
                </View>
                {s.found ? (
                  <>
                    <Text style={styles.meta}>{s.fullName || '—'} · {s.email || '—'}</Text>
                    <Text style={styles.meta}>Roles: {s.roles.join(', ') || '—'}</Text>
                  </>
                ) : (
                  <Text style={styles.meta}>No linked account found for this number.</Text>
                )}
                <View style={styles.statsRow}>
                  <PaymentStatCard label="Events" value={s.totalEvents} />
                  <PaymentStatCard label="Conflicts" value={s.conflictEvents} tone="#B45309" />
                </View>
                <View style={styles.statsRow}>
                  <PaymentStatCard label="Faults" value={s.faultEvents} tone="#DC2626" />
                  <PaymentStatCard label="Last seen" value={s.lastActivity ? formatDateTime(s.lastActivity) : '—'} />
                </View>
              </View>

              {(issues.data ?? []).length > 0 ? (
                <>
                  <Text style={styles.sectionTitle}>Open issues</Text>
                  {(issues.data ?? []).map((i) => (
                    <View key={i.fingerprint} style={styles.issueRow}>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.issueTitle}>{eventPhrase(i.action)}{i.code ? ` (${i.code})` : ''}</Text>
                      </View>
                      <StatusPill label={i.status} color={i.status === 'resolved' ? '#16A34A' : '#B45309'} />
                    </View>
                  ))}
                </>
              ) : null}

              <Text style={styles.sectionTitle}>Reference lookup</Text>
              <View style={styles.lookupRow}>
                <TextInput
                  style={styles.input}
                  value={refInput}
                  onChangeText={setRefInput}
                  placeholder="Error reference code…"
                  placeholderTextColor={colors.textFaint}
                  autoCapitalize="none"
                />
                <Pressable
                  style={styles.lookupBtn}
                  onPress={() => setRefCode(refInput.trim() || null)}
                >
                  <Text style={styles.lookupBtnText}>Find</Text>
                </Pressable>
              </View>
              {refCode ? (
                reference.isLoading ? (
                  <Text style={styles.empty}>Searching…</Text>
                ) : reference.data ? (
                  <View style={styles.card}>
                    <Text style={styles.cardTitle}>{eventPhrase(reference.data.event)}</Text>
                    <Text style={styles.meta}>
                      {formatDateTime(reference.data.created_at)} · {reference.data.channel}
                    </Text>
                    <Text style={styles.meta}>{eventDetail(reference.data.event, reference.data.metadata)}</Text>
                  </View>
                ) : (
                  <Text style={styles.empty}>No event found for reference {refCode}.</Text>
                )
              ) : null}

              <Text style={styles.sectionTitle}>Events</Text>
              {events.isLoading ? (
                <Text style={styles.empty}>Loading events…</Text>
              ) : (events.data?.rows ?? []).length === 0 ? (
                <Text style={styles.empty}>No events recorded for this number.</Text>
              ) : (
                <>
                  {(events.data?.rows ?? []).map((e) => (
                    <View key={e.id} style={styles.eventRow}>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.eventTitle}>{eventPhrase(e.event)}</Text>
                        <Text style={styles.meta}>{formatDateTime(e.created_at)} · {e.channel}</Text>
                      </View>
                      {e.reference ? <Text style={styles.ref}>{e.reference}</Text> : null}
                    </View>
                  ))}
                  {events.data ? (
                    <PaginationFooter
                      page={page}
                      pageCount={events.data.pageCount}
                      totalCount={events.data.totalCount}
                      onPage={setPage}
                    />
                  ) : null}
                </>
              )}
            </>
          ) : null}
        </>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { padding: spacing.md, paddingBottom: spacing.xl },
  title: { ...typography.h2, fontWeight: '700', color: colors.text },
  subtitle: { ...typography.caption, color: colors.textMuted, marginBottom: spacing.md },
  lookupRow: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.sm },
  input: {
    flex: 1, borderWidth: 1, borderColor: colors.border, borderRadius: 8,
    paddingHorizontal: spacing.md, paddingVertical: spacing.sm,
    ...typography.body, color: colors.text, backgroundColor: colors.surface,
  },
  lookupBtn: {
    backgroundColor: colors.primary, borderRadius: 8, justifyContent: 'center',
    paddingHorizontal: spacing.md,
  },
  lookupBtnText: { color: '#fff', fontWeight: '600' },
  card: {
    backgroundColor: colors.surface, borderRadius: 10, borderWidth: 1,
    borderColor: colors.border, padding: spacing.md, marginTop: spacing.md,
  },
  cardHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  cardTitle: { ...typography.body, fontWeight: '700', color: colors.text },
  meta: { ...typography.micro, color: colors.textMuted, marginTop: 4 },
  statsRow: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.sm },
  sectionTitle: { ...typography.body, fontWeight: '700', color: colors.text, marginTop: spacing.lg, marginBottom: spacing.xs },
  issueRow: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.sm,
    backgroundColor: colors.surface, borderRadius: 8, borderWidth: 1,
    borderColor: colors.border, padding: spacing.sm, marginTop: spacing.xs,
  },
  issueTitle: { ...typography.caption, color: colors.text },
  eventRow: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.sm,
    paddingVertical: spacing.sm, borderBottomWidth: 1, borderBottomColor: colors.border,
  },
  eventTitle: { ...typography.caption, fontWeight: '600', color: colors.text },
  ref: { ...typography.micro, color: colors.textFaint, fontVariant: ['tabular-nums'] },
  empty: { color: colors.textMuted, ...typography.caption, marginTop: spacing.sm },
});
