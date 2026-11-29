import { useEffect } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/api/supabase';

/** Supabase Realtime invalidation — mirrors web's useRealtimeTable: refetch
 * the given query keys whenever rows change on the named table. */
export function useRealtimeTable(table: string, invalidateKeys: string[][], channelSuffix: string) {
  const qc = useQueryClient();
  useEffect(() => {
    const channel = supabase
      .channel(`admin-${channelSuffix}-${Date.now()}`)
      .on('postgres_changes', { event: '*', schema: 'public', table }, () => {
        invalidateKeys.forEach((key) => qc.invalidateQueries({ queryKey: key }));
      })
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [qc, table, channelSuffix]);
}

/**
 * vendor_products has no FK to vendor_profiles that PostgREST can embed, so
 * the orders->order_items->vendor_products selects below can't fetch the
 * business name inline. Fetch them separately and attach
 * `{ vendor_profiles: { business_name } }` — the shape VendorRevenueBreakdown
 * expects. Mirrors web's utils/attachVendorNames.ts.
 */
export async function attachVendorNamesToOrderItems<
  T extends { orders?: { order_items?: any[] | null } | null },
>(rows: T[]): Promise<T[]> {
  const vendorIds = new Set<string>();
  rows.forEach((row) => {
    row.orders?.order_items?.forEach((item: any) => {
      if (item?.vendor_products?.vendor_id) vendorIds.add(item.vendor_products.vendor_id);
    });
  });
  if (vendorIds.size === 0) return rows;

  const { data: vendors } = await supabase
    .from('vendor_profiles')
    .select('user_id, business_name')
    .in('user_id', Array.from(vendorIds));
  const nameByVendorId = new Map((vendors || []).map((v: any) => [v.user_id, v.business_name]));

  rows.forEach((row) => {
    row.orders?.order_items?.forEach((item: any) => {
      const vendorId = item?.vendor_products?.vendor_id;
      if (vendorId && item.vendor_products) {
        item.vendor_products.vendor_profiles = { business_name: nameByVendorId.get(vendorId) ?? null };
      }
    });
  });
  return rows;
}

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
  vendor_id: string | null;
  sme_id: string | null;
  vendor_name: string;
  customer_name: string;
  customer_business_name: string;
  customer_email: string;
  total_amount: number;
  status: string;
  payment_status: string;
  created_at: string;
  total_items: number;
  tracking_number: string | null;
  carrier: string | null;
  estimated_delivery_date: string | null;
  delivery_instructions: string | null;
  notes: string | null;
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
          vendor_id: o.vendor_id || null,
          sme_id: o.sme_id || null,
          vendor_name: vendorMap.get(o.vendor_id) || o.vendor_name || 'Unknown Vendor',
          customer_name: sme?.contact_person || sme?.business_name || o.customer_name || 'N/A',
          customer_business_name: sme?.business_name || o.customer_name || 'N/A',
          customer_email: sme?.contact_email || o.customer_email || 'N/A',
          total_amount: Number(o.total_amount || 0),
          status: o.status || 'pending',
          payment_status: o.payment_status || 'pending',
          created_at: o.created_at,
          total_items: itemCount.get(o.id) || 0,
          tracking_number: o.tracking_number || null,
          carrier: o.carrier || null,
          estimated_delivery_date: o.estimated_delivery_date || null,
          delivery_instructions: o.delivery_instructions || null,
          notes: o.notes || null,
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

// ─── Payments suite (web parity: hooks/admin + views/admin/payments) ───

const ORDER_ITEMS_SELECT = `
          *,
          orders!inner(
            id,
            order_number,
            purchase_order_id,
            total_amount,
            payment_status,
            sme_id,
            vendor_id,
            customer_name,
            vendor_name,
            order_items(
              id,
              quantity,
              unit_price,
              total_price,
              vendor_products(
                vendor_id
              )
            )
          )
        `;

// Web parity: hooks/admin/usePaymentProcessing.ts — transactions stats for
// the processing dashboard (today vs yesterday, status counts, risk).
export interface PaymentProcessingStats {
  totalToday: number;
  todayGrowth: number;
  pendingVerification: number;
  highPriority: number;
  flaggedTransactions: number;
  statusCounts: { completed: number; pending: number; failed: number; flagged: number };
  totalTransactions: number;
}

export function usePaymentProcessingStats() {
  return useQuery({
    queryKey: ['payment-processing-stats'],
    staleTime: 5 * 60 * 1000,
    queryFn: async (): Promise<PaymentProcessingStats> => {
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      const yesterday = new Date(today);
      yesterday.setDate(yesterday.getDate() - 1);

      const [todayRes, yesterdayRes, allRes] = await Promise.all([
        supabase.from('transactions').select('*').gte('date', today.toISOString()),
        supabase
          .from('transactions')
          .select('*')
          .gte('date', yesterday.toISOString())
          .lt('date', today.toISOString()),
        supabase.from('transactions').select('*').order('date', { ascending: false }),
      ]);
      if (todayRes.error) throw todayRes.error;
      if (yesterdayRes.error) throw yesterdayRes.error;
      if (allRes.error) throw allRes.error;

      const todayCount = todayRes.data?.length || 0;
      const yesterdayCount = yesterdayRes.data?.length || 0;
      const all = allRes.data || [];
      const statusCounts = {
        completed: all.filter((t) => t.status === 'completed').length,
        pending: all.filter((t) => t.status === 'pending').length,
        failed: all.filter((t) => t.status === 'failed').length,
        flagged: all.filter((t) => t.flagged === true).length,
      };
      const highPriority = all.filter(
        (t) => (t.status === 'pending' && (t.risk_score || 0) >= 70) || t.flagged === true,
      ).length;

      return {
        totalToday: todayCount,
        todayGrowth:
          yesterdayCount > 0 ? Math.round(((todayCount - yesterdayCount) / yesterdayCount) * 100) : 0,
        pendingVerification: statusCounts.pending,
        highPriority,
        flaggedTransactions: statusCounts.flagged,
        statusCounts,
        totalTransactions: all.length,
      };
    },
  });
}

// Web parity: hooks/useTransactions.ts — transactions enriched with
// orders + order_items (vendor names attached separately), plus the
// status/flag mutations the processing table uses.
export function useAdminTransactions() {
  const qc = useQueryClient();
  const query = useQuery({
    queryKey: ['admin-transactions'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('transactions')
        .select(ORDER_ITEMS_SELECT)
        .order('date', { ascending: false });
      if (error) throw error;
      return attachVendorNamesToOrderItems(data || []);
    },
  });

  const updateTransaction = useMutation({
    mutationFn: async ({ id, ...updates }: { id: string } & Record<string, unknown>) => {
      const { error } = await supabase.from('transactions').update(updates).eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['admin-transactions'] }),
  });

  const flagTransaction = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase
        .from('transactions')
        .update({ flagged: true, status: 'flagged' })
        .eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['admin-transactions'] }),
  });

  return { ...query, updateTransaction, flagTransaction };
}

