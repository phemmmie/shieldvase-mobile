import { supabase } from '@/api/supabase';

// Web parity: hooks/bizdev/useBizDevVendors.ts — vendors assigned to this
// BizDev (vendor_profiles.assigned_bizdev_id) + per-vendor product counts.
// Bank/payment fields deliberately excluded, matching the web select.
export interface AssignedVendor {
  id: string;
  userId: string;
  vendorId: string | null;
  businessName: string;
  businessCategory: string | null;
  contactEmail: string | null;
  contactPhone: string | null;
  contactPerson: string | null;
  city: string | null;
  state: string | null;
  country: string | null;
  address: string | null;
  verificationStatus: string;
  productCount: number;
  registrationNumber: string | null;
  taxId: string | null;
  taxNumber: string | null;
  description: string | null;
  establishedYear: number | null;
  employeeCount: number | null;
  websiteUrl: string | null;
  postalCode: string | null;
  bankName: string | null;
  accountNumber: string | null;
  accountName: string | null;
  rejectionReason: string | null;
  assignedAt: string | null;
  createdAt: string;
}

const VENDOR_SELECT = [
  'id', 'user_id', 'vendor_id', 'business_name', 'business_category',
  'contact_email', 'contact_phone', 'contact_person', 'city', 'state',
  'country', 'address', 'verification_status', 'registration_number',
  'tax_id', 'tax_number', 'description', 'established_year',
  'employee_count', 'website_url', 'postal_code', 'bank_name',
  'account_number', 'account_name', 'rejection_reason',
  'assigned_at', 'created_at',
].join(', ');

export async function fetchAssignedVendors(bizdevId: string): Promise<AssignedVendor[]> {
  const { data: vendors, error } = await supabase
    .from('vendor_profiles')
    .select(VENDOR_SELECT)
    .eq('assigned_bizdev_id', bizdevId)
    .order('created_at', { ascending: false });
  if (error) throw error;

  const { data: products } = await supabase
    .from('vendor_products')
    .select('vendor_id');
  const countByVendor = new Map<string, number>();
  (products || []).forEach((p: any) => {
    countByVendor.set(p.vendor_id, (countByVendor.get(p.vendor_id) || 0) + 1);
  });

  return (vendors || []).map((v: any) => ({
    id: v.id,
    userId: v.user_id,
    vendorId: v.vendor_id,
    businessName: v.vendor_id || v.business_name || 'Unknown Vendor',
    businessCategory: v.business_category,
    contactEmail: v.contact_email,
    contactPhone: v.contact_phone,
    contactPerson: v.contact_person,
    city: v.city,
    state: v.state,
    country: v.country,
    address: v.address,
    verificationStatus: v.verification_status || 'pending',
    productCount: countByVendor.get(v.user_id) || 0,
    registrationNumber: v.registration_number,
    taxId: v.tax_id,
    taxNumber: v.tax_number,
    description: v.description,
    establishedYear: v.established_year,
    employeeCount: v.employee_count,
    websiteUrl: v.website_url,
    postalCode: v.postal_code,
    bankName: v.bank_name,
    accountNumber: v.account_number,
    accountName: v.account_name,
    rejectionReason: v.rejection_reason,
    assignedAt: v.assigned_at,
    createdAt: v.created_at,
  }));
}

// Web parity: VendorApplications — pending/verified/rejected buckets use the
// same fetchAssignedVendors query (verification_status field).

// Web parity: hooks/bizdev/useBizDevOrders.ts — orders restricted (RLS +
// defensive filter) to the BizDev's assigned vendors.
const ORDER_SELECT = `
  id, order_number, purchase_order_id, vendor_id, vendor_name, customer_name,
  customer_email, customer_phone, status, payment_status, total_amount, amount,
  total_items, carrier, tracking_number, shipping_method, estimated_delivery_date,
  delivery_instructions, shipping_address, internal_notes, settled_at,
  created_at, updated_at,
  order_items ( id, product_name, quantity, unit_price, total_price, selected_specs )
`;

export interface BizDevOrder {
  id: string;
  orderNumber: string;
  purchaseOrderId: string | null;
  vendorId: string;
  vendorName: string;
  customerName: string;
  customerEmail: string | null;
  customerPhone: string | null;
  status: string;
  paymentStatus: string | null;
  orderTotal: number;
  totalItems: number;
  carrier: string | null;
  trackingNumber: string | null;
  shippingMethod: string | null;
  estimatedDeliveryDate: string | null;
  deliveryInstructions: string | null;
  shippingAddress: any;
  internalNotes: string | null;
  isSettled: boolean;
  createdAt: string;
  updatedAt: string | null;
  items: {
    id: string;
    productName: string;
    quantity: number;
    unitPrice: number;
    totalPrice: number;
    selectedSpecs: any;
  }[];
}

