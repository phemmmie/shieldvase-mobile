import React, { useMemo, useState } from 'react';
import {
  ActivityIndicator, Alert, Pressable, ScrollView, StyleSheet,
  Switch, Text, TextInput, View,
} from 'react-native';
import { Stack } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import * as DocumentPicker from 'expo-document-picker';
import {
  AdminErrorBox, ChipRow, SearchInput, SheetModal, StatusPill,
} from '@/features/admin/payments';
import {
  getInitials, hasFieldErrors, ORG_LABELS, TEAM_ORGS, TEAM_STATUSES,
  useAdminTeamMembers, useTeamMemberMutations, validatePhotoFile,
  validateTeamMember, type TeamFieldErrors, type TeamMemberRow,
  type TeamMemberUpsert, type TeamOrg,
} from '@/features/admin/team';
import { formatTs } from '@/utils/time';
import { useAuth } from '@/features/auth/AuthContext';
import { useToast } from '@/components/Toast';
import { LoadingState } from '@/components/States';
import { colors, spacing, typography } from '@/theme';

// Web parity: views/admin/TeamManagement.tsx — public /about team profiles
// (team_members), with publish/draft/archive lifecycle + delete.

const STATUS_COLORS: Record<string, string> = {
  published: '#16A34A',
  draft: '#B45309',
  archived: colors.textMuted,
};

const ORG_OPTIONS = [
  { value: 'all', label: 'All organisations' },
  { value: 'optiforge', label: 'OptiForge' },
  { value: 'shieldvase', label: 'ShieldVase' },
] as const;

const STATUS_OPTIONS = [
  { value: 'all', label: 'All statuses' },
  { value: 'published', label: 'Published' },
  { value: 'draft', label: 'Draft' },
  { value: 'archived', label: 'Archived' },
] as const;

const emptyForm = (): TeamMemberUpsert => ({
  name: '', role: '', role_verified: false,
  organisations: ['optiforge'], affiliation_verified: false,
  department: '', bio: '', extended_bio: '',
  expertise: [], linkedin_url: '', portfolio_url: '',
  display_order: 0, status: 'draft', photo_url: null,
});

const rowToForm = (m: TeamMemberRow): TeamMemberUpsert => ({
  id: m.id, name: m.name, role: m.role,
  role_verified: m.role_verified, organisations: m.organisations,
  affiliation_verified: m.affiliation_verified, department: m.department,
  bio: m.bio ?? '', extended_bio: m.extended_bio ?? '',
  expertise: m.expertise, linkedin_url: m.linkedin_url ?? '',
  portfolio_url: m.portfolio_url ?? '', display_order: m.display_order,
  status: m.status, photo_url: m.photo_url,
});

