import { useMutation, useQuery, useQueryClient, type UseQueryResult } from '@tanstack/react-query';
import { supabase } from '@/api/supabase';
import { checkVendorGeoMatch, type GeoMatchStatus } from './geo';
import { usePaginatedQuery, type PaginatedResult } from './paginated';

// Web parity: hooks/admin/useAdminBizDevAnalytics.ts
export interface BizDevWithVendors {
  id: string;
  bizdevId: string | null;
  userId: string;
  fullName: string;
  email: string;
  department: string | null;
  status: string | null;
  phone: string | null;
  createdAt: string | null;
  onboardedVendorsCount: number;
  vendors: BizDevVendor[];
  totalProducts: number;
  activeProducts: number;
  categoryDistribution: Record<string, number>;
  vendorsWithGeoCaptured: number;
  vendorsGeoMatch: number;
  vendorsGeoMismatch: number;
}

export interface BizDevVendor {
  id: string;
  userId: string;
  businessName: string;
  businessCategory: string | null;
  contactEmail: string;
  city: string | null;
  state: string | null;
  country: string | null;
  verificationStatus: string;
  onboardingType: string;
  assignedAt: string | null;
  createdAt: string;
  productCount: number;
  activeProductCount: number;
  categoryBreakdown: Record<string, number>;
  latitude: number | null;
  longitude: number | null;
  geoStatus: GeoMatchStatus;
  geoDistanceKm: number | null;
}

export const useAdminBizDevAnalytics = () => {
  return useQuery({
    queryKey: ['admin-bizdev-analytics'],
    queryFn: async (): Promise<BizDevWithVendors[]> => {
      const { data: bizdevProfiles, error: bizdevError } = await supabase
        .from('bizdev_profiles')
        .select('*')
        .order('created_at', { ascending: false });

      if (bizdevError) throw bizdevError;
      if (!bizdevProfiles || bizdevProfiles.length === 0) return [];

      const bizdevUserIds = bizdevProfiles.map((b) => b.user_id);

      const { data: vendors, error: vendorError } = await supabase
        .from('vendor_profiles')
        .select(
          'id, user_id, business_name, business_category, contact_email, city, state, country, verification_status, onboarding_type, assigned_bizdev_id, assigned_at, created_at, latitude, longitude',
        )
        .in('assigned_bizdev_id', bizdevUserIds);

      if (vendorError) throw vendorError;

      const vendorUserIds = (vendors || []).map((v) => v.user_id);

      let products: any[] = [];
      if (vendorUserIds.length > 0) {
        const { data: prods } = await supabase
          .from('vendor_products')
          .select(
            'id, vendor_id, status, unified_products!unified_product_id(category_id, categories:category_id(name))',
          )
          .in('vendor_id', vendorUserIds);
        products = prods || [];
      }

      const vendorProductMap: Record<
        string,
        { total: number; active: number; categories: Record<string, number> }
      > = {};
      products.forEach((p) => {
        if (!vendorProductMap[p.vendor_id]) {
          vendorProductMap[p.vendor_id] = { total: 0, active: 0, categories: {} };
        }
        vendorProductMap[p.vendor_id].total++;
        if (p.status === 'active') vendorProductMap[p.vendor_id].active++;
        const catName = (p.unified_products as any)?.categories?.name || 'Uncategorized';
        vendorProductMap[p.vendor_id].categories[catName] =
          (vendorProductMap[p.vendor_id].categories[catName] || 0) + 1;
      });

      const result: BizDevWithVendors[] = bizdevProfiles.map((bp) => {
        const assignedVendors = (vendors || []).filter(
          (v) => v.assigned_bizdev_id === bp.user_id,
        );

        const vendorList: BizDevVendor[] = assignedVendors.map((v) => {
          const stats = vendorProductMap[v.user_id] || { total: 0, active: 0, categories: {} };
          const geo = checkVendorGeoMatch({
            country: v.country,
            state: v.state,
            latitude: v.latitude,
            longitude: v.longitude,
          });
          return {
            id: v.id,
            userId: v.user_id,
            businessName: v.business_name || 'Unknown',
            businessCategory: v.business_category,
            contactEmail: v.contact_email || '',
            city: v.city,
            state: v.state,
            country: v.country,
            verificationStatus: v.verification_status || 'pending',
            onboardingType: v.onboarding_type || 'self',
            assignedAt: v.assigned_at,
            createdAt: v.created_at,
            productCount: stats.total,
            activeProductCount: stats.active,
            categoryBreakdown: stats.categories,
            latitude: v.latitude,
            longitude: v.longitude,
            geoStatus: geo.status,
            geoDistanceKm: geo.distanceKm,
          };
        });

        const totalProducts = vendorList.reduce((sum, v) => sum + v.productCount, 0);
        const activeProducts = vendorList.reduce((sum, v) => sum + v.activeProductCount, 0);
        const categoryDist: Record<string, number> = {};
        vendorList.forEach((v) => {
          Object.entries(v.categoryBreakdown).forEach(([cat, count]) => {
            categoryDist[cat] = (categoryDist[cat] || 0) + count;
          });
        });

        return {
          id: bp.id,
          bizdevId: bp.bizdev_id || null,
          userId: bp.user_id,
          fullName: bp.full_name || 'N/A',
          email: bp.email || 'N/A',
          department: bp.department,
          status: bp.status,
          phone: bp.phone,
          createdAt: bp.created_at,
          onboardedVendorsCount: assignedVendors.length,
          vendors: vendorList,
          totalProducts,
          activeProducts,
          categoryDistribution: categoryDist,
          vendorsWithGeoCaptured: vendorList.filter((v) => v.geoStatus !== 'not_captured').length,
          vendorsGeoMatch: vendorList.filter((v) => v.geoStatus === 'match').length,
          vendorsGeoMismatch: vendorList.filter((v) => v.geoStatus === 'mismatch').length,
        };
      });

      return result;
    },
    staleTime: 5 * 60 * 1000,
  });
};

