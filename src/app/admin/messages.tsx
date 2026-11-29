import React, { useMemo, useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Stack } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/features/auth/AuthContext';
import { supabase } from '@/api/supabase';
import { useAdminConversations, useAdminThread } from '@/features/admin/queries';
import { EmptyState, LoadingState } from '@/components/States';
import { useToast } from '@/components/Toast';
import { formatDate } from '@/features/sme/components';
import { colors, radius, spacing, typography } from '@/theme';

// Web parity: views/admin/Messages.tsx — conversation list ↔ thread view
// over vendor_messages; admin replies insert message_type:'admin'.
export default function AdminMessagesScreen() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const { show } = useToast();
  const conversations = useAdminConversations();
  const [selectedVendor, setSelectedVendor] = useState<string | null>(null);
  const [input, setInput] = useState('');
  const thread = useAdminThread(selectedVendor);

  const rows = useMemo(() => conversations.data ?? [], [conversations.data]);
  const active = rows.find((c) => c.vendorId === selectedVendor);

  const send = useMutation({
    mutationFn: async (content: string) => {
      const { error } = await supabase.from('vendor_messages').insert({
        vendor_id: selectedVendor,
        sender_id: user?.id,
        recipient_id: selectedVendor,
        content,
        message_type: 'admin',
        is_read: false,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      setInput('');
      queryClient.invalidateQueries({ queryKey: ['admin-conversations'] });
      queryClient.invalidateQueries({ queryKey: ['admin-thread', selectedVendor] });
    },
    onError: () => show('error', 'Failed to send message'),
  });

  if (conversations.isLoading) return <LoadingState label="Loading messages…" />;

  if (selectedVendor) {
    const msgs = thread.data ?? [];
    return (
      <KeyboardAvoidingView
        style={styles.screen}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        keyboardVerticalOffset={90}
      >
        <Stack.Screen options={{ title: active?.businessName || 'Conversation' }} />
        <Pressable style={styles.backRow} onPress={() => setSelectedVendor(null)}>
          <Ionicons name="arrow-back" size={18} color={colors.primary} />
          <Text style={styles.backText}>All conversations</Text>
        </Pressable>
        <ScrollView style={styles.thread} contentContainerStyle={{ padding: spacing.md }}>
          {msgs.map((m) => {
            const mine = m.message_type === 'admin';
            return (
              <View key={m.id} style={[styles.bubble, mine ? styles.bubbleMine : styles.bubbleTheirs]}>
                <Text style={mine ? styles.bubbleTextMine : styles.bubbleText}>{m.content}</Text>
                <Text style={mine ? styles.bubbleMetaMine : styles.bubbleMeta}>{formatDate(m.created_at)}</Text>
              </View>
            );
          })}
        </ScrollView>
        <View style={styles.inputRow}>
          <TextInput
            style={styles.input}
            placeholder="Reply to vendor…"
            placeholderTextColor={colors.textFaint}
            value={input}
            onChangeText={setInput}
          />
          <Pressable
            style={[styles.sendBtn, (!input.trim() || send.isPending) && { opacity: 0.5 }]}
            onPress={() => input.trim() && send.mutate(input.trim())}
            disabled={!input.trim() || send.isPending}
          >
            <Ionicons name="send" size={16} color={colors.textOnPrimary} />
          </Pressable>
        </View>
      </KeyboardAvoidingView>
    );
  }

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <Stack.Screen options={{ title: 'Admin · Messages' }} />
      <Text style={styles.title}>Vendor Messages</Text>
      <Text style={styles.subtitle}>{rows.length} conversations</Text>
      {rows.length === 0 ? (
        <EmptyState title="No conversations" hint="Vendor messages will appear here." />
      ) : (
        rows.map((c) => (
          <Pressable key={c.vendorId} style={styles.convRow} onPress={() => setSelectedVendor(c.vendorId)}>
            <View style={{ flex: 1 }}>
              <View style={styles.convTop}>
                <Text style={styles.convName} numberOfLines={1}>
                  {c.businessName || 'Vendor'}
                </Text>
                <Text style={styles.convTime}>{formatDate(c.lastAt)}</Text>
              </View>
              <Text style={styles.convLast} numberOfLines={1}>{c.lastMessage}</Text>
            </View>
            {c.unread > 0 && (
              <View style={styles.unread}>
                <Text style={styles.unreadText}>{c.unread}</Text>
              </View>
            )}
          </Pressable>
        ))
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { padding: spacing.md, paddingBottom: spacing.xl },
  title: { ...typography.h2, color: colors.text },
  subtitle: { ...typography.body, color: colors.textMuted, marginTop: 2 },
  convRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.surface,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    marginTop: spacing.sm,
  },
  convTop: { flexDirection: 'row', justifyContent: 'space-between' },
  convName: { ...typography.bodyStrong, color: colors.text, flex: 1 },
  convTime: { ...typography.caption, color: colors.textFaint },
  convLast: { ...typography.body, color: colors.textMuted, marginTop: 2 },
  unread: {
    minWidth: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 6,
  },
  unreadText: { ...typography.caption, color: colors.textOnPrimary, fontWeight: '700' },
  backRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    padding: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  backText: { ...typography.bodyStrong, color: colors.primary },
  thread: { flex: 1 },
  bubble: { maxWidth: '80%', borderRadius: 12, padding: spacing.sm, marginBottom: spacing.sm },
  bubbleMine: { alignSelf: 'flex-end', backgroundColor: colors.primary },
  bubbleTheirs: { alignSelf: 'flex-start', backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  bubbleText: { ...typography.body, color: colors.text },
  bubbleTextMine: { ...typography.body, color: colors.textOnPrimary },
  bubbleMeta: { ...typography.caption, color: colors.textFaint, marginTop: 2 },
  bubbleMetaMine: { ...typography.caption, color: colors.textOnPrimary + 'AA', marginTop: 2 },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    padding: spacing.md,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    backgroundColor: colors.surface,
  },
  input: {
    flex: 1,
    ...typography.body,
    color: colors.text,
    backgroundColor: colors.background,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  sendBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
