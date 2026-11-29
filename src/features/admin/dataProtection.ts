import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/api/supabase';

// Web parity: views/admin/DataProtection.tsx — bizdev_field_permissions +
// bizdev_access_log + site_settings('vendor_privacy_notice'). None of these
// tables are in generated types on web either; `as any` is kept localised.

export interface BizdevFieldPermission {
  field_key: string;
  label: string | null;
  visible_to_bizdev: boolean;
}

export function useBizdevFieldPermissions() {
  return useQuery({
    queryKey: ['admin-bizdev-perms'],
    queryFn: async (): Promise<BizdevFieldPermission[]> => {
      const { data, error } = await (supabase.from as any)('bizdev_field_permissions')
        .select('*')
        .order('field_key');
      if (error) throw error;
      return (data || []) as BizdevFieldPermission[];
    },
  });
}

export function useToggleFieldPermission() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ key, visible }: { key: string; visible: boolean }) => {
      const { error } = await (supabase.from as any)('bizdev_field_permissions')
        .update({ visible_to_bizdev: visible, updated_at: new Date().toISOString() })
        .eq('field_key', key);
      if (error) throw error;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['admin-bizdev-perms'] }),
  });
}

export function useBulkFieldPermissions() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ keys, visible }: { keys: string[]; visible: boolean }) => {
      for (const key of keys) {
        const { error } = await (supabase.from as any)('bizdev_field_permissions')
          .update({ visible_to_bizdev: visible, updated_at: new Date().toISOString() })
          .eq('field_key', key);
        if (error) throw error;
      }
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['admin-bizdev-perms'] }),
  });
}

export interface AccessAttempt {
  id: string;
  bizdev_id: string;
  field_key: string | null;
  allowed: boolean;
  source: string | null;
  vendor_user_id: string | null;
  created_at: string;
  profile: { email?: string; full_name?: string };
  geo: {
    bizdev_id?: string;
    email?: string;
    full_name?: string;
    assigned_regions?: string[];
    city?: string;
    state?: string;
    country?: string;
    latitude?: number;
    longitude?: number;
  };
  vendor: { vendor_id?: string; contact_email?: string; business_name?: string };
}

export function useBizdevAccessLog() {
  return useQuery({
    queryKey: ['admin-bizdev-access-log'],
    queryFn: async (): Promise<AccessAttempt[]> => {
      const { data, error } = await (supabase.from as any)('bizdev_access_log')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(500);
      if (error) throw error;

      const ids = [...new Set<string>((data || []).map((a: any) => a.bizdev_id))];
      const [{ data: profs }, { data: bizdevs }] = await Promise.all([
        ids.length
          ? supabase.from('profiles').select('user_id, email, full_name').in('user_id', ids)
          : Promise.resolve({ data: [] as any[] }),
        ids.length
          ? (supabase.from('bizdev_profiles') as any)
              .select('user_id, bizdev_id, full_name, email, assigned_regions, latitude, longitude')
              .in('user_id', ids)
          : Promise.resolve({ data: [] as any[] }),
      ]);
      const vendorIds = [...new Set<string>((data || []).map((a: any) => a.vendor_user_id).filter(Boolean))];
      const { data: vendorRows } = vendorIds.length
        ? await supabase
            .from('vendor_profiles')
            .select('user_id, vendor_id, contact_email, business_name')
            .in('user_id', vendorIds)
        : { data: [] as any[] };

      const vmeta = new Map((vendorRows || []).map((v: any) => [v.user_id, v]));
      const meta = new Map((profs || []).map((p: any) => [p.user_id ?? p.id, p]));
      const geo = new Map((bizdevs || []).map((b: any) => [b.user_id, b]));

      return (data || []).map((a: any) => ({
        ...a,
        profile: meta.get(a.bizdev_id) || {},
        geo: geo.get(a.bizdev_id) || {},
        vendor: vmeta.get(a.vendor_user_id) || {},
      })) as AccessAttempt[];
    },
    staleTime: 30 * 1000,
  });
}

export function useVendorPrivacyNotice() {
  return useQuery({
    queryKey: ['site-vendor-privacy-notice'],
    queryFn: async (): Promise<string> => {
      const { data, error } = await supabase
        .from('site_settings')
        .select('setting_value')
        .eq('setting_key', 'vendor_privacy_notice')
        .maybeSingle();
      if (error) throw error;
      // Web stores a JSON-stringified string in setting_value.
      const raw = data?.setting_value;
      if (typeof raw === 'string') {
        try {
          return JSON.parse(raw);
        } catch {
          return raw;
        }
      }
      return '';
    },
  });
}

export function useSaveVendorPrivacyNotice(userId?: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (noticeText: string) => {
      const { error } = await supabase.from('site_settings').upsert(
        {
          setting_key: 'vendor_privacy_notice',
          setting_value: JSON.stringify(noticeText) as any,
          updated_by: userId ?? null,
        },
        { onConflict: 'setting_key' },
      );
      if (error) throw error;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['site-vendor-privacy-notice'] }),
  });
}
