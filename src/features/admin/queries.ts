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
