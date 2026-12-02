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

// Web parity: components/vendor/group-buy/GroupBuyList.tsx — vendor's group
// buys with participant rows (SME display ids attached) and paid counts.
export interface VendorGroupBuy {
  id: string;
  status: string;
  end_date: string;
  created_at: string;
  discount_percentage?: number;
  target_quantity?: number;
  current_quantity?: number;
  product_name: string;
  totalParticipants: number;
  paidParticipants: number;
}

export async function fetchVendorGroupBuys(userId: string): Promise<VendorGroupBuy[]> {
  const { data, error } = await supabase
    .from('group_buys')
    .select(`*, vendor_products!inner(unified_product_id, unified_products(name, images))`)
    .eq('vendor_id', userId)
    .order('created_at', { ascending: false });
  if (error) throw error;

  const ids = (data || []).map((gb: any) => gb.id);
  const participantsByDeal: Record<string, any[]> = {};
  if (ids.length > 0) {
    const { data: participants } = await supabase
      .from('group_buy_participants')
      .select('*')
      .in('group_buy_id', ids);
    (participants || []).forEach((p: any) => {
      (participantsByDeal[p.group_buy_id] ||= []).push(p);
    });
  }

  return (data || []).map((gb: any) => {
    const participants = participantsByDeal[gb.id] || [];
    return {
      ...gb,
      product_name: gb.vendor_products?.unified_products?.name || 'Product',
      participants,
      totalParticipants: participants.length,
      paidParticipants: participants.filter(
        (p: any) => p.status === 'active' || p.status === 'completed'
      ).length,
    };
  });
}

// Web parity: components/vendor/price-lock/PriceLockList.tsx — vendor's price
// locks; verified_locked_quantity derived live from participant payment_status.
export interface VendorPriceLock {
  id: string;
  status: string;
  end_date: string;
  created_at: string;
  locked_price?: number;
  current_locked_quantity?: number;
  product_name: string;
  participants: any[];
  verified_locked_quantity: number;
}

export async function fetchVendorPriceLocks(userId: string): Promise<VendorPriceLock[]> {
  const { data, error } = await supabase
    .from('price_locks')
    .select(`*, vendor_products!inner(unified_product_id, unified_products(name, images))`)
    .eq('vendor_id', userId)
    .order('created_at', { ascending: false });
  if (error) throw error;

  const ids = (data || []).map((pl: any) => pl.id);
  const participantsByDeal: Record<string, any[]> = {};
  if (ids.length > 0) {
    const { data: participants } = await supabase
      .from('price_lock_participants')
      .select('*')
      .in('price_lock_id', ids);
    (participants || []).forEach((p: any) => {
      (participantsByDeal[p.price_lock_id] ||= []).push(p);
    });
  }

  return (data || []).map((pl: any) => {
    const participants = participantsByDeal[pl.id] || [];
    return {
      ...pl,
      product_name: pl.vendor_products?.unified_products?.name || 'Product',
      participants,
      verified_locked_quantity: participants
        .filter((p: any) => p.payment_status === 'deposit_paid' || p.payment_status === 'fully_paid')
        .reduce((sum: number, p: any) => sum + (Number(p.locked_quantity) || 0), 0),
    };
  });
}

// Web parity: hooks/vendor/useInventory.ts — vendor_products + derived
// stockStatus (healthy/low/out from min_order_quantity reorder point).
export interface InventoryItem {
  id: string;
  productName: string;
  sku: string;
  currentStock: number;
  minStock: number;
  maxStock: number;
  reorderPoint: number;
  stockStatus: 'healthy' | 'low' | 'out';
  lastRestocked?: string;
}

export async function fetchVendorInventory(userId: string): Promise<InventoryItem[]> {
  const { data: products, error } = await supabase
    .from('vendor_products')
    .select('*, unified_products!inner(name, product_id)')
    .eq('vendor_id', userId);
  if (error) throw error;

  return (products || []).map((p: any) => {
    const stock = p.stock_quantity || 0;
    const minStock = p.min_order_quantity || 10;
    const reorderPoint = minStock * 1.5;
    let stockStatus: InventoryItem['stockStatus'] = 'healthy';
    if (stock === 0) stockStatus = 'out';
    else if (stock < reorderPoint) stockStatus = 'low';
    return {
      id: p.id,
      productName: p.unified_products?.name || '',
      sku: p.unified_products?.product_id || '',
      currentStock: stock,
      minStock,
      maxStock: minStock * 10,
      reorderPoint: Math.floor(reorderPoint),
      stockStatus,
      lastRestocked: p.last_updated,
    };
  });
}