export default function TeamManagementScreen() {
  const { user } = useAuth();
  const toast = useToast();
  const { data: members = [], isLoading, error, refetch } = useAdminTeamMembers();
  const { setStatus, remove } = useTeamMemberMutations(user?.id);

  const [search, setSearch] = useState('');
  const [orgFilter, setOrgFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [editing, setEditing] = useState<TeamMemberRow | null>(null);
  const [creating, setCreating] = useState(false);

  const filtered = useMemo(
    () =>
      members.filter((m) => {
        const q = search.trim().toLowerCase();
        return (
          (!q ||
            m.name.toLowerCase().includes(q) ||
            m.role.toLowerCase().includes(q) ||
            m.department.toLowerCase().includes(q)) &&
          (orgFilter === 'all' || m.organisations.includes(orgFilter)) &&
          (statusFilter === 'all' || m.status === statusFilter)
        );
      }),
    [members, search, orgFilter, statusFilter],
  );

  const confirmDelete = (m: TeamMemberRow) =>
    Alert.alert(
      `Delete ${m.name}?`,
      'This permanently removes the profile and its uploaded photo. Archive instead to keep the record.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: () =>
            remove.mutate(m, {
              onSuccess: () => toast.show('success', 'Profile deleted'),
              onError: (e: any) => toast.show('error', e?.message || 'Delete failed'),
            }),
        },
      ],
    );

  if (isLoading) return <LoadingState label="Loading team profiles…" />;

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <Stack.Screen options={{ title: 'Team Profiles' }} />
      <View style={styles.header}>
        <View style={{ flex: 1 }}>
          <Text style={styles.title}>Team Profiles</Text>
          <Text style={styles.subtitle}>People shown on the public About page</Text>
        </View>
        <Pressable style={styles.newBtn} onPress={() => setCreating(true)}>
          <Ionicons name="add" size={16} color="#fff" />
          <Text style={styles.newBtnText}>New</Text>
        </Pressable>
      </View>

      <SearchInput value={search} onChange={setSearch} placeholder="Search name, title, or department…" />
      <ChipRow options={ORG_OPTIONS as any} value={orgFilter} onChange={setOrgFilter} />
      <ChipRow options={STATUS_OPTIONS as any} value={statusFilter} onChange={setStatusFilter} />

      <AdminErrorBox error={error} onRetry={() => refetch()} />

      {filtered.length === 0 ? (
        <Text style={styles.empty}>No team profiles found — adjust filters or create a new profile.</Text>
      ) : (
        filtered.map((m) => (
          <View key={m.id} style={styles.card}>
            <View style={styles.cardHeader}>
              <View style={styles.avatar}>
                <Text style={styles.avatarText}>{getInitials(m.name)}</Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.name}>{m.name}</Text>
                <Text style={styles.meta}>
                  {m.role}{!m.role_verified ? ' · unverified' : ''}
                </Text>
                <Text style={styles.meta}>
                  {m.organisations.map((o) => ORG_LABELS[o as TeamOrg] ?? o).join(' + ')}
                  {m.department ? ` · ${m.department}` : ''}
                  {!m.affiliation_verified ? ' · pending affiliation' : ''}
                </Text>
              </View>
              <StatusPill label={m.status} color={STATUS_COLORS[m.status]} />
            </View>
            <View style={styles.actions}>
              <Pressable style={styles.action} onPress={() => setEditing(m)}>
                <Ionicons name="pencil-outline" size={14} color={colors.primary} />
                <Text style={styles.actionText}>Edit</Text>
              </Pressable>
              {m.status !== 'published' ? (
                <Pressable
                  style={styles.action}
                  onPress={() =>
                    setStatus.mutate({ id: m.id, status: 'published' }, {
                      onSuccess: () => toast.show('success', 'Profile published'),
                      onError: (e: any) => toast.show('error', e?.message || 'Update failed'),
                    })
                  }
                >
                  <Ionicons name="eye-outline" size={14} color="#16A34A" />
                  <Text style={[styles.actionText, { color: '#16A34A' }]}>Publish</Text>
                </Pressable>
              ) : (
                <Pressable
                  style={styles.action}
                  onPress={() =>
                    setStatus.mutate({ id: m.id, status: 'draft' }, {
                      onSuccess: () => toast.show('success', 'Profile moved to draft'),
                      onError: (e: any) => toast.show('error', e?.message || 'Update failed'),
                    })
                  }
                >
                  <Ionicons name="eye-off-outline" size={14} color="#B45309" />
                  <Text style={[styles.actionText, { color: '#B45309' }]}>Unpublish</Text>
                </Pressable>
              )}
              {m.status !== 'archived' ? (
                <Pressable
                  style={styles.action}
                  onPress={() =>
                    setStatus.mutate({ id: m.id, status: 'archived' }, {
                      onSuccess: () => toast.show('success', 'Profile archived'),
                      onError: (e: any) => toast.show('error', e?.message || 'Update failed'),
                    })
                  }
                >
                  <Ionicons name="archive-outline" size={14} color={colors.textMuted} />
                  <Text style={styles.actionText}>Archive</Text>
                </Pressable>
              ) : null}
              <Pressable style={styles.action} onPress={() => confirmDelete(m)}>
                <Ionicons name="trash-outline" size={14} color={colors.destructive} />
                <Text style={[styles.actionText, { color: colors.destructive }]}>Delete</Text>
              </Pressable>
            </View>
            <Text style={styles.orderMeta}>Order {m.display_order} · updated {formatTs(m.updated_at, false)}</Text>
          </View>
        ))
      )}

      <Text style={styles.footnote}>
        Published profiles appear publicly on /about. Drafts and archived profiles are hidden.
      </Text>

      <TeamMemberEditor
        key={editing?.id ?? (creating ? 'new' : 'closed')}
        member={editing}
        open={!!editing || creating}
        onClose={() => { setEditing(null); setCreating(false); }}
      />
    </ScrollView>
  );
}