// Web parity: hooks/useRefunds.ts — refunds enriched with orders +
// order_items, plus approve/reject/process/chargeback/record mutations.
export function useAdminRefunds() {
  const qc = useQueryClient();
  const query = useQuery({
    queryKey: ['admin-refunds'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('refunds')
        .select(ORDER_ITEMS_SELECT)
        .order('date', { ascending: false });
      if (error) throw error;
      return attachVendorNamesToOrderItems(data || []);
    },
  });

  const invalidate = () => qc.invalidateQueries({ queryKey: ['admin-refunds'] });

  const createRefundForOrder = useMutation({
    mutationFn: async (vars: {
      orderId: string;
      amount: number;
      reason: string;
      description?: string;
      bankAccount?: string;
      bankName?: string;
    }) => {
      const { data, error } = await supabase.rpc('admin_create_refund' as never, {
        p_order_id: vars.orderId,
        p_amount: vars.amount,
        p_reason: vars.reason,
        p_description: vars.description || null,
        p_bank_account: vars.bankAccount || null,
        p_bank_name: vars.bankName || null,
      } as never);
      if (error) throw error;
      return data;
    },
    onSuccess: invalidate,
  });

  const approveRefund = useMutation({
    mutationFn: async (id: string) => {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      const { error } = await supabase
        .from('refunds')
        .update({
          status: 'approved',
          processed: true,
          approved_by: user?.id,
          approved_at: new Date().toISOString(),
        })
        .eq('id', id);
      if (error) throw error;
    },
    onSuccess: invalidate,
  });

  const rejectRefund = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase
        .from('refunds')
        .update({ status: 'rejected', processed: true })
        .eq('id', id);
      if (error) throw error;
    },
    onSuccess: invalidate,
  });

  // Records that the admin completed the actual refund transfer themselves
  // (bank transfer / gateway dashboard) — mirrors web's manual-record pattern.
  const markRefundProcessed = useMutation({
    mutationFn: async ({ id, reference }: { id: string; reference?: string }) => {
      const { error } = await supabase
        .from('refunds')
        .update({
          processed: true,
          processed_at: new Date().toISOString(),
          payment_reference: reference || null,
        })
        .eq('id', id);
      if (error) throw error;
    },
    onSuccess: invalidate,
  });

  const updateRefund = useMutation({
    mutationFn: async ({ id, ...updates }: { id: string } & Record<string, unknown>) => {
      const { error } = await supabase.from('refunds').update(updates).eq('id', id);
      if (error) throw error;
    },
    onSuccess: invalidate,
  });

  return {
    ...query,
    createRefundForOrder,
    approveRefund,
    rejectRefund,
    markRefundProcessed,
    updateRefund,
  };
}

// Web parity: hooks/useTransactionHistory.ts — immutable audit rows with
// orders + vendor name.
export function useAdminTransactionHistory() {
  return useQuery({
    queryKey: ['admin-transaction-history'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('transaction_history')
        .select(
          `
          *,
          orders!inner(
            id,
            order_number,
            purchase_order_id,
            total_amount,
            payment_status,
            customer_name,
            vendor_name,
            sme_id,
            vendor_id,
            order_items(
              id,
              quantity,
              unit_price,
              total_price,
              vendor_products(
                vendor_id
              )
            )
          ),
          vendor_profiles(
            business_name
          )
        `,
        )
        .order('date', { ascending: false });
      if (error) throw error;
      return attachVendorNamesToOrderItems(data || []);
    },
  });
}

// Web parity: hooks/admin/useAdminRevenueMetrics.ts — paid revenue, refunds,
// chargebacks and net commission with period-over-period change.
export interface AdminRevenueMetrics {
  totalRevenue: number;
  netProfit: number;
  totalRefunds: number;
  totalChargebacks: number;
  revenueChange: number;
  refundsChange: number;
}

export function useAdminRevenueMetrics(dateRange = '30days') {
  return useQuery({
    queryKey: ['admin-revenue-metrics', dateRange],
    staleTime: 5 * 60 * 1000,
    queryFn: async (): Promise<AdminRevenueMetrics> => {
      const days =
        dateRange === '7days' ? 7 : dateRange === '30days' ? 30 : dateRange === '90days' ? 90 : 365;
      const startDate = new Date();
      startDate.setDate(startDate.getDate() - days);
      const prevStart = new Date(startDate);
      prevStart.setDate(prevStart.getDate() - days);

      const [orders, refunds, prevOrders, prevRefunds] = await Promise.all([
        supabase
          .from('orders')
          .select('total_amount, subtotal, admin_fee, created_at, status, payment_status')
          .eq('payment_status', 'paid')
          .gte('created_at', startDate.toISOString()),
        supabase
          .from('refunds')
          .select('amount, created_at, status, type')
          .gte('created_at', startDate.toISOString()),
        supabase
          .from('orders')
          .select('total_amount, admin_fee')
          .eq('payment_status', 'paid')
          .gte('created_at', prevStart.toISOString())
          .lt('created_at', startDate.toISOString()),
        supabase
          .from('refunds')
          .select('amount, type')
          .gte('created_at', prevStart.toISOString())
          .lt('created_at', startDate.toISOString()),
      ]);
      if (orders.error) throw orders.error;
      if (refunds.error) throw refunds.error;

      const totalRevenue = orders.data?.reduce((s, o) => s + Number(o.total_amount), 0) || 0;
      const totalRefunds = refunds.data?.reduce((s, r) => s + Number(r.amount), 0) || 0;
      // Real platform commission (admin_fee per paid order) — not an assumed
      // margin; there's no cost-of-goods to subtract.
      const netProfit = orders.data?.reduce((s, o) => s + Number(o.admin_fee || 0), 0) || 0;
      const totalChargebacks =
        refunds.data
          ?.filter((r) => r.type === 'chargeback')
          .reduce((s, r) => s + Number(r.amount), 0) || 0;

      const prevRevenue = prevOrders.data?.reduce((s, o) => s + Number(o.total_amount), 0) || 0;
      const prevRefundsTotal = prevRefunds.data?.reduce((s, r) => s + Number(r.amount), 0) || 0;

      return {
        totalRevenue,
        netProfit,
        totalRefunds,
        totalChargebacks,
        revenueChange: prevRevenue ? ((totalRevenue - prevRevenue) / prevRevenue) * 100 : 0,
        refundsChange: prevRefundsTotal
          ? ((totalRefunds - prevRefundsTotal) / prevRefundsTotal) * 100
          : 0,
      };
    },
  });
}

