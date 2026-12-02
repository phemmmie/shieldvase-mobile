import React, { useMemo, useState } from 'react';
import {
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
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/api/supabase';
import { EmptyState, LoadingState } from '@/components/States';
import { Button } from '@/components/Button';
import { useToast } from '@/components/Toast';
import { colors, radius, spacing, typography } from '@/theme';

// Web parity: views/admin/settings/RolesPage.tsx + hooks/useAdminUsers —
// admin_profiles table with role display mapping + permission flags. The web
// Add/Edit dialogs are UI-only (unpersisted); mobile edits do persist
// admin_role + permissions on admin_profiles.
const ROLE_DISPLAY: Record<string, string> = {
  super_admin: 'Super Admin',
  admin: 'Admin',
  manager: 'Manager',
  support: 'Support',
  analyst: 'Analyst',
};
const ROLE_KEYS = ['all', 'super_admin', 'admin', 'manager', 'support', 'analyst'] as const;
const PERM_KEYS = ['read', 'write', 'delete', 'approve'] as const;

type AdminUser = {
  id: string;
  name: string;
  email: string;
  admin_role: string;
  roleDisplay: string;
  permissions: Record<string, boolean>;
  last_active: string | null;
};

const ago = (iso: string | null) => {
  if (!iso) return 'Never';
  const s = Math.floor((Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 60) return 'Now';
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  return `${Math.floor(s / 86400)}d ago`;
};

function useAdminUsers() {
  return useQuery({
    queryKey: ['adminUsers'],
    queryFn: async () => {
      const { data, error } = await supabase.from('admin_profiles').select('*').order('created_at', { ascending: false });
      if (error) throw error;
      return (data ?? []).map((p) => {
        const perms = typeof p.permissions === 'object' && p.permissions !== null ? p.permissions : {};
        return {
          id: p.id,
          name: p.full_name || 'Unknown User',
          email: p.email || 'user@shieldvase.io',
          admin_role: p.admin_role,
          roleDisplay: ROLE_DISPLAY[p.admin_role] || p.admin_role,
          permissions: {
            read: perms.read === true || perms.read !== false,
            write: perms.write === true,
            delete: perms.delete === true,
            approve: perms.approve === true,
          },
          last_active: p.last_active,
        } as AdminUser;
      });
    },
  });
}

export default function AdminRolesScreen() {
  const queryClient = useQueryClient();
  const { show } = useToast();
  const users = useAdminUsers();
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState<(typeof ROLE_KEYS)[number]>('all');
  const [editing, setEditing] = useState<AdminUser | null>(null);
  const [editRole, setEditRole] = useState('');
  const [editPerms, setEditPerms] = useState<Record<string, boolean>>({});

  const filtered = useMemo(() => {
    const q = search.toLowerCase();
    return (users.data ?? []).filter((u) => {
      const matchesSearch = !q || u.name.toLowerCase().includes(q) || u.email.toLowerCase().includes(q);
      const matchesRole = roleFilter === 'all' || u.admin_role === roleFilter;
      return matchesSearch && matchesRole;
    });
  }, [users.data, search, roleFilter]);

  const save = useMutation({
    mutationFn: async () => {
      if (!editing) return;
      const { error } = await supabase
        .from('admin_profiles')
        .update({ admin_role: editRole, permissions: editPerms })
        .eq('id', editing.id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['adminUsers'] });
      setEditing(null);
      show('success', 'Role updated');
    },
    onError: (e: Error) => show('error', e.message || 'Failed to update role'),
  });

  const openEdit = (u: AdminUser) => {
    setEditing(u);
    setEditRole(u.admin_role);
    setEditPerms(u.permissions);
  };

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <Stack.Screen options={{ title: 'Admin Roles' }} />
      <View style={styles.headerRow}>
        <Text style={styles.title}>Admin Roles & Permissions</Text>
        <Pressable style={styles.addBtn} onPress={() => show('info', 'Invite new admins from the web dashboard — user creation needs an edge function.')}>
          <Ionicons name="person-add-outline" size={16} color={colors.textOnPrimary} />
          <Text style={styles.addBtnText}>Add Role</Text>
        </Pressable>
      </View>

      <View style={styles.searchWrap}>
        <Ionicons name="search-outline" size={16} color={colors.textMuted} />
        <TextInput
          style={styles.searchInput}
          placeholder="Search admins…"
          placeholderTextColor={colors.textMuted}
          value={search}
          onChangeText={setSearch}
        />
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.chips}>
        {ROLE_KEYS.map((r) => (
          <Pressable key={r} style={[styles.chip, roleFilter === r && styles.chipOn]} onPress={() => setRoleFilter(r)}>
            <Text style={[styles.chipText, roleFilter === r && styles.chipTextOn]}>
              {r === 'all' ? 'All roles' : ROLE_DISPLAY[r]}
            </Text>
          </Pressable>
        ))}
      </ScrollView>

      {users.isLoading ? (
        <LoadingState label="Loading admin users…" />
      ) : filtered.length === 0 ? (
        <EmptyState title="No admins" hint="No admin users match the filters." />
      ) : (
        filtered.map((u) => (
          <Pressable key={u.id} style={styles.row} onPress={() => openEdit(u)}>
            <View style={styles.avatar}>
              <Text style={styles.avatarText}>{u.name.slice(0, 1).toUpperCase()}</Text>
            </View>
            <View style={{ flex: 1 }}>
              <View style={styles.rowTop}>
                <Text style={styles.rowName} numberOfLines={1}>{u.name}</Text>
                <View style={styles.roleBadge}><Text style={styles.roleBadgeText}>{u.roleDisplay}</Text></View>
              </View>
              <Text style={styles.rowSub} numberOfLines={1}>{u.email}</Text>
              <View style={styles.permRow}>
                {PERM_KEYS.map((p) => (
                  <View key={p} style={[styles.perm, u.permissions[p] ? styles.permOn : styles.permOff]}>
                    <Text style={[styles.permText, !u.permissions[p] && { opacity: 0.45 }]}>{p}</Text>
                  </View>
                ))}
              </View>
              <Text style={styles.rowMeta}>Last active: {ago(u.last_active)}</Text>
            </View>
            <Ionicons name="create-outline" size={17} color={colors.textMuted} />
          </Pressable>
        ))
      )}

      {/* Edit role modal — fields mirror web EditRoleDialog */}
      <Modal visible={!!editing} transparent animationType="fade" onRequestClose={() => setEditing(null)}>
        <Pressable style={styles.backdrop} onPress={() => setEditing(null)}>
          <Pressable style={styles.sheet} onPress={() => {}}>
            <Text style={styles.sheetTitle}>Edit Role</Text>
            <Text style={styles.sheetSubtitle}>Modify role and permissions for {editing?.name}.</Text>
            <Text style={styles.fieldLabel}>Role</Text>
            <View style={styles.roleWrap}>
              {ROLE_KEYS.filter((r) => r !== 'all').map((r) => (
                <Pressable key={r} style={[styles.chip, editRole === r && styles.chipOn]} onPress={() => setEditRole(r)}>
                  <Text style={[styles.chipText, editRole === r && styles.chipTextOn]}>{ROLE_DISPLAY[r]}</Text>
                </Pressable>
              ))}
            </View>
            {PERM_KEYS.map((p) => (
              <View key={p} style={styles.switchRow}>
                <Text style={styles.switchLabel}>{p.charAt(0).toUpperCase() + p.slice(1)}</Text>
                <Switch value={!!editPerms[p]} onValueChange={(v) => setEditPerms((e) => ({ ...e, [p]: v }))} />
              </View>
            ))}
            <View style={styles.formActions}>
              <Button title="Cancel" variant="secondary" onPress={() => setEditing(null)} />
              <Button title={save.isPending ? 'Saving…' : 'Save Changes'} onPress={() => save.mutate()} disabled={save.isPending} />
            </View>
          </Pressable>
        </Pressable>
      </Modal>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { padding: spacing.md, paddingBottom: spacing.xl },
  headerRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  title: { ...typography.h2, fontSize: 20, color: colors.text, flex: 1 },
  addBtn: {
    flexDirection: 'row', alignItems: 'center', gap: 4,
    backgroundColor: colors.primary, borderRadius: radius.md,
    paddingHorizontal: spacing.sm, paddingVertical: 8,
  },
  addBtnText: { color: colors.textOnPrimary, fontWeight: '700', fontSize: 12 },
  searchWrap: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.sm,
    backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border,
    borderRadius: radius.md, paddingHorizontal: spacing.sm, marginTop: spacing.md,
  },
  searchInput: { flex: 1, paddingVertical: 10, color: colors.text },
  chips: { flexGrow: 0, marginTop: spacing.sm },
  chip: {
    borderWidth: 1, borderColor: colors.border, borderRadius: radius.pill,
    paddingHorizontal: spacing.sm, paddingVertical: 6, marginRight: 6, backgroundColor: colors.surface,
  },
  chipOn: { backgroundColor: colors.primary, borderColor: colors.primary },
  chipText: { ...typography.caption, color: colors.textMuted },
  chipTextOn: { color: colors.textOnPrimary, fontWeight: '600' },
  row: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.sm,
    backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border,
    borderRadius: radius.md, padding: spacing.sm, marginTop: spacing.sm,
  },
  avatar: {
    width: 38, height: 38, borderRadius: 19, backgroundColor: colors.primarySoft,
    alignItems: 'center', justifyContent: 'center',
  },
  avatarText: { ...typography.bodyStrong, color: colors.primary },
  rowTop: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  rowName: { ...typography.bodyStrong, color: colors.text, flex: 1 },
  rowSub: { ...typography.caption, color: colors.textMuted },
  rowMeta: { ...typography.caption, fontSize: 11, color: colors.textMuted, marginTop: 3 },
  roleBadge: { backgroundColor: colors.primarySoft, borderRadius: radius.sm, paddingHorizontal: 6, paddingVertical: 2 },
  roleBadgeText: { ...typography.caption, fontSize: 11, color: colors.primary, fontWeight: '700' },
  permRow: { flexDirection: 'row', gap: 4, marginTop: 4 },
  perm: { borderRadius: radius.sm, paddingHorizontal: 5, paddingVertical: 1, borderWidth: 1 },
  permOn: { borderColor: colors.success, backgroundColor: colors.successSoft },
  permOff: { borderColor: colors.border, backgroundColor: colors.background },
  permText: { ...typography.caption, fontSize: 10, color: colors.text },
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' },
  sheet: {
    backgroundColor: colors.surface, borderTopLeftRadius: radius.lg, borderTopRightRadius: radius.lg,
    padding: spacing.md, maxHeight: '80%',
  },
  sheetTitle: { ...typography.h3, color: colors.text },
  sheetSubtitle: { ...typography.caption, color: colors.textMuted, marginBottom: spacing.sm },
  fieldLabel: { ...typography.caption, color: colors.textMuted, marginTop: spacing.sm, marginBottom: 4 },
  roleWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  switchRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 6 },
  switchLabel: { ...typography.body, color: colors.text },
  formActions: { flexDirection: 'row', justifyContent: 'flex-end', gap: spacing.sm, marginTop: spacing.md },
});
