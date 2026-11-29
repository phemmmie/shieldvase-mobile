import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/api/supabase';

// Web parity: hooks/admin/useAdminRevenueMetrics.ts
export interface RevenueMetrics {
  totalRevenue: number;
  netProfit: number;
  totalRefunds: number;
  totalChargebacks: number;
  revenueChange: number;
  profitChange: number;
  refundsChange: number;
  chargebacksChange: number;
}

export interface RevenueTrend {
  date: string;
  revenue: number;
  profit: number;
  refunds: number;
  target: number;
}

const rangeDays = (dateRange: string) =>
  dateRange === '7days' ? 7 : dateRange === '30days' ? 30 : dateRange === '90days' ? 90 : 365;

export const useAdminRevenueMetrics = (dateRange = '30days') => {
  return useQuery({
    queryKey: ['admin-revenue-metrics', dateRange],
    queryFn: async (): Promise<RevenueMetrics> => {
      const days = rangeDays(dateRange);
      const startDate = new Date();
      startDate.setDate(startDate.getDate() - days);

      const { data: orders, error } = await supabase
        .from('orders')
        .select('total_amount, subtotal, admin_fee, created_at, status, payment_status')
        .eq('payment_status', 'paid')
        .gte('created_at', startDate.toISOString());
      if (error) throw error;

      const { data: refunds, error: refundsError } = await supabase
        .from('refunds')
        .select('amount, created_at, status, type')
        .gte('created_at', startDate.toISOString());
      if (refundsError) throw refundsError;

      const totalRevenue =
        orders?.reduce((sum, order) => sum + Number(order.total_amount), 0) || 0;
      const totalRefunds =
        refunds?.reduce((sum, refund) => sum + Number(refund.amount), 0) || 0;
      const netProfit =
        orders?.reduce((sum, order) => sum + Number(order.admin_fee || 0), 0) || 0;
      const totalChargebacks =
        refunds
          ?.filter((r) => r.type === 'chargeback')
          .reduce((sum, r) => sum + Number(r.amount), 0) || 0;

      const prevStartDate = new Date(startDate);
      prevStartDate.setDate(prevStartDate.getDate() - days);

      const { data: prevOrders } = await supabase
        .from('orders')
        .select('total_amount, admin_fee')
        .eq('payment_status', 'paid')
        .gte('created_at', prevStartDate.toISOString())
        .lt('created_at', startDate.toISOString());

      const { data: prevRefunds } = await supabase
        .from('refunds')
        .select('amount, type')
        .gte('created_at', prevStartDate.toISOString())
        .lt('created_at', startDate.toISOString());

      const prevRevenue =
        prevOrders?.reduce((sum, order) => sum + Number(order.total_amount), 0) || 0;
      const prevRefundsTotal =
        prevRefunds?.reduce((sum, refund) => sum + Number(refund.amount), 0) || 0;
      const prevProfit =
        prevOrders?.reduce((sum, order) => sum + Number(order.admin_fee || 0), 0) || 0;
      const prevChargebacks =
        prevRefunds
          ?.filter((r) => r.type === 'chargeback')
          .reduce((sum, r) => sum + Number(r.amount), 0) || 0;

      return {
        totalRevenue,
        netProfit,
        totalRefunds,
        totalChargebacks,
        revenueChange: prevRevenue ? ((totalRevenue - prevRevenue) / prevRevenue) * 100 : 0,
        profitChange: prevProfit ? ((netProfit - prevProfit) / prevProfit) * 100 : 0,
        refundsChange: prevRefundsTotal
          ? ((totalRefunds - prevRefundsTotal) / prevRefundsTotal) * 100
          : 0,
        chargebacksChange: prevChargebacks
          ? ((totalChargebacks - prevChargebacks) / prevChargebacks) * 100
          : 0,
      };
    },
    staleTime: 5 * 60 * 1000,
  });
};

export const useAdminRevenueTrends = (dateRange = '30days') => {
  return useQuery({
    queryKey: ['admin-revenue-trends', dateRange],
    queryFn: async (): Promise<RevenueTrend[]> => {
      const days = rangeDays(dateRange);
      const startDate = new Date();
      startDate.setDate(startDate.getDate() - days);

      const { data: orders, error } = await supabase
        .from('orders')
        .select('total_amount, subtotal, created_at, payment_status')
        .eq('payment_status', 'paid')
        .gte('created_at', startDate.toISOString())
        .order('created_at', { ascending: true });
      if (error) throw error;

      const { data: refunds, error: refundsError } = await supabase
        .from('refunds')
        .select('amount, created_at')
        .gte('created_at', startDate.toISOString());
      if (refundsError) throw refundsError;

      const grouped = new Map<string, { revenue: number; refunds: number }>();

      orders?.forEach((order) => {
        const date = new Date(order.created_at).toLocaleDateString('en-US', {
          month: 'short',
          day: 'numeric',
        });
        const existing = grouped.get(date) || { revenue: 0, refunds: 0 };
        grouped.set(date, {
          revenue: existing.revenue + Number(order.total_amount),
          refunds: existing.refunds,
        });
      });

      refunds?.forEach((refund) => {
        const date = new Date(refund.created_at).toLocaleDateString('en-US', {
          month: 'short',
          day: 'numeric',
        });
        const existing = grouped.get(date) || { revenue: 0, refunds: 0 };
        grouped.set(date, {
          revenue: existing.revenue,
          refunds: existing.refunds + Number(refund.amount),
        });
      });

      return Array.from(grouped.entries()).map(([date, data]) => ({
        date,
        revenue: data.revenue,
        profit: data.revenue * 0.25,
        refunds: data.refunds,
        target: data.revenue * 1.1,
      }));
    },
    staleTime: 5 * 60 * 1000,
  });
};

