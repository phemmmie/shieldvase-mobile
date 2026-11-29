import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/api/supabase';

// Web parity: hooks/admin/useAdminStats.ts — totals + period-over-period
// % change for vendors, SMEs, products, orders.
export interface AdminStats {
  totalVendors: number;
  totalSMEs: number;
  totalProducts: number;
  totalOrders: number;
  vendorsChange: number;
  smesChange: number;
  productsChange: number;
  ordersChange: number;
}

export function useAdminStats(days = 30) {
  return useQuery({
    queryKey: ['admin-stats', days],
    staleTime: 5 * 60 * 1000,
    queryFn: async (): Promise<AdminStats> => {
      const now = new Date();
      const cur = new Date(now.getTime() - days * 86400000).toISOString();
      const prev = new Date(now.getTime() - 2 * days * 86400000).toISOString();
      const count = (table: string, gte?: string, lt?: string) => {
        let q = supabase.from(table).select('id', { count: 'exact', head: true });
        if (gte) q = q.gte('created_at', gte);
        if (lt) q = q.lt('created_at', lt);
        return q;
      };
      const change = (c?: number | null, p?: number | null) =>
        (p ?? 0) === 0 ? 100 : Math.round((((c ?? 0) - (p ?? 0)) / (p ?? 0)) * 100);

      const [v, s, p, o, cv, cs, cp, co, pv, ps, pp, po] = await Promise.all([
        count('vendor_profiles'),
        count('sme_profiles'),
        count('vendor_products'),
        count('orders'),
        count('vendor_profiles', cur),
        count('sme_profiles', cur),
        count('vendor_products', cur),
        count('orders', cur),
        count('vendor_profiles', prev, cur),
        count('sme_profiles', prev, cur),
        count('vendor_products', prev, cur),
        count('orders', prev, cur),
      ]);

      return {
        totalVendors: v.count ?? 0,
        totalSMEs: s.count ?? 0,
        totalProducts: p.count ?? 0,
        totalOrders: o.count ?? 0,
        vendorsChange: change(cv.count, pv.count),
        smesChange: change(cs.count, ps.count),
        productsChange: change(cp.count, pp.count),
        ordersChange: change(co.count, po.count),
      };
    },
  });
}

// Web parity: hooks/admin/useAdminOrders.ts — orders enriched with
// vendor_profiles / sme_profiles names + order_items.
export interface AdminOrder {
  order_id: string;
  purchase_order_id: string;
  order_number: string;
  vendor_name: string;
  customer_name: string;
  customer_business_name: string;
  customer_email: string;
  total_amount: number;
  status: string;
  payment_status: string;
  created_at: string;
  total_items: number;
}

export function useAdminOrders() {
  return useQuery({
    queryKey: ['admin-orders'],
    staleTime: 5 * 60 * 1000,
    queryFn: async (): Promise<AdminOrder[]> => {
      const { data: orders, error } = await supabase
        .from('orders')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(200);
      if (error) throw error;
      if (!orders?.length) return [];

      const vendorIds = [...new Set(orders.map((o) => o.vendor_id).filter(Boolean))];
      const smeIds = [...new Set(orders.map((o) => o.sme_id).filter(Boolean))];
      const orderIds = orders.map((o) => o.id);

      const [vendors, smes, items] = await Promise.all([
        vendorIds.length
          ? supabase.from('vendor_profiles').select('user_id, business_name').in('user_id', vendorIds)
          : { data: [] },
        smeIds.length
          ? supabase.from('sme_profiles').select('user_id, business_name, contact_person, contact_email').in('user_id', smeIds)
          : { data: [] },
        orderIds.length
          ? supabase.from('order_items').select('order_id, quantity').in('order_id', orderIds)
          : { data: [] },
      ]);

      const vendorMap = new Map((vendors.data || []).map((v) => [v.user_id, v.business_name]));
      const smeMap = new Map((smes.data || []).map((s) => [s.user_id, s]));
      const itemCount = new Map<string, number>();
      (items.data || []).forEach((i) =>
        itemCount.set(i.order_id, (itemCount.get(i.order_id) || 0) + (i.quantity || 0)),
      );

      return orders.map((o) => {
        const sme = smeMap.get(o.sme_id);
        return {
          order_id: o.id,
          purchase_order_id: o.purchase_order_id || o.order_number || 'N/A',
          order_number: o.order_number || 'N/A',
          vendor_name: vendorMap.get(o.vendor_id) || o.vendor_name || 'Unknown Vendor',
          customer_name: sme?.contact_person || sme?.business_name || o.customer_name || 'N/A',
          customer_business_name: sme?.business_name || o.customer_name || 'N/A',
          customer_email: sme?.contact_email || o.customer_email || 'N/A',
          total_amount: Number(o.total_amount || 0),
          status: o.status || 'pending',
          payment_status: o.payment_status || 'pending',
          created_at: o.created_at,
          total_items: itemCount.get(o.id) || 0,
        };
      });
    },
  });
}