export async function updateVendorStock(vendorProductId: string, stockQuantity: number) {
  const { error } = await supabase
    .from('vendor_products')
    .update({ stock_quantity: stockQuantity, last_updated: new Date().toISOString() })
    .eq('id', vendorProductId);
  if (error) throw error;
}

// Web parity: hooks/vendor/useVendorRFQs.ts — assignments + rfqs_matching_vendor
// RPC + bid stats. List-level port: assigned RFQs with vendor's quotation.
export interface VendorRfq {
  rfq_id: string;
  assignment_id?: string;
  assignment_status?: string;
  match_score?: number;
  title?: string;
  status?: string;
  created_at?: string;
  my_quote?: { total_amount: number; status: string } | null;
}

export async function fetchVendorRfqs(userId: string): Promise<VendorRfq[]> {
  const [{ data: assignments }, { data: matched }] = await Promise.all([
    supabase
      .from('rfq_assignments')
      .select('id, status, match_score, rfq_id, created_at')
      .eq('vendor_id', userId),
    supabase.rpc('rfqs_matching_vendor', { _vendor: userId }),
  ]);

  const rfqIds = [
    ...new Set([
      ...(assignments || []).map((a: any) => a.rfq_id),
      ...(matched || []).map((r: any) => r.id ?? r.rfq_id),
    ]),
  ];
  if (rfqIds.length === 0) return [];

  const { data: rfqs } = await supabase
    .from('rfqs')
    .select('id, title, status, created_at, quotations(id, vendor_id, total_amount, status)')
    .in('id', rfqIds);

  const byId = new Map((rfqs || []).map((r: any) => [r.id, r]));
  const assignmentByRfq = new Map((assignments || []).map((a: any) => [a.rfq_id, a]));

  return rfqIds.map((id) => {
    const rfq: any = byId.get(id) || {};
    const a: any = assignmentByRfq.get(id) || {};
    const myQuote = (rfq.quotations || []).find((q: any) => q.vendor_id === userId);
    return {
      rfq_id: id,
      assignment_id: a.id,
      assignment_status: a.status,
      match_score: a.match_score,
      title: rfq.title,
      status: rfq.status,
      created_at: rfq.created_at,
      my_quote: myQuote
        ? { total_amount: myQuote.total_amount, status: myQuote.status }
        : null,
    };
  });
}

export async function respondToRfqAssignment(assignmentId: string, accept: boolean) {
  const { error } = await supabase
    .from('rfq_assignments')
    .update({ status: accept ? 'accepted' : 'declined', responded_at: new Date().toISOString() })
    .eq('id', assignmentId);
  if (error) throw error;
}

// Web parity: hooks/vendor/useVendorMessages.ts — vendor ↔ admin thread.
export interface VendorMessage {
  id: string;
  sender_id: string;
  content: string;
  created_at: string;
  message_type?: string;
}

export async function fetchVendorAdminMessages(userId: string): Promise<VendorMessage[]> {
  const { data, error } = await supabase
    .from('vendor_messages')
    .select('id, sender_id, content, created_at, message_type')
    .eq('vendor_id', userId)
    .order('created_at', { ascending: true });
  if (error) throw error;

  await supabase
    .from('vendor_messages')
    .update({ is_read: true })
    .eq('vendor_id', userId)
    .neq('sender_id', userId)
    .eq('is_read', false);

  return data || [];
}

export async function sendVendorAdminMessage(userId: string, content: string) {
  const { error } = await supabase.from('vendor_messages').insert({
    vendor_id: userId,
    sender_id: userId,
    content,
    message_type: 'text',
  });
  if (error) throw error;
}

