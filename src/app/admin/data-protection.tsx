import React, { useMemo, useState } from 'react';
import {
  ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, View,
} from 'react-native';
import { Stack } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import {
  AdminErrorBox, ChipRow, SearchInput, StatusPill,
} from '@/features/admin/payments';
import {
  useBizdevAccessLog, useBizdevFieldPermissions, useBulkFieldPermissions,
  useSaveVendorPrivacyNotice, useToggleFieldPermission, useVendorPrivacyNotice,
} from '@/features/admin/dataProtection';
import { formatTs } from '@/utils/time';
import { useAuth } from '@/features/auth/AuthContext';
import { useToast } from '@/components/Toast';
import { colors, spacing, typography } from '@/theme';

// Web parity: views/admin/DataProtection.tsx — vendor-field permission matrix,
// privacy notice editor, and the bizdev access-attempt log.

const VERDICT_OPTIONS = [
  { value: 'all', label: 'All' },
  { value: 'visible', label: 'Visible only' },
  { value: 'hidden', label: 'Hidden only' },
] as const;

const OUTCOME_OPTIONS = [
  { value: 'all', label: 'All outcomes' },
  { value: 'true', label: 'Allowed' },
  { value: 'false', label: 'Denied' },
] as const;

export default function DataProtectionScreen() {
  const { user } = useAuth();
  const toast = useToast();

  const perms = useBizdevFieldPermissions();
  const attempts = useBizdevAccessLog();
  const toggle = useToggleFieldPermission();
  const bulk = useBulkFieldPermissions();

  const [permSearch, setPermSearch] = useState('');
  const [permVerdict, setPermVerdict] = useState('all');
  const [checked, setChecked] = useState<Set<string>>(new Set());

  const [filterBizdev, setFilterBizdev] = useState('all');
  const [filterField, setFilterField] = useState('all');
  const [filterVerdict, setFilterVerdict] = useState('all');
  const [expanded, setExpanded] = useState<string | null>(null);

  const notice = useVendorPrivacyNotice();
  const saveNotice = useSaveVendorPrivacyNotice(user?.id);
  // null = untouched; shown value falls back to the fetched setting so the
  // field pre-fills once the query resolves (no setState-in-effect).
  const [noticeDraft, setNoticeDraft] = useState<string | null>(null);
  const noticeText = noticeDraft ?? notice.data ?? '';

  const filteredPerms = useMemo(
    () =>
      (perms.data ?? []).filter(
        (p) =>
          (permVerdict === 'all' || permVerdict === 'visible' === p.visible_to_bizdev) &&
          (permSearch === '' ||
            (p.label || '').toLowerCase().includes(permSearch.toLowerCase()) ||
            p.field_key.includes(permSearch.toLowerCase())),
      ),
    [perms.data, permSearch, permVerdict],
  );

  const allChecked =
    filteredPerms.length > 0 && filteredPerms.every((p) => checked.has(p.field_key));

  const applyBulk = (visible: boolean) => {
    bulk.mutate(
      { keys: [...checked], visible },
      {
        onSuccess: () => { setChecked(new Set()); toast.show('success', 'Permissions updated'); },
        onError: (e: any) => toast.show('error', e?.message || 'Bulk update failed'),
      },
    );
  };

  const bizdevOptions = useMemo(
    () => [...new Map((attempts.data ?? []).map((a) => [a.bizdev_id, a])).values()],
    [attempts.data],
  );
  const fieldOptions = useMemo(
    () => [...new Set((attempts.data ?? []).map((a) => a.field_key).filter(Boolean))] as string[],
    [attempts.data],
  );
  const filteredAttempts = (attempts.data ?? []).filter(
    (a) =>
      (filterBizdev === 'all' || a.bizdev_id === filterBizdev) &&
      (filterField === 'all' || a.field_key === filterField) &&
      (filterVerdict === 'all' || String(a.allowed) === filterVerdict),
  );

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <Stack.Screen options={{ title: 'Data Protection' }} />
      <Text style={styles.title}>Data Protection</Text>
      <Text style={styles.subtitle}>Vendor fields visible to business developers + access audit</Text>

      <AdminErrorBox error={perms.error ?? attempts.error} onRetry={() => { perms.refetch(); attempts.refetch(); }} />

      <Text style={styles.sectionTitle}>Vendor fields visible to bizdevs</Text>
      <SearchInput value={permSearch} onChange={setPermSearch} placeholder="Search fields…" />
      <ChipRow options={VERDICT_OPTIONS as any} value={permVerdict} onChange={setPermVerdict} />

      <View style={styles.bulkRow}>
        <Pressable
          onPress={() =>
            setChecked(allChecked ? new Set() : new Set(filteredPerms.map((p) => p.field_key)))
          }
        >
          <Text style={styles.actionLink}>Select all ({filteredPerms.length})</Text>
        </Pressable>
        <View style={{ flexDirection: 'row', gap: spacing.md }}>
          <Pressable disabled={!checked.size || bulk.isPending} onPress={() => applyBulk(true)}>
            <Text style={[styles.actionLink, (!checked.size || bulk.isPending) && { opacity: 0.4 }]}>
              Set visible ({checked.size})
            </Text>
          </Pressable>
          <Pressable disabled={!checked.size || bulk.isPending} onPress={() => applyBulk(false)}>
            <Text style={[styles.actionLink, (!checked.size || bulk.isPending) && { opacity: 0.4 }]}>
              Set hidden ({checked.size})
            </Text>
          </Pressable>
        </View>
      </View>

      {perms.isLoading ? (
        <ActivityIndicator color={colors.primary} style={{ marginTop: spacing.md }} />
      ) : filteredPerms.length === 0 ? (
        <Text style={styles.empty}>No fields match.</Text>
      ) : (
        filteredPerms.map((p) => (
          <Pressable
            key={p.field_key}
            style={styles.permRow}
            onPress={() =>
              toggle.mutate({ key: p.field_key, visible: !p.visible_to_bizdev })
            }
            onLongPress={() =>
              setChecked((prev) => {
                const n = new Set(prev);
                if (n.has(p.field_key)) n.delete(p.field_key); else n.add(p.field_key);
                return n;
              })
            }
          >
            <Ionicons
              name={checked.has(p.field_key) ? 'checkbox' : 'square-outline'}
              size={18}
              color={checked.has(p.field_key) ? colors.primary : colors.textFaint}
            />
            <View style={{ flex: 1 }}>
              <Text style={styles.permLabel}>{p.label || p.field_key}</Text>
              <Text style={styles.permKey}>{p.field_key}</Text>
            </View>
            <StatusPill
              label={p.visible_to_bizdev ? 'visible' : 'hidden'}
              color={p.visible_to_bizdev ? '#16A34A' : colors.textMuted}
            />
          </Pressable>
        ))
      )}

      <Text style={styles.sectionTitle}>Vendor privacy notice</Text>
      <Text style={styles.hint}>Shown on the vendor dashboard + storefront.</Text>
      <TextInput
        style={[styles.input, styles.multiline]}
        value={noticeText}
        onChangeText={setNoticeDraft}
        multiline
        placeholderTextColor={colors.textFaint}
      />
      <Pressable
        style={[styles.saveBtn, saveNotice.isPending && { opacity: 0.6 }]}
        disabled={saveNotice.isPending}
        onPress={() =>
          saveNotice.mutate(noticeText, {
            onSuccess: () => toast.show('success', 'Notice saved'),
            onError: (e: any) => toast.show('error', e?.message || 'Save failed'),
          })
        }
      >
        {saveNotice.isPending ? <ActivityIndicator color="#fff" /> : <Text style={styles.saveBtnText}>Save notice</Text>}
      </Pressable>

      <Text style={styles.sectionTitle}>BizDev access attempts</Text>
      <ChipRow
        options={[
          { value: 'all', label: 'All bizdevs' },
          ...bizdevOptions.map((a) => ({
            value: a.bizdev_id,
            label: a.geo?.full_name || a.profile?.full_name || a.profile?.email || a.bizdev_id.slice(0, 8),
          })),
        ]}
        value={filterBizdev}
        onChange={setFilterBizdev}
      />
      <ChipRow
        options={[{ value: 'all', label: 'All fields' }, ...fieldOptions.map((f) => ({ value: f, label: f }))]}
        value={filterField}
        onChange={setFilterField}
      />
      <ChipRow options={OUTCOME_OPTIONS as any} value={filterVerdict} onChange={setFilterVerdict} />

      {filteredAttempts.length === 0 ? (
        <Text style={styles.empty}>No attempts match the filters.</Text>
      ) : (
        filteredAttempts.map((a) => (
          <Pressable
            key={a.id}
            style={styles.attemptRow}
            onPress={() => setExpanded(expanded === a.id ? null : a.id)}
          >
            <View style={{ flex: 1 }}>
              <Text style={styles.attemptName}>
                {a.geo?.bizdev_id || a.profile?.full_name || 'BizDev'}
              </Text>
              <Text style={styles.attemptMeta}>{a.geo?.email || a.profile?.email || a.bizdev_id.slice(0, 8)}</Text>
            </View>
            <Text style={styles.attemptField}>{a.field_key || '—'}</Text>
            <StatusPill
              label={a.allowed ? 'allowed' : 'denied'}
              color={a.allowed ? '#16A34A' : '#DC2626'}
            />
            <Text style={styles.attemptTime}>{formatTs(a.created_at)}</Text>
            {expanded === a.id ? (
              <View style={styles.attemptDetail}>
                <Text style={styles.detailLine}>Email: {a.geo?.email || a.profile?.email || '—'}</Text>
                <Text style={styles.detailLine}>BizDev ID: {a.geo?.bizdev_id || a.bizdev_id}</Text>
                <Text style={styles.detailLine}>Field: {a.field_key || '—'}</Text>
                <Text style={styles.detailLine}>Source: {a.source || '—'}</Text>
                <Text style={styles.detailLine}>
                  Vendor:{' '}
                  {a.vendor_user_id
                    ? `${a.vendor?.vendor_id || a.vendor_user_id}${a.vendor?.contact_email ? ` (${a.vendor.contact_email})` : ''}`
                    : '—'}
                </Text>
                <Text style={styles.detailLine}>
                  Location:{' '}
                  {[a.geo?.city, a.geo?.state, a.geo?.country].filter(Boolean).join(', ') ||
                    (a.geo?.assigned_regions || []).join(', ') ||
                    '—'}
                </Text>
                <Text style={styles.detailLine}>
                  Coordinates:{' '}
                  {a.geo?.latitude != null && a.geo?.longitude != null
                    ? `${Number(a.geo.latitude).toFixed(4)}, ${Number(a.geo.longitude).toFixed(4)}`
                    : '—'}
                </Text>
              </View>
            ) : null}
          </Pressable>
        ))
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { padding: spacing.md, paddingBottom: spacing.xl },
  title: { ...typography.h2, fontWeight: '700', color: colors.text },
  subtitle: { ...typography.caption, color: colors.textMuted, marginBottom: spacing.md },
  sectionTitle: { ...typography.body, fontWeight: '700', color: colors.text, marginTop: spacing.lg, marginBottom: spacing.sm },
  hint: { ...typography.micro, color: colors.textMuted, marginBottom: spacing.sm },
  empty: { color: colors.textMuted, ...typography.caption, marginTop: spacing.sm },
  bulkRow: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    marginTop: spacing.sm,
  },
  actionLink: { color: colors.primary, ...typography.caption, fontWeight: '600' },
  permRow: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.sm,
    paddingVertical: spacing.sm, borderBottomWidth: 1, borderBottomColor: colors.border,
  },
  permLabel: { ...typography.caption, fontWeight: '600', color: colors.text },
  permKey: { ...typography.micro, color: colors.textMuted, fontVariant: ['tabular-nums'] },
  input: {
    borderWidth: 1, borderColor: colors.border, borderRadius: 8,
    paddingHorizontal: spacing.md, paddingVertical: spacing.sm,
    ...typography.body, color: colors.text, backgroundColor: colors.surface,
  },
  multiline: { minHeight: 72, textAlignVertical: 'top' },
  saveBtn: {
    backgroundColor: colors.primary, borderRadius: 8, alignItems: 'center',
    paddingVertical: spacing.sm + 2, marginTop: spacing.sm,
  },
  saveBtnText: { color: '#fff', fontWeight: '600' },
  attemptRow: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.sm, flexWrap: 'wrap',
    paddingVertical: spacing.sm, borderBottomWidth: 1, borderBottomColor: colors.border,
  },
  attemptName: { ...typography.caption, fontWeight: '600', color: colors.text },
  attemptMeta: { ...typography.micro, color: colors.textMuted },
  attemptField: { ...typography.micro, color: colors.textMuted, fontVariant: ['tabular-nums'] },
  attemptTime: { ...typography.micro, color: colors.textFaint },
  attemptDetail: {
    width: '100%', marginTop: spacing.xs, backgroundColor: colors.background,
    borderRadius: 8, padding: spacing.sm,
  },
  detailLine: { ...typography.micro, color: colors.textMuted, marginTop: 2 },
});
