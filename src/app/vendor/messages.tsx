import React, { useMemo, useRef, useState } from 'react';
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
import { useVendorAdminMessages } from '@/features/vendor/queries';
import { sendVendorAdminMessage } from '@/features/vendor/api';
import { EmptyState, LoadingState } from '@/components/States';
import { colors, radius, spacing, typography } from '@/theme';

// Web parity: views/vendor/Messages.tsx — vendor ↔ admin chat thread over
// vendor_messages (admin-support pool), send composer, auto-mark-read.
export default function VendorMessagesScreen() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const scrollRef = useRef<any>(null);
  const [draft, setDraft] = useState('');
  const query = useVendorAdminMessages(user?.id);
  const messages = useMemo(() => query.data ?? [], [query.data]);

  const send = useMutation({
    mutationFn: (content: string) => sendVendorAdminMessage(user!.id, content),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['vendor-chat-messages'] });
      setDraft('');
    },
  });

  if (query.isLoading) return <LoadingState label="Loading messages…" />;

  return (
    <KeyboardAvoidingView
      style={styles.screen}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      keyboardVerticalOffset={90}
    >
      <Stack.Screen options={{ title: 'Messages' }} />
      <ScrollView
        ref={scrollRef}
        style={styles.thread}
        contentContainerStyle={styles.threadContent}
        onContentSizeChange={() => scrollRef.current?.scrollToEnd({ animated: false })}
      >
        {messages.length === 0 ? (
          <EmptyState title="No messages" hint="Chat with the ShieldVase admin team here." />
        ) : (
          messages.map((m) => {
            const mine = m.sender_id === user?.id;
            return (
              <View key={m.id} style={[styles.bubble, mine ? styles.mine : styles.theirs]}>
                <Text style={[styles.bubbleText, mine && styles.mineText]}>{m.content}</Text>
                <Text style={[styles.time, mine && styles.mineTime]}>
                  {new Date(m.created_at).toLocaleString()}
                </Text>
              </View>
            );
          })
        )}
      </ScrollView>
      <View style={styles.composer}>
        <TextInput
          style={styles.input}
          placeholder="Type a message…"
          placeholderTextColor={colors.textFaint}
          value={draft}
          onChangeText={setDraft}
          multiline
        />
        <Pressable
          style={[styles.sendBtn, !draft.trim() && { opacity: 0.4 }]}
          disabled={!draft.trim() || send.isPending}
          onPress={() => send.mutate(draft.trim())}
        >
          <Ionicons name="send" size={18} color={colors.textOnPrimary} />
        </Pressable>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  thread: { flex: 1 },
  threadContent: { padding: spacing.md, paddingBottom: spacing.xl },
  bubble: {
    maxWidth: '80%',
    borderRadius: 14,
    padding: spacing.sm,
    paddingHorizontal: spacing.md,
    marginBottom: spacing.sm,
  },
  mine: { alignSelf: 'flex-end', backgroundColor: colors.primary },
  theirs: {
    alignSelf: 'flex-start',
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  bubbleText: { ...typography.body, color: colors.text },
  mineText: { color: colors.textOnPrimary },
  time: { ...typography.micro, color: colors.textFaint, marginTop: 2 },
  mineTime: { color: colors.textOnPrimary, opacity: 0.7 },
  composer: {
    flexDirection: 'row',
    alignItems: 'flex-end',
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
    maxHeight: 100,
  },
  sendBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