// ─── Charges & remittances (web parity: hooks/admin/useChargeReconciliation) ───

export interface ChargeChannelRow {
  channel: 'standard' | 'rfq' | 'group_buy' | 'price_lock';
  transactions: number;
  gross: number;
  admin_fee: number;
  vat: number;
  delivery: number;
  custom_charges: number;
  vendor_payout: number;
}

export interface CustomChargeRow {
  channel: string;
  charge_label: string;
  times_charged: number;
  total_amount: number;
}

export interface Remittance {
  id: string;
  charge_type: 'vat' | 'delivery' | 'custom' | 'admin_fee' | 'other';
  amount: number;
  recipient: string | null;
  reference: string | null;
  period_start: string | null;
  period_end: string | null;
  notes: string | null;
  remitted_at: string;
  created_by: string | null;
  created_at: string;
}

export function useChargeReconciliation(from?: string | null, to?: string | null) {
  return useQuery({
    queryKey: ['admin-charge-reconciliation', from ?? null, to ?? null],
    queryFn: async (): Promise<ChargeChannelRow[]> => {
      const { data, error } = await supabase.rpc('admin_charge_reconciliation_summary' as never, {
        p_from: from ?? null,
        p_to: to ?? null,
      } as never);
      if (error) throw error;
      return (data || []) as ChargeChannelRow[];
    },
  });
}

export function useCustomChargeBreakdown(from?: string | null, to?: string | null) {
  return useQuery({
    queryKey: ['admin-custom-charge-breakdown', from ?? null, to ?? null],
    queryFn: async (): Promise<CustomChargeRow[]> => {
      const { data, error } = await supabase.rpc('admin_custom_charge_breakdown' as never, {
        p_from: from ?? null,
        p_to: to ?? null,
      } as never);
      if (error) throw error;
      return (data || []) as CustomChargeRow[];
    },
  });
}

export function useRemittances() {
  return useQuery({
    queryKey: ['admin-remittances'],
    queryFn: async (): Promise<Remittance[]> => {
      const { data, error } = await supabase
        .from('platform_remittances')
        .select('*')
        .order('remitted_at', { ascending: false });
      if (error) throw error;
      return (data || []) as Remittance[];
    },
  });
}

export function useRecordRemittance() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (vars: {
      charge_type: Remittance['charge_type'];
      amount: number;
      recipient?: string;
      reference?: string;
      period_start?: string;
      period_end?: string;
      notes?: string;
      remitted_at?: string;
    }) => {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      const { data, error } = await supabase
        .from('platform_remittances')
        .insert({
          charge_type: vars.charge_type,
          amount: vars.amount,
          recipient: vars.recipient || null,
          reference: vars.reference || null,
          period_start: vars.period_start || null,
          period_end: vars.period_end || null,
          notes: vars.notes || null,
          remitted_at: vars.remitted_at || new Date().toISOString(),
          created_by: user?.id ?? null,
        })
        .select()
        .single();
      if (error) throw error;
      return data as Remittance;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['admin-remittances'] }),
  });
}

// ─── Vendor reconciliation (web parity: hooks/admin/useReconciliation) ───

export interface VendorLedgerRow {
  vendor_id: string;
  business_name: string | null;
  vendor_display_id: string | null;
  orders_count: number;
  lifetime_gross: number;
  lifetime_commission: number;
  lifetime_payout: number;
  period_payout: number;
  settled_total: number;
  pending_payout: number;
  last_payment_at: string | null;
  lifetime_vat: number;
  lifetime_delivery_fee: number;
  lifetime_custom_charges: number;
  period_vat: number;
  period_delivery_fee: number;
  period_custom_charges: number;
}

export interface Settlement {
  id: string;
  settlement_number: string;
  vendor_id: string;
  vendor_name: string | null;
  period_start: string;
  period_end: string;
  orders_count: number;
  gross_sales: number;
  commission_total: number;
  vat_total: number;
  delivery_fee_total: number;
  custom_charges_total: number;
  deductions_total: number;
  net_payout: number;
  status: 'pending' | 'processing' | 'paid' | 'failed' | 'cancelled';
  paid_at: string | null;
  payment_reference: string | null;
  payment_proof_url: string | null;
  notes: string | null;
  created_at: string;
  source_type?: 'orders' | 'deals';
  deal_type?: 'group_buy' | 'price_lock' | null;
  participants_count?: number | null;
}

export interface SettlementPreview {
  vendor_id: string;
  period_start: string;
  period_end: string;
  orders_count: number;
  gross_sales: number;
  commission_total: number;
  vat_total: number;
  delivery_fee_total: number;
  custom_charges_total: number;
  net_payout: number;
  orders: {
    id: string;
    order_number: string | null;
    purchase_order_id: string | null;
    created_at: string;
    customer_name: string | null;
    gross: number;
    commission_rate: number | null;
    admin_fee: number;
    vat_amount: number;
    delivery_fee: number;
    custom_charges: number;
    vendor_payout: number;
    status: string;
  }[];
}

export interface ItemLedgerRow {
  product_id: string;
  product_name: string;
  category_name: string | null;
  vendor_id: string;
  vendor_name: string | null;
  units_sold: number;
  orders_count: number;
  gross_sales: number;
  commission_total: number;
  vendor_payout: number;
}