export const FULFILMENT_OPEN = ['pending', 'confirmed', 'processing', 'packed'];
export const IN_TRANSIT = ['shipped', 'in_transit'];
export const isPaid = (s: string | null) =>
  ['paid', 'completed', 'success', 'successful'].includes(s || '');

const mapOrder = (o: any, vendorNames: Map<string, string>): BizDevOrder => ({
  id: o.id,
  orderNumber: o.order_number || o.purchase_order_id || `ORD-${String(o.id).slice(0, 8)}`,
  purchaseOrderId: o.purchase_order_id ?? null,
  vendorId: o.vendor_id,
  vendorName: vendorNames.get(o.vendor_id) || o.vendor_name || 'Vendor',
  customerName: o.customer_name || 'Contractor',
  customerEmail: o.customer_email ?? null,
  customerPhone: o.customer_phone ?? null,
  status: o.status,
  paymentStatus: o.payment_status ?? null,
  orderTotal: Number(o.total_amount ?? o.amount ?? 0),
  totalItems: o.total_items ?? (o.order_items?.length ?? 0),
  carrier: o.carrier ?? null,
  trackingNumber: o.tracking_number ?? null,
  shippingMethod: o.shipping_method ?? null,
  estimatedDeliveryDate: o.estimated_delivery_date ?? null,
  deliveryInstructions: o.delivery_instructions ?? null,
  shippingAddress: o.shipping_address ?? null,
  internalNotes: o.internal_notes ?? null,
  isSettled: !!o.settled_at,
  createdAt: o.created_at,
  updatedAt: o.updated_at ?? null,
  items: (o.order_items || []).map((i: any) => ({
    id: i.id,
    productName: i.product_name || 'Product',
    quantity: i.quantity,
    unitPrice: Number(i.unit_price ?? 0),
    totalPrice: Number(i.total_price ?? 0),
    selectedSpecs: i.selected_specs ?? null,
  })),
});

const fetchVendorNameMap = async (bizdevId: string) => {
  const { data, error } = await supabase
    .from('vendor_profiles')
    .select('user_id, business_name')
    .eq('assigned_bizdev_id', bizdevId);
  if (error) throw error;
  return new Map<string, string>((data || []).map((v: any) => [v.user_id, v.business_name]));
};

export async function fetchBizDevOrders(bizdevId: string): Promise<BizDevOrder[]> {
  const vendorNames = await fetchVendorNameMap(bizdevId);
  const { data, error } = await supabase
    .from('orders')
    .select(ORDER_SELECT)
    .order('created_at', { ascending: false })
    .limit(500);
  if (error) throw error;
  return (data || [])
    .filter((o: any) => vendorNames.has(o.vendor_id))
    .map((o: any) => mapOrder(o, vendorNames));
}

export async function fetchBizDevOrder(bizdevId: string, orderId: string): Promise<BizDevOrder | null> {
  const vendorNames = await fetchVendorNameMap(bizdevId);
  const { data, error } = await supabase
    .from('orders')
    .select(ORDER_SELECT)
    .eq('id', orderId)
    .maybeSingle();
  if (error) throw error;
  return data ? mapOrder(data, vendorNames) : null;
}

export async function fetchOrderHistory(orderId: string) {
  const { data, error } = await supabase
    .from('order_status_history')
    .select('id, status, notes, changed_at, created_at, changed_by')
    .eq('order_id', orderId)
    .order('created_at', { ascending: false });
  if (error) throw error;
  return data || [];
}

// Web parity: RPC mutations — fulfilment-only access for BizDevs.
export async function bizdevUpdateOrderLogistics(payload: {
  orderId: string;
  carrier?: string | null;
  trackingNumber?: string | null;
  shippingMethod?: string | null;
  estimatedDeliveryDate?: string | null;
  deliveryInstructions?: string | null;
}) {
  const { error } = await supabase.rpc('bizdev_update_order_logistics', {
    _order_id: payload.orderId,
    _carrier: payload.carrier || null,
    _tracking_number: payload.trackingNumber || null,
    _shipping_method: payload.shippingMethod || null,
    _estimated_delivery_date: payload.estimatedDeliveryDate || null,
    _delivery_instructions: payload.deliveryInstructions || null,
  });
  if (error) throw error;
}

export async function bizdevAddOrderNote(orderId: string, note: string) {
  const { error } = await supabase.rpc('bizdev_add_order_note', {
    _order_id: orderId,
    _note: note,
  });
  if (error) throw error;
}

