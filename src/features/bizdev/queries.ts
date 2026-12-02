import { useQuery } from '@tanstack/react-query';
import {
  fetchAssignedVendors,
  fetchBizDevOrder,
  fetchBizDevOrders,
  fetchBizDevVendorProducts,
  fetchLogisticsPartners,
  fetchOrderHistory,
  fetchPendingApplications,
} from './api';

export type { AssignedVendor, BizDevOrder, BizDevVendorProduct } from './api';
export { FULFILMENT_OPEN, IN_TRANSIT, isPaid } from './api';
export {
  bizdevAddOrderNote,
  bizdevAdvanceFulfilment,
  bizdevFlagOrderIssue,
  bizdevUpdateOrderLogistics,
  deactivateVendorProduct,
  deleteVendorProduct,
  onboardLogisticsPartner,
  updateBizDevVendorProduct,
} from './api';

export function useBizDevVendors(userId?: string) {
  return useQuery({
    queryKey: ['bizdev-vendors', userId],
    queryFn: () => fetchAssignedVendors(userId!),
    enabled: !!userId,
    staleTime: 60_000,
  });
}

export function useBizDevOrders(userId?: string) {
  return useQuery({
    queryKey: ['bizdev-orders', userId],
    queryFn: () => fetchBizDevOrders(userId!),
    enabled: !!userId,
    staleTime: 30_000,
  });
}

export function useBizDevOrder(userId?: string, orderId?: string) {
  return useQuery({
    queryKey: ['bizdev-orders', 'detail', orderId, userId],
    queryFn: () => fetchBizDevOrder(userId!, orderId!),
    enabled: !!userId && !!orderId,
    staleTime: 30_000,
  });
}

export function useBizDevOrderHistory(orderId?: string) {
  return useQuery({
    queryKey: ['bizdev-orders', 'history', orderId],
    queryFn: () => fetchOrderHistory(orderId!),
    enabled: !!orderId,
    staleTime: 30_000,
  });
}

export function useBizDevLogisticsPartners(userId?: string) {
  return useQuery({
    queryKey: ['bizdev-logistics-partners', userId],
    queryFn: fetchLogisticsPartners,
    enabled: !!userId,
    staleTime: 60_000,
  });
}

export function useBizDevPendingApplications(userId?: string) {
  return useQuery({
    queryKey: ['bizdev-pending-applications', userId],
    queryFn: () => fetchPendingApplications(userId!),
    enabled: !!userId,
    staleTime: 60_000,
  });
}

export function useBizDevVendorProducts(userId?: string, vendorUserIds?: string[]) {
  const key = (vendorUserIds || []).slice().sort().join(',');
  return useQuery({
    queryKey: ['bizdev-vendor-products', key, userId],
    queryFn: () => fetchBizDevVendorProducts(vendorUserIds!),
    enabled: !!userId && !!vendorUserIds,
    staleTime: 60_000,
  });
}