export function useVendorLedger(from?: string, to?: string) {
  return useQuery({
    queryKey: ['admin-vendor-ledger', from ?? null, to ?? null],
    queryFn: async (): Promise<VendorLedgerRow[]> => {
      const { data, error } = await supabase.rpc('admin_vendor_reconciliation_summary' as never, {
        p_from: from ?? null,
        p_to: to ?? null,
      } as never);
      if (error) throw error;
      return (data || []) as VendorLedgerRow[];
    },
  });
}

export function useItemLedger(from?: string, to?: string, vendorId?: string) {
  return useQuery({
    queryKey: ['admin-item-ledger', from ?? null, to ?? null, vendorId ?? null],
    queryFn: async (): Promise<ItemLedgerRow[]> => {
      const { data, error } = await supabase.rpc('admin_item_reconciliation_summary' as never, {
        p_vendor_id: vendorId ?? null,
        p_from: from ?? null,
        p_to: to ?? null,
      } as never);
      if (error) throw error;
      return (data || []) as ItemLedgerRow[];
    },
  });
}

export function useAdminSettlements(status?: string, vendorId?: string) {
  return useQuery({
    queryKey: ['admin-settlements', status ?? null, vendorId ?? null],
    queryFn: async (): Promise<Settlement[]> => {
      let query = supabase
        .from('vendor_settlements')
        .select('*')
        .order('created_at', { ascending: false });
      if (status && status !== 'all') query = query.eq('status', status);
      if (vendorId && vendorId !== 'all') query = query.eq('vendor_id', vendorId);
      const { data, error } = await query;
      if (error) throw error;
      return (data || []) as Settlement[];
    },
  });
}

export function useSettlementPreview() {
  return useMutation({
    mutationFn: async (vars: {
      vendorId: string;
      from: string;
      to: string;
    }): Promise<SettlementPreview> => {
      const { data, error } = await supabase.rpc('admin_get_settlement_preview' as never, {
        p_vendor_id: vars.vendorId,
        p_period_start: vars.from,
        p_period_end: vars.to,
      } as never);
      if (error) throw error;
      return data as SettlementPreview;
    },
  });
}

export function useReconciliationMutations() {
  const qc = useQueryClient();
  const invalidate = () => {
    qc.invalidateQueries({ queryKey: ['admin-settlements'] });
    qc.invalidateQueries({ queryKey: ['admin-vendor-ledger'] });
    qc.invalidateQueries({ queryKey: ['admin-vendor-orders'] });
  };

  const createSettlement = useMutation({
    mutationFn: async (vars: {
      vendorId: string;
      from: string;
      to: string;
      deductions?: { reason: string; amount: number; order_id?: string; refund_id?: string }[];
      notes?: string;
    }) => {
      const { data, error } = await supabase.rpc('admin_create_settlement' as never, {
        p_vendor_id: vars.vendorId,
        p_period_start: vars.from,
        p_period_end: vars.to,
        p_deductions: vars.deductions ?? [],
        p_notes: vars.notes ?? null,
      } as never);
      if (error) throw error;
      return data as Settlement;
    },
    onSuccess: invalidate,
  });

  // Settle an explicit set of order IDs into their own settlement batch —
  // leaves the vendor's other unsettled orders untouched.
  const settleOrders = useMutation({
    mutationFn: async (vars: { orderIds: string[]; notes?: string }) => {
      const { data, error } = await supabase.rpc('admin_settle_orders' as never, {
        p_order_ids: vars.orderIds,
        p_notes: vars.notes ?? null,
      } as never);
      if (error) throw error;
      return data as Settlement;
    },
    onSuccess: invalidate,
  });

  const markPaid = useMutation({
    mutationFn: async (vars: {
      id: string;
      reference: string;
      paidAt?: string;
      proofUrl?: string;
    }) => {
      const { data, error } = await supabase.rpc('admin_mark_settlement_paid' as never, {
        p_settlement_id: vars.id,
        p_reference: vars.reference,
        p_paid_at: vars.paidAt ?? new Date().toISOString(),
        p_proof_url: vars.proofUrl ?? null,
      } as never);
      if (error) throw error;
      return data;
    },
    onSuccess: invalidate,
  });

  const cancelSettlement = useMutation({
    mutationFn: async (vars: { id: string; reason?: string }) => {
      const { data, error } = await supabase.rpc('admin_cancel_settlement' as never, {
        p_settlement_id: vars.id,
        p_reason: vars.reason ?? null,
      } as never);
      if (error) throw error;
      return data;
    },
    onSuccess: invalidate,
  });

  return { createSettlement, settleOrders, markPaid, cancelSettlement };
}

export interface VendorOrderRow {
  id: string;
  order_number: string;
  created_at: string;
  customer_name: string | null;
  customer_email: string | null;
  customer_phone: string | null;
  sme_identifier: string | null;
  total_amount: number;
  vendor_payout: number;
  status: string;
  settlement_id: string | null;
  settled_at: string | null;
  settlement_number?: string | null;
}

export function useVendorOrders(vendorId?: string) {
  return useQuery({
    enabled: !!vendorId,
    queryKey: ['admin-vendor-orders', vendorId],
    queryFn: async (): Promise<VendorOrderRow[]> => {
      const { data, error } = await supabase
        .from('orders')
        .select(
          'id, order_number, created_at, customer_name, customer_email, customer_phone, sme_identifier, total_amount, vendor_payout, status, settlement_id, settled_at',
        )
        .eq('vendor_id', vendorId!)
        .eq('payment_status', 'paid')
        .order('created_at', { ascending: false });
      if (error) throw error;
      const orders = (data || []) as VendorOrderRow[];

      const settlementIds = Array.from(
        new Set(orders.map((o) => o.settlement_id).filter(Boolean) as string[]),
      );
      if (settlementIds.length) {
        const { data: settlements } = await supabase
          .from('vendor_settlements')
          .select('id, settlement_number')
          .in('id', settlementIds);
        const byId = new Map<string, string>(
          (settlements || []).map((s: any) => [s.id, s.settlement_number]),
        );
        for (const o of orders) {
          o.settlement_number = o.settlement_id ? (byId.get(o.settlement_id) ?? null) : null;
        }
      }
      return orders;
    },
  });
}

