import { supabase } from '@/api/supabase';

// Web parity: hooks/vendor/useVendorStats.ts
export interface VendorStats {
  totalProducts: number;
  pendingOrders: number;
  lowStockItems: number;
  salesThisMonth: number;
  productChange: number;
  orderChange: number;
  stockChange: number;
  salesChange: number;
}

const calcChange = (current: number, previous: number) => {
  if (previous === 0) return current > 0 ? 100 : 0;
  return Number((((current - previous) / previous) * 100).toFixed(1));
};

export async function fetchVendorStats(userId: string): Promise<VendorStats> {
  const now = new Date();
  const firstDayThisMonth = new Date(now.getFullYear(), now.getMonth(), 1);
  const firstDayLastMonth = new Date(now.getFullYear(), now.getMonth() - 1, 1);
  const lastDayLastMonth = new Date(now.getFullYear(), now.getMonth(), 0);

  const [
    { count: totalProducts },
    { count: productsLastMonth },
    { count: pendingOrders },
    { count: pendingOrdersLastMonth },
    { count: lowStockItems },
    { data: ordersThisMonth },
    { data: ordersLastMonth },
  ] = await Promise.all([
    supabase
      .from('vendor_products')
      .select('*', { count: 'exact', head: true })
      .eq('vendor_id', userId)
      .eq('status', 'active'),
    supabase
      .from('vendor_products')
      .select('*', { count: 'exact', head: true })
      .eq('vendor_id', userId)
      .eq('status', 'active')
      .lt('created_at', firstDayThisMonth.toISOString()),
    supabase
      .from('orders')
      .select('*', { count: 'exact', head: true })
      .eq('vendor_id', userId)
      .in('status', ['pending', 'processing']),
    supabase
      .from('orders')
      .select('*', { count: 'exact', head: true })
      .eq('vendor_id', userId)
      .in('status', ['pending', 'processing'])
      .lt('created_at', firstDayThisMonth.toISOString())
      .gte('created_at', firstDayLastMonth.toISOString()),
    supabase
      .from('vendor_products')
      .select('*', { count: 'exact', head: true })
      .eq('vendor_id', userId)
      .eq('status', 'active')
      .lte('stock_quantity', 10),
    supabase
      .from('orders')
      .select('total_amount')
      .eq('vendor_id', userId)
      .in('status', ['delivered', 'shipped', 'processing'])
      .gte('created_at', firstDayThisMonth.toISOString()),
    supabase
      .from('orders')
      .select('total_amount')
      .eq('vendor_id', userId)
      .in('status', ['delivered', 'shipped', 'processing'])
      .gte('created_at', firstDayLastMonth.toISOString())
      .lte('created_at', lastDayLastMonth.toISOString()),
  ]);

  const salesThisMonth =
    ordersThisMonth?.reduce((sum, o) => sum + Number(o.total_amount), 0) || 0;
  const salesLastMonth =
    ordersLastMonth?.reduce((sum, o) => sum + Number(o.total_amount), 0) || 0;

  return {
    totalProducts: totalProducts || 0,
    pendingOrders: pendingOrders || 0,
    lowStockItems: lowStockItems || 0,
    salesThisMonth,
    productChange: calcChange(totalProducts || 0, productsLastMonth || 0),
    orderChange: calcChange(pendingOrders || 0, pendingOrdersLastMonth || 0),
    stockChange: 0,
    salesChange: calcChange(salesThisMonth, salesLastMonth),
  };
}

// Web parity: components/orders/types/Order + useVendorOrders transform
export interface VendorOrderItem {
  id: string;
  name: string;
  quantity: number;
  unit_price: number;
  total_price: number;
  selected_specs: unknown;
}

export interface VendorOrder {
  id: string;
  purchaseOrderId: string;
  productName: string;
  clientName: string;
  quantity: number;
  amount: number;
  status: string;
  created_at: string;
  shippingAddress?: string;
  paymentMethod?: string;
  trackingNumber?: string;
  deliveryInstructions?: string | null;
  items: VendorOrderItem[];
}

