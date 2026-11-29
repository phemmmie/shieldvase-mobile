import React, { useMemo, useState } from 'react';
import {
  ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, View,
} from 'react-native';
import { Stack } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import {
  AdminErrorBox, ChipRow, SheetModal, StatusPill, formatDateTime,
} from '@/features/admin/payments';
import {
  checkBizDevEmailExists, getInvitationStatus,
  useBizDevActivityLogs, useBizDevInvitationMutations,
  useBizDevInvitations, useBizDevPendingDocs, useBizDevProfiles,
} from '@/features/admin/bizdev';
import { eventPhrase } from '@/features/admin/activityEvents';
import { useAuth } from '@/features/auth/AuthContext';
import { useToast } from '@/components/Toast';
import { LoadingState } from '@/components/States';
import { colors, spacing, typography } from '@/theme';

// Web parity: views/admin/bizdev/BizDevManagement.tsx — invitations, bizdev
// profiles with pending-docs counts, and recent bizdev activity.

type Tab = 'invitations' | 'team' | 'activity';

const INV_STATUS_COLORS: Record<string, string> = {
  pending: '#B45309',
  accepted: '#16A34A',
  cancelled: colors.textMuted,
  expired: '#DC2626',
};

export default function BizDevManagementScreen() {
  const { user } = useAuth();
  const toast = useToast();
  const [tab, setTab] = useState<Tab>('invitations');
  const [inviteOpen, setInviteOpen] = useState(false);
  const [email, setEmail] = useState('');
  const [emailError, setEmailError] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);

  const invitations = useBizDevInvitations();
  const profiles = useBizDevProfiles();
  const bizdevUserIds = useMemo(
    () => (profiles.data ?? []).map((p: any) => p.user_id).filter(Boolean),
    [profiles.data],
  );
  const activityLogs = useBizDevActivityLogs(bizdevUserIds);
  const pendingDocs = useBizDevPendingDocs(bizdevUserIds);
  const mutations = useBizDevInvitationMutations(user?.id);

  const handleSendInvite = async () => {
    const trimmed = email.trim().toLowerCase();
    if (!trimmed || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
      setEmailError('Enter a valid email address.');
      return;
    }
    setChecking(true);
    try {
      const problem = await checkBizDevEmailExists(trimmed);
      if (problem) {
        setEmailError(problem);
        return;
      }
      await mutations.send.mutateAsync(trimmed);
      toast.show('success', `Invitation sent to ${trimmed}`);
      setInviteOpen(false);
      setEmail('');
      setEmailError(null);
    } catch (e: any) {
      toast.show('error', e?.message || 'Failed to send invitation');
    } finally {
      setChecking(false);
    }
  };

  if (invitations.isLoading || profiles.isLoading) {
    return <LoadingState label="Loading business developers…" />;
  }

  const pendingInvitations = (invitations.data ?? []).filter(
    (i: any) => getInvitationStatus(i, profiles.data) === 'pending',
  );

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <Stack.Screen options={{ title: 'Business Developers' }} />
      <View style={styles.header}>
        <View style={{ flex: 1 }}>
          <Text style={styles.title}>Business Developers</Text>
          <Text style={styles.subtitle}>
            {profiles.data?.length ?? 0} bizdevs · {pendingInvitations.length} pending invitations
          </Text>
        </View>
        <Pressable style={styles.inviteBtn} onPress={() => setInviteOpen(true)}>
          <Ionicons name="mail-outline" size={16} color="#fff" />
          <Text style={styles.inviteBtnText}>Invite</Text>
        </Pressable>
      </View>

      <ChipRow
        options={[
          { value: 'invitations', label: `Invitations (${invitations.data?.length ?? 0})` },
          { value: 'team', label: `Team (${profiles.data?.length ?? 0})` },
          { value: 'activity', label: 'Activity' },
        ]}
        value={tab}
        onChange={setTab}
      />

      <AdminErrorBox error={invitations.error ?? profiles.error} onRetry={() => { invitations.refetch(); profiles.refetch(); }} />

      {tab === 'invitations' ? (
        <View style={styles.list}>
          {(invitations.data ?? []).length === 0 ? (
            <Text style={styles.empty}>No invitations yet.</Text>
          ) : (
            (invitations.data ?? []).map((inv: any) => {
              const status = getInvitationStatus(inv, profiles.data);
              const actionable = status === 'pending' || status === 'expired';
              return (
                <View key={inv.id} style={styles.row}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.rowTitle}>{inv.email}</Text>
                    <Text style={styles.rowMeta}>
                      Sent {formatDateTime(inv.created_at)}
                      {inv.expires_at ? ` · expires ${formatDateTime(inv.expires_at)}` : ''}
                    </Text>
                  </View>
                  <StatusPill label={status} color={INV_STATUS_COLORS[status] ?? colors.textMuted} />
                  {actionable ? (
                    <View style={styles.rowActions}>
                      {status === 'pending' ? (
                        <Pressable
                          disabled={mutations.cancel.isPending}
                          onPress={() =>
                            mutations.cancel.mutate(inv.id, {
                              onSuccess: () => toast.show('success', 'Invitation cancelled'),
                              onError: (e: any) => toast.show('error', e?.message || 'Cancel failed'),
                            })
                          }
                        >
                          <Text style={styles.actionDanger}>Cancel</Text>
                        </Pressable>
                      ) : null}
                      <Pressable
                        disabled={mutations.resend.isPending}
                        onPress={() =>
                          mutations.resend.mutate(
                            { id: inv.id, email: inv.email },
                            {
                              onSuccess: () => toast.show('success', 'Invitation resent'),
                              onError: (e: any) => toast.show('error', e?.message || 'Resend failed'),
                            },
                          )
                        }
                      >
                        <Text style={styles.actionLink}>Resend</Text>
                      </Pressable>
                    </View>
                  ) : null}
                </View>
              );
            })
          )}
        </View>
      ) : null}

      {tab === 'team' ? (
        <View style={styles.list}>
          {(profiles.data ?? []).length === 0 ? (
            <Text style={styles.empty}>No business developers onboarded yet.</Text>
          ) : (
            (profiles.data ?? []).map((p: any) => (
              <View key={p.id} style={styles.row}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.rowTitle}>{p.full_name || p.email}</Text>
                  <Text style={styles.rowMeta}>
                    {p.email}
                    {p.bizdev_id ? ` · ${p.bizdev_id}` : ''}
                    {p.department ? ` · ${p.department}` : ''}
                  </Text>
                  <Text style={styles.rowMeta}>
                    Joined {formatDateTime(p.created_at)}
                    {(pendingDocs.data?.[p.user_id] ?? 0) > 0
                      ? ` · ${pendingDocs.data![p.user_id]} vendors pending docs`
                      : ''}
                  </Text>
                </View>
                <StatusPill
                  label={p.status || 'active'}
                  color={p.status === 'active' || !p.status ? '#16A34A' : '#B45309'}
                />
              </View>
            ))
          )}
        </View>
      ) : null}

      {tab === 'activity' ? (
        <View style={styles.list}>
          {activityLogs.isLoading ? (
            <ActivityIndicator color={colors.primary} />
          ) : (activityLogs.data ?? []).length === 0 ? (
            <Text style={styles.empty}>No bizdev activity recorded.</Text>
          ) : (
            (activityLogs.data ?? []).map((log: any) => (
              <View key={log.id} style={styles.row}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.rowTitle}>{eventPhrase(log.action)}</Text>
                  <Text style={styles.rowMeta}>
                    {formatDateTime(log.created_at)}
                    {log.resource_type ? ` · ${log.resource_type}` : ''}
                  </Text>
                </View>
              </View>
            ))
          )}
        </View>
      ) : null}

      <SheetModal visible={inviteOpen} onClose={() => setInviteOpen(false)} title="Invite business developer">
        <Text style={styles.sheetHint}>
          An invitation email with a signup link will be sent via the send-bizdev-invitation function.
        </Text>
        <TextInput
          style={styles.input}
          value={email}
          onChangeText={(t) => { setEmail(t); setEmailError(null); }}
          placeholder="bizdev@company.com"
          placeholderTextColor={colors.textFaint}
          autoCapitalize="none"
          keyboardType="email-address"
        />
        {emailError ? <Text style={styles.fieldError}>{emailError}</Text> : null}
        <Pressable
          style={[styles.sendBtn, (checking || mutations.send.isPending) && { opacity: 0.6 }]}
          disabled={checking || mutations.send.isPending}
          onPress={handleSendInvite}
        >
          {checking || mutations.send.isPending ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <Text style={styles.sendBtnText}>Send invitation</Text>
          )}
        </Pressable>
      </SheetModal>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { padding: spacing.md, paddingBottom: spacing.xl },
  header: { flexDirection: 'row', alignItems: 'center', marginBottom: spacing.sm },
  title: { ...typography.h2, fontWeight: '700', color: colors.text },
  subtitle: { ...typography.caption, color: colors.textMuted, marginTop: 2 },
  inviteBtn: {
    flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: colors.primary,
    paddingHorizontal: spacing.md, paddingVertical: spacing.sm, borderRadius: 8,
  },
  inviteBtnText: { color: '#fff', fontWeight: '600', ...typography.caption },
  list: { marginTop: spacing.md },
  empty: { color: colors.textMuted, ...typography.caption },
  row: {
    backgroundColor: colors.surface, borderRadius: 10, borderWidth: 1,
    borderColor: colors.border, padding: spacing.md, marginBottom: spacing.sm,
    flexDirection: 'row', alignItems: 'center', gap: spacing.sm,
  },
  rowTitle: { ...typography.caption, fontWeight: '600', color: colors.text },
  rowMeta: { ...typography.micro, color: colors.textMuted, marginTop: 2 },
  rowActions: { flexDirection: 'row', gap: spacing.md, marginLeft: spacing.xs },
  actionLink: { color: colors.primary, ...typography.caption, fontWeight: '600' },
  actionDanger: { color: colors.destructive, ...typography.caption, fontWeight: '600' },
  sheetHint: { ...typography.caption, color: colors.textMuted, marginBottom: spacing.md },
  input: {
    borderWidth: 1, borderColor: colors.border, borderRadius: 8,
    paddingHorizontal: spacing.md, paddingVertical: spacing.sm,
    ...typography.body, color: colors.text,
  },
  fieldError: { color: colors.destructive, ...typography.micro, marginTop: 4 },
  sendBtn: {
    backgroundColor: colors.primary, borderRadius: 8, alignItems: 'center',
    paddingVertical: spacing.sm + 2, marginTop: spacing.md,
  },
  sendBtnText: { color: '#fff', fontWeight: '600', ...typography.body },
});