export function useSettlementOrders(settlementId?: string) {
  return useQuery({
    enabled: !!settlementId,
    queryKey: ['admin-settlement-orders', settlementId],
    queryFn: async () => {
      const [orders, deductions] = await Promise.all([
        supabase
          .from('orders')
          .select(
            'id, order_number, purchase_order_id, created_at, customer_name, subtotal, total_amount, commission_rate, admin_fee, vat_amount, delivery_fee, applied_charge_rules, vendor_payout, status',
          )
          .eq('settlement_id', settlementId!)
          .order('created_at', { ascending: true }),
        supabase.from('settlement_deductions').select('*').eq('settlement_id', settlementId!),
      ]);
      if (orders.error) throw orders.error;
      return { orders: orders.data || [], deductions: deductions.data || [] };
    },
  });
}

/** Sum of custom-charge amounts out of an order's applied_charge_rules jsonb
 * ledger — the admin-fee entry is intentionally excluded. */
export function sumCustomCharges(appliedChargeRules: unknown): number {
  if (!Array.isArray(appliedChargeRules)) return 0;
  return appliedChargeRules.reduce(
    (sum: number, r: any) => (r?.charge_kind === 'custom' ? sum + Number(r.amount || 0) : sum),
    0,
  );
}

// ─── Deals payouts (web parity: hooks/admin/useDealSettlements) ───

export type DealType = 'group_buy' | 'price_lock';

export interface DealLedgerRow {
  vendor_id: string;
  business_name: string | null;
  vendor_display_id: string | null;
  participants_count: number;
  lifetime_gross: number;
  lifetime_commission: number;
  lifetime_payout: number;
  settled_total: number;
  pending_payout: number;
  last_payment_at: string | null;
  lifetime_vat: number;
  lifetime_delivery_fee: number;
  lifetime_custom_charges: number;
}

export interface DealSettlementPreviewParticipant {
  id: string;
  deal_id: string;
  deal_title: string;
  quantity: number;
  subtotal: number;
  commission_rate: number | null;
  admin_fee: number;
  vat: number;
  delivery: number;
  custom_charges: number;
  vendor_payout: number;
  joined_at: string;
  sme_id: string;
}

export interface DealSettlementPreview {
  vendor_id: string;
  deal_type: DealType;
  participants_count: number;
  gross_sales: number;
  commission_total: number;
  vat_total: number;
  delivery_fee_total: number;
  custom_charges_total: number;
  net_payout: number;
  participants: DealSettlementPreviewParticipant[];
}

export type DealTransactionPayoutStatus =
  | 'not_yet_eligible'
  | 'unsettled'
  | 'pending_payment'
  | 'paid';

export interface DealTransactionRow {
  id: string;
  deal_id: string;
  deal_title: string;
  deal_status: string;
  vendor_id: string;
  vendor_name: string | null;
  product_name: string | null;
  category_id: string | null;
  category_name: string | null;
  sme_id: string;
  customer_name: string | null;
  quantity: number;
  subtotal: number;
  status: string;
  payment_status: string | null;
  admin_fee: number | null;
  vendor_payout: number | null;
  settlement_id: string | null;
  settlement_status: string | null;
  payout_status: DealTransactionPayoutStatus;
  date: string;
}

/** Every paid participant for a deal type — no completion/settlement gate,
 * unlike the vendor ledger. Web parity: useDealTransactions. */
export function useDealTransactions(dealType: DealType) {
  return useQuery({
    queryKey: ['admin-deal-transactions-full', dealType],
    queryFn: async (): Promise<DealTransactionRow[]> => {
      const { data, error } = await supabase.rpc('admin_deal_transactions' as never, {
        p_deal_type: dealType,
      } as never);
      if (error) throw error;
      const rows = (data || []) as any[];

      const smeIds = [...new Set(rows.map((r) => r.sme_id).filter(Boolean))] as string[];
      let smeMap: Record<string, string> = {};
      if (smeIds.length > 0) {
        const { data: smeProfiles } = await supabase
          .from('sme_profiles')
          .select('user_id, business_name')
          .in('user_id', smeIds);
        smeMap = Object.fromEntries((smeProfiles || []).map((s: any) => [s.user_id, s.business_name]));
      }

      return rows.map((r): DealTransactionRow => {
        const dealCompleted = r.deal_status === 'completed';
        const individuallyEligible =
          dealType === 'price_lock' ? r.payment_status === 'fully_paid' : true;
        let payout_status: DealTransactionPayoutStatus;
        if (!dealCompleted || !individuallyEligible) payout_status = 'not_yet_eligible';
        else if (!r.settlement_id) payout_status = 'unsettled';
        else payout_status = r.settlement_status === 'paid' ? 'paid' : 'pending_payment';
        return { ...r, customer_name: smeMap[r.sme_id] ?? null, payout_status };
      });
    },
  });
}

/** Per-vendor ledger for one deal type — only completed deals (and for Price
 * Lock, fully-paid participants) count toward earnings. */
export function useDealVendorLedger(dealType: DealType) {
  return useQuery({
    queryKey: ['admin-deal-ledger', dealType],
    queryFn: async (): Promise<DealLedgerRow[]> => {
      const { data, error } = await supabase.rpc('admin_deal_vendor_ledger_summary' as never, {
        p_deal_type: dealType,
      } as never);
      if (error) throw error;
      return (data || []) as DealLedgerRow[];
    },
  });
}

export function useDealSettlementPreview() {
  return useMutation({
    mutationFn: async (vars: {
      vendorId: string;
      dealType: DealType;
    }): Promise<DealSettlementPreview> => {
      const { data, error } = await supabase.rpc('admin_get_deal_settlement_preview' as never, {
        p_vendor_id: vars.vendorId,
        p_deal_type: vars.dealType,
      } as never);
      if (error) throw error;
      return data as DealSettlementPreview;
    },
  });
}

