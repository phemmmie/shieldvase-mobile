import React from 'react';
import { View, StyleSheet } from 'react-native';
import { Stack, router, useLocalSearchParams } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/api/supabase';
import { GuideForm, type GuideFormData } from '@/features/admin/GuideForm';
import { LoadingState } from '@/components/States';
import { useToast } from '@/components/Toast';
import { colors } from '@/theme';

// Web parity: views/admin/guides/EditGuidePage.tsx — load + update guides row.
export default function AdminEditGuideScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const queryClient = useQueryClient();
  const { show } = useToast();

  const guide = useQuery({
    queryKey: ['admin-guide', id],
    enabled: !!id,
    queryFn: async () => {
      const { data, error } = await supabase.from('guides').select('*').eq('id', id).single();
      if (error) throw error;
      return data;
    },
  });

  const update = useMutation({
    mutationFn: async (data: GuideFormData) => {
      const { error } = await supabase.from('guides').update(data).eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-guides'] });
      queryClient.invalidateQueries({ queryKey: ['admin-guide', id] });
      show('success', 'Guide updated');
      router.back();
    },
    onError: (e: any) => show('error', e?.message || 'Failed to update guide'),
  });

  if (guide.isLoading) return <LoadingState label="Loading guide…" />;

  return (
    <View style={styles.screen}>
      <Stack.Screen options={{ title: 'Edit Guide' }} />
      <GuideForm
        initial={guide.data as Partial<GuideFormData>}
        onSubmit={(d) => update.mutate(d)}
        submitting={update.isPending}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
});