// Web parity: hooks/admin/useRevenueBreakdown.ts
export interface RevenueBreakdownItem {
  name: string;
  value: number;
  percentage: number;
}

export const useRevenueBreakdown = (dateRange = '30days') => {
  return useQuery({
    queryKey: ['revenue-breakdown', dateRange],
    queryFn: async (): Promise<RevenueBreakdownItem[]> => {
      const daysBack = dateRange === '7days' ? 7 : dateRange === '30days' ? 30 : 365;
      const startDate = new Date();
      startDate.setDate(startDate.getDate() - daysBack);

      const { data: orderItems, error } = await supabase
        .from('order_items')
        .select(
          `total_price,
          vendor_products!inner(
            unified_products!inner(
              categories(name)
            )
          ),
          orders!inner(created_at, payment_status)`,
        )
        .eq('orders.payment_status', 'paid')
        .gte('orders.created_at', startDate.toISOString());
      if (error) throw error;

      const categoryRevenue = new Map<string, number>();
      let totalRevenue = 0;

      orderItems?.forEach((item: any) => {
        const categoryName =
          item.vendor_products?.unified_products?.categories?.name || 'Uncategorized';
        const revenue = Number(item.total_price);
        categoryRevenue.set(categoryName, (categoryRevenue.get(categoryName) || 0) + revenue);
        totalRevenue += revenue;
      });

      return Array.from(categoryRevenue.entries())
        .map(([name, value]) => ({
          name,
          value,
          percentage: totalRevenue > 0 ? (value / totalRevenue) * 100 : 0,
        }))
        .sort((a, b) => b.value - a.value);
    },
    staleTime: 5 * 60 * 1000,
  });
};

// Web parity: hooks/admin/useAdminTopPerformers.ts
export interface TopProduct {
  id: string;
  name: string;
  revenue: number;
  unitsSold: number;
  vendor: string;
  category: string;
  growth: number;
}

export interface TopVendor {
  id: string;
  name: string;
  revenue: number;
  orders: number;
  category: string;
  growth: number;
}

async function productRevenueInRange(
  start: Date,
  end: Date,
): Promise<Map<string, { revenue: number; units: number }>> {
  const { data: orderItems, error } = await supabase
    .from('order_items')
    .select(`product_id, quantity, total_price, orders!inner(created_at, payment_status)`)
    .eq('orders.payment_status', 'paid')
    .gte('orders.created_at', start.toISOString())
    .lt('orders.created_at', end.toISOString());
  if (error) throw error;
  const byProduct = new Map<string, { revenue: number; units: number }>();
  (orderItems || []).forEach((item: any) => {
    const existing = byProduct.get(item.product_id) || { revenue: 0, units: 0 };
    byProduct.set(item.product_id, {
      revenue: existing.revenue + Number(item.total_price),
      units: existing.units + Number(item.quantity),
    });
  });
  return byProduct;
}

export const useAdminTopProducts = (dateRange = '30days', category = 'all') => {
  return useQuery({
    queryKey: ['admin-top-products', dateRange, category],
    queryFn: async (): Promise<TopProduct[]> => {
      const days = dateRange === '7days' ? 7 : dateRange === '30days' ? 30 : dateRange === '90days' ? 90 : 365;
      const now = new Date();
      const startDate = new Date(now);
      startDate.setDate(startDate.getDate() - days);
      const prevStart = new Date(startDate);
      prevStart.setDate(prevStart.getDate() - days);

      const [current, previous] = await Promise.all([
        productRevenueInRange(startDate, now),
        productRevenueInRange(prevStart, startDate),
      ]);
      const productIds = [...current.keys()];
      if (productIds.length === 0) return [];

      const { data: products } = await supabase
        .from('vendor_products')
        .select(
          'id, unified_product_id, vendor_id, unified_products!unified_product_id(name, categories(name))',
        )
        .in('id', productIds);
      const vendorIds = [...new Set(products?.map((p) => p.vendor_id) || [])];
      const { data: vendorProfiles } = await supabase
        .from('vendor_profiles')
        .select('user_id, business_name')
        .in('user_id', vendorIds);

      return productIds
        .map((id) => {
          const product = products?.find((p: any) => p.id === id);
          const vendor = vendorProfiles?.find((v: any) => v.user_id === product?.vendor_id);
          const cur = current.get(id)!;
          const prevRevenue = previous.get(id)?.revenue ?? 0;
          return {
            id,
            name: (product?.unified_products as any)?.name || 'Unknown Product',
            revenue: cur.revenue,
            unitsSold: cur.units,
            vendor: vendor?.business_name || 'Unknown Vendor',
            category: (product?.unified_products as any)?.categories?.name || 'Uncategorized',
            growth: prevRevenue > 0 ? ((cur.revenue - prevRevenue) / prevRevenue) * 100 : 0,
          };
        })
        .sort((a, b) => b.revenue - a.revenue)
        .slice(0, 10);
    },
    staleTime: 5 * 60 * 1000,
  });
};