// Web parity: hooks/admin/useBizDevOnboardingMonitor.ts
export interface BizDevOnboardingEvent {
  id: string;
  vendorUserId: string;
  businessName: string;
  city: string | null;
  state: string | null;
  country: string | null;
  latitude: number | null;
  longitude: number | null;
  geoStatus: GeoMatchStatus;
  geoDistanceKm: number | null;
  assignedBizdevId: string | null;
  bizdevName: string;
  verificationStatus: string;
  createdAt: string;
}

export const useBizDevOnboardingMonitor = (limit = 50) => {
  return useQuery({
    queryKey: ['bizdev-onboarding-monitor', limit],
    queryFn: async (): Promise<BizDevOnboardingEvent[]> => {
      const { data: vendors, error } = await supabase
        .from('vendor_profiles')
        .select(
          'id, user_id, business_name, city, state, country, latitude, longitude, assigned_bizdev_id, verification_status, created_at',
        )
        .eq('onboarding_type', 'bizdev')
        .order('created_at', { ascending: false })
        .limit(limit);
      if (error) throw error;

      const bizdevIds = Array.from(
        new Set((vendors ?? []).map((v) => v.assigned_bizdev_id).filter(Boolean)),
      ) as string[];
      let bizdevNameMap: Record<string, string> = {};
      if (bizdevIds.length > 0) {
        const { data: bizdevs } = await supabase
          .from('bizdev_profiles')
          .select('user_id, full_name, email')
          .in('user_id', bizdevIds);
        bizdevNameMap = (bizdevs ?? []).reduce((acc, b) => {
          acc[b.user_id] = b.full_name || b.email || b.user_id.slice(0, 8);
          return acc;
        }, {} as Record<string, string>);
      }

      return (vendors ?? []).map((v) => {
        const geo = checkVendorGeoMatch({
          country: v.country,
          state: v.state,
          latitude: v.latitude,
          longitude: v.longitude,
        });
        return {
          id: v.id,
          vendorUserId: v.user_id,
          businessName: v.business_name || 'Unknown',
          city: v.city,
          state: v.state,
          country: v.country,
          latitude: v.latitude,
          longitude: v.longitude,
          geoStatus: geo.status,
          geoDistanceKm: geo.distanceKm,
          assignedBizdevId: v.assigned_bizdev_id,
          bizdevName: v.assigned_bizdev_id
            ? bizdevNameMap[v.assigned_bizdev_id] || 'Unknown'
            : 'Unassigned',
          verificationStatus: v.verification_status || 'pending',
          createdAt: v.created_at,
        };
      });
    },
    staleTime: 30 * 1000,
  });
};

// Web parity: hooks/admin/useBizDevFieldActivity.ts
export const BIZDEV_ACTION_OPTIONS = [
  'Vendor Onboarded',
  'Vendor Profile Updated',
  'Vendor Product Added',
  'Vendor Product Updated',
  'Vendor Product Deactivated',
  'Vendor Product Deleted',
  'Order Logistics Updated',
  'Order Internal Note Added',
  'Order Fulfilment Advanced',
  'Order Issue Flagged',
  'Logistics Partner Onboarded',
  'Logistics Partner Updated',
  'BizDev Settings Updated',
  'Page View',
] as const;