export function useDealSettlements(dealType?: DealType, status?: string, vendorId?: string) {
  return useQuery({
    queryKey: ['admin-deal-settlements', dealType ?? null, status ?? null, vendorId ?? null],
    queryFn: async (): Promise<Settlement[]> => {
      let query = supabase
        .from('vendor_settlements')
        .select('*')
        .eq('source_type', 'deals')
        .order('created_at', { ascending: false });
      if (dealType) query = query.eq('deal_type', dealType);
      if (status && status !== 'all') query = query.eq('status', status);
      if (vendorId && vendorId !== 'all') query = query.eq('vendor_id', vendorId);
      const { data, error } = await query;
      if (error) throw error;
      return (data || []) as Settlement[];
    },
  });
}

export function useDealSettlementParticipants(settlementId?: string, dealType?: DealType) {
  return useQuery({
    enabled: !!settlementId && !!dealType,
    queryKey: ['admin-deal-settlement-participants', settlementId, dealType],
    queryFn: async () => {
      const table = dealType === 'group_buy' ? 'group_buy_participants' : 'price_lock_participants';
      const dealTable = dealType === 'group_buy' ? 'group_buys' : 'price_locks';
      const quantityCol = dealType === 'group_buy' ? 'quantity' : 'locked_quantity';
      const dateCol = dealType === 'group_buy' ? 'joined_at' : 'locked_at';
      const { data, error } = await supabase
        .from(table)
        .select(
          `id, ${quantityCol}, ${dateCol}, admin_fee, vendor_payout, commission_rate, extra_charges, ${dealTable}(title)`,
        )
        .eq('settlement_id', settlementId!)
        .order(dateCol, { ascending: true });
      if (error) throw error;
      return (data || []).map((row: any) => {
        const extra = row.extra_charges || {};
        const customCharges = Array.isArray(extra.customCharges)
          ? extra.customCharges.reduce((s: number, c: any) => s + Number(c?.amount || 0), 0)
          : 0;
        return {
          id: row.id,
          quantity: row[quantityCol],
          date: row[dateCol],
          admin_fee: row.admin_fee,
          vat: Number(extra.vat || 0),
          delivery: Number(extra.delivery || 0),
          custom_charges: customCharges,
          vendor_payout: row.vendor_payout,
          commission_rate: row.commission_rate,
          deal_title: row[dealTable]?.title ?? null,
        };
      });
    },
  });
}

export function useDealSettlementMutations() {
  const qc = useQueryClient();
  const invalidate = (dealType: DealType) => {
    qc.invalidateQueries({ queryKey: ['admin-deal-settlements'] });
    qc.invalidateQueries({ queryKey: ['admin-deal-ledger', dealType] });
    qc.invalidateQueries({ queryKey: ['admin-deal-transactions-full', dealType] });
    qc.invalidateQueries({ queryKey: ['admin-deal-transactions', dealType] });
  };

  const createDealSettlement = useMutation({
    mutationFn: async (vars: {
      vendorId: string;
      dealType: DealType;
      participantIds: string[];
      notes?: string;
    }) => {
      const { data, error } = await supabase.rpc('admin_create_deal_settlement' as never, {
        p_vendor_id: vars.vendorId,
        p_deal_type: vars.dealType,
        p_participant_ids: vars.participantIds,
        p_notes: vars.notes ?? null,
      } as never);
      if (error) throw error;
      return data;
    },
    onSuccess: (_d, vars) => invalidate(vars.dealType),
  });

  const markDealSettlementPaid = useMutation({
    mutationFn: async (vars: {
      id: string;
      dealType: DealType;
      reference: string;
      paidAt?: string;
      proofUrl?: string;
    }) => {
      const { data, error } = await supabase.rpc('admin_mark_deal_settlement_paid' as never, {
        p_settlement_id: vars.id,
        p_reference: vars.reference,
        p_paid_at: vars.paidAt ?? new Date().toISOString(),
        p_proof_url: vars.proofUrl ?? null,
      } as never);
      if (error) throw error;
      return data;
    },
    onSuccess: (_d, vars) => invalidate(vars.dealType),
  });

  const cancelDealSettlement = useMutation({
    mutationFn: async (vars: { id: string; dealType: DealType; reason?: string }) => {
      const { data, error } = await supabase.rpc('admin_cancel_deal_settlement' as never, {
        p_settlement_id: vars.id,
        p_reason: vars.reason ?? null,
      } as never);
      if (error) throw error;
      return data;
    },
    onSuccess: (_d, vars) => invalidate(vars.dealType),
  });

  return { createDealSettlement, markDealSettlementPaid, cancelDealSettlement };
}

// ─── Gateway reconciliation (web parity: hooks/admin/useGatewayRecon) ───

export interface GatewayTransaction {
  id: string;
  gateway: string;
  gateway_order_no: string;
  merchant_order_no: string | null;
  order_type: string | null;
  status: string | null;
  order_amount: number;
  fee_amount: number;
  net_amount: number;
  currency: string;
  payer_name: string | null;
  payer_account: string | null;
  payee_name: string | null;
  payee_account: string | null;
  gateway_created_at: string | null;
  gateway_completed_at: string | null;
  match_status: 'matched' | 'amount_mismatch' | 'missing_in_platform' | 'unmatched';
  matched_order_id: string | null;
  amount_diff: number | null;
  match_note: string | null;
  synced_at: string;
  raw: any;
}

export interface GatewayReconSummary {
  total: number;
  matched: number;
  amount_mismatch: number;
  missing_in_platform: number;
  missing_at_gateway: number;
  gateway_gross: number;
  gateway_net: number;
  last_synced_at: string | null;
}

export function useGatewayReconSummary(from?: string, to?: string) {
  return useQuery({
    queryKey: ['gateway-recon-summary', from ?? null, to ?? null],
    queryFn: async (): Promise<GatewayReconSummary> => {
      const { data, error } = await supabase.rpc('admin_gateway_recon_summary' as never, {
        p_from: from ?? null,
        p_to: to ?? null,
      } as never);
      if (error) throw error;
      return data as GatewayReconSummary;
    },
  });
}

