import React from 'react';
import { router, Stack } from 'expo-router';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/api/supabase';
import { useToast } from '@/components/Toast';
import { EpisodeForm, type EpisodeFormData } from '@/features/admin/podcast';

// Web parity: views/admin/podcast/AddEpisodePage — insert into podcast_episodes.

export default function NewPodcastEpisodeScreen() {
  const queryClient = useQueryClient();
  const { show } = useToast();

  const create = useMutation({
    mutationFn: async (data: EpisodeFormData) => {
      const { error } = await supabase.from('podcast_episodes').insert([data]);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-podcast-episodes'] });
      show('success', 'Episode created successfully');
      router.back();
    },
    onError: (e: Error) => show('error', e.message || 'Failed to create episode'),
  });

  return (
    <>
      <Stack.Screen options={{ title: 'Add Episode' }} />
      <EpisodeForm
        submitting={create.isPending}
        submitLabel="Create Episode"
        onSubmit={(d) => create.mutate(d)}
        onCancel={() => router.back()}
      />
    </>
  );
}