export interface BizDevFieldActivityRow {
  id: string;
  created_at: string;
  user_id: string;
  action: string;
  resource_type: string | null;
  resource_id: string | null;
  metadata: Record<string, any> | null;
}

export interface BizDevFieldActivityFilters {
  bizdevUserId: string;
  action: string;
  fromTs?: string;
  toTs?: string;
  includePageViews: boolean;
}

export function useBizDevNameMap() {
  return useQuery({
    queryKey: ['bizdev-name-map'],
    queryFn: async (): Promise<Record<string, string>> => {
      const { data, error } = await supabase
        .from('bizdev_profiles')
        .select('user_id, full_name, email');
      if (error) throw error;
      return (data ?? []).reduce((acc, b) => {
        acc[b.user_id] = b.full_name || b.email || b.user_id.slice(0, 8);
        return acc;
      }, {} as Record<string, string>);
    },
    staleTime: 5 * 60 * 1000,
  });
}

export function useBizDevFieldActivity(
  page: number,
  pageSize: number,
  filters: BizDevFieldActivityFilters,
): UseQueryResult<PaginatedResult<BizDevFieldActivityRow>> {
  return usePaginatedQuery<BizDevFieldActivityRow>(
    ['bizdev-field-activity', filters],
    'activity_logs',
    page,
    pageSize,
    (q) => {
      let query = q
        .eq('user_type', 'business_developer')
        .order('created_at', { ascending: false });
      if (!filters.includePageViews) query = query.neq('action', 'Page View');
      if (filters.bizdevUserId !== 'all') query = query.eq('user_id', filters.bizdevUserId);
      if (filters.action !== 'all') query = query.eq('action', filters.action);
      if (filters.fromTs) query = query.gte('created_at', filters.fromTs);
      if (filters.toTs) query = query.lte('created_at', filters.toTs);
      return query;
    },
  );
}

// Web parity: hooks/admin/useAdminBizDevOrderActivity.ts
export interface BizDevOrderActivityFilters {
  bizdevUserId: string;
  vendorUserId: string;
  fromTs?: string;
  toTs?: string;
}

export interface BizDevOrderActivityRow {
  id: string;
  order_id: string;
  created_at: string;
  status: string;
  notes: string | null;
  changed_by: string;
  order_number: string | null;
  purchase_order_id: string | null;
  current_order_status: string | null;
  vendor_id: string | null;
  vendor_name: string;
  assigned_bizdev_id: string | null;
}

interface BizDevProfileRow {
  user_id: string;
}

interface OrderLookupRow {
  id: string;
  order_number: string | null;
  purchase_order_id: string | null;
  status: string | null;
  vendor_id: string | null;
}

