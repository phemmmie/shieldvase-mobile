import React, { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Button } from '@/components/Button';
import { colors, radius, spacing, typography } from '@/theme';

// Shared form for views/admin/guides/AddGuidePage.tsx + EditGuidePage.tsx.
export const GUIDE_CATEGORIES = [
  'Buying Guides',
  'Material Guides',
  'Construction Tips',
  'Market Insights',
];

export interface GuideFormData {
  title: string;
  slug: string;
  category: string;
  excerpt: string;
  content: string;
  cover_image_url: string;
  author: string;
  is_published: boolean;
}

export const EMPTY_GUIDE_FORM: GuideFormData = {
  title: '',
  slug: '',
  category: GUIDE_CATEGORIES[0],
  excerpt: '',
  content: '',
  cover_image_url: '',
  author: 'ShieldVase Team',
  is_published: false,
};

export function slugify(title: string) {
  return title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');
}

export function GuideForm({
  initial,
  onSubmit,
  submitting,
}: {
  initial?: Partial<GuideFormData>;
  onSubmit: (data: GuideFormData) => void;
  submitting: boolean;
}) {
  const [form, setForm] = useState<GuideFormData>({ ...EMPTY_GUIDE_FORM, ...initial });
  const [slugTouched, setSlugTouched] = useState(!!initial?.slug);
  const [categoryOpen, setCategoryOpen] = useState(false);
  const set = (k: keyof GuideFormData, v: string | boolean) => setForm((s) => ({ ...s, [k]: v }));

  const missing = !form.title.trim() || !form.slug.trim() || !form.content.trim();

  return (
    <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      <Text style={styles.label}>Title *</Text>
      <TextInput
        style={styles.input}
        value={form.title}
        onChangeText={(t) => {
          set('title', t);
          if (!slugTouched) set('slug', slugify(t));
        }}
        placeholder="Guide title"
        placeholderTextColor={colors.textFaint}
      />

      <Text style={styles.label}>Slug *</Text>
      <TextInput
        style={styles.input}
        value={form.slug}
        onChangeText={(t) => {
          setSlugTouched(true);
          set('slug', slugify(t));
        }}
        placeholder="url-slug"
        placeholderTextColor={colors.textFaint}
        autoCapitalize="none"
      />

      <Text style={styles.label}>Category</Text>
      <Pressable style={styles.input} onPress={() => setCategoryOpen((v) => !v)}>
        <Text style={styles.inputText}>{form.category}</Text>
        <Ionicons name={categoryOpen ? 'chevron-up' : 'chevron-down'} size={16} color={colors.textFaint} />
      </Pressable>
      {categoryOpen && (
        <View style={styles.dropdown}>
          {GUIDE_CATEGORIES.map((c) => (
            <Pressable
              key={c}
              style={styles.dropdownItem}
              onPress={() => {
                set('category', c);
                setCategoryOpen(false);
              }}
            >
              <Text style={styles.dropdownText}>{c}</Text>
            </Pressable>
          ))}
        </View>
      )}

      <Text style={styles.label}>Author</Text>
      <TextInput
        style={styles.input}
        value={form.author}
        onChangeText={(t) => set('author', t)}
        placeholder="ShieldVase Team"
        placeholderTextColor={colors.textFaint}
      />

      <Text style={styles.label}>Cover image URL</Text>
      <TextInput
        style={styles.input}
        value={form.cover_image_url}
        onChangeText={(t) => set('cover_image_url', t)}
        placeholder="https://…"
        placeholderTextColor={colors.textFaint}
        autoCapitalize="none"
      />

      <Text style={styles.label}>Excerpt</Text>
      <TextInput
        style={[styles.input, styles.multiline]}
        value={form.excerpt}
        onChangeText={(t) => set('excerpt', t)}
        placeholder="Short summary…"
        placeholderTextColor={colors.textFaint}
        multiline
      />

      <Text style={styles.label}>Content *</Text>
      <TextInput
        style={[styles.input, styles.contentInput]}
        value={form.content}
        onChangeText={(t) => set('content', t)}
        placeholder="Guide body…"
        placeholderTextColor={colors.textFaint}
        multiline
      />

      <View style={styles.publishRow}>
        <Text style={styles.publishLabel}>Published</Text>
        <Switch
          value={form.is_published}
          onValueChange={(v) => set('is_published', v)}
          trackColor={{ true: colors.primary, false: colors.border }}
          thumbColor={colors.textOnPrimary}
        />
      </View>

      <Button
        title={submitting ? 'Saving…' : 'Save guide'}
        onPress={() => onSubmit(form)}
        disabled={submitting || missing}
      />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: spacing.md, paddingBottom: spacing.xl },
  label: { ...typography.caption, color: colors.textMuted, marginTop: spacing.md, marginBottom: 4 },
  input: {
    ...typography.body,
    color: colors.text,
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  inputText: { ...typography.body, color: colors.text },
  multiline: { minHeight: 70, textAlignVertical: 'top' },
  contentInput: { minHeight: 160, textAlignVertical: 'top' },
  dropdown: {
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    marginTop: 4,
    overflow: 'hidden',
  },
  dropdownItem: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  dropdownText: { ...typography.body, color: colors.text },
  publishRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: spacing.lg,
    marginBottom: spacing.md,
  },
  publishLabel: { ...typography.bodyStrong, color: colors.text },
});
