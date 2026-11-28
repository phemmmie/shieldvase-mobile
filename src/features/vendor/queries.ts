import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/api/supabase';
import {
  fetchDashboardOrders,
  fetchShippingPartners,
  fetchVendorAdminMessages,
  fetchVendorCategories,
  fetchVendorGroupBuys,
  fetchVendorInventory,
  fetchVendorInvoices,
  fetchVendorOrders,
  fetchVendorPriceLocks,
  fetchVendorProducts,
  fetchVendorProfile,
  fetchVendorReferral,
  fetchVendorRfqs,
  fetchVendorSettlements,
  fetchVendorStats,
  fetchVendorStorefront,
} from './api';

export type { VendorOrder, VendorOrderItem, VendorProfile, VendorStats } from './api';
export type { VendorGroupBuy, VendorPriceLock } from './api';
export type { InventoryItem, VendorMessage, VendorRfq } from './api';
export type {
  ShippingPartner,
  VendorCategory,
  VendorInvoice,
  VendorProduct,
  VendorSettlement,
} from './api';

// Web parity: hooks/vendor/useVendorStats.ts
export function useVendorStats(userId?: string) {
  return useQuery({
    queryKey: ['vendor-stats', userId],
    queryFn: () => fetchVendorStats(userId!),
    enabled: !!userId,
    staleTime: 60_000,
  });
}

// Web parity: hooks/useVendorOrders.ts → useDashboardOrders (latest 10)
export function useDashboardOrders(userId?: string) {
  return useQuery({
    queryKey: ['dashboard-orders', userId],
    queryFn: () => fetchDashboardOrders(userId!),
    enabled: !!userId,
    staleTime: 60_000,
  });
}

// Web parity: hooks/useVendorOrders.ts → useVendorOrders (full list)
export function useVendorOrders(userId?: string) {
  return useQuery({
    queryKey: ['vendor-orders', userId],
    queryFn: () => fetchVendorOrders(userId!),
    enabled: !!userId,
    staleTime: 60_000,
  });
}

// Web parity: hooks/useVendorProfile.ts
export function useVendorProfile(userId?: string) {
  return useQuery({
    queryKey: ['vendor-profile', userId],
    queryFn: () => fetchVendorProfile(userId!),
    enabled: !!userId,
    staleTime: 60_000,
  });
}

// Web parity: hooks/useVendorOrders.ts → useAdvanceOrderStatus /
// useUpdateOrderStatus via the server-side vendor_update_order_status RPC
// (validates transition, stamps timestamps, writes order_status_history).
export const ORDER_STATUS_FLOW: Record<string, string> = {
  pending: 'processing',
  confirmed: 'processing',
  processing: 'packed',
  packed: 'shipped',
  shipped: 'delivered',
  in_transit: 'delivered',
};

export const ORDER_STATUS_LABELS: Record<string, string> = {
  processing: 'Mark as Processing',
  packed: 'Mark as Packed',
  shipped: 'Mark as In-Transit',
  delivered: 'Mark as Delivered',
  cancelled: 'Cancel Order',
};

export type AdvanceOrderStatusArgs = {
  orderId: string;
  targetStatus: string;
  trackingNumber?: string;
  carrier?: string;
  shippingMethod?: string;
  estimatedDeliveryDate?: string;
  notes?: string;
};

export async function vendorUpdateOrderStatus({
  orderId,
  targetStatus,
  trackingNumber,
  carrier,
  shippingMethod,
  estimatedDeliveryDate,
  notes,
}: AdvanceOrderStatusArgs) {
  const { error } = await supabase.rpc('vendor_update_order_status', {
    p_order_id: orderId,
    p_next_status: targetStatus,
    p_tracking_number: trackingNumber || null,
    p_carrier: carrier || null,
    p_shipping_method: shippingMethod || null,
    p_estimated_delivery_date: estimatedDeliveryDate || null,
    p_notes: notes || null,
  });
  if (error) throw error;
}

// Web parity: vendor GroupBuyList / PriceLockList queries

export function useVendorGroupBuys(userId?: string) {
  return useQuery({
    queryKey: ['vendor-group-buys', userId],
    queryFn: () => fetchVendorGroupBuys(userId!),
    enabled: !!userId,
    staleTime: 60_000,
  });
}

export function useVendorPriceLocks(userId?: string) {
  return useQuery({
    queryKey: ['vendor-price-locks', userId],
    queryFn: () => fetchVendorPriceLocks(userId!),
    enabled: !!userId,
    staleTime: 60_000,
  });
}


export function useVendorInventory(userId?: string) {
  return useQuery({
    queryKey: ['vendor-inventory', userId],
    queryFn: () => fetchVendorInventory(userId!),
    enabled: !!userId,
    staleTime: 60_000,
  });
}

export function useVendorRfqs(userId?: string) {
  return useQuery({
    queryKey: ['vendor-rfq-assignments', userId],
    queryFn: () => fetchVendorRfqs(userId!),
    enabled: !!userId,
    refetchInterval: 20_000,
  });
}

export function useVendorAdminMessages(userId?: string) {
  return useQuery({
    queryKey: ['vendor-chat-messages', 'admin-support', userId],
    queryFn: () => fetchVendorAdminMessages(userId!),
    enabled: !!userId,
    refetchInterval: 15_000,
  });
}

export function useVendorReferral(userId?: string) {
  return useQuery({
    queryKey: ['vendor-refer-earn', userId],
    queryFn: () => fetchVendorReferral(userId!),
    enabled: !!userId,
    staleTime: 60_000,
  });
}


export function useShippingPartners() {
  return useQuery({ queryKey: ['shipping-partners'], queryFn: fetchShippingPartners, staleTime: 60_000 });
}
export function useVendorInvoices(userId?: string) {
  return useQuery({ queryKey: ['vendor-invoices', userId], queryFn: () => fetchVendorInvoices(userId!), enabled: !!userId, staleTime: 60_000 });
}
export function useVendorSettlements(userId?: string) {
  return useQuery({ queryKey: ['vendor-settlements', userId], queryFn: () => fetchVendorSettlements(userId!), enabled: !!userId, staleTime: 60_000 });
}
export function useVendorStorefront(userId?: string) {
  return useQuery({ queryKey: ['vendor-storefront', userId], queryFn: () => fetchVendorStorefront(userId!), enabled: !!userId, staleTime: 60_000 });
}
export function useVendorCategories() {
  return useQuery({ queryKey: ['vendor-categories'], queryFn: fetchVendorCategories, staleTime: 300_000 });
}
export function useVendorProducts(userId?: string) {
  return useQuery({ queryKey: ['vendor-products', userId], queryFn: () => fetchVendorProducts(userId!), enabled: !!userId, staleTime: 60_000 });
}