// Web parity: hooks/admin/useAdminVendors.ts — vendor_profiles enriched
// with profile emails, product counts, order totals.
export interface AdminVendor {
  user_id: string;
  business_name: string;
  email: string;
  status: string;
  is_suspended: boolean;
  created_at: string;
  product_count: number;
  order_total: number;
}

export function useAdminVendors() {
  return useQuery({
    queryKey: ['admin-vendors'],
    staleTime: 5 * 60 * 1000,
    queryFn: async (): Promise<AdminVendor[]> => {
      const { data: vendors, error } = await supabase
        .from('vendor_profiles')
        .select('*')
        .order('created_at', { ascending: false });
      if (error) throw error;
      if (!vendors?.length) return [];

      const ids = vendors.map((v) => v.user_id);
      const [profiles, products, orders] = await Promise.all([
        supabase.from('profiles').select('user_id, email').in('user_id', ids),
        supabase.from('vendor_products').select('vendor_id').in('vendor_id', ids),
        supabase.from('orders').select('vendor_id, total_amount').in('vendor_id', ids),
      ]);

      const emailMap = new Map((profiles.data || []).map((p) => [p.user_id, p.email]));
      const productCount = new Map<string, number>();
      (products.data || []).forEach((p) =>
        productCount.set(p.vendor_id, (productCount.get(p.vendor_id) || 0) + 1),
      );
      const orderTotal = new Map<string, number>();
      (orders.data || []).forEach((o) =>
        orderTotal.set(o.vendor_id, (orderTotal.get(o.vendor_id) || 0) + Number(o.total_amount || 0)),
      );

      return vendors.map((v) => ({
        user_id: v.user_id,
        business_name: v.business_name || 'Unknown',
        email: emailMap.get(v.user_id) || '',
        status: v.status || 'pending',
        is_suspended: !!v.is_suspended,
        created_at: v.created_at,
        product_count: productCount.get(v.user_id) || 0,
        order_total: orderTotal.get(v.user_id) || 0,
      }));
    },
  });
}

// Web parity: hooks/admin/useComplianceSuspensions.ts — active
// vendor_suspensions joined to vendor_profiles.
export interface Suspension {
  id: string;
  vendor_id: string;
  reason: string;
  suspended_at: string;
  severity: string;
  business_name: string;
}

export function useSuspendedVendors() {
  return useQuery({
    queryKey: ['admin-suspensions'],
    queryFn: async (): Promise<Suspension[]> => {
      const { data, error } = await supabase
        .from('vendor_suspensions')
        .select('id, vendor_id, reason, suspended_at, severity, is_active')
        .eq('is_active', true)
        .order('suspended_at', { ascending: false });
      if (error) throw error;
      const ids = [...new Set((data || []).map((s) => s.vendor_id).filter(Boolean))];
      const nameMap = new Map<string, string>();
      if (ids.length) {
        const { data: vendors } = await supabase
          .from('vendor_profiles')
          .select('user_id, business_name')
          .in('user_id', ids);
        (vendors || []).forEach((v) => nameMap.set(v.user_id, v.business_name));
      }
      return (data || []).map((s) => ({
        id: s.id,
        vendor_id: s.vendor_id,
        reason: s.reason || '',
        suspended_at: s.suspended_at,
        severity: s.severity || 'standard',
        business_name: nameMap.get(s.vendor_id) || 'Unknown Vendor',
      }));
    },
  });
}

// Web parity: hooks/admin/useAdminMessages.ts — vendor_messages grouped
// into per-vendor conversations.
export interface AdminConversation {
  vendorId: string;
  businessName: string;
  lastMessage: string;
  lastAt: string;
  unread: number;
}

export function useAdminConversations() {
  return useQuery({
    queryKey: ['admin-conversations'],
    queryFn: async (): Promise<AdminConversation[]> => {
      const { data, error } = await supabase
        .from('vendor_messages')
        .select('id, vendor_id, content, created_at, is_read, message_type')
        .order('created_at', { ascending: false })
        .limit(500);
      if (error) throw error;
      const grouped = new Map<string, AdminConversation>();
      (data || []).forEach((m) => {
        const g = grouped.get(m.vendor_id);
        if (g) {
          if (m.message_type === 'vendor' && !m.is_read) g.unread += 1;
        } else {
          grouped.set(m.vendor_id, {
            vendorId: m.vendor_id,
            businessName: '',
            lastMessage: m.content || '',
            lastAt: m.created_at,
            unread: m.message_type === 'vendor' && !m.is_read ? 1 : 0,
          });
        }
      });
      const ids = [...grouped.keys()];
      if (ids.length) {
        const { data: vendors } = await supabase
          .from('vendor_profiles')
          .select('user_id, business_name')
          .in('user_id', ids);
        (vendors || []).forEach((v) => {
          const g = grouped.get(v.user_id);
          if (g) g.businessName = v.business_name;
        });
      }
      return [...grouped.values()];
    },
  });
}