// Web parity: views/vendor/ReferEarn.tsx queries — referral code, clicks,
// referred orders, rewards, wallets, rules.
export async function fetchVendorReferral(userId: string) {
  const { data: refCode } = await supabase
    .from('referral_codes' as any)
    .select('*')
    .eq('user_id', userId)
    .maybeSingle();
  const code: any = refCode || null;

  const [clicks, orders, rewards, wallets, vendors] = await Promise.all([
    code
      ? supabase.from('referral_clicks' as any).select('*').eq('code', code.code)
      : Promise.resolve({ data: [] as any[] }),
    code
      ? supabase
          .from('orders')
          .select('id, total_amount, status, payment_status, created_at')
          .eq('referrer_user_id', userId)
      : Promise.resolve({ data: [] as any[] }),
    supabase
      .from('referral_rewards' as any)
      .select('*')
      .or(`referrer_user_id.eq.${userId},vendor_id.eq.${userId}`)
      .order('created_at', { ascending: false }),
    supabase.from('reward_wallets' as any).select('*').eq('user_id', userId),
    supabase
      .from('vendor_profiles')
      .select('user_id, vendor_id, verification_status, created_at')
      .eq('assigned_bizdev_id', userId),
  ]);

  return {
    code,
    clicks: clicks.data || [],
    orders: orders.data || [],
    rewards: rewards.data || [],
    wallets: wallets.data || [],
    vendors: vendors?.data || [],
  };
}

export async function updateVendorProfile(userId: string, patch: Partial<VendorProfile>) {
  const { error } = await supabase
    .from('vendor_profiles')
    .update(patch)
    .eq('user_id', userId);
  if (error) throw error;
}

// Web parity: hooks/vendor/useShippingPartners.ts
export interface ShippingPartner {
  id: string;
  name: string;
  locations: string[];
  rating?: number;
  status?: string;
  contact_phone?: string;
}

export async function fetchShippingPartners(): Promise<ShippingPartner[]> {
  const { data, error } = await supabase.from('shipping_partners').select('*').order('name');
  if (error) throw error;
  return (data || []).map((p: any) => ({
    ...p,
    locations: Array.isArray(p.locations) ? p.locations : p.location ? [p.location] : [],
  }));
}

// Web parity: views/vendor/Invoices.tsx — orders + price_locks + group_buys
// flattened into invoice-like records.
export interface VendorInvoice {
  id: string;
  kind: 'order' | 'price_lock' | 'group_buy';
  reference: string;
  customer?: string;
  amount: number;
  status: string;
  created_at: string;
}

export async function fetchVendorInvoices(userId: string): Promise<VendorInvoice[]> {
  const [orders, priceLocks, groupBuys] = await Promise.all([
    supabase
      .from('orders')
      .select('id, order_number, purchase_order_id, customer_name, total_amount, status, created_at')
      .eq('vendor_id', userId)
      .order('created_at', { ascending: false }),
    supabase
      .from('price_locks')
      .select('id, title, locked_price, status, created_at')
      .eq('vendor_id', userId)
      .order('created_at', { ascending: false }),
    supabase
      .from('group_buys')
      .select('id, title, group_buy_price, status, created_at')
      .eq('vendor_id', userId)
      .order('created_at', { ascending: false }),
  ]);

  return [
    ...(orders.data || []).map((o: any) => ({
      id: `order-${o.id}`,
      kind: 'order' as const,
      reference: o.purchase_order_id || o.order_number || o.id,
      customer: o.customer_name,
      amount: o.total_amount || 0,
      status: o.status,
      created_at: o.created_at,
    })),
    ...(priceLocks.data || []).map((p: any) => ({
      id: `pl-${p.id}`,
      kind: 'price_lock' as const,
      reference: p.title || `Price lock ${String(p.id).slice(0, 8)}`,
      amount: p.locked_price || 0,
      status: p.status,
      created_at: p.created_at,
    })),
    ...(groupBuys.data || []).map((g: any) => ({
      id: `gb-${g.id}`,
      kind: 'group_buy' as const,
      reference: g.title || `Group buy ${String(g.id).slice(0, 8)}`,
      amount: g.group_buy_price || 0,
      status: g.status,
      created_at: g.created_at,
    })),
  ].sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)));
}