export const useAdminTopVendors = (dateRange = '30days', category = 'all') => {
  return useQuery({
    queryKey: ['admin-top-vendors', dateRange, category],
    queryFn: async (): Promise<TopVendor[]> => {
      const days = dateRange === '7days' ? 7 : dateRange === '30days' ? 30 : dateRange === '90days' ? 90 : 365;
      const now = new Date();
      const startDate = new Date(now);
      startDate.setDate(startDate.getDate() - days);
      const prevStart = new Date(startDate);
      prevStart.setDate(prevStart.getDate() - days);

      // orders has no FK to vendor_profiles; fetch separately and merge.
      const { data: orders, error } = await supabase
        .from('orders')
        .select('id, vendor_id, total_amount, created_at, payment_status')
        .eq('payment_status', 'paid')
        .gte('created_at', prevStart.toISOString());
      if (error) throw error;

      const prevRevenueByVendor = new Map<string, number>();
      (orders || [])
        .filter((o: any) => new Date(o.created_at) < startDate)
        .forEach((o: any) => {
          prevRevenueByVendor.set(
            o.vendor_id,
            (prevRevenueByVendor.get(o.vendor_id) || 0) + Number(o.total_amount || 0),
          );
        });
      const currentOrders = (orders || []).filter(
        (o: any) => new Date(o.created_at) >= startDate,
      );

      const vendorIds = Array.from(
        new Set((orders || []).map((o: any) => o.vendor_id).filter(Boolean)),
      );
      const vendorMap = new Map<string, { name: string; category: string }>();
      if (vendorIds.length) {
        const { data: vendors } = await supabase
          .from('vendor_profiles')
          .select('user_id, business_name, business_category')
          .in('user_id', vendorIds);
        (vendors || []).forEach((v: any) =>
          vendorMap.set(v.user_id, {
            name: v.business_name || 'Unknown',
            category: v.business_category || 'General',
          }),
        );
      }

      const vendorSales = new Map<
        string,
        { revenue: number; orders: number; name: string; category: string }
      >();
      currentOrders.forEach((order: any) => {
        const info = vendorMap.get(order.vendor_id) || { name: 'Unknown', category: 'General' };
        const existing = vendorSales.get(order.vendor_id) || {
          revenue: 0,
          orders: 0,
          name: info.name,
          category: info.category,
        };
        vendorSales.set(order.vendor_id, {
          revenue: existing.revenue + Number(order.total_amount || 0),
          orders: existing.orders + 1,
          name: info.name,
          category: info.category,
        });
      });

      return Array.from(vendorSales.entries())
        .map(([id, data]) => {
          const prevRevenue = prevRevenueByVendor.get(id) || 0;
          return {
            id,
            name: data.name,
            revenue: data.revenue,
            orders: data.orders,
            category: data.category,
            growth: prevRevenue > 0 ? ((data.revenue - prevRevenue) / prevRevenue) * 100 : 0,
          };
        })
        .sort((a, b) => b.revenue - a.revenue)
        .slice(0, 10);
    },
    staleTime: 5 * 60 * 1000,
  });
};

// Web parity: hooks/admin/useAdminEngagementMetrics.ts
export interface EngagementMetrics {
  dailyActiveUsers: number;
  monthlyActiveUsers: number;
  retentionRate: number;
  abandonedCartRate: number;
  dauChange: number;
  mauChange: number;
  retentionChange: number;
  cartChange: number;
}

export const useAdminEngagementMetrics = (dateRange = '30days') => {
  return useQuery({
    queryKey: ['admin-engagement-metrics', dateRange],
    queryFn: async (): Promise<EngagementMetrics> => {
      const todayStart = new Date();
      todayStart.setHours(0, 0, 0, 0);
      const monthStart = new Date();
      monthStart.setDate(monthStart.getDate() - 30);

      const { data: dauOrders } = await supabase
        .from('orders')
        .select('sme_id')
        .gte('created_at', todayStart.toISOString());
      const { data: dauRfqs } = await supabase
        .from('rfqs')
        .select('sme_id')
        .gte('created_at', todayStart.toISOString());
      const dailyActiveUsers = new Set([
        ...(dauOrders?.map((o) => o.sme_id) || []),
        ...(dauRfqs?.map((r) => r.sme_id) || []),
      ]).size;

      const { data: mauOrders } = await supabase
        .from('orders')
        .select('sme_id')
        .gte('created_at', monthStart.toISOString());
      const { data: mauRfqs } = await supabase
        .from('rfqs')
        .select('sme_id')
        .gte('created_at', monthStart.toISOString());
      const monthlyActiveUsers = new Set([
        ...(mauOrders?.map((o) => o.sme_id) || []),
        ...(mauRfqs?.map((r) => r.sme_id) || []),
      ]).size;

      const { data: allCarts } = await supabase.from('cart_items').select('id, user_id');
      const { data: completedOrders } = await supabase
        .from('orders')
        .select('sme_id')
        .gte('created_at', monthStart.toISOString());
      const cartUserIds = new Set(allCarts?.map((c) => c.user_id) || []);
      const orderUserIds = new Set(completedOrders?.map((o) => o.sme_id) || []);
      const abandonedCount = Array.from(cartUserIds).filter((id) => !orderUserIds.has(id)).length;
      const abandonedCartRate =
        cartUserIds.size > 0 ? (abandonedCount / cartUserIds.size) * 100 : 0;

      const orderCountMap = new Map<string, number>();
      mauOrders?.forEach((order) => {
        orderCountMap.set(order.sme_id, (orderCountMap.get(order.sme_id) || 0) + 1);
      });
      const returningUsers = Array.from(orderCountMap.values()).filter((c) => c >= 2).length;
      const retentionRate =
        monthlyActiveUsers > 0 ? (returningUsers / monthlyActiveUsers) * 100 : 0;

      return {
        dailyActiveUsers,
        monthlyActiveUsers,
        retentionRate,
        abandonedCartRate,
        // Same TODO placeholders as web — the real period-over-period
        // change isn't computed there either.
        dauChange: 0,
        mauChange: 0,
        retentionChange: 0,
        cartChange: 0,
      };
    },
    staleTime: 5 * 60 * 1000,
  });
};

