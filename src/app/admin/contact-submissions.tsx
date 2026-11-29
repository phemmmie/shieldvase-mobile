import React, { useMemo, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Stack } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/api/supabase';
import { useAdminContactSubmissions, type ContactSubmission } from '@/features/admin/queries';
import { EmptyState, LoadingState } from '@/components/States';
import { Button } from '@/components/Button';
import { useToast } from '@/components/Toast';
import { StatusBadge, formatDate } from '@/features/sme/components';
import { colors, radius, spacing, typography } from '@/theme';

const STATUS_TABS = ['all', 'new', 'in_progress', 'resolved', 'closed'] as const;

// Web parity: views/admin/ContactSubmissions.tsx — submissions table with
// status filter, detail dialog, status/admin_notes updates.
export default function ContactSubmissionsScreen() {
  const queryClient = useQueryClient();
  const { show } = useToast();
  const submissions = useAdminContactSubmissions();
  const [tab, setTab] = useState<(typeof STATUS_TABS)[number]>('all');
  const [selected, setSelected] = useState<ContactSubmission | null>(null);
  const [notes, setNotes] = useState('');

  const rows = useMemo(() => submissions.data ?? [], [submissions.data]);
  const filtered = useMemo(
    () => rows.filter((s) => tab === 'all' || s.status === tab),
    [rows, tab],
  );

  const update = useMutation({
    mutationFn: async ({ id, updates }: { id: string; updates: Record<string, unknown> }) => {
      const { error } = await supabase.from('contact_submissions').update(updates).eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-contact-submissions'] });
      show('success', 'Submission updated');
      setSelected(null);
    },
    onError: (e: any) => show('error', e?.message || 'Failed to update'),
  });

  if (submissions.isLoading) return <LoadingState label="Loading submissions…" />;

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <Stack.Screen options={{ title: 'Contact Submissions' }} />
      <Text style={styles.title}>Contact Submissions</Text>
      <Text style={styles.subtitle}>{rows.length} submissions</Text>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.tabs}>
        {STATUS_TABS.map((t) => (
          <Pressable key={t} style={[styles.tab, tab === t && styles.tabActive]} onPress={() => setTab(t)}>
            <Text style={[styles.tabText, tab === t && styles.tabTextActive]}>{t.replace('_', ' ')}</Text>
          </Pressable>
        ))}
      </ScrollView>

      {filtered.length === 0 ? (
        <EmptyState title="No submissions" hint="No submissions match this filter." />
      ) : (
        filtered.map((s) => (
          <Pressable
            key={s.id}
            style={styles.card}
            onPress={() => {
              setSelected(s);
              setNotes(s.admin_notes || '');
            }}
          >
            <View style={styles.cardTop}>
              <Text style={styles.name} numberOfLines={1}>{s.name}</Text>
              <StatusBadge status={s.status} />
            </View>
            <Text style={styles.email}>{s.email}</Text>
            <Text style={styles.message} numberOfLines={2}>{s.message}</Text>
            <Text style={styles.meta}>{formatDate(s.created_at)}{s.inquiry_type ? ` · ${s.inquiry_type}` : ''}</Text>
          </Pressable>
        ))
      )}

      <Modal visible={!!selected} transparent animationType="slide" onRequestClose={() => setSelected(null)}>
        <View style={styles.backdrop}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Submission detail</Text>
              <Pressable onPress={() => setSelected(null)} hitSlop={8}>
                <Ionicons name="close" size={20} color={colors.textMuted} />
              </Pressable>
            </View>
            {selected && (
              <ScrollView style={{ maxHeight: 420 }}>
                <Detail label="Name" value={selected.name} />
                <Detail label="Email" value={selected.email} />
                <Detail label="Phone" value={selected.phone || 'N/A'} />
                <Detail label="Type" value={selected.inquiry_type || 'general'} />
                <Detail label="Status" value={selected.status} />
                <Detail label="Message" value={selected.message} />
                <Text style={styles.fieldLabel}>Admin notes</Text>
                <TextInput
                  style={styles.notesInput}
                  multiline
                  value={notes}
                  onChangeText={setNotes}
                  placeholder="Internal notes…"
                  placeholderTextColor={colors.textFaint}
                />
                <View style={styles.modalActions}>
                  <Button
                    title="Save notes"
                    variant="outline"
                    size="sm"
                    onPress={() => update.mutate({ id: selected.id, updates: { admin_notes: notes } })}
                    disabled={update.isPending}
                  />
                  {selected.status !== 'resolved' && (
                    <Button
                      title="Mark resolved"
                      size="sm"
                      onPress={() =>
                        update.mutate({
                          id: selected.id,
                          updates: { status: 'resolved', admin_notes: notes, resolved_at: new Date().toISOString() },
                        })
                      }
                      disabled={update.isPending}
                    />
                  )}
                  {selected.status === 'new' && (
                    <Button
                      title="Mark in progress"
                      variant="secondary"
                      size="sm"
                      onPress={() =>
                        update.mutate({ id: selected.id, updates: { status: 'in_progress', admin_notes: notes } })
                      }
                      disabled={update.isPending}
                    />
                  )}
                </View>
              </ScrollView>
            )}
          </View>
        </View>
      </Modal>
    </ScrollView>
  );
}

function Detail({ label, value }: { label: string; value: string }) {
  return (
    <View style={{ marginTop: spacing.sm }}>
      <Text style={styles.fieldLabel}>{label}</Text>
      <Text style={styles.detailValue}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { padding: spacing.md, paddingBottom: spacing.xl },
  title: { ...typography.h2, color: colors.text },
  subtitle: { ...typography.body, color: colors.textMuted, marginTop: 2 },
  tabs: { marginTop: spacing.sm, marginBottom: spacing.sm },
  tab: {
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
    marginRight: spacing.sm,
    backgroundColor: colors.surface,
  },
  tabActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  tabText: { ...typography.caption, color: colors.textMuted, textTransform: 'capitalize' },
  tabTextActive: { color: colors.textOnPrimary },
  card: {
    backgroundColor: colors.surface,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    marginBottom: spacing.sm,
  },
  cardTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: spacing.sm },
  name: { ...typography.bodyStrong, color: colors.text, flex: 1 },
  email: { ...typography.caption, color: colors.textMuted },
  message: { ...typography.body, color: colors.textMuted, marginTop: spacing.xs },
  meta: { ...typography.caption, color: colors.textFaint, marginTop: spacing.xs },
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' },
  modalCard: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: 16,
    borderTopRightRadius: 16,
    padding: spacing.md,
    maxHeight: '85%',
  },
  modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  modalTitle: { ...typography.h3, color: colors.text },
  fieldLabel: { ...typography.caption, color: colors.textMuted },
  detailValue: { ...typography.body, color: colors.text, marginTop: 2 },
  notesInput: {
    ...typography.body,
    color: colors.text,
    backgroundColor: colors.background,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.sm,
    minHeight: 80,
    marginTop: 4,
    textAlignVertical: 'top',
  },
  modalActions: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginTop: spacing.md },
});