export interface AdminMessage {
  id: string;
  sender_id: string;
  content: string;
  created_at: string;
  message_type: string;
}

export function useAdminThread(vendorId: string | null) {
  return useQuery({
    queryKey: ['admin-thread', vendorId],
    enabled: !!vendorId,
    queryFn: async (): Promise<AdminMessage[]> => {
      const { data, error } = await supabase
        .from('vendor_messages')
        .select('id, sender_id, content, created_at, message_type')
        .eq('vendor_id', vendorId)
        .order('created_at', { ascending: true });
      if (error) throw error;
      await supabase
        .from('vendor_messages')
        .update({ is_read: true })
        .eq('vendor_id', vendorId)
        .eq('message_type', 'vendor');
      return data || [];
    },
  });
}

// Web parity: hooks/useContactSubmissions.ts — the submissions list plus
// status/admin_notes/resolved_at updates.
export interface ContactSubmission {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  subject: string | null;
  message: string;
  inquiry_type: string | null;
  status: string;
  admin_notes: string | null;
  created_at: string;
}

export function useAdminContactSubmissions() {
  return useQuery({
    queryKey: ['admin-contact-submissions'],
    queryFn: async (): Promise<ContactSubmission[]> => {
      const { data, error } = await supabase
        .from('contact_submissions')
        .select('*')
        .order('created_at', { ascending: false });
      if (error) throw error;
      return data || [];
    },
  });
}

// Web parity: views/admin/logistics/LogisticsPartnersPage.tsx —
// logistics_companies enriched with the onboarding bizdev's name.
export interface AdminLogisticsCompany {
  id: string;
  company_name: string;
  verification_status: string;
  is_active: boolean;
  onboarded_by: string;
  onboarded_by_name: string;
  created_at: string;
}

export function useAdminLogisticsCompanies() {
  return useQuery({
    queryKey: ['admin-logistics-companies'],
    queryFn: async (): Promise<AdminLogisticsCompany[]> => {
      const { data, error } = await supabase
        .from('logistics_companies')
        .select('*')
        .order('created_at', { ascending: false });
      if (error) throw error;
      const ids = [...new Set((data || []).map((c) => c.onboarded_by).filter(Boolean))];
      const nameMap = new Map<string, string>();
      if (ids.length) {
        const { data: bd } = await supabase
          .from('bizdev_profiles')
          .select('user_id, full_name')
          .in('user_id', ids);
        (bd || []).forEach((b) => nameMap.set(b.user_id, b.full_name));
      }
      return (data || []).map((c) => ({
        id: c.id,
        company_name: c.company_name || 'Unknown',
        verification_status: c.verification_status || 'pending',
        is_active: !!c.is_active,
        onboarded_by: c.onboarded_by || '',
        onboarded_by_name: nameMap.get(c.onboarded_by) || '—',
        created_at: c.created_at,
      }));
    },
  });
}

// Web parity: hooks/admin/useDealSettlements.ts — admin_deal_transactions
// RPC with the same payout_status derivation.
export interface AdminDealRow {
  deal_id: string;
  customer_name: string | null;
  payment_status: string;
  deal_status: string;
  payout_status: 'paid' | 'pending_payment' | 'unsettled' | 'not_yet_eligible';
  total_paid: number;
}

export function useAdminDealTransactions(dealType: 'group_buy' | 'price_lock') {
  return useQuery({
    queryKey: ['admin-deal-transactions', dealType],
    queryFn: async (): Promise<AdminDealRow[]> => {
      const { data, error } = await supabase.rpc('admin_deal_transactions', {
        p_deal_type: dealType,
      });
      if (error) throw error;
      const rows = (data || []) as any[];
      const smeIds = [...new Set(rows.map((r) => r.sme_id).filter(Boolean))] as string[];
      const smeMap = new Map<string, string>();
      if (smeIds.length) {
        const { data: smes } = await supabase
          .from('sme_profiles')
          .select('user_id, business_name')
          .in('user_id', smeIds);
        (smes || []).forEach((s) => smeMap.set(s.user_id, s.business_name));
      }
      return rows.map((r) => {
        const dealCompleted = r.deal_status === 'completed';
        const eligible = dealType === 'price_lock' ? r.payment_status === 'fully_paid' : true;
        let payout_status: AdminDealRow['payout_status'];
        if (!dealCompleted || !eligible) payout_status = 'not_yet_eligible';
        else if (!r.settlement_id) payout_status = 'unsettled';
        else payout_status = r.settlement_status === 'paid' ? 'paid' : 'pending_payment';
        return {
          deal_id: r.deal_id,
          customer_name: smeMap.get(r.sme_id) ?? null,
          payment_status: r.payment_status,
          deal_status: r.deal_status,
          payout_status,
          total_paid: Number(r.total_paid || 0),
        };
      });
    },
  });
}