function Field({
  label, error, children,
}: { label: string; error?: string; children: React.ReactNode }) {
  return (
    <View style={{ marginTop: spacing.md }}>
      <Text style={styles.fieldLabel}>{label}</Text>
      {children}
      {error ? <Text style={styles.fieldError}>{error}</Text> : null}
    </View>
  );
}

function TeamMemberEditor({
  member, open, onClose,
}: { member: TeamMemberRow | null; open: boolean; onClose: () => void }) {
  const { user } = useAuth();
  const toast = useToast();
  const { upsert, uploadPhoto, deletePhotoFile } = useTeamMemberMutations(user?.id);

  // Keyed remount per member (mirrors web dialog mount): initializers run
  // fresh each time the sheet opens for a different profile.
  const [form, setForm] = useState<TeamMemberUpsert>(() => (member ? rowToForm(member) : emptyForm()));
  const [expertiseText, setExpertiseText] = useState(() => (member?.expertise || []).join(', '));
  const [errors, setErrors] = useState<TeamFieldErrors>({});
  const [photo, setPhoto] = useState<{ uri: string; name?: string; mimeType?: string; size?: number } | null>(null);
  const [removePhoto, setRemovePhoto] = useState(false);
  const [saving, setSaving] = useState(false);

  const set = <K extends keyof TeamMemberUpsert>(key: K, value: TeamMemberUpsert[K]) =>
    setForm((f) => ({ ...f, [key]: value }));

  const toggleOrg = (org: TeamOrg) =>
    set(
      'organisations',
      form.organisations.includes(org)
        ? form.organisations.filter((o) => o !== org)
        : [...form.organisations, org],
    );

  const pickPhoto = async () => {
    const res = await DocumentPicker.getDocumentAsync({ type: ['image/jpeg', 'image/png', 'image/webp'], copyToCacheDirectory: true });
    if (res.canceled || !res.assets?.length) return;
    const asset = res.assets[0];
    const problem = validatePhotoFile({ mimeType: asset.mimeType, size: asset.size });
    if (problem) {
      setErrors((e) => ({ ...e, photo: problem }));
      return;
    }
    setErrors((e) => ({ ...e, photo: undefined }));
    setPhoto({ uri: asset.uri, name: asset.name, mimeType: asset.mimeType, size: asset.size });
    setRemovePhoto(false);
  };

  const handleSave = async () => {
    const input = {
      ...form,
      expertise: expertiseText.split(',').map((t) => t.trim()).filter(Boolean),
    };
    const fieldErrors = validateTeamMember(input);
    if (hasFieldErrors(fieldErrors)) {
      setErrors(fieldErrors);
      toast.show('error', 'Fix validation errors before saving.');
      return;
    }
    setErrors({});
    setSaving(true);
    try {
      const memberId = form.id ?? `${Date.now()}`;
      let photo_url: string | null | undefined = form.photo_url ?? null;

      if (photo) {
        photo_url = await uploadPhoto(memberId, photo);
        if (member?.photo_url && member.photo_url !== photo_url) {
          await deletePhotoFile(member.photo_url).catch(() => undefined);
        }
      } else if (removePhoto && member?.photo_url) {
        await deletePhotoFile(member.photo_url).catch(() => undefined);
        photo_url = null;
      }

      await upsert.mutateAsync({ ...input, id: form.id, photo_url });
      toast.show('success', 'Team profile saved.');
      onClose();
    } catch (e: any) {
      toast.show('error', e?.message || 'Could not save profile.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <SheetModal visible={open} onClose={onClose} title={member ? `Edit ${member.name}` : 'New team profile'}>
      <Field label="Full name" error={errors.name}>
        <TextInput style={styles.input} value={form.name} onChangeText={(t) => set('name', t)} placeholderTextColor={colors.textFaint} />
      </Field>
      <Field label="Professional title" error={errors.role}>
        <TextInput style={styles.input} value={form.role} onChangeText={(t) => set('role', t)} placeholderTextColor={colors.textFaint} />
      </Field>
      <View style={styles.switchRow}>
        <Text style={styles.fieldLabel}>Role verified</Text>
        <Switch value={form.role_verified} onValueChange={(v) => set('role_verified', v)} trackColor={{ true: colors.primary }} />
      </View>

      <Field label="Organisations" error={errors.organisations}>
        <View style={styles.orgRow}>
          {TEAM_ORGS.map((o) => (
            <Pressable
              key={o}
              style={[styles.orgChip, form.organisations.includes(o) && styles.orgChipActive]}
              onPress={() => toggleOrg(o)}
            >
              <Text style={[styles.orgChipText, form.organisations.includes(o) && styles.orgChipTextActive]}>
                {ORG_LABELS[o]}
              </Text>
            </Pressable>
          ))}
        </View>
      </Field>
      <View style={styles.switchRow}>
        <Text style={styles.fieldLabel}>Affiliation verified</Text>
        <Switch value={form.affiliation_verified} onValueChange={(v) => set('affiliation_verified', v)} trackColor={{ true: colors.primary }} />
      </View>

      <Field label="Department" error={errors.department}>
        <TextInput style={styles.input} value={form.department} onChangeText={(t) => set('department', t)} placeholderTextColor={colors.textFaint} />
      </Field>
      <Field label="Short bio (≤500 chars)" error={errors.bio}>
        <TextInput style={[styles.input, styles.multiline]} value={form.bio ?? ''} onChangeText={(t) => set('bio', t)} multiline placeholderTextColor={colors.textFaint} />
      </Field>
      <Field label="Extended bio (≤4000 chars)" error={errors.extended_bio}>
        <TextInput style={[styles.input, styles.multiline]} value={form.extended_bio ?? ''} onChangeText={(t) => set('extended_bio', t)} multiline placeholderTextColor={colors.textFaint} />
      </Field>
      <Field label="Expertise (comma-separated)" error={errors.expertise}>
        <TextInput style={styles.input} value={expertiseText} onChangeText={setExpertiseText} placeholder="e.g. Logistics, Procurement" placeholderTextColor={colors.textFaint} />
      </Field>
      <Field label="LinkedIn URL" error={errors.linkedin_url}>
        <TextInput style={styles.input} value={form.linkedin_url ?? ''} onChangeText={(t) => set('linkedin_url', t)} autoCapitalize="none" keyboardType="url" placeholderTextColor={colors.textFaint} />
      </Field>
      <Field label="Portfolio URL" error={errors.portfolio_url}>
        <TextInput style={styles.input} value={form.portfolio_url ?? ''} onChangeText={(t) => set('portfolio_url', t)} autoCapitalize="none" keyboardType="url" placeholderTextColor={colors.textFaint} />
      </Field>
      <Field label="Display order" error={errors.display_order}>
        <TextInput
          style={styles.input}
          value={String(form.display_order)}
          onChangeText={(t) => set('display_order', parseInt(t, 10) || 0)}
          keyboardType="number-pad"
          placeholderTextColor={colors.textFaint}
        />
      </Field>

      <Field label="Photo" error={errors.photo}>
        <View style={styles.orgRow}>
          <Pressable style={styles.photoBtn} onPress={pickPhoto}>
            <Ionicons name="cloud-upload-outline" size={14} color={colors.primary} />
            <Text style={styles.photoBtnText}>{photo ? photo.name : form.photo_url ? 'Replace photo' : 'Pick image'}</Text>
          </Pressable>
          {(photo || form.photo_url) ? (
            <Pressable
              style={styles.photoBtn}
              onPress={() => { setPhoto(null); setRemovePhoto(true); }}
            >
              <Ionicons name="trash-outline" size={14} color={colors.destructive} />
              <Text style={[styles.photoBtnText, { color: colors.destructive }]}>Remove</Text>
            </Pressable>
          ) : null}
        </View>
      </Field>

      <Field label="Status" error={errors.status}>
        <View style={styles.orgRow}>
          {TEAM_STATUSES.map((s) => (
            <Pressable
              key={s}
              style={[styles.orgChip, form.status === s && styles.orgChipActive]}
              onPress={() => set('status', s)}
            >
              <Text style={[styles.orgChipText, form.status === s && styles.orgChipTextActive]}>{s}</Text>
            </Pressable>
          ))}
        </View>
      </Field>

      <Pressable style={[styles.saveBtn, saving && { opacity: 0.6 }]} disabled={saving} onPress={handleSave}>
        {saving ? <ActivityIndicator color="#fff" /> : <Text style={styles.saveBtnText}>Save profile</Text>}
      </Pressable>
    </SheetModal>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { padding: spacing.md, paddingBottom: spacing.xl },
  header: { flexDirection: 'row', alignItems: 'center', marginBottom: spacing.sm },
  title: { ...typography.h2, fontWeight: '700', color: colors.text },
  subtitle: { ...typography.caption, color: colors.textMuted, marginTop: 2 },
  newBtn: {
    flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: colors.primary,
    paddingHorizontal: spacing.md, paddingVertical: spacing.sm, borderRadius: 8,
  },
  newBtnText: { color: '#fff', fontWeight: '600', ...typography.caption },
  empty: { color: colors.textMuted, ...typography.caption, marginTop: spacing.md },
  card: {
    backgroundColor: colors.surface, borderRadius: 10, borderWidth: 1,
    borderColor: colors.border, padding: spacing.md, marginTop: spacing.md,
  },
  cardHeader: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  avatar: {
    width: 36, height: 36, borderRadius: 18, backgroundColor: colors.primary + '1A',
    alignItems: 'center', justifyContent: 'center',
  },
  avatarText: { color: colors.primary, fontWeight: '700', ...typography.micro },
  name: { ...typography.caption, fontWeight: '700', color: colors.text },
  meta: { ...typography.micro, color: colors.textMuted, marginTop: 2 },
  actions: { flexDirection: 'row', gap: spacing.md, marginTop: spacing.sm, flexWrap: 'wrap' },
  action: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  actionText: { ...typography.micro, color: colors.primary, fontWeight: '600' },
  orderMeta: { ...typography.micro, color: colors.textFaint, marginTop: spacing.sm },
  footnote: { ...typography.micro, color: colors.textMuted, marginTop: spacing.lg },
  fieldLabel: { ...typography.caption, fontWeight: '600', color: colors.text, marginBottom: 4 },
  fieldError: { ...typography.micro, color: colors.destructive, marginTop: 2 },
  input: {
    borderWidth: 1, borderColor: colors.border, borderRadius: 8,
    paddingHorizontal: spacing.md, paddingVertical: spacing.sm,
    ...typography.body, color: colors.text, backgroundColor: colors.surface,
  },
  multiline: { minHeight: 72, textAlignVertical: 'top' },
  switchRow: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    marginTop: spacing.md,
  },
  orgRow: { flexDirection: 'row', gap: spacing.sm, flexWrap: 'wrap' },
  orgChip: {
    borderWidth: 1, borderColor: colors.border, borderRadius: 16,
    paddingHorizontal: spacing.md, paddingVertical: 6,
  },
  orgChipActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  orgChipText: { ...typography.caption, color: colors.text },
  orgChipTextActive: { color: '#fff' },
  photoBtn: {
    flexDirection: 'row', alignItems: 'center', gap: 6, borderWidth: 1,
    borderColor: colors.border, borderRadius: 8, padding: spacing.sm,
  },
  photoBtnText: { ...typography.micro, color: colors.primary, fontWeight: '600' },
  saveBtn: {
    backgroundColor: colors.primary, borderRadius: 8, alignItems: 'center',
    paddingVertical: spacing.sm + 2, marginTop: spacing.lg, marginBottom: spacing.md,
  },
  saveBtnText: { color: '#fff', fontWeight: '600', ...typography.body },
});
