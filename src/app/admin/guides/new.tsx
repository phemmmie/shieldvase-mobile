import React from 'react';
import { View, StyleSheet } from 'react-native';
import { Stack, router } from 'expo-router';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/api/supabase';
import { GuideForm, type GuideFormData } from '@/features/admin/GuideForm';
import { useToast } from '@/components/Toast';
import { colors } from '@/theme';

// Web parity: views/admin/guides/AddGuidePage.tsx — insert into guides.
export default function AdminNewGuideScreen() {
  const queryClient = useQueryClient();
  const { show } = useToast();

  const create = useMutation({
    mutationFn: async (data: GuideFormData) => {
      const { error } = await supabase.from('guides').insert([data]);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-guides'] });
      show('success', 'Guide created');
      router.back();
    },
    onError: (e: any) => show('error', e?.message || 'Failed to create guide'),
  });

  return (
    <View style={styles.screen}>
      <Stack.Screen options={{ title: 'New Guide' }} />
      <GuideForm onSubmit={(d) => create.mutate(d)} submitting={create.isPending} />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
});