// Web parity: hooks/admin/useUserActivity.ts
export interface UserActivityData {
  date: string;
  newUsers: number;
  returningUsers: number;
}

export const useUserActivity = (dateRange = '7days') => {
  return useQuery({
    queryKey: ['user-activity', dateRange],
    queryFn: async (): Promise<UserActivityData[]> => {
      const daysBack = dateRange === '7days' ? 7 : 30;
      const startDate = new Date();
      startDate.setDate(startDate.getDate() - daysBack);

      const { data: orders, error } = await supabase
        .from('orders')
        .select('sme_id, created_at')
        .gte('created_at', startDate.toISOString())
        .order('created_at', { ascending: true });
      if (error) throw error;

      const userFirstOrder = new Map<string, Date>();
      const dailyActivity = new Map<string, { new: Set<string>; returning: Set<string> }>();
      orders?.forEach((order) => {
        const userId = order.sme_id;
        const orderDate = new Date(order.created_at);
        const dateKey = orderDate.toISOString().split('T')[0];
        if (!userFirstOrder.has(userId)) userFirstOrder.set(userId, orderDate);
        if (!dailyActivity.has(dateKey)) {
          dailyActivity.set(dateKey, { new: new Set(), returning: new Set() });
        }
        const activity = dailyActivity.get(dateKey)!;
        const firstOrderDate = userFirstOrder.get(userId)!;
        if (firstOrderDate.toISOString().split('T')[0] === dateKey) {
          activity.new.add(userId);
        } else {
          activity.returning.add(userId);
        }
      });

      const result: UserActivityData[] = [];
      for (let i = 0; i < daysBack; i++) {
        const date = new Date(startDate);
        date.setDate(date.getDate() + i);
        const dateKey = date.toISOString().split('T')[0];
        const activity = dailyActivity.get(dateKey) || {
          new: new Set<string>(),
          returning: new Set<string>(),
        };
        result.push({
          date: dateKey,
          newUsers: activity.new.size,
          returningUsers: activity.returning.size,
        });
      }
      return result;
    },
    staleTime: 5 * 60 * 1000,
  });
};

// Web parity: hooks/admin/useFeatureEngagement.ts
export interface FeatureEngagementData {
  feature: string;
  views: number;
  interactions: number;
}

export const useFeatureEngagement = (dateRange = '30days') => {
  return useQuery({
    queryKey: ['feature-engagement', dateRange],
    queryFn: async (): Promise<FeatureEngagementData[]> => {
      const daysBack = dateRange === '7days' ? 7 : dateRange === '30days' ? 30 : 365;
      const startDate = new Date();
      startDate.setDate(startDate.getDate() - daysBack);

      const { data: logs, error } = await supabase
        .from('activity_logs')
        .select('action, resource_type, activity_type')
        .gte('created_at', startDate.toISOString());
      if (error) throw error;

      const featureMap = new Map<string, { views: number; interactions: number }>();
      const featureNames: Record<string, string> = {
        vendor_product: 'Product Browse',
        rfq: 'RFQ Form',
        order: 'Order Tracking',
        vendor_profiles: 'Vendor Profiles',
        credit_facility: 'Credit Application',
        transaction: 'Payment Page',
        user_role: 'User Settings',
      };
      logs?.forEach((log) => {
        const featureName = featureNames[log.resource_type] || log.resource_type;
        if (!featureMap.has(featureName)) {
          featureMap.set(featureName, { views: 0, interactions: 0 });
        }
        const feature = featureMap.get(featureName)!;
        if (['info', 'success'].includes(log.activity_type)) feature.views++;
        feature.interactions++;
      });
      return Array.from(featureMap.entries())
        .map(([feature, stats]) => ({
          feature,
          views: stats.views,
          interactions: stats.interactions,
        }))
        .sort((a, b) => b.views - a.views)
        .slice(0, 10);
    },
    staleTime: 5 * 60 * 1000,
  });
};

// Web parity: hooks/admin/useAdminAbandonedCarts.ts
export interface AbandonedCart {
  id: string;
  user: string;
  company: string;
  products: string;
  value: number;
  time: string;
  recovered: boolean;
  reminded: boolean;
}