// Web parity: views/vendor/Settlements.tsx → useVendorDealPayouts —
// vendor_settlements rows plus deal participant payout legs.
export interface VendorSettlement {
  id: string;
  amount: number;
  status: string;
  reference?: string;
  settled_at?: string;
  created_at: string;
}

export async function fetchVendorSettlements(userId: string): Promise<VendorSettlement[]> {
  const { data, error } = await supabase
    .from('vendor_settlements')
    .select('*')
    .eq('vendor_id', userId)
    .order('created_at', { ascending: false });
  if (error) throw error;
  return (data || []).map((s: any) => ({
    id: s.id,
    amount: s.amount ?? s.total_amount ?? s.net_amount ?? 0,
    status: s.status || 'pending',
    reference: s.reference || s.settlement_reference || s.settlement_number,
    deal_type: s.deal_type || s.source || 'order',
    settled_at: s.settled_at || s.paid_at,
    created_at: s.created_at,
  }));
}

// Web parity: views/vendor/Storefront.tsx — vendor_storefronts row + product
// list for the public storefront preview.
export interface StorefrontInfo {
  id?: string;
  slug?: string;
  headline?: string;
  description?: string;
  banner_url?: string;
  is_published?: boolean;
}

export async function fetchVendorStorefront(userId: string) {
  const { data: storefront } = await supabase
    .from('vendor_storefronts' as any)
    .select('*')
    .eq('vendor_id', userId)
    .maybeSingle();

  const { data: products } = await supabase
    .from('vendor_products')
    .select('id, price, price_unit, stock_quantity, unified_products!unified_product_id(name, images)')
    .eq('vendor_id', userId)
    .eq('status', 'active')
    .limit(12);

  const { count: referralOrders } = await supabase
    .from('orders')
    .select('id', { count: 'exact', head: true })
    .eq('referral_vendor_id', userId);

  return {
    storefront: (storefront || null) as StorefrontInfo | null,
    products: (products || []).map((p: any) => ({
      id: p.id,
      name: p.unified_products?.name || 'Product',
      image: p.unified_products?.images?.[0],
      price: p.price,
      price_unit: p.price_unit,
      stock_quantity: p.stock_quantity,
    })),
    referralOrderCount: referralOrders || 0,
  };
}

// Web parity: views/vendor/ProductCategories.tsx — category tree with
// per-category product counts from unified_products.
export interface VendorCategory {
  id: string;
  name: string;
  parent_id?: string | null;
  product_count: number;
}

export async function fetchVendorCategories(): Promise<VendorCategory[]> {
  const { data: categories, error } = await supabase
    .from('categories')
    .select('id, name, parent_id')
    .order('name');
  if (error) throw error;

  const { data: products } = await supabase
    .from('unified_products')
    .select('category_id');
  const counts = new Map<string, number>();
  (products || []).forEach((p: any) => {
    if (p.category_id) counts.set(p.category_id, (counts.get(p.category_id) || 0) + 1);
  });

  return (categories || []).map((c: any) => ({
    id: c.id,
    name: c.name,
    parent_id: c.parent_id,
    product_count: counts.get(c.id) || 0,
  }));
}

// Web parity: views/vendor/ProductManagement.tsx → MyProductsTab — vendor's
// own products list (catalog add flow lives on web; mobile lists + status).
export interface VendorProduct {
  id: string;
  name: string;
  price?: number;
  price_unit?: string;
  stock_quantity?: number;
  status?: string;
  created_at?: string;
}

export async function fetchVendorProducts(userId: string): Promise<VendorProduct[]> {
  const { data, error } = await supabase
    .from('vendor_products')
    .select('id, price, price_unit, stock_quantity, status, created_at, unified_products!unified_product_id(name)')
    .eq('vendor_id', userId)
    .order('created_at', { ascending: false });
  if (error) throw error;
  return (data || []).map((p: any) => ({
    id: p.id,
    name: p.unified_products?.name || 'Product',
    price: p.price,
    price_unit: p.price_unit,
    stock_quantity: p.stock_quantity,
    status: p.status,
    created_at: p.created_at,
  }));
}