export function useGatewayTransactions(
  from?: string,
  to?: string,
  matchStatus: string = 'all',
  search = '',
) {
  return useQuery({
    queryKey: ['gateway-transactions', from ?? null, to ?? null, matchStatus, search],
    queryFn: async (): Promise<GatewayTransaction[]> => {
      let q = supabase
        .from('gateway_transactions')
        .select('*')
        .order('gateway_created_at', { ascending: false })
        .limit(500);
      if (from) q = q.gte('gateway_created_at', from);
      if (to) q = q.lte('gateway_created_at', to);
      if (matchStatus !== 'all') q = q.eq('match_status', matchStatus);
      if (search.trim()) {
        const s = search.trim();
        q = q.or(`gateway_order_no.ilike.%${s}%,merchant_order_no.ilike.%${s}%`);
      }
      const { data, error } = await q;
      if (error) throw error;
      return (data || []) as GatewayTransaction[];
    },
  });
}

export interface MissingAtGatewayRow {
  order_id: string;
  order_number: string | null;
  purchase_order_id: string | null;
  customer_name: string | null;
  vendor_name: string | null;
  total_amount: number;
  created_at: string;
}

export function useOrdersMissingAtGateway(from?: string, to?: string) {
  return useQuery({
    queryKey: ['orders-missing-at-gateway', from ?? null, to ?? null],
    queryFn: async (): Promise<MissingAtGatewayRow[]> => {
      const { data, error } = await supabase.rpc('admin_orders_missing_at_gateway' as never, {
        p_from: from ?? null,
        p_to: to ?? null,
      } as never);
      if (error) throw error;
      return (data || []) as MissingAtGatewayRow[];
    },
  });
}

export function useGatewaySync() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (vars: { from?: string; to?: string }) => {
      const { data, error } = await supabase.functions.invoke('palmpay-recon-sync', {
        body: { from: vars.from, to: vars.to },
      });
      if (error) throw error;
      if (data && data.success === false) throw new Error(data.error || 'Sync failed');
      return data;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['gateway-transactions'] });
      qc.invalidateQueries({ queryKey: ['gateway-recon-summary'] });
      qc.invalidateQueries({ queryKey: ['orders-missing-at-gateway'] });
    },
  });
}

// ─── Order disputes (web parity: hooks/useDisputes + views/admin/orders/DisputesPage) ───

export interface DisputeAction {
  timestamp: string;
  actor: string;
  action: string;
  comment?: string;
}

export interface Dispute {
  id: string;
  order_id: string;
  customer_name?: string;
  vendor_name?: string;
  issue_type?: string;
  status: string;
  created_at: string;
  updated_at: string;
  title: string;
  description: string;
  admin_notes?: string;
  evidence_files?: string[];
  resolution?: string;
  resolved_at?: string;
  resolved_by?: string;
  action_logs?: DisputeAction[];
  complainant_id: string;
  respondent_id: string;
  priority: string;
}

export function useAdminDisputes(status?: string[]) {
  return useQuery({
    queryKey: ['admin-disputes', (status || []).join(',')],
    queryFn: async (): Promise<Dispute[]> => {
      let query = supabase
        .from('disputes')
        .select('*')
        .order('created_at', { ascending: false });
      if (status && status.length > 0) query = query.in('status', status);
      const { data, error } = await query;
      if (error) throw error;
      return ((data || []) as any[]).map((d) => ({
        ...d,
        action_logs: d.action_logs ? (d.action_logs as DisputeAction[]) : [],
      }));
    },
  });
}

export function useDisputeMutations() {
  const qc = useQueryClient();

  const updateStatus = useMutation({
    mutationFn: async (vars: { id: string; status: string; resolution?: string }) => {
      const updateData: Record<string, unknown> = {
        status: vars.status,
        updated_at: new Date().toISOString(),
      };
      if (vars.status === 'resolved' && vars.resolution) {
        updateData.resolution = vars.resolution;
        updateData.resolved_at = new Date().toISOString();
      }
      const { data: current } = await supabase
        .from('disputes')
        .select('action_logs')
        .eq('id', vars.id)
        .single();
      const logs = Array.isArray(current?.action_logs) ? current.action_logs : [];
      updateData.action_logs = [
        ...logs,
        {
          timestamp: new Date().toISOString(),
          actor: 'Admin',
          action: 'Status Change',
          comment: `Changed status to ${vars.status}${vars.resolution ? `. Resolution: ${vars.resolution}` : ''}`,
        },
      ];
      const { error } = await supabase.from('disputes').update(updateData).eq('id', vars.id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['admin-disputes'] }),
  });

  const saveAdminNotes = useMutation({
    mutationFn: async (vars: { id: string; notes: string }) => {
      const { data: current } = await supabase
        .from('disputes')
        .select('action_logs')
        .eq('id', vars.id)
        .single();
      const logs = Array.isArray(current?.action_logs) ? current.action_logs : [];
      const { error } = await supabase
        .from('disputes')
        .update({
          admin_notes: vars.notes,
          updated_at: new Date().toISOString(),
          action_logs: [
            ...logs,
            { timestamp: new Date().toISOString(), actor: 'Admin', action: 'Admin Note', comment: vars.notes },
          ],
        })
        .eq('id', vars.id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['admin-disputes'] }),
  });

  // Mirrors web's archiveDispute — deletes the row (no archive table).
  const archiveDispute = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('disputes').delete().eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['admin-disputes'] }),
  });

  return { updateStatus, saveAdminNotes, archiveDispute };
}

// ── Phase 5: catalog admin ──────────────────────────────────────────

// Web parity: components/admin/unified-products/UnifiedProductsTable.tsx —
// unified_products with tab filters, enriched by v_unified_product_pricing.
export interface AdminUnifiedProduct {
  id: string;
  name: string;
  product_id: string;
  category: string;
  category_id: string | null;
  product_type: string;
  status: string;
  images: string[];
  vendor_count: number;
  avg_price: number | null;
  min_price: number | null;
  base_price: number | null;
  marketplace_visible: boolean;
  created_by: string | null;
  created_at: string;
}

export type UnifiedTab = 'admin' | 'pending' | 'deactivated';