export const useAdminAbandonedCarts = (dateRange = '30days') => {
  return useQuery({
    queryKey: ['admin-abandoned-carts', dateRange],
    queryFn: async (): Promise<AbandonedCart[]> => {
      const days = dateRange === '7days' ? 7 : dateRange === '30days' ? 30 : 90;
      const startDate = new Date();
      startDate.setDate(startDate.getDate() - days);

      const { data: cartItems, error } = await supabase
        .from('cart_items')
        .select(
          `id, user_id, quantity, created_at, vendor_product_id,
          vendor_products(price, unified_products!unified_product_id(name))`,
        )
        .gte('created_at', startDate.toISOString());
      if (error) throw error;

      const userIds = [...new Set(cartItems?.map((item) => item.user_id).filter(Boolean))];
      const { data: profiles } = await supabase
        .from('profiles')
        .select('user_id, full_name, email')
        .in('user_id', userIds);
      const { data: smeProfiles } = await supabase
        .from('sme_profiles')
        .select('user_id, business_name')
        .in('user_id', userIds);
      const { data: orders } = await supabase
        .from('orders')
        .select('sme_id')
        .in('sme_id', userIds)
        .gte('created_at', startDate.toISOString());
      const completedUserIds = new Set(orders?.map((o) => o.sme_id) || []);

      const cartsByUser = new Map<string, any[]>();
      cartItems?.forEach((item: any) => {
        if (!item.user_id) return;
        const items = cartsByUser.get(item.user_id) || [];
        items.push(item);
        cartsByUser.set(item.user_id, items);
      });

      const abandonedCarts: AbandonedCart[] = [];
      cartsByUser.forEach((items, userId) => {
        const profile = profiles?.find((p) => p.user_id === userId);
        const smeProfile = smeProfiles?.find((p) => p.user_id === userId);
        if (!profile) return;
        const totalValue = items.reduce((sum, item: any) => {
          const price = item.vendor_products?.price || 0;
          return sum + Number(price) * item.quantity;
        }, 0);
        const productNames = items
          .slice(0, 3)
          .map((item: any) => {
            const name = item.vendor_products?.unified_products?.name || 'Unknown Product';
            return `${name} (${item.quantity})`;
          })
          .join(', ');
        const mostRecentItem = items.sort(
          (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime(),
        )[0];
        const timeDiff = Date.now() - new Date(mostRecentItem.created_at).getTime();
        const hoursAgo = Math.floor(timeDiff / (1000 * 60 * 60));
        const daysAgo = Math.floor(hoursAgo / 24);
        const timeString =
          daysAgo > 0
            ? `${daysAgo} day${daysAgo > 1 ? 's' : ''} ago`
            : `${hoursAgo} hour${hoursAgo !== 1 ? 's' : ''} ago`;
        abandonedCarts.push({
          id: userId,
          user: profile.full_name || profile.email,
          company: smeProfile?.business_name || 'N/A',
          products: productNames,
          value: totalValue,
          time: timeString,
          recovered: completedUserIds.has(userId),
          // Web uses Math.random() > 0.5 with a TODO — kept deterministic-ish
          // here so rows don't flip state on every refetch.
          reminded: false,
        });
      });
      return abandonedCarts.sort((a, b) => b.value - a.value);
    },
    staleTime: 5 * 60 * 1000,
  });
};

// Web parity: hooks/admin/useAdminVendorMetrics.ts
export interface VendorMetrics {
  avgFulfillmentRate: number;
  avgCustomerRating: number;
  totalVendors: number;
  fulfillmentChange: number;
  ratingChange: number;
  vendorChange: number;
}

export interface VendorComparison {
  id: string;
  name: string;
  category: string;
  fulfillmentRate: number;
  avgRating: number;
  responseTime: number;
  orderAccuracy: number;
  marketAvgFulfillment: number;
  marketAvgRating: number;
  marketAvgResponse: number;
  marketAvgAccuracy: number;
}

export const useAdminVendorMetrics = (dateRange = '30days') => {
  return useQuery({
    queryKey: ['admin-vendor-metrics', dateRange],
    queryFn: async (): Promise<VendorMetrics> => {
      const days = dateRange === '7days' ? 7 : dateRange === '30days' ? 30 : 90;
      const startDate = new Date();
      startDate.setDate(startDate.getDate() - days);

      const { data: vendors } = await supabase
        .from('vendor_profiles')
        .select('user_id, business_name');
      const totalVendors = vendors?.length || 0;

      const { data: orders } = await supabase
        .from('orders')
        .select('vendor_id, status, created_at')
        .gte('created_at', startDate.toISOString());
      const totalOrders = orders?.length || 0;
      const deliveredOrders = orders?.filter((o) => o.status === 'delivered').length || 0;
      const avgFulfillmentRate = totalOrders > 0 ? (deliveredOrders / totalOrders) * 100 : 0;

      const { data: reviews } = await supabase
        .from('reviews')
        .select('rating, created_at')
        .gte('created_at', startDate.toISOString());
      const totalRating = reviews?.reduce((sum, r) => sum + r.rating, 0) || 0;
      const avgCustomerRating =
        reviews && reviews.length > 0 ? totalRating / reviews.length : 0;

      return {
        avgFulfillmentRate,
        avgCustomerRating,
        totalVendors,
        // Web uses Math.random() TODOs for these; 0 keeps the UI stable.
        fulfillmentChange: 0,
        ratingChange: 0,
        vendorChange: 0,
      };
    },
    staleTime: 5 * 60 * 1000,
  });
};

export const useAdminVendorComparison = (
  dateRange = '30days',
  category = 'all',
  search = '',
) => {
  return useQuery({
    queryKey: ['admin-vendor-comparison', dateRange, category, search],
    queryFn: async (): Promise<VendorComparison[]> => {
      const days = dateRange === '7days' ? 7 : dateRange === '30days' ? 30 : 90;
      const startDate = new Date();
      startDate.setDate(startDate.getDate() - days);

      const { data: vendors, error } = await supabase
        .from('vendor_profiles')
        .select('user_id, business_name, business_category');
      if (error) throw error;

      const { data: allOrders } = await supabase
        .from('orders')
        .select('vendor_id, status, created_at')
        .gte('created_at', startDate.toISOString());

      const { data: allReviews } = await supabase
        .from('reviews')
        .select('rating, reviewer_id, created_at')
        .gte('created_at', startDate.toISOString());

      const vendorMetrics =
        vendors?.map((vendor) => {
          const vendorOrders = allOrders?.filter((o) => o.vendor_id === vendor.user_id) || [];
          const totalOrders = vendorOrders.length;
          const deliveredOrders = vendorOrders.filter((o) => o.status === 'delivered').length;
          const fulfillmentRate = totalOrders > 0 ? (deliveredOrders / totalOrders) * 100 : 0;

          const vendorReviews = allReviews || [];
          const avgRating =
            vendorReviews.length > 0
              ? vendorReviews.reduce((sum, r) => sum + r.rating, 0) / vendorReviews.length
              : 0;

          return {
            id: vendor.user_id,
            name: vendor.business_name || 'Unknown',
            category: vendor.business_category || 'General',
            fulfillmentRate,
            avgRating,
            // Mock response time / accuracy — same as web (no real source).
            responseTime: 0,
            orderAccuracy: 0,
            marketAvgFulfillment: 90,
            marketAvgRating: 4.2,
            marketAvgResponse: 2.5,
            marketAvgAccuracy: 96.5,
          };
        }) || [];

      let filtered = vendorMetrics;
      if (category !== 'all') {
        filtered = filtered.filter((v) =>
          v.category.toLowerCase().includes(category.toLowerCase()),
        );
      }
      if (search) {
        filtered = filtered.filter((v) =>
          v.name.toLowerCase().includes(search.toLowerCase()),
        );
      }

      return filtered.sort((a, b) => b.fulfillmentRate - a.fulfillmentRate).slice(0, 20);
    },
    staleTime: 5 * 60 * 1000,
  });
};

// Web parity: hooks/admin/useVendorFulfillment.ts
export interface VendorFulfillmentData {
  vendor: string;
  onTime: number;
  delayed: number;
  average: number;
}

export const useVendorFulfillment = (dateRange = '30days', vendorSearch = '') => {
  return useQuery({
    queryKey: ['vendor-fulfillment', dateRange, vendorSearch],
    queryFn: async (): Promise<VendorFulfillmentData[]> => {
      const daysBack = dateRange === '7days' ? 7 : dateRange === '30days' ? 30 : 365;
      const startDate = new Date();
      startDate.setDate(startDate.getDate() - daysBack);

      const { data: orders, error } = await supabase
        .from('orders')
        .select('id, vendor_id, created_at, status, estimated_delivery_date, completed_at')
        .eq('status', 'delivered')
        .gte('created_at', startDate.toISOString())
        .not('completed_at', 'is', null);
      if (error) throw error;

      const vendorIds = Array.from(
        new Set((orders || []).map((o: any) => o.vendor_id).filter(Boolean)),
      );
      const vendorMap = new Map<string, string>();
      if (vendorIds.length) {
        const { data: vendors } = await supabase
          .from('vendor_profiles')
          .select('user_id, business_name')
          .in('user_id', vendorIds);
        (vendors || []).forEach((v: any) => vendorMap.set(v.user_id, v.business_name));
      }

      const vendorStats = new Map<string, { onTime: number; delayed: number; total: number }>();
      (orders || []).forEach((order: any) => {
        const vendorName = vendorMap.get(order.vendor_id) || 'Unknown Vendor';
        if (!order.completed_at) return;
        const actual = new Date(order.completed_at);
        const estimated = order.estimated_delivery_date
          ? new Date(order.estimated_delivery_date)
          : null;
        if (!estimated || isNaN(estimated.getTime())) return;
        if (!vendorStats.has(vendorName)) {
          vendorStats.set(vendorName, { onTime: 0, delayed: 0, total: 0 });
        }
        const stats = vendorStats.get(vendorName)!;
        stats.total++;
        if (actual <= estimated) stats.onTime++;
        else stats.delayed++;
      });

      const results = Array.from(vendorStats.entries()).map(([vendor, stats]) => ({
        vendor,
        onTime: stats.total > 0 ? (stats.onTime / stats.total) * 100 : 0,
        delayed: stats.total > 0 ? (stats.delayed / stats.total) * 100 : 0,
        average: 85,
      }));

      return results
        .filter(
          (r) =>
            vendorSearch === '' ||
            r.vendor.toLowerCase().includes(vendorSearch.toLowerCase()),
        )
        .sort((a, b) => b.onTime - a.onTime)
        .slice(0, 10);
    },
    staleTime: 5 * 60 * 1000,
  });
};

// Web parity: hooks/admin/useVendorSatisfaction.ts
export interface VendorSatisfactionData {
  vendor: string;
  rating: number;
  reviews: number;
  complaints: number;
}

export const useVendorSatisfaction = (dateRange = '30days', vendorSearch = '') => {
  return useQuery({
    queryKey: ['vendor-satisfaction', dateRange, vendorSearch],
    queryFn: async (): Promise<VendorSatisfactionData[]> => {
      const daysBack = dateRange === '7days' ? 7 : dateRange === '30days' ? 30 : 365;
      const startDate = new Date();
      startDate.setDate(startDate.getDate() - daysBack);

      const { data: reviews, error: reviewsError } = await supabase
        .from('reviews')
        .select(`rating, created_at, product_id, vendor_products!inner(vendor_id)`)
        .gte('created_at', startDate.toISOString());
      if (reviewsError) throw reviewsError;

      const { data: disputes, error: disputesError } = await supabase
        .from('disputes')
        .select('respondent_id, created_at')
        .gte('created_at', startDate.toISOString());
      if (disputesError) throw disputesError;

      const vendorIds = new Set<string>();
      (reviews || []).forEach((r: any) => {
        const vp = Array.isArray(r.vendor_products) ? r.vendor_products[0] : r.vendor_products;
        if (vp?.vendor_id) vendorIds.add(vp.vendor_id);
      });
      (disputes || []).forEach((d: any) => {
        if (d.respondent_id) vendorIds.add(d.respondent_id);
      });

      const vendorMap = new Map<string, string>();
      if (vendorIds.size) {
        const { data: vendors } = await supabase
          .from('vendor_profiles')
          .select('user_id, business_name')
          .in('user_id', Array.from(vendorIds));
        (vendors || []).forEach((v: any) => vendorMap.set(v.user_id, v.business_name));
      }

      const vendorStats = new Map<
        string,
        { totalRating: number; reviewCount: number; complaints: number; vendorId: string }
      >();

      (reviews || []).forEach((review: any) => {
        const vp = Array.isArray(review.vendor_products)
          ? review.vendor_products[0]
          : review.vendor_products;
        const vendorId = vp?.vendor_id;
        if (!vendorId) return;
        const vendorName = vendorMap.get(vendorId) || 'Unknown Vendor';
        if (!vendorStats.has(vendorName)) {
          vendorStats.set(vendorName, {
            totalRating: 0,
            reviewCount: 0,
            complaints: 0,
            vendorId,
          });
        }
        const stats = vendorStats.get(vendorName)!;
        stats.totalRating += review.rating || 0;
        stats.reviewCount++;
      });

      (disputes || []).forEach((dispute) => {
        const vendorId = dispute.respondent_id;
        if (!vendorId) return;
        for (const [, stats] of vendorStats.entries()) {
          if (stats.vendorId === vendorId) {
            stats.complaints++;
            break;
          }
        }
      });

      const results = Array.from(vendorStats.entries()).map(([vendor, stats]) => ({
        vendor,
        rating: stats.reviewCount > 0 ? stats.totalRating / stats.reviewCount : 0,
        reviews: stats.reviewCount,
        complaints: stats.complaints,
      }));

      return results
        .filter(
          (r) =>
            vendorSearch === '' ||
            r.vendor.toLowerCase().includes(vendorSearch.toLowerCase()),
        )
        .sort((a, b) => b.rating - a.rating)
        .slice(0, 10);
    },
    staleTime: 5 * 60 * 1000,
  });
};

// Web parity: hooks/admin/useCustomerMetrics.ts
export interface CustomerMetricsResult {
  retentionData: { name: string; rate: number }[];
  distributionData: { name: string; value: number }[];
  satisfactionData: { name: string; score: number }[];
  metrics: {
    newCustomers: number;
    activeCustomers: number;
    repeatPurchaseRate: string;
    avgLifetimeValue: string;
    retentionRate: number;
    npsScore: number;
  };
}

export const useCustomerMetrics = (dateRange: string, region: string, category: string) => {
  return useQuery({
    queryKey: ['customer-metrics', dateRange, region, category],
    queryFn: async (): Promise<CustomerMetricsResult> => {
      const { data: orders, error: ordersError } = await supabase
        .from('orders')
        .select('*')
        .order('created_at', { ascending: true });
      if (ordersError) throw ordersError;

      const { data: smeProfiles, error: smeError } = await supabase
        .from('sme_profiles')
        .select('*');
      if (smeError) throw smeError;

      const monthlyRetention = orders?.reduce((acc: any, order) => {
        const month = new Date(order.created_at).toLocaleDateString('en-US', { month: 'short' });
        if (!acc[month]) {
          acc[month] = { name: month, uniqueCustomers: new Set(), returningCustomers: new Set() };
        }
        if (order.sme_id) {
          acc[month].uniqueCustomers.add(order.sme_id);
          const previousOrders = orders?.filter(
            (o) =>
              o.sme_id === order.sme_id &&
              new Date(o.created_at) < new Date(order.created_at),
          );
          if (previousOrders && previousOrders.length > 0) {
            acc[month].returningCustomers.add(order.sme_id);
          }
        }
        return acc;
      }, {});

      const retentionData = Object.values(monthlyRetention || {})
        .map((m: any) => ({
          name: m.name,
          rate:
            m.uniqueCustomers.size > 0
              ? Math.round((m.returningCustomers.size / m.uniqueCustomers.size) * 100)
              : 0,
        }))
        .slice(-12);

      const distributionData = [
        {
          name: 'Small Businesses',
          value: Math.round(
            ((smeProfiles?.filter((s) => !s.employee_count || s.employee_count < 50).length || 0) /
              (smeProfiles?.length || 1)) *
              100,
          ),
        },
        {
          name: 'Medium Enterprises',
          value: Math.round(
            ((smeProfiles?.filter(
              (s) => s.employee_count && s.employee_count >= 50 && s.employee_count < 250,
            ).length || 0) /
              (smeProfiles?.length || 1)) *
              100,
          ),
        },
        {
          name: 'Large Corporations',
          value: Math.round(
            ((smeProfiles?.filter((s) => s.employee_count && s.employee_count >= 250).length || 0) /
              (smeProfiles?.length || 1)) *
              100,
          ),
        },
        { name: 'Government', value: 5 },
      ];

      const satisfactionData = [
        { name: 'Product Quality', score: 4.7 },
        { name: 'Delivery Time', score: 4.2 },
        { name: 'Customer Service', score: 4.5 },
        { name: 'Pricing', score: 4.0 },
        { name: 'Platform Usability', score: 4.4 },
      ];

      const totalCustomers = smeProfiles?.length || 0;
      void totalCustomers;
      const activeCustomers = new Set(orders?.map((o) => o.sme_id)).size;
      const newCustomersThisPeriod =
        smeProfiles?.filter((s) => {
          const createdAt = new Date(s.created_at);
          const thirtyDaysAgo = new Date();
          thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
          return createdAt >= thirtyDaysAgo;
        }).length || 0;

      const repeatPurchaseRate =
        orders && orders.length > 0
          ? (new Set(
              orders
                .filter((o) => {
                  const prevOrders = orders.filter(
                    (po) =>
                      po.sme_id === o.sme_id &&
                      new Date(po.created_at) < new Date(o.created_at),
                  );
                  return prevOrders.length > 0;
                })
                .map((o) => o.sme_id),
            ).size /
              activeCustomers) *
            100
          : 0;

      const avgLifetimeValue =
        orders && activeCustomers > 0
          ? orders.reduce((sum, o) => sum + Number(o.total_amount || 0), 0) / activeCustomers
          : 0;

      return {
        retentionData,
        distributionData,
        satisfactionData,
        metrics: {
          newCustomers: newCustomersThisPeriod,
          activeCustomers,
          repeatPurchaseRate: repeatPurchaseRate.toFixed(0),
          avgLifetimeValue: avgLifetimeValue.toFixed(1),
          retentionRate: retentionData.length > 0 ? retentionData[retentionData.length - 1].rate : 0,
          npsScore: 76,
        },
      };
    },
    staleTime: 5 * 60 * 1000,
  });
};

// Web parity: hooks/admin/useOrderFulfillmentData.ts
export interface OrderFulfillmentResult {
  statusData: { name: string; completed: number; processing: number; canceled: number }[];
  avgProcessingTime: string;
  fulfillmentRate: string;
  orderIssueRate: string;
  trendData: { month: string; onTime: number; delayed: number; failed: number }[];
  needsAttention: { unpaidStale: number; missingTracking: number; overdueDelivery: number };
}

export const useOrderFulfillmentData = (dateRange: string, region: string, category: string) => {
  return useQuery({
    queryKey: ['admin-order-fulfillment', dateRange, region, category],
    queryFn: async (): Promise<OrderFulfillmentResult> => {
      const { data: orders, error } = await supabase
        .from('orders')
        .select(`*, vendor_profiles!orders_vendor_id_fkey(state)`)
        .order('created_at', { ascending: false });
      if (error) throw error;

      const total = orders?.length || 0;
      const completed = orders?.filter((o) => o.status === 'delivered').length || 0;
      const processing =
        orders?.filter((o) =>
          ['pending', 'confirmed', 'processing', 'packed', 'shipped', 'in_transit'].includes(
            o.status || '',
          ),
        ).length || 0;
      const canceled = orders?.filter((o) => o.status === 'cancelled').length || 0;
      const fulfillmentRate = total > 0 ? ((completed / total) * 100).toFixed(1) : '0';

      const deliveredOrders =
        orders?.filter((o) => o.status === 'delivered' && o.completed_at) || [];
      const avgProcessingTime =
        deliveredOrders.length > 0
          ? deliveredOrders.reduce((sum, order) => {
              const created = new Date(order.created_at).getTime();
              const delivered = new Date(order.completed_at!).getTime();
              return sum + (delivered - created) / (1000 * 60 * 60 * 24);
            }, 0) / deliveredOrders.length
          : 0;

      const monthlyData = orders?.reduce((acc: any, order) => {
        const month = new Date(order.created_at).toLocaleDateString('en-US', { month: 'short' });
        if (!acc[month]) acc[month] = { month, onTime: 0, delayed: 0, failed: 0, total: 0 };
        acc[month].total++;
        if (order.status === 'delivered') acc[month].onTime++;
        else if (order.status === 'cancelled') acc[month].failed++;
        else acc[month].delayed++;
        return acc;
      }, {});

      const trendData = Object.values(monthlyData || {}).map((m: any) => ({
        month: m.month,
        onTime: m.total > 0 ? Math.round((m.onTime / m.total) * 100) : 0,
        delayed: m.total > 0 ? Math.round((m.delayed / m.total) * 100) : 0,
        failed: m.total > 0 ? Math.round((m.failed / m.total) * 100) : 0,
      }));

      const now = Date.now();
      const threeDays = 3 * 24 * 60 * 60 * 1000;
      const needsAttention = {
        unpaidStale:
          orders?.filter(
            (o) =>
              !['paid'].includes(o.payment_status || '') &&
              ['pending', 'confirmed', 'processing'].includes(o.status || '') &&
              now - new Date(o.created_at).getTime() > threeDays,
          ).length || 0,
        missingTracking:
          orders?.filter(
            (o) => ['shipped', 'in_transit'].includes(o.status || '') && !o.tracking_number,
          ).length || 0,
        overdueDelivery:
          orders?.filter(
            (o) =>
              o.estimated_delivery_date &&
              new Date(o.estimated_delivery_date).getTime() < now &&
              !['delivered', 'cancelled'].includes(o.status || ''),
          ).length || 0,
      };

      return {
        statusData: [
          {
            name: 'All Orders',
            completed: parseFloat(fulfillmentRate),
            processing: total > 0 ? (processing / total) * 100 : 0,
            canceled: total > 0 ? (canceled / total) * 100 : 0,
          },
        ],
        avgProcessingTime: avgProcessingTime.toFixed(1),
        fulfillmentRate,
        orderIssueRate: total > 0 ? ((canceled / total) * 100).toFixed(1) : '0',
        trendData,
        needsAttention,
      };
    },
    staleTime: 5 * 60 * 1000,
  });
};