export function useAdminBizDevOrderActivity(
  page: number,
  pageSize: number,
  filters: BizDevOrderActivityFilters,
): UseQueryResult<PaginatedResult<BizDevOrderActivityRow>> {
  return useQuery({
    queryKey: ['admin-bizdev-order-activity', filters, page, pageSize],
    queryFn: async (): Promise<PaginatedResult<BizDevOrderActivityRow>> => {
      let bizdevIds: string[];
      if (filters.bizdevUserId === 'all') {
        const { data: profiles, error: profileError } = await supabase
          .from('bizdev_profiles')
          .select('user_id')
          .returns<BizDevProfileRow[]>();
        if (profileError) throw profileError;
        bizdevIds = (profiles ?? []).map((profile) => profile.user_id);
      } else {
        bizdevIds = [filters.bizdevUserId];
      }

      if (bizdevIds.length === 0) {
        return { rows: [], totalCount: 0, pageCount: 1 };
      }

      let scopedOrderIds: string[] | null = null;
      if (filters.vendorUserId !== 'all') {
        const { data: vendorOrders, error: orderScopeError } = await supabase
          .from('orders')
          .select('id')
          .eq('vendor_id', filters.vendorUserId);
        if (orderScopeError) throw orderScopeError;
        scopedOrderIds = (vendorOrders ?? []).map((order) => order.id);
        if (scopedOrderIds.length === 0) {
          return { rows: [], totalCount: 0, pageCount: 1 };
        }
      }

      const from = page * pageSize;
      const to = from + pageSize - 1;
      let query = supabase
        .from('order_status_history')
        .select('*', { count: 'exact' })
        .in('changed_by', bizdevIds)
        .order('created_at', { ascending: false });

      if (scopedOrderIds) query = query.in('order_id', scopedOrderIds);
      if (filters.fromTs) query = query.gte('created_at', filters.fromTs);
      if (filters.toTs) query = query.lte('created_at', filters.toTs);

      const { data: historyRows, error, count } = await query.range(from, to);
      if (error) throw error;

      const orderIds = [
        ...new Set((historyRows ?? []).map((row) => row.order_id).filter(Boolean)),
      ];
      let ordersMap = new Map<string, OrderLookupRow>();
      if (orderIds.length > 0) {
        const { data: orders, error: ordersError } = await supabase
          .from('orders')
          .select('id, order_number, purchase_order_id, status, vendor_id')
          .in('id', orderIds);
        if (ordersError) throw ordersError;
        ordersMap = new Map((orders ?? []).map((order) => [order.id, order]));
      }

      const vendorIds = [
        ...new Set(
          [...ordersMap.values()]
            .map((order) => order.vendor_id)
            .filter((id): id is string => Boolean(id)),
        ),
      ];

      let vendorsMap = new Map<
        string,
        { business_name: string | null; assigned_bizdev_id: string | null }
      >();
      if (vendorIds.length > 0) {
        const { data: vendors, error: vendorsError } = await supabase
          .from('vendor_profiles')
          .select('user_id, business_name, assigned_bizdev_id')
          .in('user_id', vendorIds);
        if (vendorsError) throw vendorsError;
        vendorsMap = new Map(
          (vendors ?? []).map((vendor) => [
            vendor.user_id,
            {
              business_name: vendor.business_name,
              assigned_bizdev_id: vendor.assigned_bizdev_id,
            },
          ]),
        );
      }

      const rows: BizDevOrderActivityRow[] = (historyRows ?? []).map((row) => {
        const order = ordersMap.get(row.order_id);
        const vendor = order?.vendor_id ? vendorsMap.get(order.vendor_id) : undefined;
        return {
          id: row.id,
          order_id: row.order_id,
          created_at: row.created_at || row.changed_at || new Date(0).toISOString(),
          status: row.status,
          notes: row.notes,
          changed_by: row.changed_by || '',
          order_number: order?.order_number ?? null,
          purchase_order_id: order?.purchase_order_id ?? null,
          current_order_status: order?.status ?? null,
          vendor_id: order?.vendor_id ?? null,
          vendor_name: vendor?.business_name || 'Unknown vendor',
          assigned_bizdev_id: vendor?.assigned_bizdev_id ?? null,
        };
      });

      return {
        rows,
        totalCount: count ?? 0,
        pageCount: Math.max(1, Math.ceil((count ?? 0) / pageSize)),
      };
    },
    staleTime: 15_000,
  });
}

export interface BizDevVendorOption {
  user_id: string;
  business_name: string | null;
  assigned_bizdev_id: string | null;
}

export function useAdminBizDevVendorOptions() {
  return useQuery({
    queryKey: ['admin-bizdev-vendor-options'],
    queryFn: async (): Promise<BizDevVendorOption[]> => {
      const { data, error } = await supabase
        .from('vendor_profiles')
        .select('user_id, business_name, assigned_bizdev_id')
        .not('assigned_bizdev_id', 'is', null)
        .order('business_name', { ascending: true });
      if (error) throw error;
      return (data ?? []) as BizDevVendorOption[];
    },
    staleTime: 60_000,
  });
}

// Web parity: views/admin/bizdev/BizDevManagement.tsx — the invitation /
// profile / activity queries that page composes inline.
export function useBizDevInvitations() {
  return useQuery({
    queryKey: ['bizdev-invitations'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('bizdev_invitations')
        .select('*')
        .order('created_at', { ascending: false });
      if (error) throw error;
      return data as any[];
    },
  });
}

export function useBizDevProfiles() {
  return useQuery({
    queryKey: ['bizdev-profiles'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('bizdev_profiles')
        .select('*')
        .order('created_at', { ascending: false });
      if (error) throw error;
      return data as any[];
    },
  });
}

export function useBizDevActivityLogs(bizdevUserIds: string[]) {
  return useQuery({
    queryKey: ['bizdev-activity-logs', bizdevUserIds],
    enabled: bizdevUserIds.length > 0,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('activity_logs')
        .select('*')
        .in('user_id', bizdevUserIds)
        .order('created_at', { ascending: false })
        .limit(100);
      if (error) throw error;
      return (data || []) as any[];
    },
  });
}