export async function bizdevAdvanceFulfilment(orderId: string, targetStatus: string) {
  const { error } = await supabase.rpc('bizdev_advance_fulfilment_status', {
    _order_id: orderId,
    _target_status: targetStatus,
  });
  if (error) throw error;
}

export async function bizdevFlagOrderIssue(orderId: string, reason: string, details?: string) {
  const { error } = await supabase.rpc('bizdev_flag_order_issue', {
    _order_id: orderId,
    _reason: reason,
    _details: details || null,
  });
  if (error) throw error;
}

// Web parity: useBizDevLogisticsPartners — bizdev_list_logistics_partners RPC.
export async function fetchLogisticsPartners(): Promise<any[]> {
  const { data, error } = await supabase.rpc('bizdev_list_logistics_partners');
  if (error) throw error;
  return data ?? [];
}

export async function onboardLogisticsPartner(payload: Record<string, unknown>) {
  const { data, error } = await supabase.rpc('bizdev_onboard_logistics_partner', {
    _payload: payload,
  });
  if (error) throw error;
  return data;
}

// Web parity: Dashboard pending applications count.
export async function fetchPendingApplications(bizdevId: string) {
  const { data, error } = await supabase
    .from('vendor_profiles')
    .select('id')
    .eq('assigned_bizdev_id', bizdevId)
    .eq('verification_status', 'pending');
  if (error) throw error;
  return data || [];
}

export interface BizDevVendorProduct {
  id: string;
  vendorId: string;
  name: string;
  image: string | null;
  price: number | null;
  priceUnit: string | null;
  stockQuantity: number | null;
  status: string | null;
  createdAt: string;
  vendorSku: string | null;
  minOrderQuantity: number | null;
  leadTimeDays: number | null;
  manufacturer: string | null;
  totalPriceLockQuantity: number | null;
  categorySlug: string | null;
}

// Web parity: useBizDevVendorProducts — vendor_products across assigned vendors.
export async function fetchBizDevVendorProducts(vendorUserIds: string[]): Promise<BizDevVendorProduct[]> {
  if (vendorUserIds.length === 0) return [];
  const { data, error } = await supabase
    .from('vendor_products')
    .select('id, vendor_id, price, price_unit, stock_quantity, status, created_at, vendor_sku, min_order_quantity, lead_time_days, manufacturer, total_price_lock_quantity, unified_products!unified_product_id(name, images, categories(slug))')
    .in('vendor_id', vendorUserIds)
    .order('created_at', { ascending: false });
  if (error) throw error;
  return (data || []).map((p: any) => ({
    id: p.id,
    vendorId: p.vendor_id,
    name: p.unified_products?.name || 'Product',
    image: p.unified_products?.images?.[0],
    price: p.price,
    priceUnit: p.price_unit,
    stockQuantity: p.stock_quantity,
    status: p.status,
    createdAt: p.created_at,
    vendorSku: p.vendor_sku,
    minOrderQuantity: p.min_order_quantity,
    leadTimeDays: p.lead_time_days,
    manufacturer: p.manufacturer,
    totalPriceLockQuantity: p.total_price_lock_quantity,
    categorySlug: p.unified_products?.categories?.slug ?? null,
  }));
}

// Web parity: DeleteProductDialog — soft delete sets status='inactive'.
export async function deactivateVendorProduct(vendorProductId: string) {
  const { error } = await supabase
    .from('vendor_products')
    .update({ status: 'inactive', updated_at: new Date().toISOString() })
    .eq('id', vendorProductId);
  if (error) throw error;
}

// Web parity: useDeleteVendorProduct — hard delete is refused when the
// listing has order history (order_items.product_id).
export async function deleteVendorProduct(vendorProductId: string) {
  const { data: existingOrders, error: checkError } = await supabase
    .from('order_items')
    .select('id')
    .eq('product_id', vendorProductId)
    .limit(1);
  if (checkError) throw checkError;
  if (existingOrders && existingOrders.length > 0) {
    throw new Error(
      "This listing has order history and can't be deleted. Use Deactivate instead to remove it from your active catalog.",
    );
  }
  const { error } = await supabase.from('vendor_products').delete().eq('id', vendorProductId);
  if (error) throw error;
}

// Web parity: EditProductModal — bizdev edits catalog data, never price.
export async function updateBizDevVendorProduct(
  vendorProductId: string,
  patch: {
    vendor_sku?: string | null;
    price_unit?: string;
    stock_quantity?: number;
    total_price_lock_quantity?: number | null;
    min_order_quantity?: number;
    lead_time_days?: number;
    status?: string;
    manufacturer?: string | null;
  },
) {
  const { error } = await supabase
    .from('vendor_products')
    .update({ ...patch, updated_at: new Date().toISOString() })
    .eq('id', vendorProductId);
  if (error) throw error;
}
