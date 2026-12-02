import React, { useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Button } from '@/components/Button';
import { colors, radius, spacing, typography } from '@/theme';

// Web parity: views/admin/podcast/AddEpisodePage + EditEpisodePage — same
// fields, same category options, same slug auto-generation.

export type EpisodeFormData = {
  episode_number: string;
  title: string;
  slug: string;
  host: string;
  duration: string;
  color: string;
  category: string;
  description: string;
  full_description: string;
  is_published: boolean;
};

export const EPISODE_CATEGORIES = [
  'Industry Insights',
  'Expert Interviews',
  'Market Analysis',
  'Technology Trends',
] as const;

export const EMPTY_EPISODE: EpisodeFormData = {
  episode_number: '',
  title: '',
  slug: '',
  host: '',
  duration: '',
  color: '#8B5CF6',
  category: 'Industry Insights',
  description: '',
  full_description: '',
  is_published: false,
};

const generateSlug = (title: string) =>
  title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');

export function EpisodeForm({
  initial,
  submitting,
  submitLabel,
  onSubmit,
  onCancel,
}: {
  initial?: Partial<EpisodeFormData>;
  submitting: boolean;
  submitLabel: string;
  onSubmit: (data: EpisodeFormData) => void;
  onCancel: () => void;
}) {
  const [form, setForm] = useState<EpisodeFormData>({ ...EMPTY_EPISODE, ...initial });
  const patch = (p: Partial<EpisodeFormData>) => setForm((f) => ({ ...f, ...p }));

  const valid = form.episode_number.trim() && form.title.trim() && form.slug.trim() && form.host.trim() && form.duration.trim() && form.category;

  const field = (key: keyof EpisodeFormData, label: string, opts?: { placeholder?: string; multiline?: boolean; keyboard?: 'default' | 'decimal-pad' }) => (
    <View key={key}>
      <Text style={styles.label}>{label}</Text>
      <TextInput
        style={[styles.input, opts?.multiline && styles.multiline]}
        value={String(form[key])}
        onChangeText={(t) => {
          if (key === 'title') {
            patch({ title: t, slug: form.slug || generateSlug(t) });
          } else {
            patch({ [key]: t } as Partial<EpisodeFormData>);
          }
        }}
        placeholder={opts?.placeholder}
        placeholderTextColor={colors.textMuted}
        multiline={opts?.multiline}
        keyboardType={opts?.keyboard ?? 'default'}
        autoCapitalize={key === 'slug' ? 'none' : 'sentences'}
      />
    </View>
  );

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <View style={styles.row}>
        <View style={{ flex: 1 }}>{field('episode_number', 'Episode Number *', { placeholder: 'e.g., EP-001' })}</View>
        <View style={{ flex: 1 }}>{field('duration', 'Duration *', { placeholder: 'e.g., 45 min' })}</View>
      </View>
      {field('title', 'Title *', { placeholder: 'Episode title' })}
      {field('slug', 'Slug *', { placeholder: 'episode-slug' })}
      <View style={styles.row}>
        <View style={{ flex: 1 }}>{field('host', 'Host *', { placeholder: 'Host name' })}</View>
        <View style={{ flex: 1 }}>
          <Text style={styles.label}>Theme Color</Text>
          <View style={styles.colorRow}>
            <View style={[styles.colorSwatch, { backgroundColor: form.color }]} />
            <TextInput
              style={[styles.input, { flex: 1 }]}
              value={form.color}
              onChangeText={(t) => patch({ color: t })}
              placeholder="#8B5CF6"
              placeholderTextColor={colors.textMuted}
              autoCapitalize="none"
            />
          </View>
        </View>
      </View>
      <Text style={styles.label}>Category *</Text>
      <View style={styles.chipWrap}>
        {EPISODE_CATEGORIES.map((c) => (
          <Pressable key={c} style={[styles.chip, form.category === c && styles.chipOn]} onPress={() => patch({ category: c })}>
            <Text style={[styles.chipText, form.category === c && styles.chipTextOn]}>{c}</Text>
          </Pressable>
        ))}
      </View>
      {field('description', 'Short Description', { placeholder: 'Brief description for the episode card', multiline: true })}
      {field('full_description', 'Full Description', { placeholder: 'Detailed episode description', multiline: true })}
      <View style={styles.switchRow}>
        <Switch value={form.is_published} onValueChange={(v) => patch({ is_published: v })} />
        <Text style={styles.switchLabel}>Publish immediately</Text>
      </View>
      <View style={styles.actions}>
        <Button title="Cancel" variant="outline" onPress={onCancel} />
        <Button title={submitting ? 'Saving…' : submitLabel} onPress={() => onSubmit(form)} disabled={submitting || !valid} />
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { padding: spacing.md, paddingBottom: spacing.xl },
  row: { flexDirection: 'row', gap: spacing.sm },
  label: { ...typography.caption, color: colors.textMuted, marginTop: spacing.sm, marginBottom: 4 },
  input: {
    borderWidth: 1, borderColor: colors.border, borderRadius: radius.md,
    paddingHorizontal: spacing.sm, paddingVertical: 8, color: colors.text, backgroundColor: colors.surface,
  },
  multiline: { minHeight: 80, textAlignVertical: 'top' },
  colorRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  colorSwatch: { width: 28, height: 28, borderRadius: radius.sm, borderWidth: 1, borderColor: colors.border },
  chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chip: {
    borderWidth: 1, borderColor: colors.border, borderRadius: radius.pill,
    paddingHorizontal: spacing.sm, paddingVertical: 6, backgroundColor: colors.surface,
  },
  chipOn: { backgroundColor: colors.primary, borderColor: colors.primary },
  chipText: { ...typography.caption, color: colors.textMuted },
  chipTextOn: { color: colors.textOnPrimary, fontWeight: '600' },
  switchRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginTop: spacing.md },
  switchLabel: { ...typography.body, color: colors.text },
  actions: { flexDirection: 'row', justifyContent: 'flex-end', gap: spacing.sm, marginTop: spacing.lg },
});