/** Vendors missing tax/registration docs or still pending, per bizdev user_id. */
export function useBizDevPendingDocs(bizdevUserIds: string[]) {
  return useQuery({
    queryKey: ['bizdev-pending-docs', bizdevUserIds],
    enabled: bizdevUserIds.length > 0,
    queryFn: async (): Promise<Record<string, number>> => {
      const { data, error } = await supabase
        .from('vendor_profiles')
        .select('assigned_bizdev_id, tax_id, tax_number, registration_number, verification_status')
        .in('assigned_bizdev_id', bizdevUserIds);
      if (error) throw error;

      const map: Record<string, number> = {};
      (data || []).forEach((v) => {
        const bizdevId = v.assigned_bizdev_id;
        if (!bizdevId) return;
        const hasMissingDocs = !v.tax_id && !v.tax_number;
        const isPending = v.verification_status === 'pending';
        if (hasMissingDocs || isPending) {
          map[bizdevId] = (map[bizdevId] || 0) + 1;
        }
      });
      return map;
    },
  });
}

/** Web parity: checkEmailExists — returns an error string or null. */
export async function checkBizDevEmailExists(email: string): Promise<string | null> {
  const normalizedEmail = email.toLowerCase().trim();
  const { data: profileData } = await supabase
    .from('profiles')
    .select('id')
    .eq('email', normalizedEmail)
    .limit(1);
  if (profileData && profileData.length > 0) return 'This email is already registered as a user.';
  const { data: adminData } = await supabase
    .from('admin_profiles')
    .select('id')
    .eq('email', normalizedEmail)
    .limit(1);
  if (adminData && adminData.length > 0) return 'This email is already registered as an admin.';
  const { data: smeData } = await supabase
    .from('sme_profiles')
    .select('id')
    .or(`contact_email.eq.${normalizedEmail},company_email.eq.${normalizedEmail}`)
    .limit(1);
  if (smeData && smeData.length > 0) return 'This email is already registered as an SME.';
  const { data: vendorData } = await supabase
    .from('vendor_profiles')
    .select('id')
    .eq('contact_email', normalizedEmail)
    .limit(1);
  if (vendorData && vendorData.length > 0)
    return 'This email is already registered as a vendor.';
  const { data: bizdevData } = await supabase
    .from('bizdev_profiles')
    .select('id')
    .eq('email', normalizedEmail)
    .limit(1);
  if (bizdevData && bizdevData.length > 0)
    return 'This email is already registered as a business developer.';
  const { data: pendingInvite } = await supabase
    .from('bizdev_invitations')
    .select('id')
    .eq('email', normalizedEmail)
    .eq('status', 'pending')
    .limit(1);
  if (pendingInvite && pendingInvite.length > 0)
    return 'A pending invitation already exists for this email.';
  return null;
}

/** Invitation mutations — send / resend go through the send-bizdev-invitation
 * edge function; cancel is a plain row update. Mirrors BizDevManagement.tsx. */
export function useBizDevInvitationMutations(userId?: string) {
  const queryClient = useQueryClient();
  const invalidate = () => queryClient.invalidateQueries({ queryKey: ['bizdev-invitations'] });

  const send = useMutation({
    mutationFn: async (email: string) => {
      const response = await supabase.functions.invoke('send-bizdev-invitation', {
        body: { email, invitedBy: userId },
      });
      if (response.error) throw new Error(response.error.message || 'Failed to send invitation');
      return response.data;
    },
    onSuccess: invalidate,
  });

  const cancel = useMutation({
    mutationFn: async (invitationId: string) => {
      const { error } = await supabase
        .from('bizdev_invitations')
        .update({ status: 'cancelled' })
        .eq('id', invitationId);
      if (error) throw error;
    },
    onSuccess: invalidate,
  });

  const resend = useMutation({
    mutationFn: async (invitation: { id: string; email: string }) => {
      await supabase
        .from('bizdev_invitations')
        .update({ status: 'cancelled' })
        .eq('id', invitation.id);
      const response = await supabase.functions.invoke('send-bizdev-invitation', {
        body: { email: invitation.email, invitedBy: userId },
      });
      if (response.error)
        throw new Error(response.error.message || 'Failed to resend invitation');
      return response.data;
    },
    onSuccess: invalidate,
  });

  return { send, cancel, resend };
}

export function getInvitationStatus(invitation: any, bizdevProfiles?: any[]): string {
  if (invitation.status === 'cancelled') return 'cancelled';
  if (invitation.status === 'accepted' || invitation.accepted_at) return 'accepted';
  const isExpired = invitation.expires_at && new Date(invitation.expires_at) < new Date();
  if (invitation.status === 'pending' && isExpired) return 'expired';
  const hasProfile = bizdevProfiles?.some((p) => p.email === invitation.email);
  if (hasProfile) return 'accepted';
  return 'pending';
}
