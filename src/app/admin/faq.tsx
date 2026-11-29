import React, { useMemo, useState } from 'react';
import {
  Alert,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Stack } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/api/supabase';
import { useAdminFaqs, type AdminFaqCategory, type AdminFaqItem } from '@/features/admin/queries';
import { EmptyState, LoadingState } from '@/components/States';
import { Button } from '@/components/Button';
import { useToast } from '@/components/Toast';
import { colors, radius, spacing, typography } from '@/theme';

// Web parity: views/admin/FaqManagementPage.tsx — faq_categories +
// faq_items CRUD with visibility toggles. Icons map to the same keys as
// components/faq/icons.ts.
const ICON_KEYS: { key: string; icon: keyof typeof Ionicons.glyphMap }[] = [
  { key: 'help-circle', icon: 'help-circle-outline' },
  { key: 'building', icon: 'business-outline' },
  { key: 'shopping-cart', icon: 'cart-outline' },
  { key: 'truck', icon: 'bus-outline' },
  { key: 'rotate-ccw', icon: 'return-down-back-outline' },
  { key: 'shield', icon: 'shield-outline' },
  { key: 'percent', icon: 'pricetag-outline' },
  { key: 'credit-card', icon: 'card-outline' },
  { key: 'package', icon: 'cube-outline' },
  { key: 'users', icon: 'people-outline' },
  { key: 'message-square', icon: 'chatbox-outline' },
  { key: 'globe', icon: 'globe-outline' },
  { key: 'file-text', icon: 'document-text-outline' },
  { key: 'settings', icon: 'settings-outline' },
];
const iconFor = (key: string) => ICON_KEYS.find((i) => i.key === key)?.icon || 'help-circle-outline';
const slugify = (t: string) => t.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');

type CatForm = { id?: string; title: string; icon: string; sort_order: number; is_active: boolean };
type ItemForm = {
  id?: string;
  category_id: string;
  question: string;
  answerText: string;
  sort_order: number;
  is_active: boolean;
};

