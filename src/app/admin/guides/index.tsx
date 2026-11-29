import React, { useMemo, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Stack, router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/api/supabase';
import { useAdminGuides } from '@/features/admin/queries';
import { EmptyState, LoadingState } from '@/components/States';
import { Button } from '@/components/Button';
import { useToast } from '@/components/Toast';
import { formatDate } from '@/features/sme/components';
import { colors, radius, spacing, typography } from '@/theme';

// Web parity: views/admin/guides/AllGuidesPage.tsx — all guides (published +
// drafts), publish toggle, delete, links to new/edit.
export default function AdminGuidesScreen() {
  const queryClient = useQueryClient();
  const { show } = useToast();
  const guides = useAdminGuides();
  const [search, setSearch] = useState('');

  const rows = useMemo(() => guides.data ?? [], [guides.data]);
  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return !q ? rows : rows.filter((g) => g.title.toLowerCase().includes(q) || g.slug.includes(q));
  }, [rows, search]);

  const invalidate = () => queryClient.invalidateQueries({ queryKey: ['admin-guides'] });

  const togglePublish = useMutation({
    mutationFn: async ({ id, is_published }: { id: string; is_published: boolean }) => {
      const { error } = await supabase.from('guides').update({ is_published }).eq('id', id);
      if (error) throw error;
    },
    onSuccess: (_, vars) => {
      invalidate();
      show('success', vars.is_published ? 'Guide published' : 'Guide unpublished');
    },
    onError: () => show('error', 'Failed to update guide'),
  });

  const remove = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('guides').delete().eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => {
      invalidate();
      show('success', 'Guide deleted');
    },
    onError: () => show('error', 'Failed to delete guide'),
  });

  if (guides.isLoading) return <LoadingState label="Loading guides…" />;

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <Stack.Screen options={{ title: 'Manage Guides' }} />
      <View style={styles.headerRow}>
        <View style={{ flex: 1 }}>
          <Text style={styles.title}>Guides</Text>
          <Text style={styles.subtitle}>{rows.length} guides</Text>
        </View>
        <Button title="New Guide" size="sm" onPress={() => router.push('/admin/guides/new' as any)} />
      </View>

      <View style={styles.searchBox}>
        <Ionicons name="search-outline" size={16} color={colors.textFaint} />
        <TextInput
          style={styles.searchInput}
          placeholder="Search by title or slug…"
          placeholderTextColor={colors.textFaint}
          value={search}
          onChangeText={setSearch}
        />
      </View>

      {filtered.length === 0 ? (
        <EmptyState title="No guides" hint="Create your first guide." />
      ) : (
        filtered.map((g) => (
          <View key={g.id} style={styles.card}>
            <View style={styles.cardTop}>
              <Text style={styles.name} numberOfLines={2}>{g.title}</Text>
              <View style={[styles.badge, g.is_published ? styles.badgeLive : styles.badgeDraft]}>
                <Text style={styles.badgeText}>{g.is_published ? 'Published' : 'Draft'}</Text>
              </View>
            </View>
            <Text style={styles.meta}>
              {g.category} · /{g.slug} · {formatDate(g.created_at)}
            </Text>
            <View style={styles.actions}>
              <ActionPill
                label={g.is_published ? 'Unpublish' : 'Publish'}
                icon={g.is_published ? 'eye-off-outline' : 'eye-outline'}
                onPress={() => togglePublish.mutate({ id: g.id, is_published: !g.is_published })}
              />
              <ActionPill
                label="Edit"
                icon="create-outline"
                onPress={() => router.push(`/admin/guides/edit/${g.id}` as any)}
              />
              <ActionPill
                label="Delete"
                icon="trash-outline"
                danger
                onPress={() =>
                  Alert.alert('Delete guide', `Permanently delete "${g.title}"?`, [
                    { text: 'Cancel', style: 'cancel' },
                    { text: 'Delete', style: 'destructive', onPress: () => remove.mutate(g.id) },
                  ])
                }
              />
            </View>
          </View>
        ))
      )}
    </ScrollView>
  );
}

function ActionPill({
  label,
  icon,
  danger,
  onPress,
}: {
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
  danger?: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable style={[styles.pill, danger && styles.pillDanger]} onPress={onPress}>
      <Ionicons name={icon} size={13} color={danger ? colors.destructive : colors.primary} />
      <Text style={[styles.pillText, danger && { color: colors.destructive }]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { padding: spacing.md, paddingBottom: spacing.xl },
  headerRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  title: { ...typography.h2, color: colors.text },
  subtitle: { ...typography.body, color: colors.textMuted, marginTop: 2 },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: spacing.md,
    marginTop: spacing.md,
    marginBottom: spacing.sm,
  },
  searchInput: { flex: 1, ...typography.body, color: colors.text, paddingVertical: spacing.sm },
  card: {
    backgroundColor: colors.surface,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    marginBottom: spacing.sm,
  },
  cardTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: spacing.sm },
  name: { ...typography.bodyStrong, color: colors.text, flex: 1 },
  badge: { borderRadius: 999, paddingHorizontal: spacing.sm, paddingVertical: 3 },
  badgeLive: { backgroundColor: colors.success + '20' },
  badgeDraft: { backgroundColor: colors.warning + '20' },
  badgeText: { ...typography.caption, color: colors.textMuted },
  meta: { ...typography.caption, color: colors.textFaint, marginTop: 4 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs, marginTop: spacing.sm },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.primary + '55',
    paddingHorizontal: spacing.sm,
    paddingVertical: 4,
  },
  pillDanger: { borderColor: colors.destructive + '55' },
  pillText: { ...typography.caption, color: colors.primary, fontWeight: '600' },
});