const formatProductNames = (items: { product_name?: string }[]) => {
  const names = items.map((i) => i.product_name).filter(Boolean) as string[];
  if (names.length <= 2) return names.join(', ');
  return `${names.slice(0, 2).join(', ')} +${names.length - 2} more`;
};

async function fetchVendorOrdersInner(userId: string, limit?: number): Promise<VendorOrder[]> {
  let query = supabase
    .from('orders')
    .select(
      `*,
       order_items (id, product_id, product_name, quantity, unit_price, total_price, selected_specs)`
    )
    .eq('vendor_id', userId)
    .order('created_at', { ascending: false });
  if (limit) query = query.limit(limit);

  const { data: orders, error } = await query;
  if (error) throw error;

  const allProductIds = [
    ...new Set(
      (orders || [])
        .flatMap((o: any) => (o.order_items || []).map((i: any) => i.product_id))
        .filter(Boolean)
    ),
  ];

  const productMap = new Map<string, string>();
  if (allProductIds.length > 0) {
    const { data: vendorProducts } = await supabase
      .from('vendor_products')
      .select('id, unified_products(name)')
      .in('id', allProductIds);
    (vendorProducts || []).forEach((vp: any) => {
      productMap.set(vp.id, vp.unified_products?.name || 'Unknown Product');
    });
  }

  return (orders || []).map((order: any) => {
    const items = (order.order_items || []).map((item: any) => ({
      ...item,
      product_name:
        item.product_name || productMap.get(item.product_id) || 'Unknown Product',
    }));
    return {
      id: order.id,
      purchaseOrderId: order.purchase_order_id || order.order_number || order.id,
      productName: formatProductNames(items),
      clientName: order.customer_name || 'Unknown Customer',
      quantity: items.reduce((s: number, i: any) => s + (i.quantity || 0), 0) || 1,
      amount: order.total_amount || order.amount || 0,
      status: order.status,
      created_at: order.created_at,
      shippingAddress:
        typeof order.shipping_address === 'string'
          ? order.shipping_address
          : JSON.stringify(order.shipping_address),
      paymentMethod: order.payment_method,
      trackingNumber: order.tracking_number || '',
      deliveryInstructions:
        order.delivery_instructions ||
        (order.delivery_details as any)?.deliveryInstructions ||
        null,
      items: items.map((item: any) => ({
        id: item.id,
        name: item.product_name,
        quantity: item.quantity,
        unit_price: item.unit_price || 0,
        total_price: item.total_price || 0,
        selected_specs: item.selected_specs ?? null,
      })),
    };
  });
}

// Web parity: useDashboardOrders (latest 10) / useVendorOrders (all)
export const fetchDashboardOrders = (userId: string) => fetchVendorOrdersInner(userId, 10);
export const fetchVendorOrders = (userId: string) => fetchVendorOrdersInner(userId);

// Web parity: hooks/useVendorProfile.ts
export interface VendorProfile {
  user_id: string;
  business_name: string;
  business_category?: string;
  country?: string;
  state?: string;
  city?: string;
  address?: string;
  contact_phone?: string;
  vendor_id?: string;
  email?: string;
  phone?: string;
  full_name?: string;
}

export async function fetchVendorProfile(userId: string): Promise<VendorProfile | null> {
  const { data: vendorProfile, error: vendorError } = await supabase
    .from('vendor_profiles')
    .select('*')
    .eq('user_id', userId)
    .maybeSingle();
  if (vendorError) throw vendorError;

  const { data: userProfile, error: userError } = await supabase
    .from('profiles')
    .select('email, phone, full_name')
    .eq('user_id', userId)
    .maybeSingle();
  if (userError) throw userError;

  if (!vendorProfile) return null;
  return { ...vendorProfile, ...(userProfile || {}) };
}