export default function AdminFaqScreen() {
  const queryClient = useQueryClient();
  const { show } = useToast();
  const faqs = useAdminFaqs();
  const [expanded, setExpanded] = useState<string | null>(null);
  const [catForm, setCatForm] = useState<CatForm | null>(null);
  const [itemForm, setItemForm] = useState<ItemForm | null>(null);

  const categories = useMemo(() => faqs.data ?? [], [faqs.data]);
  const totalItems = useMemo(() => categories.reduce((s, c) => s + c.faq_items.length, 0), [categories]);
  const invalidate = () => queryClient.invalidateQueries({ queryKey: ['admin-faqs'] });

  const saveCategory = useMutation({
    mutationFn: async (cat: CatForm) => {
      const payload = {
        title: cat.title.trim(),
        icon: cat.icon,
        sort_order: cat.sort_order,
        is_active: cat.is_active,
      };
      const { error } = cat.id
        ? await supabase.from('faq_categories').update({ ...payload }).eq('id', cat.id)
        : await supabase.from('faq_categories').insert({ ...payload, slug: slugify(cat.title) });
      if (error) throw error;
    },
    onSuccess: () => {
      invalidate();
      setCatForm(null);
      show('success', 'Category saved');
    },
    onError: (e: any) => show('error', e?.message || 'Save failed'),
  });

  const saveItem = useMutation({
    mutationFn: async (item: ItemForm) => {
      const answer = item.answerText.split('\n').map((l) => l.trim()).filter(Boolean);
      const payload = {
        category_id: item.category_id,
        question: item.question.trim(),
        answer,
        sort_order: item.sort_order,
        is_active: item.is_active,
      };
      const { error } = item.id
        ? await supabase.from('faq_items').update(payload).eq('id', item.id)
        : await supabase.from('faq_items').insert(payload);
      if (error) throw error;
    },
    onSuccess: () => {
      invalidate();
      setItemForm(null);
      show('success', 'Question saved');
    },
    onError: (e: any) => show('error', e?.message || 'Save failed'),
  });

  const deleteCategory = (cat: AdminFaqCategory) =>
    Alert.alert('Delete category', `Delete "${cat.title}" and its ${cat.faq_items.length} questions?`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          await supabase.from('faq_items').delete().eq('category_id', cat.id);
          const { error } = await supabase.from('faq_categories').delete().eq('id', cat.id);
          if (error) show('error', error.message);
          else {
            invalidate();
            show('success', 'Category deleted');
          }
        },
      },
    ]);

  const deleteItem = (item: AdminFaqItem) =>
    Alert.alert('Delete question', `Delete "${item.question}"?`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          const { error } = await supabase.from('faq_items').delete().eq('id', item.id);
          if (error) show('error', error.message);
          else {
            invalidate();
            show('success', 'Question deleted');
          }
        },
      },
    ]);

  if (faqs.isLoading) return <LoadingState label="Loading FAQs…" />;

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <Stack.Screen options={{ title: 'FAQ Management' }} />
      <View style={styles.headerRow}>
        <View style={{ flex: 1 }}>
          <Text style={styles.title}>FAQ Management</Text>
          <Text style={styles.subtitle}>
            {categories.length} categories · {totalItems} Q&As
          </Text>
        </View>
        <Button
          title="Add Category"
          size="sm"
          onPress={() =>
            setCatForm({ title: '', icon: 'help-circle', sort_order: categories.length, is_active: true })
          }
        />
      </View>

      {categories.map((cat) => (
        <View key={cat.id} style={styles.card}>
          <Pressable
            style={styles.catHeader}
            onPress={() => setExpanded(expanded === cat.id ? null : cat.id)}
          >
            <Ionicons name={iconFor(cat.icon)} size={18} color={colors.primary} />
            <View style={{ flex: 1 }}>
              <Text style={styles.catTitle}>{cat.title}</Text>
              <Text style={styles.catMeta}>
                {cat.faq_items.length} Q&As · order {cat.sort_order}
                {!cat.is_active ? ' · hidden' : ''}
              </Text>
            </View>
            <Ionicons name={expanded === cat.id ? 'chevron-up' : 'chevron-down'} size={16} color={colors.textFaint} />
          </Pressable>

          {expanded === cat.id && (
            <View style={styles.catBody}>
              {cat.faq_items.length === 0 ? (
                <Text style={styles.catMeta}>No questions yet.</Text>
              ) : (
                cat.faq_items.map((item) => (
                  <View key={item.id} style={styles.itemRow}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.itemQ}>{item.question}</Text>
                      {!item.is_active && <Text style={styles.hidden}>Hidden</Text>}
                    </View>
                    <Pressable
                      hitSlop={8}
                      onPress={() =>
                        setItemForm({
                          id: item.id,
                          category_id: item.category_id,
                          question: item.question,
                          answerText: item.answer.join('\n'),
                          sort_order: item.sort_order,
                          is_active: item.is_active,
                        })
                      }
                    >
                      <Ionicons name="create-outline" size={16} color={colors.primary} />
                    </Pressable>
                    <Pressable hitSlop={8} onPress={() => deleteItem(item)}>
                      <Ionicons name="trash-outline" size={16} color={colors.destructive} />
                    </Pressable>
                  </View>
                ))
              )}
              <View style={styles.catActions}>
                <ActionPill
                  label="Add question"
                  icon="add"
                  onPress={() =>
                    setItemForm({
                      category_id: cat.id,
                      question: '',
                      answerText: '',
                      sort_order: cat.faq_items.length,
                      is_active: true,
                    })
                  }
                />
                <ActionPill
                  label="Edit category"
                  icon="create-outline"
                  onPress={() =>
                    setCatForm({
                      id: cat.id,
                      title: cat.title,
                      icon: cat.icon,
                      sort_order: cat.sort_order,
                      is_active: cat.is_active,
                    })
                  }
                />
                <ActionPill label="Delete" icon="trash-outline" danger onPress={() => deleteCategory(cat)} />
              </View>
            </View>
          )}
        </View>
      ))}
      {categories.length === 0 && <EmptyState title="No categories" hint="Add your first FAQ category." />}

      {/* Category form modal */}
      <Modal visible={!!catForm} transparent animationType="slide" onRequestClose={() => setCatForm(null)}>
        <View style={styles.backdrop}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>{catForm?.id ? 'Edit category' : 'New category'}</Text>
            {catForm && (
              <>
                <Text style={styles.fieldLabel}>Title</Text>
                <TextInput
                  style={styles.input}
                  value={catForm.title}
                  onChangeText={(t) => setCatForm({ ...catForm, title: t })}
                  placeholder="Category title"
                  placeholderTextColor={colors.textFaint}
                />
                <Text style={styles.fieldLabel}>Icon</Text>
                <View style={styles.iconGrid}>
                  {ICON_KEYS.map((i) => (
                    <Pressable
                      key={i.key}
                      style={[styles.iconCell, catForm.icon === i.key && styles.iconCellActive]}
                      onPress={() => setCatForm({ ...catForm, icon: i.key })}
                    >
                      <Ionicons
                        name={i.icon}
                        size={18}
                        color={catForm.icon === i.key ? colors.textOnPrimary : colors.textMuted}
                      />
                    </Pressable>
                  ))}
                </View>
                <Text style={styles.fieldLabel}>Sort order</Text>
                <TextInput
                  style={styles.input}
                  value={String(catForm.sort_order)}
                  onChangeText={(t) => setCatForm({ ...catForm, sort_order: parseInt(t) || 0 })}
                  keyboardType="numeric"
                />
                <View style={styles.switchRow}>
                  <Text style={styles.switchLabel}>Visible on /faq</Text>
                  <Switch
                    value={catForm.is_active}
                    onValueChange={(v) => setCatForm({ ...catForm, is_active: v })}
                    trackColor={{ true: colors.primary, false: colors.border }}
                    thumbColor={colors.textOnPrimary}
                  />
                </View>
                <View style={styles.modalActions}>
                  <Button title="Cancel" variant="outline" size="sm" onPress={() => setCatForm(null)} />
                  <Button
                    title="Save"
                    size="sm"
                    onPress={() => saveCategory.mutate(catForm)}
                    disabled={!catForm.title.trim() || saveCategory.isPending}
                  />
                </View>
              </>
            )}
          </View>
        </View>
      </Modal>

      {/* Item form modal */}
      <Modal visible={!!itemForm} transparent animationType="slide" onRequestClose={() => setItemForm(null)}>
        <View style={styles.backdrop}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>{itemForm?.id ? 'Edit question' : 'New question'}</Text>
            {itemForm && (
              <ScrollView style={{ maxHeight: 420 }}>
                <Text style={styles.fieldLabel}>Question</Text>
                <TextInput
                  style={styles.input}
                  value={itemForm.question}
                  onChangeText={(t) => setItemForm({ ...itemForm, question: t })}
                  placeholder="Question"
                  placeholderTextColor={colors.textFaint}
                />
                <Text style={styles.fieldLabel}>Answer — one paragraph per line</Text>
                <TextInput
                  style={[styles.input, styles.answerInput]}
                  value={itemForm.answerText}
                  onChangeText={(t) => setItemForm({ ...itemForm, answerText: t })}
                  placeholder="Answer…"
                  placeholderTextColor={colors.textFaint}
                  multiline
                />
                <Text style={styles.fieldLabel}>Sort order</Text>
                <TextInput
                  style={styles.input}
                  value={String(itemForm.sort_order)}
                  onChangeText={(t) => setItemForm({ ...itemForm, sort_order: parseInt(t) || 0 })}
                  keyboardType="numeric"
                />
                <View style={styles.switchRow}>
                  <Text style={styles.switchLabel}>Visible on /faq</Text>
                  <Switch
                    value={itemForm.is_active}
                    onValueChange={(v) => setItemForm({ ...itemForm, is_active: v })}
                    trackColor={{ true: colors.primary, false: colors.border }}
                    thumbColor={colors.textOnPrimary}
                  />
                </View>
                <View style={styles.modalActions}>
                  <Button title="Cancel" variant="outline" size="sm" onPress={() => setItemForm(null)} />
                  <Button
                    title="Save"
                    size="sm"
                    onPress={() => saveItem.mutate(itemForm)}
                    disabled={!itemForm.question.trim() || !itemForm.answerText.trim() || saveItem.isPending}
                  />
                </View>
              </ScrollView>
            )}
          </View>
        </View>
      </Modal>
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
  card: {
    backgroundColor: colors.surface,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    marginTop: spacing.md,
    overflow: 'hidden',
  },
  catHeader: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, padding: spacing.md },
  catTitle: { ...typography.bodyStrong, color: colors.text },
  catMeta: { ...typography.caption, color: colors.textFaint },
  catBody: { borderTopWidth: 1, borderTopColor: colors.border, padding: spacing.md },
  itemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  itemQ: { ...typography.body, color: colors.text },
  hidden: { ...typography.caption, color: colors.warning },
  catActions: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs, marginTop: spacing.sm },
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
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' },
  modalCard: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: 16,
    borderTopRightRadius: 16,
    padding: spacing.md,
    maxHeight: '85%',
  },
  modalTitle: { ...typography.h3, color: colors.text, marginBottom: spacing.sm },
  fieldLabel: { ...typography.caption, color: colors.textMuted, marginTop: spacing.sm, marginBottom: 4 },
  input: {
    ...typography.body,
    color: colors.text,
    backgroundColor: colors.background,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  answerInput: { minHeight: 100, textAlignVertical: 'top' },
  iconGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
  iconCell: {
    width: 36,
    height: 36,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconCellActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: spacing.md,
  },
  switchLabel: { ...typography.body, color: colors.text },
  modalActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: spacing.sm,
    marginTop: spacing.lg,
    marginBottom: spacing.sm,
  },
});