export function useAdminUnifiedProducts(tab: UnifiedTab) {
  return useQuery({
    queryKey: ['admin-unified-products', tab],
    queryFn: async (): Promise<AdminUnifiedProduct[]> => {
      let query = supabase.from('unified_products').select('*');
      if (tab === 'admin') query = query.eq('status', 'active');
      else if (tab === 'pending') query = query.eq('status', 'pending').not('created_by', 'is', null);
      else query = query.eq('status', 'inactive');
      const { data, error } = await query.order('created_at', { ascending: false });
      if (error) throw error;
      const rows = data || [];
      const ids = rows.map((r) => r.id);
      const pricingMap = new Map<string, any>();
      if (ids.length) {
        const { data: pricing } = await supabase
          .from('v_unified_product_pricing' as any)
          .select('unified_product_id, vendor_count, avg_price, min_price')
          .in('unified_product_id', ids);
        (pricing || []).forEach((p: any) => pricingMap.set(p.unified_product_id, p));
      }
      const { data: cats } = await supabase.from('categories').select('id, name');
      const catMap = new Map((cats || []).map((c) => [c.id, c.name]));
      return rows.map((p) => {
        const pr = pricingMap.get(p.id);
        return {
          id: p.id,
          name: p.name,
          product_id: p.product_id || '',
          category: catMap.get(p.category_id) || 'Uncategorized',
          category_id: p.category_id,
          product_type: p.product_type || 'Raw Material',
          status: p.status,
          images: Array.isArray(p.images) ? p.images : [],
          vendor_count: Number(pr?.vendor_count) || 0,
          avg_price: pr?.avg_price != null ? Number(pr.avg_price) : null,
          min_price: pr?.min_price != null ? Number(pr.min_price) : null,
          base_price: p.base_price != null ? Number(p.base_price) : null,
          marketplace_visible: p.marketplace_visible ?? true,
          created_by: p.created_by || null,
          created_at: p.created_at,
        };
      });
    },
  });
}

// Web parity: components/admin/unified-products/VendorListedProductsTable.tsx —
// vendor_products joined to unified_products + vendor_profiles.
export interface AdminVendorListing {
  id: string;
  vendor_id: string;
  vendor_name: string;
  vendor_verified: boolean;
  product_name: string;
  price: number | null;
  price_unit: string | null;
  stock_quantity: number | null;
  status: string;
  vendor_sku: string | null;
  created_at: string;
}

export function useAdminVendorListings() {
  return useQuery({
    queryKey: ['admin-vendor-listings'],
    queryFn: async (): Promise<AdminVendorListing[]> => {
      const { data, error } = await supabase
        .from('vendor_products')
        .select(`
          id, vendor_id, price, price_unit, stock_quantity, status, vendor_sku, created_at,
          unified_products!unified_product_id ( id, name )
        `)
        .order('created_at', { ascending: false })
        .limit(500);
      if (error) throw error;
      const ids = [...new Set((data || []).map((v) => v.vendor_id).filter(Boolean))];
      const vendorMap = new Map<string, { name: string; verified: boolean }>();
      if (ids.length) {
        const { data: vendors } = await supabase
          .from('vendor_profiles')
          .select('user_id, business_name, verification_status')
          .in('user_id', ids);
        (vendors || []).forEach((v) =>
          vendorMap.set(v.user_id, {
            name: v.business_name || 'Unknown Vendor',
            verified: v.verification_status === 'approved',
          }),
        );
      }
      return (data || []).map((vp: any) => {
        const v = vendorMap.get(vp.vendor_id);
        return {
          id: vp.id,
          vendor_id: vp.vendor_id,
          vendor_name: v?.name || 'Unknown Vendor',
          vendor_verified: v?.verified || false,
          product_name: vp.unified_products?.name || 'Unknown Product',
          price: vp.price != null ? Number(vp.price) : null,
          price_unit: vp.price_unit || null,
          stock_quantity: vp.stock_quantity != null ? Number(vp.stock_quantity) : null,
          status: vp.status || 'pending',
          vendor_sku: vp.vendor_sku || null,
          created_at: vp.created_at,
        };
      });
    },
  });
}

// Web parity: views/admin/guides/AllGuidesPage.tsx — ALL guides (admin sees
// unpublished too), ordered newest first.
export interface AdminGuide {
  id: string;
  title: string;
  slug: string;
  category: string;
  excerpt: string | null;
  content: string;
  cover_image_url: string | null;
  author: string;
  is_published: boolean;
  created_at: string;
}

export function useAdminGuides() {
  return useQuery({
    queryKey: ['admin-guides'],
    queryFn: async (): Promise<AdminGuide[]> => {
      const { data, error } = await supabase
        .from('guides')
        .select('*')
        .order('created_at', { ascending: false });
      if (error) throw error;
      return data || [];
    },
  });
}

// Web parity: hooks/useFaqs.ts (includeInactive=true) — categories + items.
export interface AdminFaqItem {
  id: string;
  category_id: string;
  question: string;
  answer: string[];
  sort_order: number;
  is_active: boolean;
}

export interface AdminFaqCategory {
  id: string;
  slug: string;
  title: string;
  icon: string;
  sort_order: number;
  is_active: boolean;
  faq_items: AdminFaqItem[];
}

export function useAdminFaqs() {
  return useQuery({
    queryKey: ['admin-faqs'],
    queryFn: async (): Promise<AdminFaqCategory[]> => {
      const { data: categories, error: catErr } = await supabase
        .from('faq_categories')
        .select('id, slug, title, icon, sort_order, is_active')
        .order('sort_order', { ascending: true });
      if (catErr) throw catErr;
      const { data: items, error: itemErr } = await supabase
        .from('faq_items')
        .select('id, category_id, question, answer, sort_order, is_active')
        .order('sort_order', { ascending: true });
      if (itemErr) throw itemErr;
      const byCat: Record<string, AdminFaqItem[]> = {};
      (items || []).forEach((i: any) => {
        (byCat[i.category_id] ||= []).push({
          ...i,
          answer: Array.isArray(i.answer) ? i.answer : [i.answer],
        });
      });
      return (categories || []).map((c: any) => ({ ...c, faq_items: byCat[c.id] || [] }));
    },
  });
}

// Web parity: views/admin/MediaLibrary.tsx — the s3-media-manager edge
// function contract (list / delete / sign-upload).
export async function s3MediaInvoke(payload: Record<string, unknown>) {
  const { data, error } = await supabase.functions.invoke('s3-media-manager', { body: payload });
  if (error) throw new Error(error.message);
  if ((data as any)?.error) throw new Error((data as any).error);
  return data;
}
