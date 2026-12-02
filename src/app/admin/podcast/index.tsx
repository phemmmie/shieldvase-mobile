import React, { useMemo, useState } from 'react';
import {
  Alert,
  Linking,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { router, Stack } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/api/supabase';
import { EmptyState, LoadingState } from '@/components/States';
import { useToast } from '@/components/Toast';
import { colors, radius, spacing, typography } from '@/theme';

// Web parity: views/admin/podcast/AllEpisodesPage — search by title/number,
// publish toggle, view/edit/delete row actions.

type Episode = {
  id: string;
  episode_number: string;
  title: string;
  slug: string;
  category: string;
  host: string;
  duration: string;
  is_published: boolean;
  view_count: number | null;
  created_at: string;
};

export default function AdminPodcastScreen() {
  const queryClient = useQueryClient();
  const { show } = useToast();
  const [search, setSearch] = useState('');

  const episodesQuery = useQuery({
    queryKey: ['admin-podcast-episodes'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('podcast_episodes')
        .select('*')
        .order('created_at', { ascending: false });
      if (error) throw error;
      return (data ?? []) as Episode[];
    },
  });

  const invalidate = () => queryClient.invalidateQueries({ queryKey: ['admin-podcast-episodes'] });

  const togglePublish = useMutation({
    mutationFn: async ({ id, is_published }: { id: string; is_published: boolean }) => {
      const { error } = await supabase.from('podcast_episodes').update({ is_published: !is_published }).eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => {
      invalidate();
      show('success', 'Episode publish status updated');
    },
    onError: (e: Error) => show('error', e.message || 'Failed to update status'),
  });

  const deleteEpisode = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('podcast_episodes').delete().eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => {
      invalidate();
      show('success', 'Episode deleted');
    },
    onError: (e: Error) => show('error', e.message || 'Failed to delete episode'),
  });

  const episodes = useMemo(() => {
    const q = search.trim().toLowerCase();
    const all = episodesQuery.data ?? [];
    if (!q) return all;
    return all.filter((e) => e.title.toLowerCase().includes(q) || e.episode_number.toLowerCase().includes(q));
  }, [episodesQuery.data, search]);

  const confirmDelete = (e: Episode) =>
    Alert.alert('Delete Episode', `Delete "${e.title}"? This cannot be undone.`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => deleteEpisode.mutate(e.id) },
    ]);

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <Stack.Screen options={{ title: 'Podcast Episodes' }} />
      <View style={styles.headRow}>
        <View style={{ flex: 1 }}>
          <Text style={styles.title}>Podcast Episodes</Text>
          <Text style={styles.subtitle}>Manage all podcast episodes</Text>
        </View>
        <Pressable style={styles.addBtn} onPress={() => router.push('/admin/podcast/new')}>
          <Ionicons name="add" size={16} color={colors.textOnPrimary} />
          <Text style={styles.addBtnText}>New Episode</Text>
        </Pressable>
      </View>

      <View style={styles.searchBox}>
        <Ionicons name="search" size={16} color={colors.textMuted} />
        <TextInput
          style={styles.searchInput}
          placeholder="Search episodes..."
          placeholderTextColor={colors.textMuted}
          value={search}
          onChangeText={setSearch}
        />
      </View>

      {episodesQuery.isLoading ? (
        <LoadingState label="Loading episodes…" />
      ) : episodes.length === 0 ? (
        <EmptyState title="No episodes found" hint={search ? 'Try a different search.' : 'Create your first episode.'} />
      ) : (
        episodes.map((e) => (
          <View key={e.id} style={styles.row}>
            <View style={{ flex: 1 }}>
              <Text style={styles.rowTitle}>{e.episode_number} · {e.title}</Text>
              <View style={styles.badgeRow}>
                <View style={styles.badgeOutline}>
                  <Text style={styles.badgeOutlineText}>{e.category}</Text>
                </View>
                <Pressable
                  style={[styles.badge, e.is_published ? styles.badgeOn : styles.badgeOff]}
                  onPress={() => togglePublish.mutate({ id: e.id, is_published: e.is_published })}
                >
                  <Text style={[styles.badgeText, e.is_published ? styles.badgeTextOn : styles.badgeTextOff]}>
                    {e.is_published ? 'Published' : 'Draft'}
                  </Text>
                </Pressable>
              </View>
              <Text style={styles.rowMeta}>{e.host} · {e.duration} · {e.view_count ?? 0} views</Text>
            </View>
            <View style={styles.actionsCol}>
              <Pressable hitSlop={8} onPress={() => Linking.openURL(`${process.env.EXPO_PUBLIC_SITE_URL ?? 'https://shieldvase.io'}/podcast/${e.slug}`)}>
                <Ionicons name="eye-outline" size={18} color={colors.textMuted} />
              </Pressable>
              <Pressable hitSlop={8} onPress={() => router.push(`/admin/podcast/edit/${e.id}`)}>
                <Ionicons name="create-outline" size={18} color={colors.primary} />
              </Pressable>
              <Pressable hitSlop={8} onPress={() => confirmDelete(e)}>
                <Ionicons name="trash-outline" size={18} color={colors.destructive} />
              </Pressable>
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
  headRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  title: { ...typography.h2, color: colors.text },
  subtitle: { ...typography.body, color: colors.textMuted, marginTop: 2 },
  addBtn: {
    flexDirection: 'row', alignItems: 'center', gap: 4,
    backgroundColor: colors.primary, borderRadius: radius.md,
    paddingHorizontal: spacing.sm, paddingVertical: 8,
  },
  addBtnText: { color: colors.textOnPrimary, fontWeight: '700', fontSize: 12 },
  searchBox: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.sm,
    backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border,
    borderRadius: radius.md, paddingHorizontal: spacing.sm, marginTop: spacing.md, marginBottom: spacing.sm,
  },
  searchInput: { flex: 1, paddingVertical: 10, color: colors.text },
  row: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.sm,
    backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border,
    borderRadius: radius.md, padding: spacing.sm, marginTop: spacing.sm,
  },
  rowTitle: { ...typography.bodyStrong, color: colors.text },
  rowMeta: { ...typography.caption, color: colors.textMuted, marginTop: 4 },
  badgeRow: { flexDirection: 'row', gap: 6, marginTop: 4 },
  badgeOutline: {
    borderWidth: 1, borderColor: colors.border, borderRadius: radius.pill,
    paddingHorizontal: spacing.sm, paddingVertical: 2,
  },
  badgeOutlineText: { ...typography.caption, fontSize: 11, color: colors.textMuted },
  badge: { borderRadius: radius.pill, paddingHorizontal: spacing.sm, paddingVertical: 2 },
  badgeOn: { backgroundColor: colors.successSoft },
  badgeOff: { backgroundColor: colors.border },
  badgeText: { ...typography.caption, fontSize: 11, fontWeight: '600' },
  badgeTextOn: { color: colors.success },
  badgeTextOff: { color: colors.textMuted },
  actionsCol: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
});
