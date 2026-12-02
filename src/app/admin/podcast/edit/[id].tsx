import React from 'react';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/api/supabase';
import { LoadingState } from '@/components/States';
import { useToast } from '@/components/Toast';
import { EpisodeForm, type EpisodeFormData } from '@/features/admin/podcast';

// Web parity: views/admin/podcast/EditEpisodePage — load row, update same fields.

export default function EditPodcastEpisodeScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const queryClient = useQueryClient();
  const { show } = useToast();

  const episode = useQuery({
    queryKey: ['admin-podcast-episode', id],
    enabled: !!id,
    queryFn: async () => {
      const { data, error } = await supabase.from('podcast_episodes').select('*').eq('id', id).single();
      if (error) throw error;
      return data as EpisodeFormData & { id: string };
    },
  });

  const update = useMutation({
    mutationFn: async (data: EpisodeFormData) => {
      const { error } = await supabase.from('podcast_episodes').update(data).eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-podcast-episodes'] });
      queryClient.invalidateQueries({ queryKey: ['admin-podcast-episode', id] });
      show('success', 'Episode updated successfully');
      router.back();
    },
    onError: (e: Error) => show('error', e.message || 'Failed to update episode'),
  });

  return (
    <>
      <Stack.Screen options={{ title: 'Edit Episode' }} />
      {episode.isLoading || !episode.data ? (
        <LoadingState label="Loading episode…" />
      ) : (
        <EpisodeForm
          key={episode.data.id}
          initial={episode.data}
          submitting={update.isPending}
          submitLabel="Update Episode"
          onSubmit={(d) => update.mutate(d)}
          onCancel={() => router.back()}
        />
      )}
    </>
  );
}
